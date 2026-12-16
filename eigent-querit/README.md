# Querit for Eigent

[Eigent](https://github.com/eigent-ai/eigent) natively integrates [Querit](https://www.querit.ai) through its **Web Search Connector** (`v1.0.4+`). This guide walks through configuring Querit in Eigent's Connectors settings, running a grounded research task, and optionally connecting the hosted Querit MCP server when you also want direct `querit_contents` extraction.

## Native Connectors setup (Search)

1. Open Eigent **Settings → Connectors → Web Search**.
2. Toggle **Querit** on (`QUERIT_ENABLED=true`).
3. Choose an authentication mode:
   - **Anonymous (no key required)**: Eigent connects to `https://mcp.querit.ai/mcp` (`querit_search`) with `count` capped at `5`. On Eigent cloud runs, if the anonymous quota is reached, Eigent automatically falls back to its managed `/proxy/querit` pool.
   - **BYOK (recommended for higher quotas)**: paste your Querit API key into `QUERIT_API_KEY` ([get a key](https://www.querit.ai/en/docs/overview/quickstart)). Eigent sends `Authorization: Bearer <QUERIT_API_KEY>` directly to the hosted MCP endpoint.
4. *(Optional)* Configure **Google Search** (`GOOGLE_API_KEY` + `SEARCH_ENGINE_ID`) as an automatic fallback if Querit is unavailable.

## Example research workflow

With Querit enabled, Eigent's browser agent uses `search_querit` to discover authoritative URLs and then inspects pages with its built-in browser tools (`browser_visit_page`):

> Research the latest Python `asyncio.TaskGroup` exception-handling documentation from `docs.python.org`. Use `search_querit` to locate the official pages, open them to verify the exact `ExceptionGroup` rules, and cite the original URLs in your summary.

## Optional: direct `querit_contents` via MCP

Eigent's built-in `SearchToolkit` exposes `search_querit` and relies on browser tools for page reading. If you also want agents to invoke `querit_contents` directly for lightweight Markdown extraction, add [mcp_config.json](./mcp_config.json) as a custom Streamable HTTP MCP server (`https://mcp.querit.ai/mcp`, optionally with an `Authorization: Bearer <QUERIT_API_KEY>` header).

## Local verification

From this directory (`eigent-querit/`), run the unit tests (Node 20+, zero dependencies):

```bash
npm test
```

To run a live end-to-end check against `https://mcp.querit.ai/mcp` (anonymous by default, or set `QUERIT_API_KEY` for BYOK):

```bash
npm run verify:live
```
