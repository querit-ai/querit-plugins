const QUERIT_CONTENTS_URL = "https://api.querit.ai/v1/contents";

function asNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function validateUrls(rawUrls) {
  if (!Array.isArray(rawUrls) || rawUrls.length === 0 || rawUrls.length > 10) {
    throw new Error("`urls` must be an array of 1 to 10 HTTP(S) URLs.");
  }
  const normalized = [];
  for (const raw of rawUrls) {
    const trimmed = asNonEmptyString(raw);
    if (!trimmed) {
      throw new Error("Every item in `urls` must be a non-empty HTTP(S) URL.");
    }
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(`Invalid URL: ${trimmed}`);
    }
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname
    ) {
      throw new Error(`Only HTTP(S) URLs are supported: ${trimmed}`);
    }
    normalized.push(trimmed);
  }
  return normalized;
}

function buildContentsPayload(params = {}) {
  const urls = validateUrls(params.urls);
  const format = asNonEmptyString(params.format) || "markdown";
  if (format !== "markdown" && format !== "text" && format !== "html") {
    throw new Error("`format` must be \"markdown\", \"text\", or \"html\".");
  }

  const body = {
    urls,
    format,
    extrasMeta: params.extras_meta !== false,
  };

  if (params.crawl_timeout !== undefined && params.crawl_timeout !== null) {
    const crawlTimeout = Number(params.crawl_timeout);
    if (!Number.isInteger(crawlTimeout) || crawlTimeout < 1 || crawlTimeout > 60) {
      throw new Error("`crawl_timeout` must be an integer between 1 and 60.");
    }
    body.crawlTimeout = crawlTimeout;
  }

  if (
    params.content_max_chars !== undefined &&
    params.content_max_chars !== null
  ) {
    const maxChars = Number(params.content_max_chars);
    if (!Number.isInteger(maxChars) || maxChars < 1 || maxChars > 1000000) {
      throw new Error(
        "`content_max_chars` must be an integer between 1 and 1000000."
      );
    }
    body.contentMaxChars = maxChars;
  }

  const highlightsQuery = asNonEmptyString(params.highlights_query);
  const hasHighlightsMax =
    params.highlights_max_chars !== undefined &&
    params.highlights_max_chars !== null;
  if (highlightsQuery || hasHighlightsMax) {
    const highlights = {};
    if (highlightsQuery) highlights.query = highlightsQuery;
    if (hasHighlightsMax) {
      const maxChars = Number(params.highlights_max_chars);
      if (!Number.isInteger(maxChars) || maxChars < 100 || maxChars > 8000) {
        throw new Error(
          "`highlights_max_chars` must be an integer between 100 and 8000."
        );
      }
      highlights.maxCharacters = maxChars;
    }
    body.highlights = highlights;
  }

  return body;
}

function formatContentsResponse(payload) {
  const rawResults = Array.isArray(payload?.results) ? payload.results : [];
  const rawStatuses = Array.isArray(payload?.statuses) ? payload.statuses : [];
  const statusById = new Map();
  for (const entry of rawStatuses) {
    const id = asNonEmptyString(entry?.id);
    if (id) statusById.set(id, entry.status);
  }

  const results = rawResults.map((item) => {
    const id = asNonEmptyString(item?.id);
    const status = id ? statusById.get(id) ?? null : null;
    const entry = {
      id,
      url: asNonEmptyString(item?.url) || asNonEmptyString(item?.extrasMeta?.url) || "",
      title: asNonEmptyString(item?.extrasMeta?.title) || "",
      content: typeof item?.content === "string" ? item.content : "",
    };
    if (status) entry.status = status;
    if (item?.extrasMeta && typeof item.extrasMeta === "object") {
      entry.extrasMeta = item.extrasMeta;
    }
    if (Array.isArray(item?.highlights) && item.highlights.length > 0) {
      entry.highlights = item.highlights;
    }
    return entry;
  });

  const failedStatuses = rawStatuses.filter(
    (entry) => entry?.status === "failed"
  );

  const output = {
    search_id: payload?.search_id ?? null,
    searchTime: payload?.searchTime ?? null,
    results,
    statuses: rawStatuses,
    failed_count: failedStatuses.length,
  };
  if (payload?.cost && typeof payload.cost === "object") {
    output.cost = payload.cost;
  }
  return output;
}

module.exports = {
  buildContentsPayload,
  formatContentsResponse,
  runtime: {
    handler: async function (params = {}) {
      const callerId = `${this.config?.name || "Querit Web Contents"} (v${this.config?.version || "1.0.0"})`;
      try {
        const apiKey =
          asNonEmptyString(this.runtimeArgs?.QUERIT_API_KEY) ||
          asNonEmptyString(process.env.QUERIT_API_KEY);
        if (!apiKey) {
          return "Querit API key is not configured. Set QUERIT_API_KEY in the skill setup or in the AnythingLLM server environment.";
        }

        const body = buildContentsPayload(params);
        if (typeof this.introspect === "function") {
          this.introspect(
            `${callerId}: Fetching ${body.urls.length} URL(s) via Querit Contents...`
          );
        }

        const fetchFn = this._fetch || fetch;
        const response = await fetchFn(QUERIT_CONTENTS_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const detail = asNonEmptyString(payload?.error_msg);
          const searchId = payload?.search_id ? ` (search_id: ${payload.search_id})` : "";
          return `Querit contents failed with HTTP ${response.status}${detail ? `: ${detail}` : ""}${searchId}`;
        }
        if (payload?.error_code !== 200) {
          const detail = asNonEmptyString(payload?.error_msg);
          const searchId = payload?.search_id ? ` (search_id: ${payload.search_id})` : "";
          return `Querit contents error ${payload?.error_code ?? "unknown"}${detail ? `: ${detail}` : ""}${searchId}`;
        }

        const formatted = formatContentsResponse(payload);
        if (formatted.results.length === 0 && formatted.failed_count > 0) {
          return JSON.stringify({
            ...formatted,
            note: `All ${formatted.failed_count} requested URL(s) failed to crawl.`,
          });
        }
        return JSON.stringify(formatted);
      } catch (error) {
        if (typeof this.logger === "function") {
          this.logger(`${callerId} error`, error?.message || String(error));
        }
        return `Querit contents failed: ${error?.message || String(error)}`;
      }
    },
  },
};
