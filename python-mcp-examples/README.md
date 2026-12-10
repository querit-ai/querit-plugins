# Querit MCP examples for Python agents

## Pydantic AI

This example discovers sources with `querit_search`, reads selected pages with `querit_contents`, and asks the agent to cite the original URLs. It requires Python 3.11+ and [uv](https://docs.astral.sh/uv/). Set `OPENAI_API_KEY` for the default model and run the script from this directory.

```sh
uv run pydantic_ai_research.py "How do Haystack pipelines serialize components?"
```

Use `--model` to select another supported OpenAI model. The Pydantic AI `MCP` capability connects directly from the application and exposes the two Querit tools. Set `QUERIT_API_KEY` to send a Bearer header to the MCP server. In anonymous mode, the example asks the agent to read one page with a 1,000-character limit and a 5-second crawl timeout. The MCP deployment defines tool parameters and account limits. [Pydantic AI MCP capability](https://pydantic.dev/docs/ai/capabilities/mcp/) · [Querit MCP tools](https://github.com/querit-ai/querit-mcp#available-tools) · [Querit MCP authentication](https://github.com/querit-ai/querit-mcp#authentication)
