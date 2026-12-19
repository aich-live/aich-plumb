// Supply reports and deterministic property sweeps.
// Each branch declares its own geometry, limits and terminal pressure.
import test from "node:test";
import assert from "node:assert/strict";
import { checkSupply, demand, headLoss, waste } from "../dist/index.js";

const darcy = { method: "darcy", viscosityM2s: 1e-6, roughnessMm: 0.0015 };
const source = { model: "en", side: "cold", pressureKPa: 250, densityKgM3: 1000 };
const pipe = {
  id: "riser", diameterMm: 20, resistance: darcy, riseM: 1, lengthM: 5, minorK: 2,
  maxSpeedMs: 2, maxLossM: 4, children: [], fixtures: [{ outlet: "shower", minimumKPa: 100 }],
};

test("shared trunk, static lift and governing fixture", () => {
  const root = { ...pipe, fixtures: [], children: [
    { ...pipe, id: "high", riseM: 16 }, { ...pipe, id: "low", riseM: -1 },
  ] };
  const { rows, taps, governing, pass } = checkSupply(root, source);
  assert.equal(pass, false);
  assert.equal(rows[0].units, 4);
  assert.deepEqual(governing.path, ["riser", "high"]);
  assert.equal(taps[1].pass, true);
  assert.ok(Math.abs(taps[0].pressureKPa - (250 - (17 + rows[0].lossM + rows[1].lossM) * 9.80665)) < 1e-9);
});

test("reject shared pipes, empty terminals, cycles and invalid physical inputs", () => {
  for (const change of [{ children: [pipe] }, { fixtures: [] }, { lengthM: NaN }, { diameterMm: 0 }]) {
    assert.throws(() => checkSupply({ ...pipe, ...change }, source), RangeError);
  }
  const cycle = { ...pipe };
  cycle.children = [cycle];
  assert.throws(() => checkSupply(cycle, source), RangeError);
});

test("hot and combined fixture weights, tank Hunter curve", () => {
  assert.equal(demand({ model: "ipc", side: "hot" }, ["basin"]).units, 0.5);
  assert.equal(demand({ model: "upc", side: "hot" }, ["bath"]).units, 3);
  const load = demand({ model: "upc", side: "combined" }, ["bath", "basin"]);
  assert.equal(load.flowLs, 9.4 * 0.0630901964);
  assert.throws(() => demand({ ...source, side: "hot" }, ["tank"]));
});

test("length increases loss and increasing bore preserves supply passes", () => {
  for (const resistance of [darcy, { method: "hazen", c: 120 }]) {
    for (const lengthM of [1, 10, 30, 100]) {
      let passed = false;
      for (let diameterMm = 8; diameterMm <= 80; diameterMm++) {
        const p = { ...pipe, resistance, lengthM, diameterMm };
        const loss = headLoss(0.2, p).lossM;
        assert.ok(headLoss(0.2, { ...p, lengthM: lengthM + 1 }).lossM > loss);
        const report = checkSupply(p, source);
        assert.ok(!passed || report.pass);
        passed = report.pass;
      }
      assert.ok(passed);
    }
  }
});

test("adding fixtures never reduces demand", () => {
  for (const model of ["en", "ipc", "upc"]) {
    const fixtures = [];
    let previous = 0;
    for (let i = 0; i < 20; i++) {
      fixtures.push(i % 3 ? "basin" : "bath");
      const { flowLs } = demand({ model, side: "cold" }, fixtures);
      assert.ok(flowLs >= previous);
      previous = flowLs;
    }
  }
  for (const system of ["I", "II", "III", "IV"]) {
    let previous = 0;
    for (let count = 1; count <= 100; count++) {
      const { flowLs } = waste(system, 0.5, Array(count).fill("basin"));
      assert.ok(flowLs >= previous);
      previous = flowLs;
    }
  }
});

test("EN 806-3 graph join and highest outlet", () => {
  const small = demand(source, Array(50).fill("basin"));
  const large = demand(source, ["bath", ...Array(46).fill("basin")]);
  assert.ok(large.flowLs > small.flowLs);
  assert.ok(Math.abs(large.flowLs - 0.93) < 0.04);
  assert.equal(demand(source, Array(300).fill("basin")).flowLs, 1.7);
});
