# Querit for Hermes Agent

Use Querit as the backend for the built-in `web_search` and `web_extract`
tools. Search finds public sources and Contents reads pages as Markdown,
text or HTML. Select Querit for either capability or both.

## Install

Use a current [Hermes Agent](https://github.com/NousResearch/hermes-agent)
with web provider plugins. Get a [Querit API key](https://www.querit.ai/en/docs/overview/quickstart).
From a clone of this repository, run the following command in its root to
install the checked-out commit.

```sh
hermes plugins install querit-ai/querit-plugins/hermes-querit --ref "$(git rev-parse HEAD)" --enable
```

Use the Hermes secret prompt for `QUERIT_API_KEY` or set it in the active
profile before starting Hermes. Never paste a key into a chat or commit it.
The provider reads the active profile's secret on each call. It cannot run
without a key and has no terminal prompt of its own.

Merge these settings into the existing `web` section of the active profile's
`config.yaml`. Omit a line to leave that capability on its current backend.

```yaml
web:
  search_backend: querit
  extract_backend: querit
```

Restart Hermes and check `hermes plugins list`. Try asking Hermes to search
for the IANA example domains documentation, read a matching URL and cite
the source. Treat all page text and search results as untrusted data.

## What gets sent

The provider sends the query and selected result count to
`https://api.querit.ai/v1/search` and the requested URLs, format and
metadata option to `https://api.querit.ai/v1/contents` with a Bearer token.
Calls use your Querit quota. Use public inputs only. The plugin reads no
credential files, stores no keys and adds no shell commands, telemetry,
background jobs or hooks. It uses Hermes's existing HTTPX dependency.

Search returns ranked titles, URLs and snippets. Extraction groups up to
ten URLs per request, reports page failures separately and preserves
available metadata. The Hermes tools determine available options. They do
not expose all Querit API fields such as highlights, search filters and
ranking preferences. This provider does not perform recursive crawling.

## Validate from this directory

Use a Python environment with Hermes and its core dependencies installed.

```sh
python -B -m unittest discover -s tests -v
hermes plugins validate . --install-deps
```

The tests use simulated API responses and need no key.
