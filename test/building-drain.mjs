// A building drain takes stacks, branches and other drains.
// The limits in these inputs are examples and not advice.
import test from "node:test";
import assert from "node:assert/strict";
import { checkBuildingDrain, checkDrain, frequency, materials, partFullFlow, waste } from "../dist/index.js";

const k = frequency.intermittent;
const branch = (id, fixtures, dn = 100) => ({ kind: "branch", id, fixtures, children: [], dn, diameterMm: dn,
  maxSpeedMs: 3, lengthM: 3, gradientPct: 2, bends90: 1, directionChangeDeg: 90, dropM: 0, ventDn: 0 });
const stack = (id, children, change) => ({ kind: "stack", id, fixtures: [], children, dn: 100, diameterMm: 101,
  maxSpeedMs: 3, swept: true, stackVentDn: 100, secondaryDn: 0, ...change });
const drain = (id, children, change) => ({ kind: "building drain", id, fixtures: [], children, dn: 100,
  diameterMm: 101, gradientPct: 1, roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.5, continuousLs: 0,
  pumpedLs: 0, minSpeedMs: 0.5, minSpeedAt: "filling", maxSpeedMs: 2.5, minGradientPct: 0.5, ...change });
const flat = id => stack(id, [branch(`${id} wc`, ["wc6"]), branch(`${id} bath`, ["basin"], 50),
  branch(`${id} shower`, ["shower"], 50)]);
const check = (root, system = "I") => checkBuildingDrain(root, system, k);
const only = change => check(drain("main", [flat("a")], change)).rows[0];

test("one stack: flow, capacity, filling and both speeds", () => {
  const { rows: [row], stacks, governing, pass } = check(drain("main", [flat("a")]));
  assert.equal(row.flowLs, 2);
  assert.ok(Math.abs(row.capacityLs - 2.86) < 0.005, `${row.capacityLs}`);
  assert.equal(row.utilization, 2 / row.capacityLs);
  assert.ok(Math.abs(row.filling - 0.4086) < 0.0001, `${row.filling}`);
  assert.ok(Math.abs(row.speedMs - 0.65) < 0.005, `${row.speedMs}`);
  assert.ok(Math.abs(row.speedAtFillingMs - 0.71) < 0.005, `${row.speedAtFillingMs}`);
  assert.deepEqual([row.status, row.pass, row.reasons, row.path], ["pass", true, [], ["main"]]);
  assert.deepEqual([stacks.length, stacks[0].rows.length, pass], [1, 4, true]);
  assert.ok(governing.pass);
});

test("the filling found for a flow gives that flow and speed back", () => {
  for (const pumpedLs of [0, 0.3, 0.86, 3]) {
    for (const diameterMm of [96, 107.8]) {
      const row = only({ pumpedLs, diameterMm });
      const back = partFullFlow({ diameterMm, gradientPct: 1, roughnessMm: 1, viscosityM2s: 1.307e-6,
        filling: row.filling });
      assert.ok(Math.abs(back.capacityLs / row.flowLs - 1) < 1e-9, `${back.capacityLs} vs ${row.flowLs}`);
      assert.equal(back.speedMs, row.speedMs);
    }
  }
});

test("discharge units are added before the root, across stacks and drains", () => {
  const flats = Array.from({ length: 9 }, (_, i) => flat(`flat ${i}`));
  const upper = drain("upper", flats.slice(0, 4));
  const { rows } = check(drain("main", [upper, ...flats.slice(4)], { fixtures: ["floorGully50"] }));
  const all = waste("I", k, [...Array(9).fill(["wc6", "basin", "shower"]).flat(), "floorGully50"]);
  assert.deepEqual(rows.map(row => row.path), [["main", "upper"], ["main"]]);
  assert.ok(Math.abs(rows[1].totalDu - all.totalDu) < 1e-12);
  assert.ok(Math.abs(rows[1].flowLs - all.flowLs) < 1e-12);
  assert.ok(rows[1].flowLs < 2 * rows[0].flowLs);
});

test("continuous and pumped flow come on top of the largest appliance, and go on downstream", () => {
  const upper = drain("upper", [flat("a")], { continuousLs: 0.2, pumpedLs: 0.1 });
  const { rows: [above, below] } = check(drain("main", [upper], { continuousLs: 0.05, pumpedLs: 0.25 }));
  assert.ok(above.qwwLs < 2);
  assert.ok(Math.abs(above.flowLs - 2.3) < 1e-12);
  assert.ok(Math.abs(below.flowLs - 2.6) < 1e-12);
  assert.ok(Math.abs(below.continuousLs - 0.25) < 1e-12);
  assert.ok(Math.abs(below.pumpedLs - 0.35) < 1e-12);
});

