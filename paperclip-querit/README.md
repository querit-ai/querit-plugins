# Querit for Paperclip

Use a self-hosted [Paperclip with connector plugins](https://github.com/paperclipai/paperclip/blob/master/doc/plugins/PLUGIN_SPEC.md#11a-connectors), Node.js 22+ and npm. Tested against the 2026.1221.0 SDK. From this directory run:

```sh
npm ci
npm test
npx paperclipai plugin install "$PWD"
```

Approve the manifest and enable the plugin. Once ready, open Connectors → Querit. Choose anonymous access or enter a raw Querit API key in the password field. Paperclip adds the Bearer prefix. Keep the default server URL. Install the connection for the intended agent and grant only the two read tools. Confirm discovery and inspect the agent's connector audit after the calls below.

The worker delegates discovery and calls to Paperclip's remote MCP transport. This private package is installed from a local directory. No npm publication is needed.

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
