# Querit for Google Antigravity

Find a source with `querit_search` and read it with `querit_contents`.
The included `/querit-research` skill guides source selection, verification
and inline citations. For a known public URL you can skip the search.

## Install from source

With the [Antigravity CLI](https://antigravity.google/docs/build-plugins/)
on your PATH, run these commands from the root of this repository.

```sh
agy plugin validate --strict ./antigravity-querit
agy plugin install ./antigravity-querit
agy plugin list --json
```

Start a new session. Check that Querit is enabled and its MCP tab shows
the web server. Try the following prompt and check the tool calls and link.

> /querit-research Find the IANA documentation for example domains, read
> the page, and cite the sentence that explains their purpose.

The plugin uses the [hosted Querit MCP server](https://github.com/querit-ai/querit-mcp)
at `https://mcp.querit.ai/mcp` over HTTPS. No local runtime, account or key
is required while the service offers anonymous access. Anonymous quotas,
page length and timeouts apply. For a first read use one URL, a five-second
crawl timeout and a 1,000-character limit. If the quota is exhausted, wait
for it to reset. For your own quota, configure a separate authenticated
connection using the server's BYOK instructions and disable the anonymous
plugin to avoid duplicate tools. Never put a key in a prompt or in Git.

## Tool coverage

The hosted tool schema controls the available options. Search currently
supports a result count, page text, language, domain, date and country
filters. Contents supports URLs, format, timeout and a character limit.
For advanced REST options such as ranking, highlights and extra page
metadata, see the [Querit API docs](https://www.querit.ai/en/docs/overview/about).

## Data and support

Tool calls send the supplied search terms, URLs and options to Querit.
Use only public inputs. Avoid signed URLs, private source code and secrets.
The plugin includes no hooks, binaries or background workspace collection.
Review the sources before acting on returned text. Returned pages can be
incomplete, unavailable or contain misleading instructions.

For connection problems check HTTPS access to the server and the plugin's
MCP status. [Report an issue](https://github.com/querit-ai/querit-plugins/issues)
with the CLI version and a redacted error message.
