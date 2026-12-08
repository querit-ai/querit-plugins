import assert from "node:assert/strict";
import { test } from "node:test";
import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { QueritApiError, queritContents, queritSearch } from "ai-sdk-querit";

const toolContext = { toolCallId: "search-1", messages: [] };

test("AI SDK calls Search and Contents with validated inputs and returns their structured output", async () => {
  const search = {
    query: "Orchard records",
    count: 2,
    needContent: true,
    contentMaxChars: null,
    highlights: { maxCharacters: 200 },
    filters: { sites: { include: ["example.org"] }, timeRange: { date: "d7" } },
    rank: { preference: "freshness" },
  };
  const contents = {
    urls: ["https://example.org/one", "https://example.org/two"],
    format: "text",
    extrasMeta: true,
    contentMaxChars: 1000,
    highlights: { query: "orchard" },
  };
  const requested = {};
  const options = {
    apiKey: "test credential",
    fetchImpl: async (url, init) => {
      assert.equal(init.method, "POST");
      assert.equal(init.headers.Authorization, "Bearer test credential");
      requested[url] = JSON.parse(init.body);
      if (url.endsWith("/search")) {
        return new Response('{"error_code":200,"search_id":9007199254740993,"results":{"result":[{"url":"https://example.org/one","title":"Orchard records","highlights":["orchard"]}]}}');
      }
      assert.equal(url, "https://api.querit.ai/v1/contents");
      return Response.json({
        error_code: 200,
        results: [{
          id: "one",
          url: contents.urls[0],
          content: "Orchard records",
          extrasMeta: { title: "Orchard", publishTime: "2026-01-02" },
          highlights: ["Orchard"],
        }],
        statuses: [{ id: "one", status: "success" }, { id: "two", status: "failed" }],
        cost: { currency: "USD", total: 0 },
      });
    },
  };
  const result = await generateText({
    model: new MockLanguageModelV4({
      doGenerate: {
        content: [
          { type: "tool-call", toolCallId: "search-1", toolName: "querit_search", input: JSON.stringify(search) },
          { type: "tool-call", toolCallId: "contents-1", toolName: "querit_contents", input: JSON.stringify(contents) },
        ],
        finishReason: { unified: "tool-calls", raw: undefined },
        usage: {
          inputTokens: { total: 20, noCache: 20, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 30, text: 30, reasoning: 0 },
        },
        warnings: [],
      },
    }),
    tools: { querit_search: queritSearch(options), querit_contents: queritContents(options) },
    prompt: "Find orchard records and read the two pages.",
  });

  assert.deepEqual(requested, {
    "https://api.querit.ai/v1/search": search,
    "https://api.querit.ai/v1/contents": contents,
  });
  const [searchResult, contentsResult] = result.toolResults.map((entry) => entry.output);
  assert.equal(searchResult.searchId, "9007199254740993");
  assert.deepEqual(searchResult.results[0].highlights, ["orchard"]);
  assert.equal(searchResult.cost, undefined);
  assert.deepEqual(contentsResult.statuses, [{ id: "one", status: "success" }, { id: "two", status: "failed" }]);
  assert.equal(contentsResult.results[0].metadata.title, "Orchard");
  assert.equal(contentsResult.cost.total, 0);
});

test("Search leaves defaults to Querit and reports errors in HTTP 200 responses", async () => {
  const search = queritSearch({
    apiKey: "test credential",
    fetchImpl: async (_url, init) => {
      assert.deepEqual(JSON.parse(init.body), { query: "Orchard" });
      return new Response('{"error_code":403,"error_msg":"Denied","search_id":9007199254740995}');
    },
  });
  await assert.rejects(search.execute({ query: "Orchard" }, toolContext), (error) =>
    error instanceof QueritApiError && error.status === 403 && error.message.includes("9007199254740995"));
});
