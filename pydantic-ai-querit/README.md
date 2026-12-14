# Querit for Pydantic AI

This standalone example connects a Pydantic AI agent to the [Querit MCP server](https://github.com/querit-ai/querit-mcp#available-tools). The agent uses `querit_search` to find sources and `querit_contents` to read selected pages, then cites the original URLs in its answer.

## Run the example

Install [uv](https://docs.astral.sh/uv/) and use Python 3.11 or later. Set `OPENAI_API_KEY` in your environment for the default model. From this directory, run the script with your question. The script declares its own dependencies.

```sh
uv run pydantic_ai_research.py "How does Python's asyncio.TaskGroup handle exceptions?"
```

Use `--model` to select another supported OpenAI model.

## Querit access

The [Pydantic AI MCP capability](https://pydantic.dev/docs/ai/capabilities/mcp/) connects from your application to `https://mcp.querit.ai/mcp` and exposes only the two Querit tools.

- With anonymous access, the example asks the agent to read at most one page with a 1,000-character limit and a 5-second crawl timeout.
- Set `QUERIT_API_KEY` to use your Querit account. The script sends the key to the MCP server in a [Bearer header](https://github.com/querit-ai/querit-mcp#authentication).
