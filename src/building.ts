// A drain that takes stacks, branches or other drains, at a filling that the caller states.
// No limit has a default. README names the sources for and against the formula.
import { discharge, wasteFlow } from "./discharge.js";
import { checkDrain, type Drain } from "./drain.js";
import { positive } from "./pipe/flow.js";
import {
  checkSection, fillingFor, flowAt, isTurbulent, roughnessError, type DrainSection,
} from "./pipe/partfull.js";
import { systems, type Appliance, type System } from "./tables.js";
import { traverse, worst, type Tree } from "./tree.js";

/** The state in which the speed has to reach the least one. */
export type SpeedAt = "filling" | "flow";

export interface BuildingDrain extends DrainSection, Tree<BuildingDrain | Drain, Appliance> {
  kind: "building drain";
  dn: number;
  /** Flow without interruption that enters here, 0 if none. */
  continuousLs: number;
  /** Flow from a pump that enters here, 0 if none. */
  pumpedLs: number;
  /** 0 states that there is no limit. */
  minSpeedMs: number;
  minSpeedAt: SpeedAt;
  /** `null` states that there is no limit. */
  maxSpeedMs: number | null;
  /** 0 states that there is no limit. */
  minGradientPct: number;
}

export type Reason = "capacity" | "speed below minimum" | "speed above maximum" | "gradient below minimum"
  | "DN below a pipe that enters" | "outside formula range";

/** A limit for which the caller has stated that there is none. */
export type LimitNotSet = "least speed" | "highest speed" | "least gradient";

interface Load {
  totalDu: number;
  largest: number;
  continuousLs: number;
  pumpedLs: number;
  dn: number;
}

function stated(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`Expected ${label} of 0 or more`);
}

function checkInputs(pipe: BuildingDrain) {
  checkSection(pipe);
  // On average over each drain, new pipes measured 0.18 mm at most and old ones 0.67 mm at least. Single
  // values are 0.23 and 0.49 mm (NBS Monograph 86, Table 4).
  if (pipe.roughnessMm < 0.2) throw roughnessError();
  if (positive(pipe.dn) === 110) throw new RangeError("110 mm may be OD. Check for DN 100");
  if (pipe.diameterMm > 1.08 * pipe.dn) {
    throw new RangeError("Expected diameterMm as the inside diameter, at most 8% above dn");
  }
  if (pipe.fixtures.some(fixture => fixture.startsWith("wc"))) {
    throw new RangeError("Declare a WC as a branch that enters the drain, so that its least DN is checked");
  }
  stated(pipe.continuousLs, "continuousLs");
  stated(pipe.pumpedLs, "pumpedLs");
  stated(pipe.minSpeedMs, "minSpeedMs");
  stated(pipe.minGradientPct, "minGradientPct");
  const { maxSpeedMs } = pipe;
  if (maxSpeedMs !== null && (!Number.isFinite(maxSpeedMs) || maxSpeedMs <= 0)) {
    throw new RangeError("Expected maxSpeedMs above 0 in m/s, or null if there is no limit");
  }
  if (pipe.minSpeedAt !== "filling" && pipe.minSpeedAt !== "flow") {
    throw new RangeError('Expected minSpeedAt "filling" or "flow"');
  }
}

function collect(pipe: BuildingDrain | Drain, children: readonly Load[], system: System): Load {
  const units = pipe.fixtures.length ? discharge(system, pipe.fixtures) : [];
  const sum = (key: "totalDu" | "continuousLs" | "pumpedLs", own: number) =>
    children.reduce((total, child) => total + child[key], own);
  const drain = pipe.kind === "building drain";
  return {
    totalDu: sum("totalDu", units.reduce((a, b) => a + b, 0)),
    largest: Math.max(0, ...units, ...children.map(child => child.largest)),
    continuousLs: sum("continuousLs", drain ? pipe.continuousLs : 0),
    pumpedLs: sum("pumpedLs", drain ? pipe.pumpedLs : 0),
    dn: pipe.dn,
  };
}

/** The design flow in the pipe. `depth` is null if the pipe cannot carry it with a free surface. */
function hydraulics(pipe: BuildingDrain, flowLs: number) {
  const design = flowAt(pipe, pipe.filling);
  if (!isTurbulent(design)) return { known: false, design: null, depth: null, actual: null };
  const depth = fillingFor(pipe, flowLs) ?? (flowLs <= design.capacityLs ? pipe.filling : null);
  const actual = depth === null ? null : flowAt(pipe, depth);
  if (actual && !isTurbulent(actual)) return { known: false, design, depth: null, actual: null };
  return { known: true, design, depth, actual };
}

