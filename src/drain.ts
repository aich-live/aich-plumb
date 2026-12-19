// Gravity drainage screening under EN 12056-2 clauses 6.2–6.5.
// Direct branches represent the complete run from traps to a stack.
import { lengthM, positive, velocity } from "./hydraulics.js";
import { traverse, type Tree } from "./tree.js";
import {
  frequency, branches, limits, singleIII, stacks, du, systems, branchAir, stackAir,
  type System, type Appliance, type Size,
} from "./tables.js";

interface Base extends Tree<Drain, Appliance> {
  dn: number;
  diameterMm: number;
  maxSpeedMs: number;
}

export interface Branch extends Base {
  kind: "branch";
  children: readonly [];
  lengthM: number;
  gradientPct: number;
  bends90: number;
  directionChangeDeg: number;
  dropM: number;
  ventDn: number;
  ventLengthM?: number;
  ventBends90?: number;
}

export interface Stack extends Base {
  kind: "stack";
  swept: boolean;
  stackVentDn: number;
  secondaryDn: number;
}

export type Drain = Branch | Stack;

export function waste(system: System, k: number, fixtures: readonly Appliance[]) {
  const index = systems.indexOf(system);
  if (index < 0 || !fixtures.length) throw new RangeError("Missing system or fixtures");
  if (!Object.values(frequency).includes(k)) throw new RangeError("Expected K from Table 3");
  if (system === "III" && !fixtures.every(isSupportedIII)) {
    throw new RangeError("Unsupported System III appliance");
  }
  const units = fixtures.map(f => positive(du[f]?.[index]!));
  const totalDu = positive(units.reduce((a, b) => a + b));
  const qwwLs = positive(positive(k) * Math.sqrt(totalDu));
  const flowLs = Math.max(qwwLs, ...units);
  return { totalDu, qwwLs, flowLs };
}

function stackOptions(pipe: Stack, system: System, toilets: number): Size[] {
  if (typeof pipe.swept !== "boolean") throw new TypeError("Expected boolean swept");
  const minimum = toilets ? (system === "II" ? 80 : 100) : 0;
  const secondary = positive(pipe.secondaryDn, true) > 0;
  return stacks.filter(([dn]) => dn >= minimum).map(([dn, a, b, vent, c, d]) => {
    const capacity = secondary ? (pipe.swept ? d : c) : (pipe.swept ? b : a);
    return [dn, capacity, secondary ? vent : 0];
  });
}

function checkGeometry(pipe: Branch) {
  lengthM(pipe.lengthM);
  positive(pipe.gradientPct);
  positive(pipe.dropM, true);
  positive(pipe.ventDn, true);
  positive(pipe.directionChangeDeg, true);
  if (!Number.isInteger(positive(pipe.bends90, true)) || pipe.children.length) {
    throw new RangeError("Expected a complete branch with integer bend count");
  }
}

function branchOptions(pipe: Branch, system: Exclude<System, "III">, toilets: number): Size[] {
  const mode = pipe.ventDn ? "vent" : "plain";
  const [gradient, length, bends, drop] = limits[system][mode];
  if (pipe.gradientPct < gradient || pipe.lengthM > length || pipe.bends90 > bends) return [];
  const sizes: readonly Size[] = branches[system][mode];
  return sizes.filter(([dn]) => {
    if (pipe.dropM > drop) return false;
    if (system === "II" && mode === "plain") {
      if (dn <= 70 && pipe.dropM > 3) return false;
      if (toilets && pipe.fixtures.length > toilets && pipe.dropM > 1) return false;
    }
    if (!toilets) return true;
    if (system !== "I") return dn > 80 || (dn === 80 && toilets === 1);
    return dn >= 100 || (dn === 90 && toilets <= 2 && pipe.directionChangeDeg <= 90);
  });
}

function isSupportedIII(f: Appliance): f is keyof typeof singleIII {
  return Object.hasOwn(singleIII, f);
}

function ventSizing(pipe: Branch) {
  const { ventLengthM, ventBends90 } = pipe;
  if (ventLengthM !== undefined && (!Number.isFinite(ventLengthM) || ventLengthM <= 0)) {
    throw new RangeError("Expected positive ventLengthM in m");
  }
  if (ventBends90 !== undefined && (!Number.isInteger(ventBends90) || ventBends90 < 0)) {
    throw new RangeError("Expected ventBends90 as a nonnegative integer bend count");
  }
  const length = ventLengthM ?? pipe.lengthM;
  const bends = ventBends90 ?? pipe.bends90;
  const lengthSource = ventLengthM === undefined ? "drain branch" : "vent run";
  const bendSource = ventBends90 === undefined ? "drain branch" : "vent run";
  const basis = `Approved Document H §1.24, ${lengthSource} length and ${bendSource} bends`;
  return { requiredVentDn: length > 15 || bends > 5 ? 32 : 25, basis };
}