test("a flow above the capacity fails, with a depth only where there is one", () => {
  const over = only({ pumpedLs: 1 });
  assert.deepEqual([over.status, over.pass, over.reasons], ["fail", false, ["capacity"]]);
  assert.ok(over.utilization > 1 && over.filling > 0.5 && over.filling < 0.93);
  const full = only({ pumpedLs: 5 });
  assert.deepEqual([full.reasons, full.filling, full.speedMs], [["capacity"], null, null]);
});

test("minSpeedAt names the speed that has to reach the minimum", () => {
  const wide = { dn: 150, diameterMm: 152, minSpeedMs: 0.7 };
  const table = only({ ...wide, minSpeedAt: "filling" });
  const flow = only({ ...wide, minSpeedAt: "flow" });
  assert.deepEqual([table.pass, table.reasons], [true, []]);
  assert.deepEqual([flow.pass, flow.reasons], [false, ["speed below minimum"]]);
  assert.ok(Math.abs(flow.speedMs - 0.63) < 0.005 && Math.abs(flow.speedAtFillingMs - 0.94) < 0.005);
  assert.equal(table.speedMs, flow.speedMs);
  assert.deepEqual(table.limits, { filling: 0.5, minSpeedMs: 0.7, minSpeedAt: "filling", maxSpeedMs: 2.5,
    minGradientPct: 0.5 });
});

test("a flow just below the capacity at a filling above 0.93 still has a speed to compare", () => {
  const section = { diameterMm: 101, gradientPct: 1, roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.94 };
  const pumpedLs = partFullFlow(section).capacityLs * (1 - 1e-9) - 2;
  const row = only({ filling: 0.94, pumpedLs, minSpeedAt: "flow", minSpeedMs: 2 });
  assert.equal(row.filling, 0.94);
  assert.deepEqual(row.reasons, ["speed below minimum"]);
});

test("the higher of the two speeds has to stay below the maximum", () => {
  const steep = only({ gradientPct: 15 });
  assert.ok(steep.speedMs < 2.5 && steep.speedAtFillingMs > 2.5);
  assert.deepEqual(steep.reasons, ["speed above maximum"]);
  assert.equal(steep.speedRatio, steep.speedAtFillingMs / 2.5);
});

test("a limit that is not stated is named, and the others still decide", () => {
  assert.deepEqual(only({}).limitsNotSet, []);
  const steep = only({ gradientPct: 15, maxSpeedMs: null });
  assert.ok(steep.speedAtFillingMs > 2.5);
  assert.deepEqual([steep.pass, steep.limitsNotSet], [true, ["highest speed"]]);
  assert.deepEqual([steep.speedRatio, steep.limits.maxSpeedMs], [null, null]);
  const none = only({ minSpeedMs: 0, maxSpeedMs: null, minGradientPct: 0 });
  assert.deepEqual([none.pass, none.limitsNotSet], [true, ["least speed", "highest speed", "least gradient"]]);
  assert.deepEqual(only({ pumpedLs: 5, maxSpeedMs: null }).reasons, ["capacity"]);
});

test("a mistyped highest speed is refused and does not switch the limit off", () => {
  const { maxSpeedMs, ...rest } = drain("main", [flat("a")], { gradientPct: 15 });
  assert.throws(() => check({ ...rest, maxSpeedMS: maxSpeedMs }), /maxSpeedMs above 0 in m\/s, or null/);
});

test("gradient below the stated minimum, and a drain narrower than what enters it", () => {
  assert.deepEqual(only({ minGradientPct: 1.25 }).reasons, ["gradient below minimum"]);
  const narrow = check(drain("main", [flat("a")], { dn: 90, diameterMm: 81.4, gradientPct: 3 }));
  assert.deepEqual(narrow.rows[0].reasons, ["DN below a pipe that enters"]);
  const wider = drain("upper", [flat("a")], { dn: 125, diameterMm: 115 });
  assert.deepEqual(check(drain("main", [wider])).rows[1].reasons, ["DN below a pipe that enters"]);
  const both = only({ minGradientPct: 1.25, pumpedLs: 5 });
  assert.deepEqual(both.reasons, ["capacity", "gradient below minimum"]);
});

