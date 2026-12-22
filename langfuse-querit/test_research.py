import os
import unittest
from unittest.mock import MagicMock, Mock, patch

from langfuse import Langfuse
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from research import research, retrieve


def response(results, **kwargs):
    return Mock(status_code=200, headers={}, json=lambda: {
        "error_code": 200, "search_id": 9007199254740993, "results": results, **kwargs,
    })


@patch.dict(os.environ, QUERIT_API_KEY="test-only")
@patch("research.requests.post")
class TraceTest(unittest.TestCase):
    def test_chain(self, post):
        exporter = InMemorySpanExporter()
        client = Langfuse(public_key="pk-lf-local", secret_key="sk-lf-local",
                          base_url="http://127.0.0.1:1", span_exporter=exporter)
        urls = ["https://example.org", "https://example.net"]
        post.side_effect = [
            response({"result": [{}, *({"url": u} for u in urls)]}),
            response([{"content": "private page", "id": "b"}], cost={"total": 0},
                     statuses=[{"status": "failed"}, {"id": "b", "status": "success"}]),
        ]
        _, pages = research(client, "private query")
        client.flush()
        self.assertEqual(pages["results"][0]["id"], "b")
        self.assertEqual(post.call_args.kwargs["json"]["urls"], urls)
        self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer test-only")
        spans = exporter.get_finished_spans()
        self.assertEqual(len(spans), 3)
        self.assertEqual(len({s.context.trace_id for s in spans}), 1)
        attrs = str([dict(s.attributes) for s in spans])
        for secret in ("private query", "private page", "test-only"):
            self.assertNotIn(secret, attrs)
        for metric in ("failed", "cost_usd", "9007199254740993"):
            self.assertIn(metric, attrs)

    def test_empty(self, post):
        post.return_value = response({"result": []})
        self.assertIsNone(research(MagicMock(), "query")[1])
        post.assert_called_once()

    def test_api_error(self, post):
        post.return_value = response({}, error_code=403)
        with self.assertRaisesRegex(RuntimeError, "403.*9007199254740993"):
            retrieve(MagicMock(), "search", {"query": "q"})
        post.assert_called_once()

    @patch("research.time.sleep")
    def test_retry_then_success(self, sleep, post):
        first = response({}, error_code=429)
        first.headers = {"Retry-After": "2"}
        post.side_effect = [first, response({"result": []})]
        payload = {"query": "q", "filters": {"sites": {"include": ["example.org"]}}}
        retrieve(MagicMock(), "search", payload)
        sleep.assert_called_once_with(2)
        self.assertEqual([c.kwargs["json"] for c in post.call_args_list], [payload] * 2)

    def test_invalid_response(self, post):
        post.return_value = Mock(status_code=200, json=Mock(side_effect=ValueError))
        with self.assertRaisesRegex(RuntimeError, "search_id=unknown"):
            retrieve(MagicMock(), "contents", {"urls": ["https://example.org"]})
