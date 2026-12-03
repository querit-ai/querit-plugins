import {
  formatCost,
  type QueritContentsResponse,
  type QueritSearchResponse,
} from "./client.js";
import { sanitizeTerminalText } from "./sanitize.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Header line shared by both tools: the IDs and cost that support and billing ask for. */
function metaLine(
  response: QueritSearchResponse | QueritContentsResponse,
  extra: { serverTime?: string } = {},
): string {
  return `${extra.serverTime ? ` | Server time: ${singleLine(extra.serverTime, 128)}` : ""}`
    + `${response.searchId ? ` | Search ID: ${singleLine(response.searchId, 128)}` : ""}`
    // An absent cost means unavailable; only a reported one is shown.
    + `${response.cost ? ` | Cost: ${formatCost(response.cost)}` : ""}`;
}

export function formatSearchResponse(response: QueritSearchResponse): string {
  const lines: string[] = [
    `# Querit search results for: ${singleLine(response.query, 1_000)}`,
    `Results: ${response.results.length}${metaLine(response, { serverTime: response.took })}`,
  ];

  if (response.results.length === 0) {
    lines.push("", "No results found.");
    return lines.join("\n");
  }

  for (const [index, result] of response.results.entries()) {
    lines.push("", `## ${index + 1}. ${singleLine(result.title || result.url, 512)}`);
    lines.push(`URL: ${truncateUtf8(sanitizeTerminalText(result.url), 4_096)}`);

    const sourceParts = [result.siteName, result.pageAge]
      .filter((value): value is string => Boolean(value))
      .map((value) => singleLine(value, 512));
    if (sourceParts.length > 0) lines.push(`Source: ${sourceParts.join(" | ")}`);
    if (result.siteIcon) lines.push(`Site icon URL: ${singleLine(result.siteIcon, 4_096)}`);

    // Markdown variants arrive only when needMarkdown was requested; prefer them when present.
    const snippet = result.snippetMarkdown?.length ? result.snippetMarkdown.join(" ") : result.snippet;
    if (snippet) lines.push(`Snippet: ${singleLine(snippet, 2_048)}`);

    if (result.contentMarkdown) {
      lines.push("Content (Markdown):", sanitizeTerminalText(result.contentMarkdown));
    } else if (result.sentences.length > 0) {
      lines.push(...bullets("Content excerpts:", result.sentences, 4_096));
    }

    if (result.highlights.length > 0) {
      lines.push(...bullets("Highlights:", result.highlights, 32_000));
    }
  }

  return lines.join("\n");
}

export function formatContentsResponse(
  response: QueritContentsResponse,
  requestedUrls: string[],
  format: "text" | "markdown" | "html",
): string {
  const successfulStatuses = response.statuses.filter((status) => status.status === "success").length;
  const failedStatuses = response.statuses.filter((status) => status.status === "failed");
  const lines: string[] = [
    "# Querit fetched contents",
    `Requested: ${requestedUrls.length} | Returned: ${response.results.length} | Successful: ${successfulStatuses} | Failed: ${failedStatuses.length}`
      + metaLine(response, { serverTime: response.searchTime === undefined ? undefined : `${response.searchTime}s` }),
  ];

  const returnedKeys = new Set(response.results.map(({ url }) => urlMatchKey(url)));
  const requestedByKey = new Map(requestedUrls.map((url) => [urlMatchKey(url), url]));
  const reportedFailures = new Set<string>();
  if (failedStatuses.length > 0) {
    lines.push("", "## Failed crawls");
    for (const { id } of failedStatuses) {
      const result = id === undefined ? undefined : response.results.find((item) => item.id === id);
      const url = requestedUrls.length === 1 && response.statuses.length === 1
        ? requestedUrls[0]
        : result && requestedByKey.get(urlMatchKey(result.url));
      if (url) reportedFailures.add(urlMatchKey(url));
      const address = url ? singleLine(url, 4_096) : "URL unavailable";
      lines.push(`- ${address}${id ? ` | ID: ${singleLine(id, 128)}` : ""}`);
    }
  }

  const unmatched = requestedUrls.filter((url) => {
    const key = urlMatchKey(url);
    return !returnedKeys.has(key) && !reportedFailures.has(key);
  });
  if (unmatched.length > 0 && (failedStatuses.length > 0 || response.results.length < requestedUrls.length)) {
    lines.push("", "## URLs without returned content", "Returned addresses can differ after redirects.");
    for (const url of unmatched) lines.push(`- ${singleLine(url, 4_096)}`);
  }

  for (const [index, result] of response.results.entries()) {
    const title = result.metadata?.title || result.url;
    lines.push("", `## ${index + 1}. ${singleLine(title, 512)}`);
    lines.push(`URL: ${truncateUtf8(sanitizeTerminalText(result.url), 4_096)}`);
    if (result.id) lines.push(`Fetch ID: ${singleLine(result.id, 128)}`);
    if (result.metadata?.url && result.metadata.url !== result.url) {
      lines.push(`Metadata URL: ${singleLine(result.metadata.url, 4_096)}`);
    }
    if (result.metadata?.siteName) lines.push(`Site: ${singleLine(result.metadata.siteName, 512)}`);
    if (result.metadata?.siteIcon) lines.push(`Site icon URL: ${singleLine(result.metadata.siteIcon, 4_096)}`);
    if (result.metadata?.publishTime) lines.push(`Published: ${singleLine(result.metadata.publishTime, 128)}`);
    if (result.highlights.length > 0) {
      lines.push(...bullets("Highlights:", result.highlights, 32_000));
    }
    lines.push(`Format: ${format}`, "", "--- BEGIN PAGE CONTENT ---");
    lines.push(result.content ? sanitizeTerminalText(result.content) : "[No content returned]");
    lines.push("--- END PAGE CONTENT ---");
  }

  return lines.join("\n");
}

/** Compare full crawl targets, keeping the port and query string. */
function urlMatchKey(raw: string): string {
  try {
    const parsed = new URL(raw);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return raw;
  }
}

export function truncateUtf8(value: string, maxBytes: number): string {
  const bytes = encoder.encode(value);
  if (bytes.byteLength <= maxBytes) return value;
  if (maxBytes <= 3) return ".".repeat(Math.max(0, maxBytes));

  const prefix = decoder.decode(bytes.slice(0, maxBytes - 3)).replace(/\uFFFD+$/u, "");
  return `${prefix}...`;
}

function singleLine(value: string, maxBytes: number): string {
  return truncateUtf8(sanitizeTerminalText(value).replace(/\s+/g, " ").trim(), maxBytes);
}

/** A labeled list of remote text, each entry on one bullet and bounded. */
function bullets(label: string, items: string[], maxBytes: number): string[] {
  return [label, ...items.map((item) => `- ${truncateUtf8(sanitizeTerminalText(item), maxBytes)}`)];
}
