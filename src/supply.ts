// Each circuit has one demand model and one water density.
// Minimum pressure margin determines the hydraulically remote fixture.
import { finite, gravity, positive, range } from "./pipe/flow.js";
import { headLoss, type Pipe } from "./pipe/loss.js";
import { demand, type Circuit, type Outlet } from "./loads.js";
import { traverse, type Tree } from "./tree.js";

export interface Tap {
  outlet: Outlet;
  minimumKPa: number;
}

export interface Supply extends Pipe, Tree<Supply, Tap> {
  riseM: number;
  /** Signed outlet elevation in metres relative to the source. */
  elevationM: number;
  maxSpeedMs: number;
  maxLossM: number;
}

export type Source = Circuit & {
  pressureKPa: number;
  densityKgM3: number;
  minimumKPa?: number;
};

export interface SupplyRow extends ReturnType<typeof demand>, ReturnType<typeof headLoss> {
  path: string[];
  diameterMm: number;
  pressureKPa: number;
  speedOK: boolean;
  lossOK: boolean;
  pressureOK: boolean;
  pass: boolean;
}

function checkElevation(pipe: Supply, inletM: number) {
  const expected = inletM + pipe.riseM;
  if (!Number.isFinite(pipe.riseM) || !Number.isFinite(pipe.elevationM)
    || Math.abs(expected - pipe.elevationM) > 1e-9) {
    throw new RangeError("Expected elevationM to equal inlet elevation plus riseM in m");
  }
}

export function checkSupply(root: Supply, source: Source) {
  const density = range(source.densityKgM3, 950, 1000, "water density in kg/m³");
  const scale = gravity * density / 1000;
  const floor = source.minimumKPa === undefined ? 0 : finite(source.minimumKPa);
  const outlets = new Map<Supply, Outlet[]>();
  traverse<Supply, Outlet[]>(root, (pipe, children) => {
    const all = pipe.fixtures.map(t => t.outlet).concat(children.flat());
    outlets.set(pipe, all);
    return all;
  });
  const taps: Array<{
    path: string[];
    index: number;
    pressureKPa: number;
    marginKPa: number;
    pressurePass: boolean;
  }> = [];
  const rows: SupplyRow[] = [];
  function visit(pipe: Supply, inlet: number, parent: string[], inletM: number): void {
    checkElevation(pipe, inletM);
    const path = [...parent, pipe.id];
    const load = demand(source, outlets.get(pipe)!);
    const loss = headLoss(load.flowLs, pipe);
    const pressureKPa = finite(inlet - scale * (pipe.riseM + loss.lossM));
    const speedOK = loss.speedMs <= positive(pipe.maxSpeedMs);
    const lossOK = loss.lossM <= positive(pipe.maxLossM, true);
    const tapsOK = pipe.fixtures.map(({ minimumKPa }, index) => {
      const marginKPa = finite(pressureKPa - positive(minimumKPa, true));
      const pressurePass = marginKPa >= 0;
      taps.push({ path, index, pressureKPa, marginKPa, pressurePass });
      return pressurePass;
    }).every(Boolean);
    const pressureOK = inlet >= floor && pressureKPa >= floor && tapsOK;
    const pass = speedOK && lossOK && pressureOK;
    rows.push({
      path, ...load, ...loss, diameterMm: pipe.diameterMm, pressureKPa, speedOK, lossOK, pressureOK, pass,
    });
    for (const child of pipe.children) visit(child, pressureKPa, path, pipe.elevationM);
  }
  visit(root, finite(source.pressureKPa), [], 0);
  const governing = taps.reduce((a, b) => a.marginKPa <= b.marginKPa ? a : b);
  return { rows, taps, governing, pass: rows.every(row => row.pass) };
}
