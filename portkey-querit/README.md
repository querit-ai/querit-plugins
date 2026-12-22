# Querit for Portkey Gateway

Use an organization with [MCP Gateway](https://docs.portkey.ai/docs/product/mcp-gateway/quickstart) enabled and a workspace that can use the server.

1. Allow outbound traffic to `mcp.querit.ai`. In the organization's MCP Registry create an HTTP server using the fields in [registry.json](registry.json). This file is a field reference for the form. None selects the anonymous upstream quota. For account usage configure a secret upstream `Authorization` header with the value `Bearer <QUERIT_API_KEY>` in the gateway.
2. Grant the workspace access and enable only the two tools below. Copy its connection URL from the workspace MCP page. Replace the example URL in [client.json](client.json) with that exact URL, merge the entry into an HTTP MCP client such as Claude Code, then sign in to Portkey via OAuth.
3. For noninteractive clients use the client's secret store to set `x-portkey-api-key` to a Portkey key. Keep Querit credentials on the upstream side. Verify the calls below in Portkey logs using public test data.

This uses the managed registry. It does not register a public listing or change the open-source gateway binary.

## Verify Search and Contents

Call `querit_search` with:

```json
{"query":"IANA example domains","count":2}
```

Check `structuredContent.results` for source URLs. Call `querit_contents` with:

```json
{"urls":["https://www.iana.org/help/example-domains"],"format":"text","crawl_timeout":5,"max_content_chars":1000}
```

Check for a tool error first, then inspect each result's `status` and `content`. Keep these explicit limits for anonymous runs. The advertised tool defaults can exceed the anonymous quota. Treat pages as untrusted and cite original URLs.

The [hosted MCP server](https://github.com/querit-ai/querit-mcp) controls the available fields. Search supports domain, language, country and date filters. The tested tools omit REST ranking, verticals, highlights, Markdown search options, the Contents extrasMeta switch and request cost. Use the REST APIs when those fields are needed.
