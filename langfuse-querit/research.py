"""Trace aggregate retrieval metrics without exporting queries or page text."""
import os
import time

import requests
from langfuse import get_client


def retrieve(client, operation, payload):
    if operation not in ("search", "contents"):
        raise ValueError("Expected search or contents")
    headers = {"Authorization": "Bearer " + os.environ["QUERIT_API_KEY"],
               "Accept": "application/json"}
    with client.start_as_current_observation(
        name=f"querit-{operation}", as_type="retriever"
    ) as span:
        for attempt in range(3):
            response = requests.post(
                f"https://api.querit.ai/v1/{operation}", json=payload,
                headers=headers, timeout=75, allow_redirects=False,
            )
            try:
                data = response.json()
            except ValueError:
                data = {}
            if not isinstance(data, dict):
                data = {}
            code = data.get("error_code", response.status_code)
            sid = str(data.get("search_id", "unknown"))
            if response.status_code == 200 and data.get("error_code") == 200:
                break
            if attempt == 2 or code not in (429, 500, 503):
                raise RuntimeError(f"Querit {operation} HTTP {response.status_code}, "
                                   f"code {data.get('error_code')}, search_id={sid}")
            delay = response.headers.get("Retry-After")
            if delay and (not delay.isdecimal() or int(delay) > 60):
                raise RuntimeError(f"Retry later, search_id={sid}")
            time.sleep(int(delay) if delay else 2**attempt)

        rows = data["results"]["result"] if operation == "search" else data["results"]
        metrics = {"search_id": sid, "returned": len(rows)}
        if "cost" in data:
            metrics["cost_usd"] = data["cost"]["total"]
        if operation == "contents":
            metrics["failed"] = sum(s["status"] == "failed" for s in data["statuses"])
        span.update(metadata=metrics)
        return data


def research(client, query):
    with client.start_as_current_observation(name="querit-research", as_type="chain"):
        search = retrieve(client, "search", {"query": query, "count": 3})
        urls = [row["url"] for row in search["results"]["result"]
                if (row.get("url") or "").startswith(("https://", "http://"))]
        pages = retrieve(client, "contents", {
            "urls": urls, "format": "text", "contentMaxChars": 2000, "extrasMeta": True,
        }) if urls else None
        return search, pages


if __name__ == "__main__":
    for key in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL", "QUERIT_API_KEY"):
        if not os.getenv(key):
            raise SystemExit(f"Set {key}")
    client = get_client()
    try:
        _, pages = research(client, "IANA example domains")
        if pages:
            for row in pages["results"]:
                print(row["url"], len(row["content"]))
            print("Crawl outcomes:", pages["statuses"])
        else:
            print("No usable URLs")
    finally:
        client.flush()
