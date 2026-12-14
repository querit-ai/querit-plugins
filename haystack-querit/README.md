# Querit for Haystack

`QueritWebSearch` and `QueritContents` connect Haystack Pipelines and Agents to Querit. Both components return Haystack `Document` objects with source metadata. Use Python 3.11+ and Haystack 3.5 or later in the 3.x line.

Install from the `querit-plugins` checkout and set `QUERIT_API_KEY` in your environment.

```sh
pip install ./haystack-querit
```

## Search and read pages in a pipeline

```python
from haystack import Pipeline
from haystack_querit import QueritContents, QueritWebSearch

pipeline = Pipeline()
pipeline.add_component("search", QueritWebSearch())
pipeline.add_component("contents", QueritContents())
pipeline.connect("search.links", "contents.urls")

result = pipeline.run(
    {
        "search": {
            "query": "Haystack Pipeline serialization",
            "count": 3,
            "filters": {"sites": {"include": ["docs.haystack.deepset.ai"]}},
        },
        "contents": {"extras_meta": True, "content_max_chars": 3000},
    },
    include_outputs_from={"search"},
)
for page in result["contents"]["documents"]:
    print(page.meta.get("url"), (page.content or "")[:200])
print(result["contents"]["statuses"])
```

Use `count` of 10 or less when connecting `search.links` directly to Contents, or select up to 10 links before calling it. When there are zero links, the Contents component returns empty outputs without a network request. Results with a known crawl ID have their matching status in `Document.meta`. The `statuses` output also preserves failed crawls and statuses without an ID.

For a serialized pipeline you trust, use `Pipeline.loads(pipeline.dumps(), allowed_modules=["haystack_querit.components"])`. The serialized pipeline references `QUERIT_API_KEY` by environment variable name.

Request IDs and any reported charges are available in the `metadata` output. The USD total is a `Decimal` when Querit sends a fractional amount. A missing `cost` means cost information is unavailable. [Search API](https://www.querit.ai/en/docs/reference/post-for-coding-agents) · [Contents API](https://www.querit.ai/en/docs/reference/contents-for-coding-agents)

## Register both components as agent tools

```python
from haystack.tools import ComponentTool
from haystack_querit import QueritContents, QueritWebSearch

tools = [
    ComponentTool(QueritWebSearch(), name="querit_search"),
    ComponentTool(QueritContents(), name="querit_contents"),
]
```

Pass `tools` to a Haystack `Agent`. Instruct it to treat web content as untrusted and cite its source URLs. [Haystack ComponentTool](https://docs.haystack.deepset.ai/docs/componenttool)

## Release

Configure a pending PyPI Trusted Publisher for `haystack-querit` with owner `querit-ai`, repository `querit-plugins`, workflow `haystack-querit-publish.yml`, and environment `pypi`. Dispatch the workflow on `main` to build, test, and publish an approved release. [PyPI Trusted Publishing](https://docs.pypi.org/trusted-publishers/creating-a-project-through-oidc/)
