// Check the repository gate without invoking GitHub Actions.
// Keep the install and test steps in execution order.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CI runs the Node 22 gate with read-only access", () => {
  const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^on: \[push, pull_request\]$/m);
  assert.match(workflow, /permissions:\s+contents: read/);
  assert.doesNotMatch(workflow, /write/);
  assert.match(workflow, /actions\/checkout@v\d+/);
  assert.match(workflow, /actions\/setup-node@v\d+\s+with:\s+node-version: 22/);
  assert.match(workflow, /run: npm ci\s+- run: npm test/);
});
