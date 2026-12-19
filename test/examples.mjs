// University worked examples. References and rounding are in README.
// Inputs converted to mm, m, L/s and m²/s.
import test from "node:test";
import assert from "node:assert/strict";
import { frictionFactor, headLoss } from "../dist/index.js";

function close(value, reference, tolerance) {
  assert.ok(Math.abs(value - reference) <= tolerance, `${value} vs ${reference}`);
}

test("UT Austin Pipes B example 10.2, laminar oil", () => {
  const result = headLoss(20, {
    diameterMm: 150, lengthM: 100, minorK: 0,
    resistance: { method: "darcy", roughnessMm: 0, viscosityM2s: 0.0006 },
  });
  close(result.lossM, 9.83, 0.03);
});

test("UT Austin Pipes B example 10.3, asphalted cast iron", () => {
  const result = headLoss(50, {
    diameterMm: 200, lengthM: 1000, minorK: 0,
    resistance: { method: "darcy", roughnessMm: 0.12, viscosityM2s: 1.004e-6 },
  });
  close(result.lossM, 12.2, 0.35);
});

test("Shamsi example 17.2, Moody chart", () => {
  close(frictionFactor(400000, 0.004), 0.028, 0.001);
});

test("Colebrook residual over turbulent range", () => {
  for (const re of [4000, 12000, 1e5, 1e7]) {
    for (const ratio of [0, 0.0001, 0.001, 0.01]) {
      const inverse = 1 / Math.sqrt(frictionFactor(re, ratio));
      close(inverse + 2 * Math.log10(ratio / 3.7 + 2.51 * inverse / re), 0, 1e-10);
    }
  }
});

test("Hazen-Williams SI and minor head are additive", () => {
  const result = headLoss(10, {
    diameterMm: 100, lengthM: 100, minorK: 2, resistance: { method: "hazen", c: 130 },
  });
  close(result.majorM, 1.9, 0.04);
  close(result.minorM, 0.1653, 0.001);
  assert.equal(result.lossM, result.majorM + result.minorM);
});
