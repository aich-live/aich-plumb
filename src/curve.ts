// EN 806-3 Annex B, log-log line endpoints read from Figure 2
// in the Northumbria paper linked in README. Coordinates are LU and L/s.
import log from "@stdlib/math-base-special-ln";
import pow from "@stdlib/math-base-special-pow";
import { positive } from "./hydraulics.js";

export const enStarts = { 2: 0.2, 3: 0.3, 4: 0.4, 5: 0.5, 8: 0.8, 15: 1.5 } as const;
export const enJoin = [300, 1.7] as const;
export const enEnd = [5000, 9] as const;

function interpolate(total: number, start: number, low: number, end: number, high: number) {
  const fraction = log(total / start) / log(end / start);
  return low * pow(high / low, fraction);
}

export function enFlow(total: number, largest: number) {
  if (positive(total) > enEnd[0] || positive(largest) > total || !Number.isInteger(total)) {
    throw new RangeError("Outside EN curve");
  }
  if (total === 1 && largest === 1) return 0.1;
  const start = largest === 1 ? 2 : largest;
  if (!Object.hasOwn(enStarts, start)) throw new RangeError("Unknown LU");
  if (total >= enJoin[0]) return interpolate(total, ...enJoin, ...enEnd);
  return interpolate(total, start, enStarts[start as keyof typeof enStarts], ...enJoin);
}
