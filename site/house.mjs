// Two cold manifolds share one service. Each fixture has a direct drain to the stack.
// Supply lengths are developed lengths in metres. Only the upper manifold adds rise.
import { checkDrain, demand, frequency, headLoss, materials } from "../dist/index.js";

export const defaults = { pressure: 150, main: 25, branch: 16, open: [0, 5, 8, 10] };

/** @typedef {import("../dist/index.js").Outlet} Outlet */
/** @type {[string, Outlet, number, number][]} */
const runs = [
  ["Main shower", "shower", 8, 100],
  ["Main basin", "basin", 5, 70],
  ["Main WC", "tank", 4, 50],
  ["Bath", "bath", 6, 80],
  ["Hall shower", "shower", 4, 100],
  ["Hall basin", "basin", 3, 70],
  ["Hall WC", "tank", 3, 50],
  ["Second basin", "basin", 6, 70],
  ["Kitchen sink", "sink", 6, 80],
  ["Dishwasher", "dishwasher", 5, 100],
  ["Washer", "washer", 7, 100],
  ["Utility sink", "sink", 7, 80],
  ["Guest shower", "shower", 5, 100],
  ["Guest basin", "basin", 3, 70],
  ["Guest WC", "tank", 4, 50],
];

const waste = {
  shower: "shower", basin: "basin", tank: "wc6", bath: "bath",
  sink: "sink", dishwasher: "dishwasher", washer: "washer6kg",
};

/** @param {typeof runs[number]} run
 *  @returns {import("../dist/index.js").Branch} */
function drain([id, outlet]) {
  const dn = outlet === "tank" ? 100 : 50;
  return {
    id, kind: "branch", fixtures: [/** @type {import("../dist/index.js").Appliance} */ (waste[outlet])],
    children: [], dn, diameterMm: dn - 4, maxSpeedMs: 3, lengthM: 3,
    gradientPct: 2, bends90: 1, directionChangeDeg: 90, dropM: 0, ventDn: 0,
  };
}

/** @param {number} flow
 *  @param {number} diameterMm
 *  @param {number} lengthM */
function pipe(flow, diameterMm, lengthM) {
  if (!flow) return { speedMs: 0, lossM: 0 };
  return headLoss(flow, {
    diameterMm, lengthM, minorK: 2,
    resistance: { method: "hazen", c: materials.copper.c },
  });
}

/** @param {typeof defaults} settings */
export function solve({ pressure, main, branch, open }) {
  const drainage = checkDrain({
    id: "stack", kind: "stack", fixtures: [], children: runs.map(drain),
    dn: 100, diameterMm: 96, maxSpeedMs: 3, swept: true, secondaryDn: 0, stackVentDn: 100,
  }, "I", frequency.intermittent);
  const circuit = /** @type {const} */ ({ model: "en", side: "cold" });
  const flows = runs.map(([, outlet], i) => open.includes(i) ? demand(circuit, [outlet]).flowLs : 0);
  const total = flows.reduce((a, b) => a + b);
  const service = pipe(total, main, 12);
  const riser = pipe(flows.slice(0, 8).reduce((a, b) => a + b), main, 5);
  const kPaPerM = 998 * 9.80665 / 1000;
  const taps = runs.map(([name, , length, min], i) => {
    const line = pipe(flows[i], branch, length);
    const head = service.lossM + (i < 8 ? 3 + riser.lossM : 0) + line.lossM;
    const kPa = pressure - head * kPaPerM;
    const dn = drainage.rows[i].selectedDn;
    return { i, name, min, kPa, low: kPa < min, speed: line.speedMs, dn };
  });
  return {
    total, stack: drainage.rows.at(-1)?.selectedDn, low: taps.filter(t => t.low).length,
    floors: [
      { name: "Upper", speed: riser.speedMs, taps: taps.slice(0, 8) },
      { name: "Ground", speed: service.speedMs, taps: taps.slice(8) },
    ],
  };
}
