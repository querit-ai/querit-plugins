import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, "..");

const searchSkill = require(path.join(rootDir, "skills/querit-search/handler.js"));
const contentsSkill = require(path.join(rootDir, "skills/querit-contents/handler.js"));

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), "utf8"));
}

test("plugin.json manifests match AnythingLLM ImportedPlugin contract", () => {
  for (const dir of ["querit-search", "querit-contents"]) {
    const manifest = readJson(`skills/${dir}/plugin.json`);
    assert.equal(manifest.hubId, dir);
    assert.equal(manifest.schema, "skill-1.0.0");
    assert.equal(manifest.entrypoint.file, "handler.js");
    assert.ok(manifest.entrypoint.params && typeof manifest.entrypoint.params === "object");
    assert.ok(manifest.setup_args?.QUERIT_API_KEY);
    assert.ok(Array.isArray(manifest.examples) && manifest.examples.length > 0);
    for (const ex of manifest.examples) {
      assert.doesNotThrow(() => JSON.parse(ex.call));
    }
  }
});

test("anythingllm_mcp_servers.json configures Streamable HTTP for Querit MCP", () => {
  const mcpConfig = readJson("anythingllm_mcp_servers.json");
  assert.equal(mcpConfig.mcpServers.querit.type, "streamable");
  assert.equal(mcpConfig.mcpServers.querit.url, "https://mcp.querit.ai/mcp");
});

test("querit-search handler sends structured Querit Search request and maps response", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        error_code: 200,
        error_msg: "",
        search_id: 12345,
        took: "210ms",
        query_context: { query: "public library digitization grants" },
        results: {
          result: [
            {
              url: "https://example.org/grants",
              title: "Library grants",
              snippet: "A grant supports digitization.",
              page_age: "2026-12-01T08:00:00Z",
              sentence: ["Public libraries may apply."],
              highlights: ["Public libraries may apply"],
            },
          ],
        },
        cost: { currency: "USD", total: 0.001 },
      }),
    };
  };

  const ctx = {
    config: readJson("skills/querit-search/plugin.json"),
    runtimeArgs: { QUERIT_API_KEY: "test-key" },
    introspect: () => {},
    logger: () => {},
    _fetch: mockFetch,
  };

  const raw = await searchSkill.runtime.handler.call(ctx, {
    query: "public library digitization grants",
    count: 5,
    need_content: true,
    content_max_chars: 1200,
    highlights_query: "eligibility",
    highlights_max_chars: 300,
    include_domains: ["example.org"],
    exclude_domains: ["spam.test"],
    time_range: "d7",
    countries: ["United States"],
    languages: ["English"],
    rank_preference: "freshness",
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.querit.ai/v1/search");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-key");
  const sentBody = JSON.parse(calls[0].init.body);
  assert.deepEqual(sentBody, {
    query: "public library digitization grants",
    count: 5,
    needContent: true,
    contentMaxChars: 1200,
    highlights: { query: "eligibility", maxCharacters: 300 },
    filters: {
      sites: { include: ["example.org"], exclude: ["spam.test"] },
      timeRange: { date: "d7" },
      geo: { countries: { include: ["united states"] } },
      languages: { include: ["english"] },
    },
    rank: { preference: "freshness" },
  });

  const parsed = JSON.parse(raw);
  assert.equal(parsed.search_id, 12345);
  assert.equal(parsed.results.length, 1);
  assert.equal(parsed.results[0].url, "https://example.org/grants");
  assert.equal(parsed.results[0].content, "Public libraries may apply.");
  assert.deepEqual(parsed.cost, { currency: "USD", total: 0.001 });
});

test("querit-search rejects code vertical combined with rank_preference", () => {
  assert.throws(
    () =>
      searchSkill.buildSearchPayload({
        query: "rust",
        vertical: "code",
        rank_preference: "freshness",
      }),
    /cannot be combined/
  );
});

test("querit-contents handler sends POST /v1/contents and preserves partial success statuses", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        error_code: 200,
        error_msg: "",
        search_id: 12346,
        searchTime: 2,
        results: [
          {
            id: "page-a",
            url: "https://example.org/grants",
            content: "# Grants\n\nBody text",
            extrasMeta: { title: "Library Grants", siteName: "Example" },
            highlights: ["Public libraries may apply"],
          },
        ],
        statuses: [
          { id: "page-a", status: "success" },
          { id: "page-b", status: "failed" },
        ],
        cost: { currency: "USD", total: 0.001 },
      }),
    };
  };

  const ctx = {
    config: readJson("skills/querit-contents/plugin.json"),
    runtimeArgs: { QUERIT_API_KEY: "test-key" },
    introspect: () => {},
    logger: () => {},
    _fetch: mockFetch,
  };

  const raw = await contentsSkill.runtime.handler.call(ctx, {
    urls: ["https://example.org/grants", "https://example.net/failed"],
    format: "markdown",
    crawl_timeout: 15,
    extras_meta: true,
    content_max_chars: 2000,
    highlights_query: "eligibility",
    highlights_max_chars: 300,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.querit.ai/v1/contents");
  assert.equal(calls[0].init.headers.Accept, "application/json");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-key");
  const sentBody = JSON.parse(calls[0].init.body);
  assert.deepEqual(sentBody, {
    urls: ["https://example.org/grants", "https://example.net/failed"],
    format: "markdown",
    extrasMeta: true,
    crawlTimeout: 15,
    contentMaxChars: 2000,
    highlights: { query: "eligibility", maxCharacters: 300 },
  });

  const parsed = JSON.parse(raw);
  assert.equal(parsed.failed_count, 1);
  assert.equal(parsed.results[0].status, "success");
  assert.equal(parsed.results[0].title, "Library Grants");
  assert.equal(parsed.statuses.length, 2);
});

test("querit-contents validates URL count and scheme", () => {
  assert.throws(() => contentsSkill.buildContentsPayload({ urls: [] }), /1 to 10/);
  assert.throws(
    () => contentsSkill.buildContentsPayload({ urls: ["ftp://example.org/file"] }),
    /HTTP\(S\)/
  );
});
