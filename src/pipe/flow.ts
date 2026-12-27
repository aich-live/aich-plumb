// Shared pipe inputs and mean velocity for a circular cross-section.
// Keep these independent of the loss models used for pressurised pipes.
export function finite(x: number) {
  if (!Number.isFinite(x)) throw new RangeError("Expected finite number");
  return x;
}

export function positive(x: number, allowZero = false) {
  if (finite(x) < 0 || (!allowZero && x === 0)) throw new RangeError("Invalid magnitude");
  return x;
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
