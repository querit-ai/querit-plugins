import gzip
import importlib.util
import json
import unittest
import zlib
from pathlib import Path
from unittest.mock import Mock, patch

import httpx

spec = importlib.util.spec_from_file_location(
    "querit", Path(__file__).resolve().parents[1] / "__init__.py"
)
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)


def response(code=200, **fields):
    return httpx.Response(200, json={"error_code": code, **fields})


class ProviderTests(unittest.TestCase):
    def setUp(self):
        ctx = Mock()
        plugin.register(ctx)
        self.provider = ctx.register_web_search_provider.call_args.args[0]
        self.secret = self.enterContext(
            patch.object(plugin, "get_secret", return_value="test-credential")
        )
        self.post = self.enterContext(patch.object(plugin.httpx, "post"))

    def test_registration_and_no_credential(self):
        self.assertEqual(self.provider.name, "querit")
        self.assertTrue(self.provider.supports_extract())
        self.secret.return_value = None
        self.assertFalse(self.provider.is_available())
        self.secret.assert_called_with("QUERIT_API_KEY")
        self.assertFalse(self.provider.search("q")["success"])
        self.assertIn(
            "QUERIT_API_KEY", self.provider.extract(["https://example.org"])[0]["error"]
        )
        self.post.assert_not_called()

    def test_search_compression_and_request(self):
        hit = {"url": "https://example.org", "title": "Title", "snippet": "Summary"}
        body = json.dumps({"error_code": 200, "results": {"result": [hit]}}).encode()
        for encoding, compress in [("gzip", gzip.compress), ("deflate", zlib.compress)]:
            self.post.return_value = httpx.Response(
                200, content=compress(body), headers={"Content-Encoding": encoding}
            )
            web = self.provider.search("example", 2)["data"]["web"]
            self.assertEqual(
                web,
                [
                    {
                        "title": "Title",
                        "url": hit["url"],
                        "description": "Summary",
                        "position": 1,
                    }
                ],
            )
            args, kwargs = self.post.call_args
            self.assertEqual(args, ("https://api.querit.ai/v1/search",))
            self.assertEqual(kwargs["json"], {"query": "example", "count": 2})
            self.assertEqual(
                kwargs["headers"]["Authorization"], "Bearer test-credential"
            )

    def test_api_verdict_and_id(self):
        self.post.return_value = httpx.Response(
            503,
            json={
                "error_code": 401,
                "search_id": 12345678901234567890,
                "error_msg": "test-credential",
            },
        )
        result = self.provider.search("abc")
        self.assertNotIn("test-credential", result["error"])
        self.assertTrue(result["error"].endswith("(search_id=12345678901234567890)"))
        self.post.assert_called_once()

    def test_retry_and_defaults(self):
        self.post.side_effect = [
            httpx.Response(200, json={"error_code": 429}, headers={"Retry-After": "2"}),
            response(results={"result": []}),
        ]
        with patch.object(plugin, "sleep") as wait:
            self.assertEqual(self.provider.search("q")["data"]["web"], [])
            wait.assert_called_once_with(2)
        self.assertEqual(self.post.call_args.kwargs["json"], {"query": "q"})

    def test_extract_partial_failure_and_batching(self):
        urls = [f"https://example.com/{i}" for i in range(11)]
        self.post.side_effect = [
            response(
                results=[
                    {
                        "id": "B",
                        "url": urls[1],
                        "content": "text",
                        "extrasMeta": {"title": "B"},
                    },
                    {"id": "A", "url": urls[0], "content": "failed page"},
                ],
                statuses=[
                    {"id": "A", "status": "failed"},
                    {"id": "B", "status": "success"},
                ],
            ),
            response(results=[{"url": urls[-1], "content": "last"}]),
        ]
        pages = {p["url"]: p for p in self.provider.extract(urls, format="text")}
        self.assertEqual(len(pages), 11)
        self.assertEqual(pages[urls[1]]["title"], "B")
        self.assertEqual(pages[urls[1]]["raw_content"], "text")
        self.assertIn("error", pages[urls[0]])
        self.assertEqual(pages[urls[-1]]["content"], "last")
        self.assertEqual(
            self.post.call_args.args[0], "https://api.querit.ai/v1/contents"
        )
        self.assertEqual(
            self.post.call_args.kwargs["json"],
            {"urls": urls[-1:], "extrasMeta": True, "format": "text"},
        )

    def test_invalid_response(self):
        self.post.return_value = httpx.Response(200, content=b"not JSON")
        self.assertFalse(self.provider.search("q")["success"])
