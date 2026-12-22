# Querit for Bifrost (Maxim AI)

Merge the client in [config.json](config.json) into the existing `mcp.client_configs` array in [Bifrost](https://github.com/maximhq/bifrost/blob/dev/docs/mcp/connecting-to-servers.mdx). Keep other clients and provider settings. Bifrost resolves the entire [header value](https://github.com/maximhq/bifrost/blob/dev/docs/mcp/auth/headers.mdx) at runtime. Supply it to the gateway process from your secret store:

```sh
export QUERIT_AUTHORIZATION="Bearer ${QUERIT_API_KEY:?Set QUERIT_API_KEY}"
```

For anonymous access set `auth_type` to `none` and remove `headers` before creating the client. Restart with the merged configuration. Check the connection in MCP clients, grant the calling virtual key access to querit and select its discovered tools. Preserve any namespace prefix shown by the gateway. The allowlist uses the original upstream names. Static authorization bills all callers to one Querit account.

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
