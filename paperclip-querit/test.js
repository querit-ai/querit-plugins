import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { pluginManifestV1Schema, pluginAppDefinition, setPluginAppDefinitions,
  getConnectableAppDefinition } from "@paperclipai/shared";
import manifest from "./manifest.js";

test("register both remote methods in the Paperclip catalog", () => {
  const parsed = pluginManifestV1Schema.parse(manifest);
  const app = pluginAppDefinition(parsed.id, parsed.apps[0]);
  setPluginAppDefinitions([app]);
  try {
    const methods = getConnectableAppDefinition(app.slug).methods;
    assert.deepEqual(methods.map(m => m.auth), ["none", "api_key"]);
    for (const m of methods) assert.equal(m.defaults.serverUrl, "https://mcp.querit.ai/mcp");
    assert.deepEqual(methods[1].keyPlacement, {
      location: "header", name: "Authorization", prefix: "Bearer ",
    });
  } finally {
    setPluginAppDefinitions([]);
  }
});

test("worker accepts the host initialize request", () => {
  const input = JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { manifest, config: {}, capabilities: manifest.capabilities },
  }) + "\n";
  const child = spawnSync(process.execPath, [manifest.entrypoints.worker], {
    input, encoding: "utf8", timeout: 5000,
  });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(JSON.parse(child.stdout).result.ok, true);
});
