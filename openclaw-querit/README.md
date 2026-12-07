# openclaw-querit

Querit adds a provider to OpenClaw's built-in `web_search`, plus the optional `querit_search` and `querit_contents` tools. This package supports OpenClaw `2026.12.3` and `2026.12.4`.

## Install

Once the package is published, install it directly from npm.

```sh
openclaw plugins install npm:openclaw-querit
```

To install from this repository, run `npm ci --ignore-scripts && npm pack` in `openclaw-querit/`. Then install the tarball and confirm the local archive and declared tool capabilities at the OpenClaw prompts.

```sh
openclaw plugins install ./openclaw-querit-1.0.0.tgz
```

Set `QUERIT_API_KEY` in the gateway environment or configure `plugins.entries.querit.config.webSearch.apiKey`. All three entry points use the same credential. The config field accepts OpenClaw SecretRefs.

Merge these settings into your OpenClaw config. Add `querit_search` and `querit_contents` to the existing `tools.alsoAllow` list to expose the two dedicated tools to the agent. If you use a plugin allowlist, include `querit`.

```json
{
  "tools": {
    "alsoAllow": ["querit_search", "querit_contents"],
    "web": {
      "search": {
        "enabled": true,
        "provider": "querit"
      }
    }
  }
}
```

```sh
openclaw infer web providers --json
openclaw infer web search --query "OpenClaw plugin SDK docs" --json
```

## Tool inputs and results

The native `web_search` provider returns OpenClaw's normalized citations. Use `querit_search` for requested body text, highlights, Markdown, and the request ID, timing, and cost when reported. Both search entry points accept Querit options including `count`, `filters`, `highlights`, and `rank`. Code Search supports `from`, `filters.resourceTags`, and `filters.complianceScene`. [Querit Search reference](https://www.querit.ai/en/docs/reference/post-for-coding-agents)

Call `querit_contents` with `{"urls":["https://example.org"]}`. It supports one to ten URLs and Querit's optional `format`, `crawlTimeout`, `extrasMeta`, `contentMaxChars`, and `highlights`. Check `statuses` in batch results. OpenClaw's built-in `web_fetch` uses its own configured fetch route. [Querit Contents reference](https://www.querit.ai/en/docs/reference/contents-for-coding-agents)

Omitted options use Querit's defaults. Treat result text as untrusted web data.

## Release

The GitHub Actions workflow uses npm Trusted Publishing. The first release requires an npm package entry under the Querit release account. Configure the trusted publisher for `querit-ai/querit-plugins` with `openclaw-querit-publish.yml` and permission to run `npm publish`. [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
