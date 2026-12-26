// Supply reports and deterministic property sweeps.
// Each branch declares its own geometry, limits and terminal pressure.
import test from "node:test";
import assert from "node:assert/strict";
import { checkSupply, demand, headLoss, waste } from "../dist/index.js";

const darcy = { method: "darcy", viscosityM2s: 1e-6, roughnessMm: 0.0015 };
const source = { model: "en", side: "cold", pressureKPa: 250, densityKgM3: 1000 };
const pipe = {
  id: "riser", diameterMm: 20, resistance: darcy, riseM: 1, elevationM: 1, lengthM: 5, minorK: 2,
  maxSpeedMs: 2, maxLossM: 4, children: [], fixtures: [{ outlet: "shower", minimumKPa: 100 }],
};

test("shared trunk, static lift and governing fixture", () => {
  const root = { ...pipe, fixtures: [], children: [
    { ...pipe, id: "high", riseM: 16, elevationM: 17 },
    { ...pipe, id: "low", riseM: -1, elevationM: 0 },
  ] };
  const { rows, taps, governing, pass } = checkSupply(root, source);
  assert.equal(pass, false);
  assert.equal(rows[0].units, 4);
  assert.deepEqual(governing.path, ["riser", "high"]);
  assert.equal(taps[1].pressurePass, true);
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
  assert.equal(demand({ model: "upcIpc", side: "hot" }, ["bath"]).units, 3);
  const load = demand({ model: "upcIpc", side: "combined" }, ["bath", "basin"]);
  assert.equal(load.flowLs, 9.4 * 0.0630901964);
  assert.throws(() => demand({ ...source, side: "hot" }, ["tank"]));
});

