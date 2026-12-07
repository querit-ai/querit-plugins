import { setTimeout as sleep } from "node:timers/promises";
import { IntegrationError } from "./errors.js";
import { ERROR_MESSAGE_LIMIT, normalizeSafeWebUrl, redactSecrets, safeErrorMessage, sanitizeText } from "./security.js";
import type { SearchAdapter, SearchCandidate, SearchResponse } from "./types.js";

const DEFAULT_BASE_URL = "https://api.querit.ai";
const DEFAULT_TIMEOUT_MS = 70_000;
const ERROR_RESPONSE_MAX_BYTES = 8 * 1_024;
const SEARCH_RESPONSE_MAX_BYTES = 2 * 1_024 * 1_024;
const CONTENTS_RESPONSE_MAX_BYTES = 10 * 1_024 * 1_024;
const RETRYABLE_STATUSES = new Set([429, 500, 503]);
const MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 5_000;

export interface QueritSearchAdapterOptions {
  apiKey: string;
  baseUrl?: string;
  count?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class QueritApiError extends IntegrationError {
  readonly searchId: string | undefined;
  readonly status: number | undefined;
  readonly errorCode: number | undefined;
  readonly retryAfterMs: number | undefined;

  constructor(
    message: string,
    options: {
      cause?: unknown;
      searchId?: string | undefined;
      status?: number | undefined;
      errorCode?: number | undefined;
      retryAfterMs?: number | undefined;
    } = {},
  ) {
    super("QUERIT_API_ERROR", message, options.cause === undefined ? {} : { cause: options.cause });
    this.name = "QueritApiError";
    this.searchId = options.searchId;
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.retryAfterMs = options.retryAfterMs;
  }
}

export class QueritSearchAdapter implements SearchAdapter {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly count: number | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: QueritSearchAdapterOptions) {
    const apiKey = options.apiKey.trim();
    if (!apiKey) throw new IntegrationError("INVALID_CONFIGURATION", "QUERIT_API_KEY is required.");

    const count = options.count;
    if (count !== undefined && (!Number.isInteger(count) || count < 1 || count > 100)) {
      throw new IntegrationError("INVALID_CONFIGURATION", "Querit result count must be between 1 and 100.");
    }

    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.count = count;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async search(query: string): Promise<SearchResponse> {
    const payload = await this.searchRequest({
      query,
      ...(this.count === undefined ? {} : { count: this.count }),
      needContent: true,
    });
    return normalizeSearchResponse(payload, query, optionalString(payload.search_id));
  }

  /** Uses the documented request shape and preserves response fields for the CLI. */
  async searchRequest(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (typeof request.query !== "string" || !request.query.trim()) {
      throw new IntegrationError("INVALID_QUERY", "Provide a non-empty query for Querit Search.");
    }
    const payload = await this.post("search", request);
    if (!isRecord(payload.results) || !Array.isArray(payload.results.result)) {
      throw invalidPayload("Querit search response is missing results.result.", payload);
    }
    return payload;
  }

  async contents(request: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!Array.isArray(request.urls) || request.urls.length < 1 || request.urls.length > 10) {
      throw new IntegrationError("INVALID_CONFIGURATION", "Provide 1 to 10 URLs for Querit Contents.");
    }
    const urls = request.urls.map((url: unknown) => typeof url === "string" ? normalizeSafeWebUrl(url) : undefined);
    if (urls.some((url) => !url)) {
      throw new IntegrationError("INVALID_CONFIGURATION", "Contents URLs must be safe public HTTP(S) URLs.");
    }
    const payload = await this.post("contents", { ...request, urls: [...new Set(urls)] });
    if (!Array.isArray(payload.results) || !Array.isArray(payload.statuses)) {
      throw invalidPayload("Querit contents response is missing results or statuses.", payload);
    }
    return payload;
  }

