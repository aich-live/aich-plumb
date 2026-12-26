// Flow with a free surface against published values, and against the full pipe.
// test/data/part-full.json names each source, how its values were picked and what is left out.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { headLoss, partFullFlow } from "../dist/index.js";

const data = JSON.parse(readFileSync(new URL("data/part-full.json", import.meta.url), "utf8"));
const drain = { diameterMm: 101, gradientPct: 1, roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.5 };

/** The tolerance is a share of the printed value beyond half of its last digit. */
function matches(calculated, printed, tolerancePct, label) {
  const half = 0.5 * 10 ** -(printed.split(".")[1]?.length ?? 0);
  const limit = half + Number(printed) * tolerancePct / 100;
  assert.ok(Math.abs(calculated - printed) <= limit, `${label}: ${calculated}, printed ${printed}`);
}

function maker({ roughnessMm, viscosityM2s, tolerancePct, flowLs, speedMs = [] }) {
  const check = (rows, key) => rows.forEach(([, diameterMm, gradientPct, filling, printed]) => {
    const flow = partFullFlow({ diameterMm, gradientPct, filling, roughnessMm, viscosityM2s });
    matches(flow[key], printed, tolerancePct, `${key} ${diameterMm} mm ${gradientPct} % ${filling}`);
  });
  check(flowLs, "capacityLs");
  check(speedMs, "speedMs");
}

test("Geberit, 76 values at a stated roughness of 1.0 mm", () => {
  assert.equal(data.geberit.flowLs.length + data.geberit.speedMs.length, 76);
  maker(data.geberit);
});

test("Düker, 24 flows at three fillings", () => {
  assert.equal(data.dueker.flowLs.length, 24);
  maker(data.dueker);
});

test("NBS Monograph 86, 14 measured flows of drains that are just full", () => {
  const { measured, viscosityM2s, tolerancePct } = data.nbs;
  let count = 0;
  for (const [material, boreIn, roughness, flows] of measured) {
    for (const [sixteenths, gallons] of flows) {
      const { capacityLs } = partFullFlow({ diameterMm: boreIn * 25.4, gradientPct: sixteenths / 16 / 12 * 100,
        roughnessMm: roughness * 1e-4 * 304.8, viscosityM2s, filling: 1 });
      const deviation = 100 * (capacityLs / (gallons * 0.0630901964) - 1);
      assert.ok(Math.abs(deviation) <= tolerancePct, `${material} ${boreIn} in: ${deviation} %`);
      count++;
    }
  }
  assert.equal(count, 14);
});

test("Approved Document H, table 6, bores of 75 and 100 mm", () => {
  const { rows, filling, roughnessMm, viscosityM2s, tolerancePct } = data.approvedDocumentH;
  assert.equal(rows.length, 4);
  for (const [diameterMm, fall, flowLs] of rows) {
    const { capacityLs } = partFullFlow({ diameterMm, gradientPct: 100 / fall, filling, roughnessMm, viscosityM2s });
    assert.ok(Math.abs(100 * (capacityLs / flowLs - 1)) <= tolerancePct, `${diameterMm} mm 1:${fall}: ${capacityLs}`);
  }
});

test("a full section loses the head that headLoss gives", () => {
  for (const diameterMm of [50, 101, 300]) {
    for (const gradientPct of [0.5, 2, 10]) {
      const section = { ...drain, diameterMm, gradientPct, filling: 1 };
      const { lossM } = headLoss(partFullFlow(section).capacityLs, { diameterMm, lengthM: 100, minorK: 0,
        resistance: { method: "darcy", roughnessMm: 1, viscosityM2s: section.viscosityM2s } });
      assert.ok(Math.abs(lossM / gradientPct - 1) < 1e-9, `${diameterMm} mm ${gradientPct} %: ${lossM}`);
    }
  }
});

test("half full carries half of the full flow at the same speed", () => {
  const half = partFullFlow(drain);
  const full = partFullFlow({ ...drain, filling: 1 });
  assert.ok(Math.abs(half.capacityLs * 2 / full.capacityLs - 1) < 1e-12);
  assert.ok(Math.abs(half.speedMs / full.speedMs - 1) < 1e-12);
  assert.ok(Math.abs(half.hydraulicRadiusMm - 101 / 4) < 1e-12);
});

test("the largest flow lies near a filling of 0.94", () => {
  const flow = filling => partFullFlow({ ...drain, filling }).capacityLs;
  let best = 0.5;
  for (let filling = 0.5; filling <= 1; filling += 0.001) if (flow(filling) > flow(best)) best = filling;
  assert.ok(best > 0.93 && best < 0.95, `${best}`);
  assert.ok(flow(best) / flow(1) > 1.07 && flow(best) / flow(1) < 1.08);
});

test("capacity rises with bore, gradient and filling and falls with roughness", () => {
  const { capacityLs } = partFullFlow(drain);
  const other = change => partFullFlow({ ...drain, ...change }).capacityLs;
  assert.ok(other({ diameterMm: 103 }) > capacityLs);
  assert.ok(other({ gradientPct: 1.1 }) > capacityLs);
  assert.ok(other({ filling: 0.55 }) > capacityLs);
  assert.ok(other({ roughnessMm: 1.1 }) < capacityLs);
  assert.ok(other({ viscosityM2s: 1.0e-6 }) > capacityLs);
});

for (const [name, change, message] of [
  ["no bore", { diameterMm: undefined }, /diameterMm/],
  ["a bore of 0", { diameterMm: 0 }, /diameterMm/],
  ["no gradient", { gradientPct: undefined }, /gradientPct/],
  ["a level drain", { gradientPct: 0 }, /gradientPct/],
  ["a rising drain", { gradientPct: -1 }, /gradientPct/],
  ["1:80 given as 80", { gradientPct: 80 }, /1\.25 for 1:80/],
  ["no roughness", { roughnessMm: undefined }, /roughnessMm of a drain in use, such as 1\.0 mm, not of a new pipe/],
  ["a roughness of 0", { roughnessMm: 0 }, /roughnessMm of a drain in use/],
  ["a roughness in m", { roughnessMm: 6 }, /roughnessMm/],
  ["a roughness above 5 % of the bore", { diameterMm: 50, roughnessMm: 3 }, /5% of the bore/],
  ["no viscosity", { viscosityM2s: undefined }, /viscosity/],
  ["a viscosity in mm²/s", { viscosityM2s: 1.3 }, /viscosity/],
  ["no filling", { filling: undefined }, /filling/],
  ["an empty drain", { filling: 0 }, /filling/],
  ["a filling in percent", { filling: 50 }, /filling/],
  ["a filling that is not a number", { filling: NaN }, /filling/],
  ["a flow that is not turbulent", { gradientPct: 0.0001 }, /Reynolds number/],
]) {
  test(`refuses ${name}`, () => {
    assert.throws(() => partFullFlow({ ...drain, ...change }), error => {
      assert.ok(error instanceof RangeError);
      assert.match(error.message, message);
      return true;
    });
  });
}