function unset(pipe: BuildingDrain) {
  const names: LimitNotSet[] = [];
  if (pipe.minSpeedMs === 0) names.push("least speed");
  if (pipe.maxSpeedMs === null) names.push("highest speed");
  if (pipe.minGradientPct === 0) names.push("least gradient");
  return names;
}

function evaluate(pipe: BuildingDrain, load: Load, entering: readonly Load[], k: number, path: string[]) {
  const { totalDu, continuousLs, pumpedLs } = load;
  const qwwLs = wasteFlow(k, totalDu);
  const flowLs = Math.max(qwwLs, load.largest) + continuousLs + pumpedLs;
  const { known, design, depth, actual } = hydraulics(pipe, flowLs);
  const speedMs = actual?.speedMs ?? null;
  const speedAtFillingMs = design?.speedMs ?? null;
  const compared = pipe.minSpeedAt === "flow" ? speedMs : speedAtFillingMs;
  const utilization = design ? flowLs / design.capacityLs : 0;
  const speedRatio = pipe.maxSpeedMs === null ? null
    : Math.max(speedAtFillingMs ?? 0, speedMs ?? 0) / pipe.maxSpeedMs;
  const reasons: Reason[] = [];
  if (!known) reasons.push("outside formula range");
  if (utilization > 1) reasons.push("capacity");
  if (compared !== null && compared < pipe.minSpeedMs) reasons.push("speed below minimum");
  if (speedRatio !== null && speedRatio > 1) reasons.push("speed above maximum");
  if (pipe.gradientPct < pipe.minGradientPct) reasons.push("gradient below minimum");
  if (entering.some(other => other.dn > pipe.dn)) reasons.push("DN below a pipe that enters");
  const failed = reasons.some(reason => reason !== "outside formula range");
  const pass = failed ? false : known ? true : null;
  const { dn, diameterMm, gradientPct, roughnessMm, viscosityM2s, filling, minSpeedMs, minSpeedAt,
    maxSpeedMs, minGradientPct } = pipe;
  return { path, dn, diameterMm, gradientPct, roughnessMm, viscosityM2s,
    limits: { filling, minSpeedMs, minSpeedAt, maxSpeedMs, minGradientPct },
    totalDu, qwwLs, continuousLs, pumpedLs, flowLs, capacityLs: design?.capacityLs ?? null, utilization,
    filling: depth, speedMs, speedAtFillingMs, speedRatio, reasons, limitsNotSet: unset(pipe), pass,
    status: pass === null ? "outside formula range" : pass ? "pass" : "fail" };
}

/**
 * Check a drain that takes stacks, branches or other drains, with everything that enters it. State the
 * roughness of a drain in use, such as 1.0 mm (Geberit 2022, table 15), and not of a new pipe. The formula
 * comes from full pipes, and two sources speak against it in partly filled ones: the Hydraulics 2 notes of
 * the University of Manchester, section 2.3, and Koutsospyrou et al., Processes 13 (2025) 1089.
 * `limitsNotSet` in a row names the limits that the caller has switched off. The vents of the drain are never
 * checked, whatever it holds.
 */
export function checkBuildingDrain(root: BuildingDrain, system: System, k: number) {
  if (root.kind !== "building drain") throw new RangeError('Expected a root of kind "building drain"');
  if (!systems.includes(system)) throw new RangeError("Missing system or fixtures");
  const rows: ReturnType<typeof evaluate>[] = [];
  const stacks: ReturnType<typeof checkDrain>[] = [];
  traverse<BuildingDrain | Drain, Load>(root, (pipe, children, path) => {
    const load = collect(pipe, children, system);
    if (pipe.kind === "building drain") {
      checkInputs(pipe);
      for (const child of pipe.children) {
        if (child.kind !== "building drain") stacks.push(checkDrain(child, system, k));
      }
      rows.push(evaluate(pipe, load, children, k, path));
    }
    return load;
  }, pipe => pipe.kind === "building drain" && (pipe.pumpedLs > 0 || pipe.continuousLs > 0));
  const governing = worst([...rows, ...stacks.map(stack => stack.governing)]);
  return { rows, stacks, governing, pass: governing.pass };
}
