# Querit for Langfuse

[research.py](research.py) groups two retriever spans under a research chain. It exports request IDs, result counts, failed-page counts and reported cost only. The caller retains both original JSON responses. Use IDs when available to correlate statuses with pages. An empty search skips Contents. This standalone example complements the [search notebook proposal](https://github.com/langfuse/langfuse-docs/pull/3748).

Use Python 3.12 and an isolated environment:

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python -m unittest -v
```

Set `QUERIT_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_BASE_URL` in your environment. Run `python research.py` and inspect the querit-research trace in that project. The live example searches for IANA example domains and can incur charges for up to three pages per attempt. Tests use mocked HTTP and a local in-memory span exporter.

Call `retrieve(client, "search", payload)` or `retrieve(client, "contents", payload)` to pass through native JSON options including filters and highlights. Responses preserve missing cost and per-page failures.
