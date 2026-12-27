// Exercise the public package entry as a browser consumer.
// Keep unused calculators out of the bundle and compare results with native imports.
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as native from "aich-plumb";

const root = fileURLToPath(new URL("../", import.meta.url));

async function bundled(names, unused) {
  const { outputFiles, metafile } = await build({
    absWorkingDir: root,
    stdin: { contents: `export { ${names} } from "aich-plumb"`, resolveDir: root },
    platform: "browser",
    format: "esm",
    bundle: true,
    minify: true,
    metafile: true,
    write: false,
  });
  assert.equal(outputFiles.length, 1);
  const [{ inputs }] = Object.values(metafile.outputs);
  const included = Object.keys(inputs).filter(name => inputs[name].bytesInOutput > 0);
  assert.deepEqual(included.filter(name => unused.test(name.replaceAll("\\", "/"))), []);
  const source = Buffer.from(outputFiles[0].contents).toString("base64");
  return import("data:text/javascript;base64," + source);
}

test("reference tables load without the hydraulic calculations", async () => {
  const browser = await bundled("materials, frequency", /@stdlib\/|\/hydraulics\.js$|\/partfull\.js$/);
  assert.deepEqual(browser.materials, native.materials);
  assert.deepEqual(browser.frequency, native.frequency);
});

test("velocity needs neither the loss formulas nor the part-full drain solver", async () => {
  const browser = await bundled("velocity", /\/partfull\.js$|\/loss\.js$|@stdlib\//);
  assert.equal(browser.velocity(1.5, 50), native.velocity(1.5, 50));
});

test("a part-full drain needs no full-pipe friction or Hazen-Williams calculations", async () => {
  const browser = await bundled("partFullFlow", /\/loss\.js$|math-base-special-pow\//);
  const section = { diameterMm: 101, gradientPct: 1, roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.5 };
  assert.deepEqual(browser.partFullFlow(section), native.partFullFlow(section));
});
