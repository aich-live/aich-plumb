// Clause 6 sizing boundaries for residential branches and stacks.
// Distinguish calculated flow from the single-appliance floor.
import test from "node:test";
import assert from "node:assert/strict";
import { checkDrain, frequency, waste } from "../dist/index.js";

const branch = {
  id: "bath", kind: "branch", fixtures: ["bath"], children: [], lengthM: 4, bends90: 1,
  directionChangeDeg: 90, dropM: 0, gradientPct: 1, dn: 50, diameterMm: 46, maxSpeedMs: 3, ventDn: 0,
};
const stack = {
  id: "soil", kind: "stack", fixtures: [], children: [branch], swept: false,
  dn: 100, stackVentDn: 100, secondaryDn: 0, diameterMm: 104, maxSpeedMs: 3,
};
const check = (pipe, system = "I") => checkDrain(pipe, system, frequency.intermittent);

test("Table 2 and single-appliance minimum", () => {
  const { qwwLs, flowLs } = waste("I", 0.5, ["bath"]);
  assert.equal(qwwLs, 0.5 * Math.sqrt(0.8));
  assert.equal(flowLs, 0.8);
  assert.equal(check(branch).governing.selectedDn, 50);
  assert.equal(check(branch).pass, true);
});

for (const [system, shower, gullies] of [
  ["I", 0.6, [0.8, 1.5, 2]],
  ["II", 0.4, [0.9, 0.9, 1.2]],
  ["III", 0.4, [undefined, undefined, undefined]],
  ["IV", 0.4, [0.6, 1, 1.3]],
]) {
  for (const [index, gully] of ["floorGully50", "floorGully70", "floorGully100"].entries()) {
    const units = gullies[index];
    test(`System ${system} ${gully} alone`, () => {
      const load = () => waste(system, frequency.intermittent, [gully]);
      if (units === undefined) assert.throws(load, /Unsupported System III appliance/);
      else assert.equal(load().totalDu, units);
    });

    test(`System ${system} ${gully} and shower on one branch`, () => {
      const run = () => check({ ...branch, fixtures: [gully, "shower"] }, system);
      if (units === undefined) assert.throws(run, /Unsupported System III appliance/);
      else assert.equal(run().governing.totalDu, units + shower);
    });
  }
}

test("length, gradient and branch ventilation limits", () => {
  assert.equal(check({ ...branch, lengthM: 4.01 }).pass, false);
  assert.equal(check(branch, "II").pass, false);
  const vented = { ...branch, gradientPct: 0.5, lengthM: 10, dn: 60, ventDn: 40 };
  assert.equal(check(vented).pass, true);
  assert.equal(check({ ...vented, ventDn: 30 }).pass, false);
  assert.equal(check({ ...vented, lengthM: 11 }).pass, false);
});

test("WC restrictions and governing path", () => {
  const wc = { ...branch, fixtures: ["wc6"], dn: 80, diameterMm: 76 };
  const report = check({ ...stack, children: [wc] });
  assert.equal(report.pass, false);
  assert.deepEqual(report.governing.path, ["soil", "bath"]);
  assert.equal(report.governing.selectedDn, 90);
  assert.throws(() => check({ ...stack, fixtures: ["wc6"] }, "IV"));
});

test("stack table selection and ventilation", () => {
  const loaded = { ...stack, fixtures: Array(36).fill("wc6") };
  assert.equal(check(loaded).pass, false);
  assert.equal(check(loaded).governing.selectedDn, 125);
  assert.equal(check({ ...loaded, swept: true }).pass, true);
  assert.equal(check({ ...loaded, secondaryDn: 50 }).pass, true);
  assert.equal(check({ ...loaded, secondaryDn: 40 }).pass, false);
  assert.equal(check({ ...stack, stackVentDn: 80 }).pass, false);
});

test("System III uses appliance limits", () => {
  const pipe = { ...branch, gradientPct: 1.8, dn: 40, diameterMm: 38 };
  assert.equal(check(pipe, "III").pass, true);
  assert.equal(check({ ...pipe, gradientPct: 10 }, "III").pass, false);
  assert.throws(() => check({ ...pipe, fixtures: ["bath", "sink"] }, "III"));
});

const single = { ...branch, dn: 40, gradientPct: 2 };
test("System III vent diameter gates relaxed geometry", () => {
  const run = { ...single, dropM: 2, ventDn: 1 };
  assert.equal(check(run, "III").pass, false);
  assert.equal(check({ ...run, ventDn: 25 }, "III").pass, true);
  assert.equal(check({ ...run, ventDn: 25, bends90: 6 }, "III").pass, false);
  assert.equal(check({ ...run, ventDn: 32, lengthM: 16 }, "III").pass, true);
});

for (const appliance of ["washer6kg", "washer12kg", "wc9"]) {
  test("System III excludes " + appliance, () => {
    const fixtures = [appliance];
    assert.throws(() => check({ ...stack, children: [], fixtures }, "III"), /System III/);
    assert.throws(() => check({ ...single, fixtures }, "III"), /System III/);
  });
}

test("swept requires a boolean", () => {
  assert.throws(() => check({ ...stack, swept: "false" }), /boolean/);
});

test("Table 3 frequency only", () => {
  assert.throws(() => checkDrain(branch, "I", 0.6), /Table 3/);
  for (const k of Object.values(frequency)) assert.ok(waste("I", k, ["bath"]).flowLs);
});

for (const [system, dn, fixture] of [["II", 100, "wc6"], ["III", 50, "bath"]]) {
  test("unlisted branch size in " + system, () => {
    const report = check({ ...single, dn, fixtures: [fixture] }, system);
    assert.equal(report.governing.status, "outside table range");
    assert.equal(report.pass, null);
  });
}

test("diagnose OD instead of DN", () => {
  assert.throws(() => check({ ...stack, dn: 110 }), /DN 100/);
});

test("a definite failure governs over an unlisted size", () => {
  const bath = { ...branch, gradientPct: 2 };
  const tree = { ...stack, children: [bath] };
  assert.equal(check(tree, "III").pass, null);
  assert.equal(check({ ...tree, stackVentDn: 50 }, "III").pass, false);
});

test("System III sizes the vent independently of drain geometry", () => {
  const run = { ...single, ventDn: 25 };
  const row = change => check({ ...run, ...change }, "III").governing;
  assert.equal(row({ ventLengthM: 16 }).pass, false);
  assert.equal(row({ ventBends90: 6 }).requiredVentDn, 32);
  const short = row({ lengthM: 16, bends90: 6, ventLengthM: 15, ventBends90: 5 });
  assert.equal(short.pass, true);
  assert.match(short.basis, /vent run/);
  assert.match(row({}).basis, /drain branch/);
  assert.equal(row({ lengthM: 16, ventBends90: 0 }).requiredVentDn, 32);
  assert.throws(() => row({ ventLengthM: NaN }), /ventLengthM.* m/);
  assert.throws(() => row({ ventBends90: 1.5 }), /bend count/);
});
