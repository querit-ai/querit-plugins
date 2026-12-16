import { fileURLToPath } from "node:url";

export const QUERIT_MCP_URL = "https://mcp.querit.ai/mcp";

/**
 * Mirrors Eigent's `SearchToolkit._search_querit_via_mcp` argument mapping
 * (`backend/app/agent/toolkit/search_toolkit.py`) so callers can verify
 * parameter alignment against Querit's hosted MCP server.
 */
export function buildEigentSearchArguments({
  query,
  number_of_result_pages = 10,
  site_include,
  site_exclude,
  time_range,
  country_include,
  language_include,
  hasApiKey = false,
}) {
  if (typeof query !== "string" || !query.trim()) {
    throw new Error("A non-empty `query` string is required.");
  }
  let count = Math.max(1, Number(number_of_result_pages) || 10);
  if (!hasApiKey) {
    count = Math.min(count, 5);
  }
  const args = { query: query.trim(), count };
  const optional = {
    include_domains: site_include,
    exclude_domains: site_exclude,
    date_range: time_range,
    countries: country_include,
    languages: language_include,
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== null) {
      args[key] = value;
    }
  }
  return args;
}

export function buildQueritHeaders(apiKey = process.env.QUERIT_API_KEY) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (typeof apiKey === "string" && apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

function parseMcpResponseBody(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  for (let i = dataLines.length - 1; i >= 0; i -= 1) {
    try {
      return JSON.parse(dataLines[i]);
    } catch {}
  }
  throw new Error(`Unable to parse MCP response: ${trimmed.slice(0, 200)}`);
}

async function mcpRpc(method, params, { sessionId, headers, fetchFn = fetch } = {}) {
  const reqHeaders = { ...headers };
  if (sessionId) reqHeaders["Mcp-Session-Id"] = sessionId;
  const response = await fetchFn(QUERIT_MCP_URL, {
    method: "POST",
    headers: reqHeaders,
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`MCP ${method} failed with HTTP ${response.status}: ${text.slice(0, 200)}`);
  }
  const nextSessionId = response.headers.get("mcp-session-id") || sessionId;
  return {
    sessionId: nextSessionId,
    payload: parseMcpResponseBody(text),
  };
}

export async function runLiveVerification({
  query = "IANA example domains documentation",
  url = "https://www.querit.ai/en/docs/overview/about",
  apiKey = process.env.QUERIT_API_KEY,
  fetchFn = fetch,
} = {}) {
  const headers = buildQueritHeaders(apiKey);
  const hasApiKey = Boolean(headers.Authorization);

  const init = await mcpRpc(
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "eigent-querit-verify", version: "1.0.0" },
    },
    { headers, fetchFn }
  );
  const sessionId = init.sessionId;

  const toolsResp = await mcpRpc("tools/list", {}, { sessionId, headers, fetchFn });
  const toolNames = (toolsResp.payload?.result?.tools || []).map((t) => t.name);

  const searchArgs = buildEigentSearchArguments({
    query,
    number_of_result_pages: 3,
    hasApiKey,
  });
  const searchResp = await mcpRpc(
    "tools/call",
    { name: "querit_search", arguments: searchArgs },
    { sessionId, headers, fetchFn }
  );

  const contentsArgs = {
    urls: [url],
    format: "markdown",
    crawl_timeout: hasApiKey ? 15 : 5,
    max_content_chars: hasApiKey ? 2000 : 1000,
  };
  const contentsResp = await mcpRpc(
    "tools/call",
    { name: "querit_contents", arguments: contentsArgs },
    { sessionId, headers, fetchFn }
  );

  return {
    authMode: hasApiKey ? "byok" : "anonymous",
    toolNames,
    searchError: Boolean(searchResp.payload?.result?.isError),
    contentsError: Boolean(contentsResp.payload?.result?.isError),
    searchResultCount:
      searchResp.payload?.result?.structuredContent?.results?.length ?? null,
    contentsResultCount:
      contentsResp.payload?.result?.structuredContent?.results?.length ?? null,
  };
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  if (!process.argv.includes("--live")) {
    console.log(
      "Usage: node verify_querit_mcp.mjs --live  (optionally set QUERIT_API_KEY for BYOK mode)"
    );
    process.exit(0);
  }
  runLiveVerification()
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
      if (!summary.toolNames.includes("querit_search") || !summary.toolNames.includes("querit_contents")) {
        process.exitCode = 1;
      }
      if (summary.searchError || summary.contentsError) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(err?.message || String(err));
      process.exitCode = 1;
    });
}