  private async post(endpoint: "search" | "contents", request: Record<string, unknown>): Promise<Record<string, unknown>> {
    const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
    for (let attempt = 0; ; attempt += 1) {
      let failure: QueritApiError;
      try {
        return await this.attemptRequest(endpoint, request, timeoutSignal);
      } catch (error) {
        if (!(error instanceof QueritApiError)) throw error;
        failure = error;
      }

      const status = failure.errorCode ?? failure.status;
      if (timeoutSignal.aborted || !RETRYABLE_STATUSES.has(status ?? 0) || attempt >= MAX_RETRIES) {
        throw finalFailure(failure, attempt + 1);
      }

      const ceiling = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * 2 ** attempt);
      const waitMs = failure.retryAfterMs ?? Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
      if (waitMs > MAX_RETRY_DELAY_MS) {
        throw finalFailure(failure, attempt + 1, `${failure.message} Retry-After exceeds the retry delay limit.`);
      }
      try {
        await sleep(waitMs, undefined, { signal: timeoutSignal });
      } catch {
        throw finalFailure(failure, attempt + 1, `Querit request timed out after ${this.timeoutMs} ms.`);
      }
    }
  }

  private async attemptRequest(
    endpoint: "search" | "contents",
    request: Record<string, unknown>,
    timeoutSignal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    let response: Response;

    try {
      response = await this.fetchImpl(`${this.baseUrl}/v1/${endpoint}`, {
        body: JSON.stringify(request),
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        redirect: "error",
        signal: timeoutSignal,
      });
    } catch (error) {
      if (timeoutSignal.aborted) {
        throw new QueritApiError(`Querit ${endpoint} timed out after ${this.timeoutMs} ms.`, { cause: error });
      }
      throw new QueritApiError(`Querit ${endpoint} request failed: ${safeErrorMessage(error, [this.apiKey])}`, {
        cause: error,
      });
    }

    const responseLimit = endpoint === "contents" ? CONTENTS_RESPONSE_MAX_BYTES : SEARCH_RESPONSE_MAX_BYTES;
    const maxBytes = response.ok ? responseLimit : ERROR_RESPONSE_MAX_BYTES;
    let text: string;
    try {
      text = await readResponseText(response, maxBytes);
    } catch (error) {
      throw new QueritApiError(`Could not read the Querit response: ${safeErrorMessage(error, [this.apiKey])}`, {
        cause: error,
        status: response.status,
        retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
      });
    }

    const searchId = extractSearchId(text);
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch (error) {
      const excerpt = redactSecrets(text.slice(0, 500), [this.apiKey]);
      const detail = excerpt ? `: ${excerpt}` : ".";
      throw new QueritApiError(
        response.ok
          ? `Querit returned invalid JSON${detail}`
          : `Querit API request failed with HTTP ${response.status}${detail}`,
        {
          cause: error,
          ...(searchId === undefined ? {} : { searchId }),
          status: response.status,
          retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
        },
      );
    }

    if (!isRecord(payload)) {
      throw new QueritApiError("Querit returned an invalid response object.", {
        ...(searchId === undefined ? {} : { searchId }),
        status: response.status,
        retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
      });
    }

    const rawErrorCode = optionalString(payload.error_code)?.trim();
    const errorCode = rawErrorCode && /^[1-5]\d{2}$/u.test(rawErrorCode) ? Number(rawErrorCode) : undefined;
    if (!response.ok || (Object.hasOwn(payload, "error_code") && errorCode !== 200)) {
      const fallback = response.ok
        ? `Querit API request failed with error code ${rawErrorCode || "unknown"}.`
        : `Querit API request failed with HTTP ${response.status}.`;
      const message = redactSecrets(
        optionalString(payload.error_msg) || fallback,
        [this.apiKey],
      );
      throw new QueritApiError(message, {
        ...(searchId === undefined ? {} : { searchId }),
        status: errorCode !== undefined && errorCode !== 200 ? errorCode : response.status,
        errorCode,
        retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
      });
    }

    // Never expose the rounded integer produced by JSON.parse.
    delete payload.search_id;
    if (searchId !== undefined) payload.search_id = searchId;
    return payload;
  }
}

function finalFailure(failure: QueritApiError, attempts: number, detail = failure.message): QueritApiError {
  if (attempts === 1 && detail === failure.message && failure.searchId === undefined) return failure;
  const attemptsPrefix = attempts > 1 ? `Querit request failed after ${attempts} attempts: ` : "";
  const idSuffix = failure.searchId ? ` [search_id: ${failure.searchId}]` : "";
  const message = sanitizeText(attemptsPrefix + detail, ERROR_MESSAGE_LIMIT - idSuffix.length);
  return new QueritApiError(message + idSuffix, {
    cause: failure,
    status: failure.status,
    errorCode: failure.errorCode,
    searchId: failure.searchId,
    retryAfterMs: failure.retryAfterMs,
  });
}

function parseRetryAfter(value: string | null): number | undefined {
  if (value === null) return undefined;
  const text = value.trim();
  if (/^\d+(?:\.\d+)?$/u.test(text)) return Math.ceil(Number(text) * 1_000);
  const date = Date.parse(text);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

async function readResponseText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const declaredLength = Number(contentLength);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new Error(`response exceeds the ${maxBytes}-byte limit`);
    }
  }

  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel("response size limit exceeded");
        throw new Error(`response exceeds the ${maxBytes}-byte limit`);
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } finally {
    reader.releaseLock();
  }
}

function invalidPayload(message: string, payload: Record<string, unknown>): QueritApiError {
  const searchId = optionalString(payload.search_id);
  return finalFailure(new QueritApiError(message, { searchId }), 1);
}

function normalizeSearchResponse(
  payload: Record<string, unknown>,
  requestedQuery: string,
  searchId: string | undefined,
): SearchResponse {
  const container = payload.results;
  if (!isRecord(container) || !Array.isArray(container.result)) {
    throw invalidPayload("Querit search response is missing results.result.", payload);
  }

  const results: SearchCandidate[] = [];
  for (const item of container.result) {
    if (!isRecord(item) || typeof item.url !== "string") continue;

    const siteName = optionalString(item.site_name);
    const publishedAt = optionalString(item.page_age);
    results.push({
      title: optionalString(item.title) ?? item.url,
      url: item.url,
      snippet: optionalString(item.snippet) ?? "",
      passages: Array.isArray(item.sentence)
        ? item.sentence.filter((value): value is string => typeof value === "string")
        : [],
      ...(siteName === undefined ? {} : { siteName }),
      ...(publishedAt === undefined ? {} : { publishedAt }),
    });
  }

  const queryContext = isRecord(payload.query_context) ? payload.query_context : undefined;
  const normalizedQuery = queryContext ? optionalString(queryContext.query) ?? requestedQuery : requestedQuery;
  const rawCost = payload.cost;
  const cost = isRecord(rawCost) && rawCost.currency === "USD"
    && typeof rawCost.total === "number" && Number.isFinite(rawCost.total) && rawCost.total >= 0
    ? { currency: rawCost.currency, total: rawCost.total }
    : undefined;
  const took = optionalString(payload.took);
  return {
    query: normalizedQuery,
    results,
    ...(searchId === undefined ? {} : { searchId }),
    ...(took === undefined ? {} : { took }),
    ...(cost === undefined ? {} : { cost }),
  };
}

function extractSearchId(text: string): string | undefined {
  const match = /"search_id"\s*:\s*(?:"(-?\d+)"|(-?\d+))/u.exec(text);
  return match?.[1] ?? match?.[2];
}

function optionalString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
