import json
from decimal import Decimal
from unittest.mock import patch

import httpx
import pytest
from haystack import Pipeline
from haystack.tools import ComponentTool
from haystack_querit import QueritContents, QueritWebSearch

URL = "https://example.org/article"
SEARCH_ID = 9_007_199_254_740_993


@pytest.fixture
def mock_querit(monkeypatch):
    monkeypatch.setenv("QUERIT_API_KEY", "test-key")
    client = httpx.Client

    def mock_transport(handler):
        def mock_client(**kwargs):
            return client(transport=httpx.MockTransport(handler), **kwargs)

        monkeypatch.setattr("haystack_querit._client.httpx.Client", mock_client)

    return mock_transport


def test_pipeline_preserves_sources_and_partial_crawl_statuses(mock_querit):
    def respond(request):
        assert request.headers["Authorization"] == "Bearer test-key"
        if request.url.path == "/v1/search":
            assert json.loads(request.content) == {
                "query": "test",
                "filters": {"sites": {"include": ["example.org"]}},
                "rank": {"preference": "freshness"},
                "needContent": True,
                "contentMaxChars": 500,
                "highlights": {"maxCharacters": 100},
            }
            return httpx.Response(
                200,
                json={
                    "error_code": 200,
                    "search_id": SEARCH_ID,
                    "results": {
                        "result": [
                            {
                                "url": URL,
                                "sentence": ["Body text"],
                                "highlights": ["Body"],
                            },
                            {"title": "No URL"},
                        ]
                    },
                },
            )
        assert request.url.path == "/v1/contents"
        assert json.loads(request.content) == {
            "urls": [URL],
            "format": "text",
            "contentMaxChars": 500,
            "highlights": {"maxCharacters": 100},
        }
        return httpx.Response(
            200,
            json={
                "error_code": 200,
                "cost": {"currency": "USD", "total": 0.000001},
                "results": [{"id": "a", "url": URL, "content": "本文"}],
                "statuses": [{"status": "failed"}, {"id": "a", "status": "success"}],
            },
        )

    mock_querit(respond)
    pipeline = Pipeline()
    pipeline.add_component("search", QueritWebSearch())
    pipeline.add_component("contents", QueritContents())
    pipeline.connect("search.links", "contents.urls")
    serialized = pipeline.dumps()
    assert "test-key" not in serialized
    output = Pipeline.loads(
        serialized, allowed_modules=["haystack_querit.components"]
    ).run(
        {
            "search": {
                "query": "test",
                "filters": {"sites": {"include": ["example.org"]}},
                "rank_preference": "freshness",
                "need_content": True,
                "content_max_chars": 500,
                "highlights": {"maxCharacters": 100},
            },
            "contents": {
                "content_format": "text",
                "content_max_chars": 500,
                "highlights": {"maxCharacters": 100},
            },
        },
        include_outputs_from={"search"},
    )
    assert output["search"]["metadata"] == {"search_id": SEARCH_ID}
    assert output["search"]["documents"][0].content == "Body text"
    assert output["search"]["documents"][0].meta["highlights"] == ["Body"]
    contents = output["contents"]
    assert contents["documents"][0].content == "本文"
    assert contents["documents"][0].meta == {"id": "a", "url": URL, "status": "success"}
    assert contents["statuses"][0] == {"status": "failed"}
    assert contents["metadata"]["cost"]["total"] == Decimal("0.000001")


def test_component_tools_and_empty_contents(mock_querit):
    def respond(request):
        assert request.url.path == "/v1/search"
        assert json.loads(request.content) == {"query": "test"}
        return httpx.Response(200, json={"error_code": 200, "results": {"result": []}})

    mock_querit(respond)
    search = ComponentTool(QueritWebSearch(), name="querit_search")
    contents = ComponentTool(QueritContents(), name="querit_contents")
    assert search.invoke(query="test")["links"] == []
    assert contents.invoke(urls=[]) == {"documents": [], "statuses": [], "metadata": {}}


def test_retry_uses_api_code_and_reports_full_search_id(mock_querit):
    replies = iter(
        [
            httpx.Response(200, json={"error_code": 429}, headers={"Retry-After": "2"}),
            httpx.Response(503, json={"error_code": 400, "search_id": SEARCH_ID}),
        ]
    )
    mock_querit(lambda request: next(replies))
    with (
        patch("haystack_querit._client.time.sleep") as sleep,
        pytest.raises(RuntimeError, match=rf"\(400\).*search_id={SEARCH_ID}\)$"),
    ):
        QueritWebSearch().run("test")
    sleep.assert_called_once_with(2)
