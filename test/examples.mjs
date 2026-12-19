// University worked examples. References and rounding are in README.
// Inputs converted to mm, m, L/s and m²/s.
import test from "node:test";
import assert from "node:assert/strict";
import { frictionFactor, headLoss, materials, velocity } from "../dist/index.js";

function close(value, reference, tolerance) {
  assert.ok(Math.abs(value - reference) <= tolerance, `${value} vs ${reference}`);
}

test("UT Austin Pipes B example 10.2, laminar oil", () => {
  const speed = velocity(20, 150);
  const factor = frictionFactor(speed * 0.15 / 0.0006, 0);
  close(factor * 100 / 0.15 * speed ** 2 / (2 * 9.80665), 9.83, 0.03);
  assert.throws(() => headLoss(20, {
    diameterMm: 150, lengthM: 100, minorK: 0,
    resistance: { method: "darcy", roughnessMm: 0, viscosityM2s: 0.0006 },
  }), /water viscosity/);
});

test("UT Austin Pipes B example 10.3, asphalted cast iron", () => {
  const result = headLoss(50, {
    diameterMm: 200, lengthM: 1000, minorK: 0,
    resistance: { method: "darcy", roughnessMm: 0.12, viscosityM2s: 1e-6 },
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

// Shamsi, Fluid Mechanics, example 17.4 (slide 67).
// https://ushamsi.people.ysu.edu/PSU/1-Fluid.pdf#page=67
function shamsiLoss(minorK) {
  return headLoss(300 * 0.0630901964, {
    diameterMm: 0.3355 * 304.8, lengthM: 304.8, minorK, resistance: { method: "hazen", c: 100 },
  });
}

test("Hazen-Williams SI and minor head are additive", () => {
  // Adding two velocity heads must leave the example's friction loss within 0.1 ft of the SI value.
  close(shamsiLoss(2).majorM / 0.3048, 90.4, 0.1);
  const result = headLoss(10, {
    diameterMm: 100, lengthM: 100, minorK: 2, resistance: { method: "hazen", c: 130 },
  });
  close(result.minorM, 0.1653, 0.001);
  assert.equal(result.lossM, result.majorM + result.minorM);
});

test("Shamsi 17.4, recomputed in SI with actual bore", () => {
  const feet = shamsiLoss(0).majorM / 0.3048;
  close(feet, 90.4, 0.1);
  // Allow 0.2 ft for the slide's rounded US inputs and different formula coefficients.
  close(feet, 90.3, 0.2);
});

test("pipe reference coefficients", () => {
  assert.equal(materials.pex.c, 163);
  assert.equal(materials.pex.roughnessMm, 0.0005);
  assert.equal(materials.ppr.roughnessMm, 0.007);
  assert.equal(materials.copper.c, 135);
  assert.equal(materials.copper.roughnessMm, 0.0015);
  assert.equal(materials.pvc.roughnessMm, 0.003);
  for (const name of ["ppr", "pvc"]) assert.equal(materials[name].c, 150);
});