test("README flat, the pipe before the heater counts both sides", () => {
  const hot = ["shower", "basin", "bath", "sink"];
  const cold = [...hot, "tank"];
  for (const [side, outlets, units, flowLs] of [
    ["hot", hot, 9, "0.525"], ["cold", cold, 10, "0.544"], ["combined", cold, 10, "0.544"],
    ["cold", [...cold, ...hot], 19, "0.674"],
  ]) {
    const load = demand({ model: "en", side }, outlets);
    assert.deepEqual([load.units, load.flowLs.toFixed(3)], [units, flowLs]);
  }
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
  for (const model of ["en", "ipc", "upcIpc"]) {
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

test("EN 806-3 library-computed interpolation and highest outlet", () => {
  const small = demand(source, Array(50).fill("basin"));
  const large = demand(source, ["bath", ...Array(46).fill("basin")]);
  assert.ok(large.flowLs > small.flowLs);
  assert.ok(Math.abs(large.flowLs - 0.93) < 0.04);
  assert.equal(demand(source, Array(300).fill("basin")).flowLs, 1.7);
});

for (const [change, unit] of [
  [{ lengthM: 0 }, /lengthM.*m/],
  [{ diameterMm: 0.02 }, /mm/],
  [{ resistance: { ...darcy, viscosityM2s: 1.004e-9 } }, /m²\/s/],
  [{ resistance: { ...darcy, viscosityM2s: 0.001 } }, /m²\/s/],
]) {
  test("reject " + JSON.stringify(change), () => {
    assert.throws(() => checkSupply({ ...pipe, ...change }, source), unit);
  });
}

test("water density and viscosity bounds inclusive", () => {
  for (const densityKgM3 of [0.998, 1001]) {
    assert.throws(() => checkSupply(pipe, { ...source, densityKgM3 }), /kg\/m³/);
  }
  for (const densityKgM3 of [950, 1000]) {
    for (const viscosityM2s of [2e-7, 2e-6]) {
      checkSupply({ ...pipe, resistance: { ...darcy, viscosityM2s } }, { ...source, densityKgM3 });
    }
  }
});

test("pressure floor includes untapped high points and inlet", () => {
  const down = { ...pipe, id: "down", riseM: -15, elevationM: -6 };
  const up = { ...pipe, riseM: 9, elevationM: 9, fixtures: [], children: [down] };
  const low = { ...source, pressureKPa: 70 };
  const report = checkSupply(up, low);
  assert.equal(report.pass, false);
  assert.equal(report.rows[0].pressureOK, false);
  assert.equal(report.governing.pressurePass, true);
  assert.equal(checkSupply(up, { ...low, minimumKPa: -30 }).pass, true);
  assert.equal(checkSupply({ ...down, elevationM: -15 }, { ...low, minimumKPa: 80 }).pass, false);
});

test("governing fixture reports pressure only", () => {
  const result = checkSupply({ ...pipe, maxLossM: 0 }, source);
  assert.equal(result.governing.pressurePass, true);
  assert.equal("pass" in result.governing, false);
  assert.equal(result.pass, false);
});

test("IPC private 8 lb washer and hot-only dishwasher", () => {
  const ipc = { model: "ipc", side: "combined" };
  assert.equal(demand(ipc, ["washer", "dishwasher"]).units, 2.8);
  assert.equal(demand({ ...ipc, side: "hot" }, ["washer", "dishwasher"]).units, 2.4);
  assert.throws(() => demand({ ...ipc, side: "cold" }, ["dishwasher"]));
});

test("UPC 610.3 fixture units with the IPC E103.3(3) flush-tank demand curve", () => {
  const circuit = { model: "upcIpc", side: "combined" };
  assert.equal(demand(circuit, ["washer"]).units, 4);
  assert.equal(demand(circuit, ["dishwasher"]).units, 1.5);
  assert.equal(demand(circuit, ["washer", "dishwasher"]).flowLs, 10.7 * 0.0630901964);
  assert.throws(() => demand({ ...circuit, model: "upc" }, ["bath"]));
});

test("UPC uses only supplied chart samples, rounding up without extrapolation", () => {
  // Synthetic samples distinguish the two curves.
  const circuit = { model: "upc", side: "combined", upcTable: [[1, 2], [6, 11]] };
  assert.equal(demand(circuit, ["washer", "dishwasher"]).flowLs, 11 * 0.0630901964);
  assert.throws(() => demand(circuit, ["washer", "washer"]), /Outside UPC/);
  assert.throws(() => demand({ ...circuit, upcTable: [[4, 5], [3, 6]] }, ["washer"]), /Invalid UPC/);
});

test("UPC dishwasher counts in full on the hot side only", () => {
  for (const model of ["upc", "upcIpc"]) {
    const hot = { model, side: "hot", upcTable: [[1, 2], [6, 11]] };
    assert.equal(demand(hot, ["dishwasher"]).units, 1.5);
    assert.throws(() => demand({ ...hot, side: "cold" }, ["dishwasher"]), /hot water/);
  }
});

test("Hazen C is dimensionless and bounded", () => {
  const loss = c => headLoss(1, { ...pipe, resistance: { method: "hazen", c } });
  for (const c of [59, 171, 15000, NaN]) assert.throws(() => loss(c), /dimensionless/);
  for (const c of [60, 170]) assert.ok(loss(c).majorM > 0);
});

test("absolute roughness respects both the mm and bore limits", () => {
  const loss = (roughnessMm, diameterMm) =>
    headLoss(1, { ...pipe, diameterMm, resistance: { ...darcy, roughnessMm } });
  for (const value of [7, 0.8, -1, Infinity]) assert.throws(() => loss(value, 16), /mm/);
  assert.throws(() => loss(5.01, 200), /mm/);
  assert.ok(loss(5, 200).majorM > 0);
  assert.ok(loss(0, 16).majorM > 0);
});

test("rise agrees with signed outlet elevation relative to the source", () => {
  for (const elevationM of [3, -2, undefined, NaN]) {
    assert.throws(() => checkSupply({ ...pipe, riseM: -3, elevationM }, source), /elevationM.* m/);
  }
  const child = { ...pipe, id: "child", riseM: -1, elevationM: 1 };
  assert.throws(() => checkSupply({ ...pipe, children: [child] }, source), /elevationM.* m/);
});
