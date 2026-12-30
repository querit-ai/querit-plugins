# querit-plugins

Official [Querit](https://www.querit.ai) integrations and examples for AI agents, developer frameworks and automation platforms. Use **Search** to find relevant sources and **Contents** to read the pages behind them. Cite the original URLs and treat retrieved text as untrusted web data.

## Search and Contents entry points

Choose a platform to open its setup guide. For source installs, clone the repository with `git clone https://github.com/querit-ai/querit-plugins.git` and run `cd querit-plugins` first.

| Platform | Access | Search | Contents |
| --- | --- | --- | --- |
| [Pi](./pi-querit/README.md) | [npm](https://www.npmjs.com/package/pi-querit) · `pi install npm:pi-querit` | `web_search` | `fetch_content` |
| [DeepSeek Harness](./dsh-querit/README.md) | [npm](https://www.npmjs.com/package/dsh-querit) · `dsh plugin --profile web add dsh-querit` | `web_search`, `querit_search` | `web_fetch`, `querit_fetch` (batch) |
| [OpenCode](./opencode-querit/README.md) | [npm](https://www.npmjs.com/package/opencode-querit) · add `"plugins": ["opencode-querit"]` to `opencode.json` | `websearch`, `querit_search` | `web_fetch` |
| [Claude Code](./claude-code-querit/README.md) | Claude Code marketplace · `querit-ai@querit` | `web_search` | `fetch_content` |
| [n8n](./n8n-nodes-querit/README.md) | [npm](https://www.npmjs.com/package/n8n-nodes-querit) · community node `n8n-nodes-querit` | Search Web | Fetch Content |
| [Haystack](./haystack-querit/README.md) | [PyPI](https://pypi.org/project/haystack-querit/) · `pip install haystack-querit` | `QueritWebSearch` | `QueritContents` |
| [Google Antigravity](./antigravity-querit/README.md) | Install from source with the Antigravity CLI | `querit_search` (MCP) | `querit_contents` (MCP) |
| [Hermes Agent](./hermes-querit/README.md) | Install from GitHub with the Hermes CLI | `web_search` | `web_extract` |
| [OpenClaw](./openclaw-querit/README.md) | Build and install a local tarball | `web_search`, `querit_search` | `querit_contents` |
| [Vercel AI SDK](./ai-sdk-querit/README.md) | Build and install a local tarball | `queritSearch()` | `queritContents()` |
| [Zapier](./zapier-querit/README.md) | Source available, no public listing | Find Web Search Results, Search the Web With Metadata | Fetch Web Content |
| [Pydantic AI](./pydantic-ai-querit/README.md) | Runnable Python example | `querit_search` (MCP) | `querit_contents` (MCP) |
| [AnythingLLM](./anythingllm-querit/README.md) | Hosted Streamable HTTP MCP or Custom Agent Skills | `querit_search` (MCP) / `querit-search` (Skill) | `querit_contents` (MCP) / `querit-contents` (Skill) |
| [AstrBot](./astrbot-querit/README.md) | [AstrBot marketplace](https://cloud.astrbot.app/plugin/querit-ai/astrbot_plugin_querit) | `querit_search` (MCP) | `querit_contents` (MCP) |
| [Eigent](./eigent-querit/README.md) | Built-in Web Search Connector + optional MCP config | `search_querit` (Connector / MCP) | Browser tools / optional `querit_contents` (MCP) |
| [Portkey Gateway](./portkey-querit/README.md) | MCP Registry and OAuth client | `querit_search` | `querit_contents` |
| [Sim](./sim-querit/README.md) | Workspace MCP and Agent workflow | `querit_search` | `querit_contents` |
| [Paperclip](./paperclip-querit/README.md) | Local connector plugin | `querit_search` | `querit_contents` |
| [Bifrost (Maxim AI)](./bifrost-querit/README.md) | HTTP MCP client | `querit_search` | `querit_contents` |
| [Joshu](./joshu-querit/README.md) | Self-hosted Hermes HTTP MCP | `querit_search` | `querit_contents` |
| [Langfuse](./langfuse-querit/README.md) | Python SDK tracing | `querit-search` | `querit-contents` |
| [APIs.guru OpenAPI Directory](./apis-guru-querit/README.md) | OpenAPI 3.0.3 definition | `queritSearch` | `queritContents` |
| [Browserbase](./browserbase-querit-demo/README.md) | Reference demo | Browser workflow, `--search-json` | `--contents-json` |

For magpie, see the [third-party search plugin](#magpie--magpie-websearch). See [CHANGES.md](./CHANGES.md) for recent updates.

## Get an API key

[Get a Querit API key](https://www.querit.ai/en/docs/overview/quickstart) for authenticated requests. Querit offers **1,000 free searches per month**. The Contents API is billed separately per page. See [pricing](https://www.querit.ai/en/pricing) for details.

Google Antigravity and the Pydantic AI example can use the [hosted Querit MCP server](https://github.com/querit-ai/querit-mcp) anonymously within its usage limits. The Pydantic AI example still needs a model provider key.

## pi-querit — Pi

Use `web_search` and `fetch_content` in Pi with Node.js 22.19 or later. The extension has been tested against Pi 1.6.1.

**Install**

```bash
pi install npm:pi-querit
```

Run the setup wizard inside Pi.

```text
/querit-setup
```

The wizard validates the key, then lets you configure persistent search defaults (result count, time range, countries, languages, domain whitelist/blacklist). Everything except the API key can be skipped.

The wizard saves settings in `~/.pi/agent/querit-search.json` and respects `PI_CODING_AGENT_DIR`. On POSIX systems the file mode is `0600`. For CI or temporary sessions, set `QUERIT_API_KEY`. It takes precedence over the saved key.

See the [pi-querit README](./pi-querit/README.md) for the full tool reference.

## dsh-querit — DeepSeek Harness

DeepSeek Harness routes its built-in `web_search` and `web_fetch` tools through Querit. Use `querit_search` for per-call options and `querit_fetch` to read up to ten URLs at once.

**Install**

```bash
dsh plugin --profile web add dsh-querit
```

Installing the profile bundle enables the `web-search-querit` provider and disables the DeepSeek search provider. Restart the profile after installing. Use dsh 0.2.2-rc.5 or a later 0.2.x release on Node.js 24.9 or newer. On dsh 0.1.x, install `dsh-querit@1.1.2`.

Under **Settings → Plugins → Installed → dsh-querit → web-search-querit → Configure**, enter your key and choose search defaults. Changes apply on the next call.

A provider-level `apiKey` takes precedence over the credentials store entry named by `apiKeyEnv` (default `QUERIT_API_KEY`). The launching environment is used only when no credentials service is running.

See the [dsh-querit README](./dsh-querit/README.md) for the full config table.

## opencode-querit — OpenCode

Use Querit for the built-in `websearch` tool, `querit_search` for per-call search options and `web_fetch` for page content. The plugin requires OpenCode 2.0.28 or later on the 2.x line. On OpenCode v1 pin `opencode-querit@1.0.2`. For earlier v2 hosts pin `opencode-querit@2.0.0`.

**Install**

Add the plugin to `opencode.json`.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-querit"]
}
```

Then restart OpenCode. On the first `websearch` call pick Querit in OpenCode's provider form, or pin it once with `"websearch": { "provider": "querit" }`.

Set `QUERIT_API_KEY` in the environment. The environment variable (configurable via `apiKeyEnv`) takes precedence over `apiKey` in the plugin options. Keep secrets out of configuration files. To set search defaults, use the options form below.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    { "package": "opencode-querit", "options": { "count": 8, "timeRange": "m3", "languages": ["english"] } }
  ]
}
```

Search defaults and fetch behavior are configured the same way (`count`, `timeRange`, `countries`, `languages`, `includeDomains`, `excludeDomains`, `vertical`, `resourceTags`, `rank`, `highlights`, `includeContent`, `contentMaxChars`, `needMarkdown`, `chunksPerDoc`, `fetchFormat`, `fetchCrawlTimeout`, `fetchMaxChars`, `maxOutputChars`). An option left unset is left out of the request, so Querit's own defaults apply (`count` included).

See the [opencode-querit README](./opencode-querit/README.md) for the full config table and local-testing instructions.

## claude-code-querit — Claude Code

A Claude Code plugin that bundles a stdio MCP server exposing `web_search` and `fetch_content`, plus a `/querit-ai:research` skill for source-grounded answers with citations.

**Install**

```text
/plugin marketplace add querit-ai/querit-plugins
/plugin install querit-ai@querit
```

Set `QUERIT_API_KEY` in the environment that launches Claude Code. The MCP server can start without the variable, but tool calls require it. Keep the key out of `.mcp.json`, chat and logs.

See the [claude-code-querit README](./claude-code-querit/README.md) for the full tool reference and the safety limits.

## n8n-nodes-querit — n8n

Install [`n8n-nodes-querit` from npm](https://www.npmjs.com/package/n8n-nodes-querit) using the [community node installation guide](https://docs.n8n.io/integrations/community-nodes/installation/). Create a **Querit API** credential, enter your key and select **Test**. Add the **Querit** node to a workflow or use it as an AI agent tool.

See the [n8n guide](./n8n-nodes-querit/README.md) for operation settings and an example workflow.

## haystack-querit — Haystack

Install the [PyPI package](https://pypi.org/project/haystack-querit/) with Python 3.11 or later.

```sh
pip install haystack-querit
```

Set `QUERIT_API_KEY` in the environment. Add `QueritWebSearch` and `QueritContents` to a pipeline or register them as agent tools. Both return Haystack documents with source metadata. See the [Haystack examples](./haystack-querit/README.md).

## antigravity-querit — Google Antigravity

From the repository root, run the following commands with the [Antigravity CLI](https://antigravity.google/docs/build-plugins/).

```sh
agy plugin validate --strict ./antigravity-querit
agy plugin install ./antigravity-querit
```

Start a new session and use `/querit-research` to find sources, read pages and cite them. The plugin uses anonymous MCP access by default. See the [Antigravity guide](./antigravity-querit/README.md) for limits and how to connect with your own key.

## hermes-querit — Hermes Agent

From the repository root, install the checked-out revision with the Hermes CLI.

```sh
hermes plugins install querit-ai/querit-plugins/hermes-querit --ref "$(git rev-parse HEAD)" --enable
```

Set `QUERIT_API_KEY` in the active profile. Under `web` in `config.yaml`, set `search_backend`, `extract_backend` or both to `querit`. Restart Hermes. See the [Hermes configuration example](./hermes-querit/README.md).

## openclaw-querit — OpenClaw

Start at the repository root with Node.js 24.16+ on the 24.x line or Node.js 26.1+. Install the archive that `npm pack` creates.

```sh
cd openclaw-querit
npm ci --ignore-scripts
npm pack
openclaw plugins install ./openclaw-querit-1.0.0.tgz
```

Set `QUERIT_API_KEY` in the gateway environment and select `querit` as the web search provider. Add `querit_search` and `querit_contents` to `tools.alsoAllow` for the dedicated tools. OpenClaw's built-in `web_fetch` keeps its own fetch route. See the [OpenClaw configuration](./openclaw-querit/README.md).

## ai-sdk-querit — Vercel AI SDK

Run `npm ci && npm pack` in `ai-sdk-querit/` with Node.js 22 or later. In your application, install the generated archive alongside the AI SDK, replacing the path with the location of your tarball.

```sh
npm install 'ai@^7.1.1' /path/to/ai-sdk-querit-1.0.0.tgz
```

Set `QUERIT_API_KEY` on the server. Register `queritSearch()` and `queritContents()` with a model that supports tool calls. The [AI SDK example](./ai-sdk-querit/README.md) also uses `AI_GATEWAY_API_KEY` for the model.

## pydantic-ai-querit — Pydantic AI

With Python 3.11 or later and [uv](https://docs.astral.sh/uv/), set `OPENAI_API_KEY` for the default model and run this command from the repository root.

```sh
uv run pydantic-ai-querit/pydantic_ai_research.py "How does Python's asyncio.TaskGroup handle exceptions?"
```

The [standalone example](./pydantic-ai-querit/README.md) uses the hosted MCP server. Set `QUERIT_API_KEY` to use your Querit account instead of the anonymous quota.

## zapier-querit — Zapier

The Zapier integration provides **Find Web Search Results**, **Search the Web With Metadata**, and **Fetch Web Content**. The metadata action keeps the request ID and cost when there are no results. Authentication uses a masked API key and tests it with a one-result search.

Zapier directory publication requires registration, a private test push and public review. See the [Zapier submission checklist](./zapier-querit/README.md).

## browserbase-querit-demo — Browserbase

The reference demo can search with Querit and open the top result in a Browserbase cloud browser to save a screenshot. This workflow needs both `QUERIT_API_KEY` and `BROWSERBASE_API_KEY`. The `--search-json` and `--contents-json` modes take documented API request bodies and need only `QUERIT_API_KEY`. [Browserbase demo README](./browserbase-querit-demo/README.md)

## anythingllm-querit — AnythingLLM

Connect AnythingLLM to Querit via its built-in Streamable HTTP MCP client (`anythingllm_mcp_servers.json`) or install the `querit-search` and `querit-contents` Custom Agent Skills into `storage/plugins/agent-skills/`. See the [anythingllm-querit README](./anythingllm-querit/README.md) for setup and local verification.

## eigent-querit — Eigent

Configure Querit in Eigent's built-in **Settings → Connectors → Web Search** (`QUERIT_ENABLED`, optional `QUERIT_API_KEY` BYOK, and Google Search fallback), run a grounded research workflow, or optionally connect `https://mcp.querit.ai/mcp` for direct `querit_contents` access. See the [eigent-querit README](./eigent-querit/README.md) for setup and verification.

## magpie — magpie-websearch

[magpie](https://github.com/yetone/magpie) supports Querit through the third-party [`@guotree/magpie-websearch`](https://github.com/guotree/magpie-websearch) plugin. It connects Querit to the built-in `web_search` tool. magpie manages the API keys, provider order and request log. Report plugin issues to its maintainer.

**Install**

Set `QUERIT_API_KEY` in the environment before running these commands.

```bash
magpie plugin add @guotree/magpie-websearch
magpie search add magpie-websearch:querit "$QUERIT_API_KEY"
```

Alternatively, after installing the plugin, open **Settings › Models › Web search** in the app to add Querit, enter your key and select the provider order.

The plugin registers all its search APIs by default. Use this option to enable only Querit.

```bash
magpie plugin options magpie-websearch '{"enable": ["querit"]}'
```

**What its Querit API does** (as of `@guotree/magpie-websearch` 0.7.3)

- Each search is one `POST https://api.querit.ai/v1/search` with the query and magpie's result count (1–20). Results become pages with their title, URL, snippet, and age.
- Results are cached for ten minutes, and a cached answer costs no API call. For time-sensitive queries, disable caching with `cacheTTL` set to zero.

  ```bash
  magpie plugin options magpie-websearch '{"enable": ["querit"], "querit": {"cacheTTL": 0}}'
  ```

- It sends nothing but the query and the count, so Querit's time range, vertical, highlights, and body text cannot be asked for through it; those need the Querit API itself.
- Querit is billed per search.

The plugin adds search APIs only, with no page-fetching channel of its own, so page fetching stays with magpie. See the [magpie-websearch README](https://github.com/guotree/magpie-websearch/blob/main/README.en.md) for every option.

## Repository layout

Each integration has its own setup guide. Node.js packages have separate dependency trees and lockfiles. Python integrations, host plugins and shared source files use the layouts below.

```text
querit-plugins/
├── .claude-plugin/            # Claude Code marketplace catalog
├── .github/workflows/         # CI and publishing workflows
├── ai-sdk-querit/             # Vercel AI SDK tools
├── antigravity-querit/        # Antigravity plugin, MCP config and research skill
├── anythingllm-querit/        # AnythingLLM MCP config and Custom Agent Skills
├── astrbot-querit/           # Standalone AstrBot plugin setup
├── browserbase-querit-demo/   # TypeScript browser demo
├── claude-code-querit/        # Claude Code plugin and local MCP server
├── dsh-querit/                # DeepSeek Harness provider
├── eigent-querit/             # Eigent Connectors guide and hosted MCP verifier
├── haystack-querit/           # Python components for Haystack
├── hermes-querit/             # Hermes web provider
├── n8n-nodes-querit/          # n8n community node
├── openclaw-querit/           # OpenClaw search provider and tools
├── opencode-querit/           # OpenCode provider and tools
├── pi-querit/                 # Pi extension
├── pydantic-ai-querit/        # Python example using hosted MCP
├── shared/                    # Request schemas used by multiple packages
└── zapier-querit/             # Zapier CLI integration
```

## Development

Run checks inside the relevant directory. For Node.js packages, run `npm ci` first. Use `npm ci --ignore-scripts` for n8n and OpenClaw.

| Directory | Checks |
| --- | --- |
| `ai-sdk-querit/` | `npm run check && npm test` |
| `antigravity-querit/` | `agy plugin validate --strict .` |
| `anythingllm-querit/` | `npm test` |
| `browserbase-querit-demo/` | `npm run check && npm test && npm run build` |
| `claude-code-querit/` | `npm run verify` |
| `dsh-querit/` | `npm run check && npm run build && npm test` |
| `eigent-querit/` | `npm test` (`npm run verify:live` calls hosted MCP) |
| `haystack-querit/` | `python -m pip install . pytest`, then `python -m pytest -q tests` |
| `hermes-querit/` | With Hermes installed, run `python -B -m unittest discover -s tests -v` and `hermes plugins validate . --install-deps` |
| `n8n-nodes-querit/` | `npm run format:check && npm run check && npm run lint && npm test && npm run build` |
| `openclaw-querit/` | `npm pack --dry-run` |
| `opencode-querit/` | `npm run check && npm run build && npm test` |
| `pi-querit/` | `npm run check && npm test` |
| `pydantic-ai-querit/` | `python -m py_compile pydantic_ai_research.py` checks syntax. The [live example](./pydantic-ai-querit/README.md) calls external services. |
| `zapier-querit/` | `npm run check && npm run build` |

Validate the Claude Code marketplace and plugin from the repository root.

```bash
claude plugin validate . --strict
claude plugin validate ./claude-code-querit/plugin --strict
```

### Publishing

- **npm** — `pi-querit`, `dsh-querit`, `opencode-querit`, `openclaw-querit` and `ai-sdk-querit` have [publish workflows](./.github/workflows/). After initial package and trusted publisher setup, run `npm version <version> --no-git-tag-version` in the package directory and commit both manifests. On relevant changes to `main`, the workflow skips versions already on npm and publishes new versions with provenance.
- **n8n** — The [n8n workflow](./.github/workflows/n8n-querit-publish.yml) publishes on tags matching `n8n-nodes-querit@<version>`. See the [release steps](./n8n-nodes-querit/README.md#publishing-with-provenance).
- **PyPI** — Dispatch the [Haystack workflow](./.github/workflows/haystack-querit-publish.yml) on `main` to build, test and publish through the `pypi` environment.
- **Other channels** — Claude Code uses the [marketplace catalog](./.claude-plugin/marketplace.json). Zapier uses its [developer submission process](./zapier-querit/README.md).

See [AGENTS.md](./AGENTS.md) for tag and release conventions.

## License

The Node.js packages include MIT license files. [Haystack declares Apache-2.0](./haystack-querit/pyproject.toml). Check each integration's license file or package metadata for its terms.