test("a stack or branch that fails or is unknown decides the whole tree", () => {
  const bad = check(drain("main", [stack("a", flat("a").children, { stackVentDn: 0 })]));
  assert.equal(bad.rows[0].pass, true);
  assert.equal(bad.pass, false);
  assert.deepEqual(bad.governing.path, ["a"]);
  const unknown = check(drain("main", [branch("wc", ["wc6"])]), "II");
  assert.deepEqual([unknown.rows[0].pass, unknown.stacks[0].pass, unknown.pass], [true, null, null]);
});

test("stacks are checked as checkDrain checks them", () => {
  const { stacks } = check(drain("main", [flat("a"), branch("sink", ["sink"], 50)]));
  assert.deepEqual(stacks, [checkDrain(flat("a"), "I", k), checkDrain(branch("sink", ["sink"], 50), "I", k)]);
});

test("System IV: a waste stack and a soil stack enter one drain", () => {
  const soil = stack("soil", [branch("wc", ["wc6"])]);
  const grey = stack("grey", [branch("basin", ["basin"], 50)]);
  const { rows, pass } = check(drain("main", [soil, grey]), "IV");
  assert.equal(rows[0].totalDu, 2.3);
  assert.equal(pass, true);
  assert.throws(() => check(drain("main", [stack("both", [...soil.children, ...grey.children])]), "IV"), RangeError);
});

test("no answer for a flow that is not turbulent", () => {
  const slow = only({ gradientPct: 0.02, dn: 1000, diameterMm: 1000, minGradientPct: 0, minSpeedMs: 0,
    fixtures: [] });
  assert.equal(slow.pass, true);
  const thin = check(drain("main", [], { fixtures: ["basin"], gradientPct: 0.001, dn: 1000, diameterMm: 1000,
    minGradientPct: 0, minSpeedMs: 0 })).rows[0];
  assert.deepEqual([thin.status, thin.pass, thin.reasons, thin.filling, thin.speedMs],
    ["outside formula range", null, ["outside formula range"], null, null]);
  const small = check(drain("main", [], { fixtures: ["basin"], gradientPct: 0.0001, minGradientPct: 0 })).rows[0];
  assert.deepEqual([small.pass, small.capacityLs, small.speedAtFillingMs, small.reasons],
    [null, null, null, ["outside formula range"]]);
});

for (const [name, change, message] of [
  ["the roughness of a new pipe", { roughnessMm: materials.pvc.roughnessMm }, /of a drain in use.*not of a new pipe/],
  ["no roughness", { roughnessMm: undefined }, /of a drain in use.*not of a new pipe/],
  ["an outside diameter as the bore", { diameterMm: 110 }, /inside diameter/],
  ["DN 110", { dn: 110 }, /DN 100/],
  ["no DN", { dn: undefined }, /finite/],
  ["no filling", { filling: undefined }, /filling/],
  ["no continuous flow", { continuousLs: undefined }, /continuousLs/],
  ["no pumped flow", { pumpedLs: undefined }, /pumpedLs/],
  ["a negative pumped flow", { pumpedLs: -1 }, /pumpedLs/],
  ["no least speed", { minSpeedMs: undefined }, /minSpeedMs/],
  ["no place for the least speed", { minSpeedAt: undefined }, /minSpeedAt/],
  ["no highest speed", { maxSpeedMs: undefined }, /maxSpeedMs.*null/],
  ["a highest speed of 0", { maxSpeedMs: 0 }, /maxSpeedMs.*null/],
  ["an endless highest speed", { maxSpeedMs: Infinity }, /maxSpeedMs.*null/],
  ["no least gradient", { minGradientPct: undefined }, /minGradientPct/],
  ["another kind", { kind: "drain" }, /kind/],
  ["an ID that a stack has", { id: "a" }, /repeated pipe ID/],
]) {
  test(`refuses ${name}`, () => {
    assert.throws(() => only(change), error => error instanceof RangeError && message.test(error.message));
  });
}

test("a WC enters as a branch, where the table gives its least DN, and not in the drain's fixtures", () => {
  const narrow = { dn: 70, diameterMm: 69, gradientPct: 6 };
  for (const system of ["I", "II", "III", "IV"]) {
    for (const wc of ["wc6", "wc7_5", ...(system === "III" ? [] : ["wc9"])]) {
      const own = drain("main", [], { ...narrow, fixtures: [wc] });
      assert.throws(() => check(own, system), error => error instanceof RangeError && /WC as a branch/.test(error.message));
      const { rows: [row], stacks: [entering], pass } = check(drain("main", [branch("wc", [wc], 70)], narrow), system);
      assert.deepEqual([row.pass, entering.pass, pass], [true, false, false], `${system} ${wc}`);
    }
  }
  const upper = drain("upper", [], { fixtures: ["basin", "wc6"] });
  assert.throws(() => check(drain("main", [flat("a"), upper])), /WC as a branch/);
});

