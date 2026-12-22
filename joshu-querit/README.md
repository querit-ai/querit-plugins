# Querit for Joshu

On a self-hosted [Joshu](https://github.com/db-aeon/joshu-oss/blob/main/src/hermesMcpAllowlist.ts) instance, merge [config.yaml](config.yaml) into the running agent's Hermes home (`$HERMES_HOME/config.yaml`, typically `~/.hermes/config.yaml`). Keep existing managed servers. Joshu retains extra HTTP servers during synchronization. If toolsets are explicitly restricted, append `mcp-querit` to that list, preserving its existing representation.

For authenticated calls set `QUERIT_API_KEY` in the Hermes service environment and add this under `mcp_servers.querit` at the same indentation as `url`:

```yaml
headers:
  Authorization: "Bearer ${QUERIT_API_KEY}"
```

Restart the agent gateway. Run `hermes mcp list` in that same environment, then start a fresh session and select the two Querit tools by their discovered names. [Hermes MCP](https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp) may prefix the names. This entry leaves the existing Joshu search provider intact.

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
