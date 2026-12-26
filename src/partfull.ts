// Steady, uniform flow with a free surface in a round pipe.
// Colebrook-White with four times the hydraulic radius in place of the bore.
import acos from "@stdlib/math-base-special-acos";
import log from "@stdlib/math-base-special-ln";
import { gravity, positive, range } from "./hydraulics.js";

export interface DrainSection {
  /** Inside diameter. */
  diameterMm: number;
  gradientPct: number;
  /** Roughness of a drain in use, such as 1.0 mm, and not of a new pipe. */
  roughnessMm: number;
  viscosityM2s: number;
  /** Highest water depth over the bore. */
  filling: number;
}

/** The flow is largest near 0.94. Below this filling every flow has one depth. */
const highest = 0.93;
const turbulent = 4000;

export function flowAt(section: DrainSection, filling: number) {
  const d = section.diameterMm / 1000;
  const angle = acos(1 - 2 * filling);
  // sin(angle)·cos(angle), as sin(angle) = 2·√(y(1 − y))
  const product = 2 * (1 - 2 * filling) * Math.sqrt(filling * (1 - filling));
  const areaM2 = d * d / 4 * (angle - product);
  const equivalent = d * (1 - product / angle);
  const scale = Math.sqrt(2 * gravity * equivalent * section.gradientPct / 100);
  const rough = section.roughnessMm / 1000 / (3.7 * equivalent);
  const smooth = 2.51 * section.viscosityM2s / (equivalent * scale);
  const speedMs = -2 / Math.LN10 * scale * log(rough + smooth);
  return { capacityLs: 1000 * areaM2 * speedMs, speedMs, hydraulicRadiusMm: 250 * equivalent,
    reynolds: speedMs * equivalent / section.viscosityM2s };
}

export const isTurbulent = (flow: { reynolds: number }) => flow.reynolds >= turbulent;

/** The filling that carries a flow, or null if none below 0.93 does. */
export function fillingFor(section: DrainSection, flowLs: number) {
  if (flowAt(section, highest).capacityLs < flowLs) return null;
  let low = 0;
  let high = highest;
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (flowAt(section, middle).capacityLs < flowLs) low = middle;
    else high = middle;
  }
  return high;
}

export function checkSection(section: DrainSection) {
  const { diameterMm, gradientPct, roughnessMm, viscosityM2s, filling } = section;
  range(diameterMm, 1, 1000, "diameterMm in mm");
  if (!(gradientPct > 0 && gradientPct <= 20)) {
    throw new RangeError("Expected gradientPct above 0 and up to 20, such as 1.25 for 1:80");
  }
  if (!(roughnessMm > 0 && roughnessMm <= 5)) throw roughnessError();
  if (roughnessMm >= diameterMm / 20) {
    throw new RangeError("Expected roughnessMm in mm below 5% of the bore");
  }
  range(viscosityM2s, 2e-7, 2e-6, "water viscosity in m²/s");
  if (!(filling > 0 && filling <= 1)) {
    throw new RangeError("Expected filling above 0 and up to 1, as water depth over bore");
  }
}

export function roughnessError() {
  return new RangeError("Expected roughnessMm of a drain in use, such as 1.0 mm, not of a new pipe");
}

/**
 * Capacity and speed of a drain at a stated filling. State the roughness of a drain in use, such as 1.0 mm
 * (Geberit 2022, table 15), and not of a new pipe. The formula, Colebrook-White with four times the
 * hydraulic radius, comes from full pipes, and two sources speak against it: the Hydraulics 2 notes of the
 * University of Manchester, section 2.3, and Koutsospyrou et al., Processes 13 (2025) 1089.
 */
export function partFullFlow(section: DrainSection) {
  checkSection(section);
  const flow = flowAt(section, section.filling);
  if (!isTurbulent(flow)) throw new RangeError("Expected a Reynolds number of 4000 or more");
  positive(flow.capacityLs);
  return flow;
}
