// EN 806-3 Table 2, IPC Appendix E and UPC Table 610.3.
// US fixture loads are separate-side and combined WSFU respectively.
import { positive } from "./hydraulics.js";
import { enFlow } from "./curve.js";

export const materials = {
  // EN 806-3 Tables 3.2 and 3.7, typical roughness from TiSoft.
  copper: { roughnessMm: 0.0015, boresMm: [10, 13, 16, 20, 25, 32, 39, 50, 72.1] },
  cpvc: { roughnessMm: 0.0015, boresMm: [12, 15.4, 19.4, 24.8, 31, 38.8, 49.2] },
} as const;

export const loadingUnits = { basin: 1, tank: 1, sink: 2, shower: 2, bath: 4, washer: 2, dishwasher: 2 };
export type Outlet = keyof typeof loadingUnits;
export interface Circuit {
  model: "en" | "ipc" | "upc";
  side: "cold" | "hot" | "combined";
}

export const ipc = {
  basin: [0.5, 0.7], tank: [2.2, 2.2], sink: [1, 1.4], shower: [1, 1.4], bath: [1, 1.4],
} as const;
export const upc = { basin: 1, tank: 2.5, sink: 1.5, shower: 2, bath: 4 } as const;

// IPC E103.3(3), predominantly tank, US gpm indexed by WSFU.
export const hunter = [
  0, 3, 5, 6.5, 8, 9.4, 10.7, 11.8, 12.8, 13.7, 14.6, 15.4, 16, 16.5, 17, 17.5, 18, 18.4, 18.8, 19.2, 19.6,
] as const;
export const hunterLarge = [19.6, 21.5, 23.3, 24.9, 26.3, 27.7, 29.1] as const;

function unitsFor({ model, side }: Circuit, outlet: Outlet) {
  if (!Object.hasOwn(loadingUnits, outlet) || (side === "hot" && outlet === "tank")) {
    throw new RangeError("Invalid outlet");
  }
  if (model === "en") return loadingUnits[outlet];
  if (outlet === "washer" || outlet === "dishwasher") throw new RangeError("EN only");
  if (model === "ipc") return ipc[outlet][side === "combined" ? 1 : 0];
  if (model !== "upc") throw new RangeError("Unknown model");
  return upc[outlet] * (outlet === "tank" || side === "combined" ? 1 : 0.75);
}

export function demand(circuit: Circuit, fixtures: readonly Outlet[]) {
  if (!["hot", "cold", "combined"].includes(circuit.side)) throw new RangeError("Unknown side");
  const loads = fixtures.map(f => unitsFor(circuit, f));
  const units = positive(loads.reduce((a, b) => a + b, 0));
  if (circuit.model === "en") return { units, flowLs: enFlow(units, Math.max(...loads)) };
  if (units > 50) throw new RangeError("Hunter sample ends at 50 WSFU");
  const gpm = units <= 20 ? hunter[Math.ceil(units)]! : hunterLarge[Math.ceil((units - 20) / 5)]!;
  return { units, flowLs: gpm * 0.0630901964 };
}
