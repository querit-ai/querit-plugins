"""Querit backend for the Hermes web_search and web_extract tools."""

from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from time import sleep

import httpx
from agent.secret_scope import get_secret
from agent.web_search_provider import WebSearchProvider

_KEY = "QUERIT_API_KEY"


def _delay(header, attempt):
    if header:
        if header.isascii() and header.isdecimal():
            return float(header)
        try:
            when = parsedate_to_datetime(header)
            return max(0, (when - datetime.now(UTC)).total_seconds())
        except (ValueError, TypeError, OverflowError):
            pass
    return 0.5 * 2**attempt


def _post(endpoint, payload):
    key = (get_secret(_KEY) or "").strip()
    if not key:
        raise RuntimeError("Set QUERIT_API_KEY in Hermes (search_id=unavailable)")
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}
    for attempt in range(3):
        try:
            response = httpx.post(
                f"https://api.querit.ai/v1/{endpoint}",
                json=payload,
                headers=headers,
                timeout=30,
            )
        except httpx.HTTPError:
            raise RuntimeError(
                "Querit connection failed (search_id=unavailable)"
            ) from None
        try:
            data = response.json()
        except ValueError:
            data = None
        if not isinstance(data, dict):
            data = {}
        code = str(data.get("error_code", response.status_code))
        if response.is_success and "error_code" in data and code == "200":
            return data
        if code in {"429", "500", "503"} and attempt < 2:
            delay = _delay(response.headers.get("Retry-After"), attempt)
            if delay <= 30:
                sleep(delay)
                continue
        detail = data.get("error_msg") or "Invalid or unsuccessful response"
        message = f"Querit {code}: {detail} (search_id={data.get('search_id', 'unavailable')})"
        raise RuntimeError(message.replace(key, "[redacted]"))


def _failure(url, message):
    return {"url": url, "title": "", "content": "", "raw_content": "", "error": message}


def _pages(batch, response):
    """Join status by ID. Never attribute returned text by array position."""
    failed = {
        status["id"]
        for status in response.get("statuses") or []
        if status.get("id") and status.get("status") == "failed"
    }
    seen = set()
    for page in response.get("results") or []:
        url = page.get("url")
        if not url or page.get("id") in failed or not page.get("content"):
            continue
        seen.add(url)
        meta = page.get("extrasMeta") or {}
        yield {
            "url": url,
            "title": meta.get("title") or "",
            "content": page["content"],
            "raw_content": page["content"],
            "metadata": {**meta, "sourceURL": url},
        }
    for url in batch:
        if url not in seen:
            yield _failure(
                url,
                f"No matching page returned (search_id={response.get('search_id', 'unavailable')})",
            )


class QueritProvider(WebSearchProvider):
    name = "querit"
    display_name = "Querit"

    def is_available(self):
        return bool((get_secret(_KEY) or "").strip())

    def supports_extract(self):
        return True

    def get_setup_schema(self):
        return {
            "name": self.display_name,
            "badge": "",
            "tag": "Search and Contents",
            "env_vars": [
                {
                    "key": _KEY,
                    "prompt": "Querit API key",
                    "url": "https://www.querit.ai/en/docs/overview/quickstart",
                }
            ],
        }

    def search(self, query, limit=None):
        payload = {"query": query}
        if limit is not None:
            payload["count"] = max(1, min(100, limit))
        try:
            response = _post("search", payload)
        except RuntimeError as exc:
            return {"success": False, "error": str(exc)}
        hits = (response.get("results") or {}).get("result") or []
        web = [
            {
                "title": hit.get("title") or "",
                "url": hit["url"],
                "description": hit.get("snippet") or "",
                "position": pos,
            }
            for pos, hit in enumerate((h for h in hits if h.get("url")), 1)
        ]
        return {"success": True, "data": {"web": web}}

    def extract(self, urls, **kwargs):
        pages = []
        for start in range(0, len(urls), 10):
            batch = urls[start : start + 10]
            payload = {"urls": batch, "extrasMeta": True}
            if kwargs.get("format") in ("text", "markdown", "html"):
                payload["format"] = kwargs["format"]
            try:
                pages.extend(_pages(batch, _post("contents", payload)))
            except RuntimeError as exc:
                pages.extend(_failure(url, str(exc)) for url in batch)
        return pages


def register(ctx):
    ctx.register_web_search_provider(QueritProvider())
