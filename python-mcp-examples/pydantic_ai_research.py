# /// script
# requires-python = ">=3.11"
# dependencies = ["pydantic-ai-slim[mcp,openai]>=2.80,<3"]
# ///

import argparse
import asyncio

from pydantic_ai import Agent
from pydantic_ai.capabilities import MCP
from querit_mcp_config import MCP_URL, RESEARCH_INSTRUCTIONS, TOOL_NAMES, querit_headers


def querit_capability() -> MCP:
    return MCP(
        MCP_URL,
        id="querit",
        native=False,
        headers=querit_headers(),
        allowed_tools=list(TOOL_NAMES),
        include_instructions=False,
    )


async def main(question: str, model: str) -> None:
    instructions = RESEARCH_INSTRUCTIONS
    if not querit_headers():
        instructions += (
            " For anonymous access, read at most one URL and explicitly set "
            "max_content_chars=1000 and crawl_timeout=5 when calling querit_contents."
        )
    agent = Agent(model, instructions=instructions, capabilities=[querit_capability()])
    result = await agent.run(question)
    print(result.output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Research a question with Querit and Pydantic AI."
    )
    parser.add_argument("question")
    parser.add_argument("--model", default="openai:gpt-5-mini")
    args = parser.parse_args()
    asyncio.run(main(args.question, args.model))
