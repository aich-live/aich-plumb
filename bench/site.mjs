// Run with node bench/site.mjs after compiling the package.
// Match the published inputs and rounding tolerances in test/examples.mjs.
import assert from "node:assert/strict";
import { arch, cpus, platform } from "node:os";
import { frictionFactor, headLoss, velocity } from "../dist/index.js";
import { defaults, solve } from "../site/house.mjs";

const speed = velocity(20, 150);
const oil = frictionFactor(speed * 0.15 / 0.0006, 0) * 100 / 0.15 * speed ** 2 / (2 * 9.80665);
const water = headLoss(50, {
  diameterMm: 200, lengthM: 1000, minorK: 0,
  resistance: { method: "darcy", roughnessMm: 0.12, viscosityM2s: 1e-6 },
});
const hazen = headLoss(300 * 0.0630901964, {
  diameterMm: 0.3355 * 304.8, lengthM: 304.8, minorK: 0, resistance: { method: "hazen", c: 100 },
});
const examples = [
  ["UT Austin 10.2 (m)", oil, 9.83, 0.03],
  ["UT Austin 10.3 (m)", water.lossM, 12.2, 0.35],
  ["Shamsi 17.2", frictionFactor(400000, 0.004), 0.028, 0.001],
  ["Shamsi 17.4 (ft)", hazen.majorM / 0.3048, 90.3, 0.2],
];

console.log("| Example | Calculated | Published | Tolerance |");
console.log("| --- | ---: | ---: | ---: |");
for (const [name, actual, reference, tolerance] of examples) {
  console.log(`| ${name} | ${actual} | ${reference} | ${tolerance} |`);
  assert.ok(Math.abs(actual - reference) <= tolerance, name);
}

const expected = solve(defaults);
assert.equal(expected.floors.flatMap(f => f.taps).length, 15);
assert.ok(expected.stack && expected.floors.every(f => f.taps.every(t => t.dn && Number.isFinite(t.kPa))));

function sample() {
  const start = performance.now();
  let count = 0;
  let last;
  do {
    for (let i = 0; i < 100; i++) {
      last = solve(defaults);
      count++;
    }
  } while (performance.now() - start < 1000);
  const elapsed = performance.now() - start;
  assert.deepEqual(last, expected);
  return count * 1000 / elapsed;
}

sample();
const rates = Array.from({ length: 55 }, sample).sort((a, b) => a - b);
const median = rates[Math.floor(rates.length / 2)];
const machine = `${platform()} ${arch()}, ${cpus()[0].model.trim()}`;
const method = "Median of 55 one-second batches after one warm-up batch";
console.log(`\n${method} on ${machine}, Node ${process.version}.\n`);
console.log("| Runs/s | µs/run | Worked examples within tolerance |");
console.log("| ---: | ---: | ---: |");
console.log(`| ${median.toFixed(0)} | ${(1e6 / median).toFixed(2)} | ${examples.length} |`);
