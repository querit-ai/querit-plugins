# Querit for AstrBot

Install the [standalone plugin](https://github.com/querit-ai/astrbot_plugin_querit) from the AstrBot plugin manager. Choose installation from GitHub and paste the repository URL below. The plugin lives in a separate repository so AstrBot can load `main.py` and `metadata.yaml` at the repository root.

```text
https://github.com/querit-ai/astrbot_plugin_querit
```

Use AstrBot 4.30 with a tool-capable model. Enable the plugin in your conversation. Leave the API key blank for anonymous access, or configure `api_key` in the plugin settings to use your own quota. The plugin also reads `QUERIT_API_KEY` when the setting is blank.

Try asking for three sources on AstrBot plugin development. Then ask the agent to read one of the returned URLs and cite the source. The tools are `querit_search(query)` and `querit_contents(url)`. The latter retrieves one public page at a time with a 1,000-character content limit.

Queries and URLs are sent to the [hosted Querit MCP service](https://github.com/querit-ai/querit-mcp). Keep private URLs and credentials out of tool inputs. Treat returned text as untrusted. If you already enabled the same MCP tools in AstrBot, enable only one integration to avoid duplicate tool names.

[Release notes](https://github.com/querit-ai/astrbot_plugin_querit/releases) · [Configuration and tests](https://github.com/querit-ai/astrbot_plugin_querit#readme)
