import assert from "node:assert/strict";
import { test } from "node:test";
import plugin from "../dist/openclaw-querit/src/index.js";

function registerPlugin(config) {
  let provider;
  const tools = new Map();
  plugin.register({
    config,
    registerWebSearchProvider(registered) { provider = registered; },
    registerTool(factory, options) {
      assert.equal(options.optional, true);
      assert.equal(options.workspaceAccess, false);
      tools.set(options.name, factory);
    },
  });
  assert.ok(provider);
  assert.ok(tools.has("querit_contents"));
  return { provider, contentsFactory: tools.get("querit_contents"), searchFactory: tools.get("querit_search") };
}

test("registers native search and an opt-in Contents tool with the same configured credential", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer test credential");
    requests.push({ url, body: JSON.parse(init.body) });
    if (url.endsWith("/search")) {
      return Response.json({
        error_code: 200,
        results: { result: [{ url: "https://example.org/orchard", snippet: "Orchard collective", page_age: "2026-01-02" }] },
      });
    }
    return Response.json({
      error_code: 200,
      results: [{ id: "one", url: "https://example.org/orchard", content: "Orchard records" }],
      statuses: [{ status: "failed" }, { id: "one", status: "success" }],
    });
  });

  const config = {};
  const { provider, contentsFactory } = registerPlugin(config);

  assert.equal(provider.id, "querit");
  provider.setConfiguredCredentialValue(config, "test credential");
  assert.equal(provider.getConfiguredCredentialValue(config), "test credential");
  const search = provider.createTool({ config });
  const result = await search.execute({ query: "orchard", limit: 3, filters: { timeRange: { date: "d7" } } });
  assert.equal(result.provider, "querit");
  assert.equal(result.externalContent.untrusted, true);
  assert.equal(result.results[0].description, "Orchard collective");
  assert.equal(result.results[0].published, "2026-01-02");

  const contents = contentsFactory({ config });
  const fetched = await contents.execute("fetch-1", {
    urls: ["https://example.org/orchard", "https://example.org/missing"],
    crawlTimeout: 15,
  });
  assert.equal(contents.resultContentSource, "network");
  assert.deepEqual(fetched.details.statuses, [{ id: undefined, status: "failed" }, { id: "one", status: "success" }]);
  assert.deepEqual(requests, [
    {
      url: "https://api.querit.ai/v1/search",
      body: { query: "orchard", count: 3, filters: { timeRange: { date: "d7" } } },
    },
    {
      url: "https://api.querit.ai/v1/contents",
      body: { urls: ["https://example.org/orchard", "https://example.org/missing"], crawlTimeout: 15 },
    },
  ]);
});


test("forwards Code Search options and keeps metadata for an empty result", async (t) => {
  const config = {};
  const { provider, searchFactory } = registerPlugin(config);
  provider.setConfiguredCredentialValue(config, "test credential");
  assert.ok(searchFactory, "Querit Search must be registered as an opt-in tool");
  const search = searchFactory({ getRuntimeConfig: () => config });
  assert.equal(search.resultContentSource, "network");
  const input = {
    query: "query optimization",
    from: 20,
    filters: {
      vertical: "code",
      resourceTags: { include: ["github", "qa"] },
      complianceScene: "abroad",
    },
    needContent: true,
    contentMaxChars: null,
    needMarkdown: true,
    highlights: { query: "query plan", maxCharacters: 300 },
  };
  const searchId = "9007199254740993123";
  const transport = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.querit.ai/v1/search");
    assert.deepEqual(JSON.parse(init.body), input);
    return new Response('{"error_code":200,"search_id":' + searchId
      + ',"took":"17ms","cost":{"currency":"USD","total":0},"results":{"result":[]}}');
  });

  const { details } = await search.execute("search-fixture", input);
  assert.equal(transport.mock.callCount(), 1);
  assert.equal(details.searchId, searchId);
  assert.equal(details.took, "17ms");
  assert.deepEqual(details.cost, { currency: "USD", total: 0 });
  assert.deepEqual(details.results, []);
});

test("rejects Code tags without the Code vertical and URLs containing credentials", async (t) => {
  const transport = t.mock.method(globalThis, "fetch", async () => assert.fail("Invalid input reached the API"));
  const config = {};
  const { provider, contentsFactory } = registerPlugin(config);
  provider.setConfiguredCredentialValue(config, "test credential");
  const search = provider.createTool({ config });
  const contents = contentsFactory({ config });

  await assert.rejects(search.execute({
    query: "query optimization",
    filters: { resourceTags: { include: ["github"] } },
  }), /Resource tags require the code vertical/i);
  await assert.rejects(contents.execute("fetch", {
    urls: ["https://test-user:test-value@example.org/"],
  }), /URLs must not contain credentials/i);
  assert.equal(transport.mock.callCount(), 0);
});