test("refuses an empty drain, a wrong factor and a stack as the root", () => {
  assert.throws(() => check(drain("main", [])), /Empty terminal pipe/);
  const empty = drain("empty", []);
  assert.throws(() => check(empty), /Empty terminal pipe/);
  assert.throws(() => check(drain("main", [flat("a"), empty])), /Empty terminal pipe/);
  assert.throws(() => checkBuildingDrain(drain("main", [flat("a")]), "I", 0.6), /Table 3/);
  assert.throws(() => check(drain("main", [flat("a")]), "V"), RangeError);
  assert.throws(() => check(flat("a")), /kind/);
});

test("published bores pass the outside diameter check, and some outside diameters are not caught", () => {
  const outside = [[70, 75], [90, 90], [125, 125], [150, 160]];
  for (const [dn, diameterMm] of [[80, 85.4], [100, 107.8], [250, 266.6], ...outside]) {
    assert.doesNotThrow(() => check(drain("main", [branch("sink", ["sink"], 50)], { dn, diameterMm })));
  }
});

test("a terminal drain can carry a pump, continuous flow or both with no appliances", () => {
  for (const [pumpedLs, continuousLs] of [[2, 0], [0, 0.75], [1, 0.5]]) {
    const plant = drain("plant", [], { pumpedLs, continuousLs });
    const { rows: [row], stacks, pass } = check(plant);
    assert.deepEqual([row.totalDu, row.qwwLs, row.flowLs], [0, 0, pumpedLs + continuousLs]);
    assert.deepEqual([row.pumpedLs, row.continuousLs, stacks, pass], [pumpedLs, continuousLs, [], true]);
    const { rows: [above, below] } = check(drain("main", [flat("a"), plant]));
    assert.equal(above.flowLs, row.flowLs);
    assert.deepEqual(below, only({ pumpedLs, continuousLs }));
  }
});

test("independent sources accumulate once through intermediate drains without units", () => {
  const a = drain("first", [], { continuousLs: 0.5 });
  const b = drain("second", [], { pumpedLs: 2 });
  const pipe = drain("outlet", [drain("join", [a, b])], { pumpedLs: 1 });
  const { rows, governing, pass } = check(pipe);
  assert.deepEqual(rows.map(r => r.flowLs), [0.5, 2, 2.5, 3.5]);
  assert.ok(rows.every(r => r.qwwLs === 0 && r.totalDu === 0));
  assert.deepEqual(governing.path, ["outlet"]);
  assert.equal(pass, false);
});

test("a source without appliances still checks system, factor, flows and child kind", () => {
  const pump = drain("pump", [], { pumpedLs: 1 });
  assert.throws(() => check(pump, "V"), RangeError);
  assert.throws(() => checkBuildingDrain(pump, "I", 0.6), /Table 3/);
  for (const value of [undefined, NaN, Infinity, -1, "1"]) {
    assert.throws(() => check({ ...pump, continuousLs: value }), /continuousLs/);
    assert.throws(() => check({ ...pump, continuousLs: 1, pumpedLs: value }), /pumpedLs/);
  }
  const empty = { ...branch("branch", []), pumpedLs: 1 };
  assert.throws(() => check(drain("main", [empty])), /Empty terminal pipe/);
});

test("diversity applies to appliances only when two stacks meet separate sources", () => {
  const pump = drain("pump", [], { pumpedLs: 0.5 });
  const cooling = drain("cooling", [], { continuousLs: 0.25 });
  const a = drain("east", [flat("a"), pump]);
  const b = drain("west", [cooling, flat("b")]);
  const direct = drain("main", [flat("a"), flat("b")], { pumpedLs: 0.5, continuousLs: 0.25 });
  const ref = check(direct).rows.at(-1);
  for (const children of [[a, b], [b, a]]) {
    const { rows, stacks } = check(drain("main", children));
    const outlet = rows.at(-1);
    assert.deepEqual(outlet, ref);
    assert.equal(stacks.length, 2);
    assert.equal(outlet.totalDu, 2 * only({}).totalDu);
    assert.equal(outlet.qwwLs, k * Math.sqrt(outlet.totalDu));
    assert.equal(outlet.flowLs, Math.max(outlet.qwwLs, 2) + 0.75);
  }
  assert.throws(() => check(drain("main", [a, pump])), /repeated pipe ID/);
});