function systemIII(pipe: Branch) {
  const f = pipe.fixtures[0]!;
  if (pipe.fixtures.length !== 1 || !isSupportedIII(f)) {
    throw new RangeError("Unsupported System III branch group");
  }
  const [dn, length, high, bends, drop, ventLength, ventBends, ventDrop] = singleIII[f];
  const vent = pipe.ventDn > 0;
  const geometry = pipe.gradientPct >= 1.8 && (vent || pipe.gradientPct <= high)
    && pipe.lengthM <= (vent ? ventLength : length)
    && pipe.bends90 <= (vent ? ventBends : bends)
    && pipe.dropM <= (vent ? ventDrop : drop);
  const { requiredVentDn, basis } = vent ? ventSizing(pipe) : { requiredVentDn: 0, basis: null };
  const outside = pipe.dn > dn;
  return { selectedDn: geometry ? dn : null, capacityLs: null, requiredVentDn, basis, outside,
    pass: geometry && pipe.ventDn >= requiredVentDn && pipe.dn >= dn };
}

function select(pipe: Drain, system: System, toilets: number, flow: number, minimum: number) {
  if (pipe.dn === 110) throw new RangeError("110 mm may be OD. Check for DN 100");
  if (pipe.kind === "branch") checkGeometry(pipe);
  if (pipe.kind === "branch" && system === "III") return systemIII(pipe);
  const options = pipe.kind === "stack"
    ? stackOptions(pipe, system, toilets)
    : branchOptions(pipe, system as Exclude<System, "III">, toilets);
  const first = options.find(([dn, capacity]) => dn >= minimum && capacity >= flow);
  const actual = options.find(([dn]) => dn === pipe.dn);
  const vent = pipe.kind === "stack" ? pipe.secondaryDn : pipe.ventDn;
  const primaryOK = pipe.kind === "branch" || positive(pipe.stackVentDn, true) >= pipe.dn;
  const outside = pipe.kind === "branch" && system === "II" && toilets > 0 && pipe.dn === 100;
  const pass = (outside && options.length > 0) || (!!actual && actual[1] >= flow && pipe.dn >= minimum
    && vent >= actual[2] && primaryOK);
  return { selectedDn: first?.[0] ?? null, capacityLs: actual?.[1] ?? null,
    requiredVentDn: actual?.[2] ?? null, basis: null, outside, pass };
}

function evaluate(pipe: Drain, fixtures: Appliance[], system: System, k: number, path: string[]) {
  const load = waste(system, k, fixtures);
  const toilets = fixtures.filter(f => f.startsWith("wc")).length;
  if (system === "IV" && toilets && toilets !== fixtures.length) {
    throw new RangeError("System IV requires separate waste and soil trees");
  }
  const minimum = Math.max(0, ...pipe.children.map(c => c.dn));
  const sizing = select(pipe, system, toilets, load.flowLs, minimum);
  const speedMs = velocity(load.flowLs, pipe.diameterMm);
  const speedRatio = positive(speedMs / positive(pipe.maxSpeedMs));
  const airFactor = pipe.kind === "stack" ? stackAir : branchAir[system];
  const minValveLs = positive(airFactor * load.qwwLs);
  const utilization = sizing.capacityLs ? load.flowLs / sizing.capacityLs : 0;
  const pass = sizing.pass && speedRatio <= 1 ? (sizing.outside ? null : true) : false;
  const status = pass === null ? "outside table range" : pass ? "pass" : "fail";
  return { ...load, ...sizing, path, speedMs, minValveLs, lossM: null, status, pass,
    dn: positive(pipe.dn), diameterMm: pipe.diameterMm, utilization, speedRatio };
}

export function checkDrain(root: Drain, system: System, k: number) {
  const rows: ReturnType<typeof evaluate>[] = [];
  traverse<Drain, Appliance[]>(root, (pipe, children, path) => {
    const fixtures = [...pipe.fixtures, ...children.flat()];
    rows.push(evaluate(pipe, fixtures, system, k, path));
    return fixtures;
  });
  const governing = rows.reduce((a, b) => {
    if (a.pass !== b.pass) return a.pass === false || b.pass === true ? a : b;
    return Math.max(a.utilization, a.speedRatio) >= Math.max(b.utilization, b.speedRatio) ? a : b;
  });
  return { rows, governing, pass: governing.pass };
}
