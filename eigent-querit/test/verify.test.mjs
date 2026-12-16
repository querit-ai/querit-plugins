import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  QUERIT_MCP_URL,
  buildEigentSearchArguments,
  buildQueritHeaders,
} from "../verify_querit_mcp.mjs";

const rootDir = path.resolve(import.meta.dirname, "..");

test("mcp_config.json points to Querit hosted Streamable HTTP MCP", () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(rootDir, "mcp_config.json"), "utf8"));
  assert.equal(cfg.mcpServers.querit.type, "streamable_http");
  assert.equal(cfg.mcpServers.querit.url, QUERIT_MCP_URL);
});

test("buildEigentSearchArguments mirrors Eigent SearchToolkit parameter mapping", () => {
  const anon = buildEigentSearchArguments({
    query: "latest AI benchmarks",
    number_of_result_pages: 10,
    site_include: ["arxiv.org"],
    site_exclude: ["spam.example"],
    time_range: "w1",
    country_include: ["united states"],
    language_include: ["english"],
    hasApiKey: false,
  });
  assert.deepEqual(anon, {
    query: "latest AI benchmarks",
    count: 5,
    include_domains: ["arxiv.org"],
    exclude_domains: ["spam.example"],
    date_range: "w1",
    countries: ["united states"],
    languages: ["english"],
  });

  const byok = buildEigentSearchArguments({
    query: "latest AI benchmarks",
    number_of_result_pages: 10,
    hasApiKey: true,
  });
  assert.deepEqual(byok, {
    query: "latest AI benchmarks",
    count: 10,
  });
});

test("buildQueritHeaders sets Authorization only when QUERIT_API_KEY is non-empty", () => {
  const anonHeaders = buildQueritHeaders("");
  assert.equal("Authorization" in anonHeaders, false);

  const byokHeaders = buildQueritHeaders("  test-key  ");
  assert.equal(byokHeaders.Authorization, "Bearer test-key");
});
