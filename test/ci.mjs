// Check the repository gate without invoking GitHub Actions.
// Keep the install and test steps in execution order.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("CI runs the Node 22 gate with read-only access", () => {
  const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /^on: \[push, pull_request\]$/m);
  assert.match(workflow, /permissions:\s+contents: read/);
  const [gate, release, npm] = workflow.split(/^  (?:release|npm):$/m);
  assert.doesNotMatch(gate, /write/);
  assert.match(gate, /run: npm run site:build/);
  assert.match(gate, /if: startsWith\(github.ref, 'refs\/tags\/v'\)/);
  assert.match(release, /needs: \[verify, release-options\]/);
  assert.deepEqual(release.match(/[\w-]+: write/g), ["contents: write"]);
  assert.match(npm, /needs: \[release, release-options\]/);
  assert.deepEqual(npm.match(/[\w-]+: write/g), ["id-token: write"]);
  assert.match(gate, /actions\/checkout@v\d+/);
  assert.match(gate, /actions\/setup-node@v\d+\s+with:\s+node-version: 22/);
  assert.match(gate, /run: npm ci\s+- run: npm test/);
});

test("the attribution notice names the package and its current version", () => {
  const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
  const { name, version } = JSON.parse(read("package.json"));
  assert.equal(read("NOTICE").split(/\r?\n/, 1)[0], name + " " + version);
});
