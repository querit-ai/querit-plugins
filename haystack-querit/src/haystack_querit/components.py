from typing import Any, Literal

from haystack import Document, component, default_from_dict, default_to_dict
from haystack.utils import Secret, deserialize_secrets_inplace

from ._client import post


class _QueritComponent:
    def __init__(self, api_key: Secret | None = None) -> None:
        self.api_key = (
            api_key if api_key is not None else Secret.from_env_var("QUERIT_API_KEY")
        )

    def to_dict(self) -> dict[str, Any]:
        return default_to_dict(self, api_key=self.api_key.to_dict())

    @classmethod
    def from_dict(cls, data: dict[str, Any]):
        deserialize_secrets_inplace(data["init_parameters"], keys=["api_key"])
        return default_from_dict(cls, data)

    def _post(
        self, path: str, payload: dict[str, Any], timeout: float
    ) -> dict[str, Any]:
        return post(path, payload, self.api_key.resolve_value() or "", timeout)


@component
class QueritWebSearch(_QueritComponent):
    """Find web sources and return Haystack documents and their URLs."""

    @component.output_types(
        documents=list[Document], links=list[str], metadata=dict[str, Any]
    )
    def run(
        self,
        query: str,
        count: int | None = None,
        *,
        filters: dict[str, Any] | None = None,
        rank_preference: Literal["relevance", "freshness"] | None = None,
        need_content: bool | None = None,
        content_max_chars: int | None = None,
        need_markdown: bool | None = None,
        highlights: bool | dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Search the web for a query and optionally return relevant excerpts or body text.

        :param query: The search query.
        :param count: Maximum results from 1 to 100. Defaults to the API's limit.
        :param filters: Querit Search filters, such as {"sites": {"include": ["example.org"]}}.
        :param rank_preference: Boost relevance or freshness. Omit for the code vertical.
        :param need_content: Request plain-text body content where available.
        :param content_max_chars: Per-result body-text limit when need_content is enabled.
        :param need_markdown: Request Markdown where supported by your plan.
        :param highlights: Request relevant fragments with true or a query/maxCharacters object.
        """
        if not query.strip():
            raise ValueError("query must not be empty")
        if count is not None and (type(count) is not int or not 1 <= count <= 100):
            raise ValueError("count must be an integer between 1 and 100")

        options = {
            "count": count,
            "filters": filters,
            "rank": {"preference": rank_preference} if rank_preference else None,
            "needContent": need_content,
            "contentMaxChars": content_max_chars,
            "needMarkdown": need_markdown,
            "highlights": highlights,
        }
        payload = {
            "query": query,
            **{key: value for key, value in options.items() if value is not None},
        }
        response = self._post("/v1/search", payload, 30)
        documents = [
            Document(
                content=result.get("content_markdown")
                or "\n".join(result.get("sentence") or [])
                or result.get("snippet", ""),
                meta=result,
            )
            for result in (response.get("results") or {}).get("result") or []
        ]
        links = list(
            dict.fromkeys(doc.meta["url"] for doc in documents if doc.meta.get("url"))
        )
        metadata = {
            key: response[key]
            for key in ("search_id", "took", "query_context", "cost")
            if key in response
        }
        return {"documents": documents, "links": links, "metadata": metadata}


@component
class QueritContents(_QueritComponent):
    """Fetch web pages through Querit and return Haystack documents and crawl statuses."""

    @component.output_types(
        documents=list[Document], statuses=list[dict[str, Any]], metadata=dict[str, Any]
    )
    def run(
        self,
        urls: list[str],
        *,
        content_format: Literal["markdown", "text", "html"] | None = None,
        crawl_timeout: int | None = None,
        extras_meta: bool | None = None,
        content_max_chars: int | None = None,
        highlights: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Read up to ten HTTP(S) pages for the supplied URLs.

        :param urls: URLs to read, typically selected from search results.
        :param content_format: Output format. Querit defaults to Markdown.
        :param crawl_timeout: Per-page timeout in seconds, from 1 to 60.
        :param extras_meta: Include available title, publication time, and site metadata.
        :param content_max_chars: Maximum returned body characters per page.
        :param highlights: Extract relevant fragments using a query/maxCharacters object.
        """
        if not urls:
            return {"documents": [], "statuses": [], "metadata": {}}
        if len(urls) > 10:
            raise ValueError("Contents accepts at most 10 URLs per request")
        if crawl_timeout is not None and (
            type(crawl_timeout) is not int or not 1 <= crawl_timeout <= 60
        ):
            raise ValueError("crawl_timeout must be an integer between 1 and 60")

        options = {
            "format": content_format,
            "crawlTimeout": crawl_timeout,
            "extrasMeta": extras_meta,
            "contentMaxChars": content_max_chars,
            "highlights": highlights,
        }
        payload = {
            "urls": urls,
            **{key: value for key, value in options.items() if value is not None},
        }
        response = self._post("/v1/contents", payload, (crawl_timeout or 10) + 15)
        statuses = response.get("statuses") or []
        status_by_id = {
            entry["id"]: entry["status"] for entry in statuses if entry.get("id")
        }
        documents = []
        for result in response.get("results") or []:
            meta = {key: value for key, value in result.items() if key != "content"}
            if result.get("id") in status_by_id:
                meta["status"] = status_by_id[result["id"]]
            documents.append(Document(content=result.get("content"), meta=meta))
        metadata = {
            key: response[key]
            for key in ("search_id", "searchTime", "cost")
            if key in response
        }
        return {"documents": documents, "statuses": statuses, "metadata": metadata}
