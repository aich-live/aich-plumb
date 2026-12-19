// SI head loss for full pipes. Friction factors use the Darcy convention.
// See README for the transition model and published benchmarks.
import log from "@stdlib/math-base-special-ln";
import pow from "@stdlib/math-base-special-pow";

export function finite(x: number) {
  if (!Number.isFinite(x)) throw new RangeError("Expected finite number");
  return x;
}

export function positive(x: number, allowZero = false) {
  if (finite(x) < 0 || (!allowZero && x === 0)) throw new RangeError("Invalid magnitude");
  return x;
}

export function frictionFactor(re: number, relativeRoughness: number) {
  if (positive(relativeRoughness, true) >= 1) throw new RangeError("Invalid relative roughness");
  const laminar = finite(64 / positive(re));
  if (re <= 2000) return laminar;
  const turbulentRe = Math.max(re, 4000);
  let inverse = 6;
  for (let i = 0; i < 24; i++) {
    inverse = -2 / Math.LN10 * log(relativeRoughness / 3.7 + 2.51 * inverse / turbulentRe);
  }
  const turbulent = 1 / (inverse * inverse);
  return re >= 4000 ? turbulent : 0.032 + (turbulent - 0.032) * (re - 2000) / 2000;
}

export type Resistance =
  | { method: "darcy"; viscosityM2s: number; roughnessMm: number }
  | { method: "hazen"; c: number };

export interface Pipe {
  diameterMm: number;
  lengthM: number;
  minorK: number;
  resistance: Resistance;
}

export const gravity = 9.80665;

export function range(x: number, low: number, high: number, label: string) {
  if (!Number.isFinite(x) || x < low || x > high) {
    throw new RangeError(`Expected ${label} between ${low} and ${high}`);
  }
  return x;
}

export function lengthM(value: number) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError("Expected lengthM > 0 in m");
  return value;
}

export function velocity(flowLs: number, diameterMm: number) {
  const d = range(diameterMm, 1, 1000, "diameterMm in mm") / 1000;
  return positive(0.004 * positive(flowLs) / (Math.PI * d * d));
}

export function headLoss(flowLs: number, pipe: Pipe) {
  const speedMs = velocity(flowLs, pipe.diameterMm);
  const dynamic = speedMs * speedMs / (2 * gravity);
  const d = pipe.diameterMm / 1000;
  const length = lengthM(pipe.lengthM);
  const r = pipe.resistance;
  let majorM: number;
  if (r.method === "darcy") {
    const re = speedMs * d / range(r.viscosityM2s, 2e-7, 2e-6, "water viscosity in m²/s");
    range(r.roughnessMm, 0, 5, "roughnessMm in mm");
    if (r.roughnessMm >= pipe.diameterMm / 20) {
      throw new RangeError("Expected roughnessMm in mm below 5% of the bore");
    }
    majorM = frictionFactor(re, r.roughnessMm / pipe.diameterMm) * length / d * dynamic;
  } else if (r.method === "hazen") {
    const c = range(r.c, 60, 170, "dimensionless Hazen C");
    majorM = 10.67 * length * pow(flowLs / 1000 / c, 1.852) / pow(d, 4.87);
  } else {
    throw new RangeError("Unknown loss method");
  }
  const minorM = positive(pipe.minorK, true) * dynamic;
  return { speedMs, majorM, minorM, lossM: positive(majorM + minorM, true) };
}
