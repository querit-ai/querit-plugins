# Querit for AnythingLLM

Use [Querit](https://www.querit.ai) **Search** (`POST /v1/search`) and **Contents** (`POST /v1/contents`) in [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm) via either:

1. **Hosted Querit MCP (Streamable HTTP)** — works out of the box in AnythingLLM's built-in MCP client (anonymous or BYOK).
2. **Custom Agent Skills (`querit-search` & `querit-contents`)** — direct REST skills exposing full Querit Search and Contents parameters (`filters`, `rank`, `highlights`, `contentMaxChars`, `crawlTimeout`, `extrasMeta`, and partial-success `statuses`).

## Option 1: Hosted MCP (recommended quick start)

AnythingLLM's MCP hypervisor natively supports `"type": "streamable"` over HTTP. Merge [anythingllm_mcp_servers.json](./anythingllm_mcp_servers.json) into your AnythingLLM `storage/plugins/anythingllm_mcp_servers.json`:

```json
{
  "mcpServers": {
    "querit": {
      "type": "streamable",
      "url": "https://mcp.querit.ai/mcp"
    }
  }
}
```

- **Anonymous access**: works without an API key within hosted MCP limits (`querit_search` and `querit_contents`).
- **BYOK (your own Querit quota)**: add a `"headers"` block with `"Authorization": "Bearer <YOUR_QUERIT_API_KEY>"` (keep secrets out of version control).

Reload MCP servers in AnythingLLM (**Agent Skills → MCP Servers**) and verify that `querit_search` and `querit_contents` appear.

## Option 2: Custom Agent Skills (full REST API coverage)

Copy both skill directories into your AnythingLLM `storage/plugins/agent-skills/` folder:

```bash
cp -R ./skills/querit-search /path/to/anythingllm/storage/plugins/agent-skills/querit-search
cp -R ./skills/querit-contents /path/to/anythingllm/storage/plugins/agent-skills/querit-contents
```

1. Open AnythingLLM **Settings → Agent Skills** and enable **Querit Web Search** and **Querit Web Contents**.
2. Provide your key either in the skill's `QUERIT_API_KEY` setup field or via the `QUERIT_API_KEY` server environment variable (recommended). Get a key at [Querit Quickstart](https://www.querit.ai/en/docs/overview/quickstart).
3. In workspace chat, use `@agent` to search with `querit-search` and extract full page Markdown with `querit-contents`.

## Local verification

From this directory (`anythingllm-querit/`), run the built-in Node.js test suite (Node 20+, zero dependencies):

```bash
npm test
```

The tests validate both `plugin.json` manifests against AnythingLLM's `ImportedPlugin` contract, verify `anythingllm_mcp_servers.json`, and check request payloads, response mapping, error handling, and partial-success `statuses` for both skills.
