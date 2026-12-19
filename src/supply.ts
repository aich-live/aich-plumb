// Each circuit has one demand model and one water density.
// Minimum pressure margin determines the hydraulically remote fixture.
import { finite, gravity, headLoss, positive, type Pipe } from "./hydraulics.js";
import { demand, type Circuit, type Outlet } from "./loads.js";
import { traverse, type Tree } from "./tree.js";

export interface Tap {
  outlet: Outlet;
  minimumKPa: number;
}

export interface Supply extends Pipe, Tree<Supply, Tap> {
  riseM: number;
  maxSpeedMs: number;
  maxLossM: number;
}

export interface Source extends Circuit {
  pressureKPa: number;
  densityKgM3: number;
}

export interface SupplyRow extends ReturnType<typeof demand>, ReturnType<typeof headLoss> {
  path: string[];
  diameterMm: number;
  pressureKPa: number;
  speedOK: boolean;
  lossOK: boolean;
  pressureOK: boolean;
  pass: boolean;
}

export function checkSupply(root: Supply, source: Source) {
  const scale = gravity * positive(source.densityKgM3) / 1000;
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
    pass: boolean;
  }> = [];
  const rows: SupplyRow[] = [];
  function visit(pipe: Supply, inlet: number, parent: string[]): void {
    const path = [...parent, pipe.id];
    const load = demand(source, outlets.get(pipe)!);
    const loss = headLoss(load.flowLs, pipe);
    const pressureKPa = finite(inlet - scale * (finite(pipe.riseM) + loss.lossM));
    const speedOK = loss.speedMs <= positive(pipe.maxSpeedMs);
    const lossOK = loss.lossM <= positive(pipe.maxLossM, true);
    const pressureOK = pipe.fixtures.map(({ minimumKPa }, index) => {
      const marginKPa = finite(pressureKPa - positive(minimumKPa, true));
      const pass = marginKPa >= 0;
      taps.push({ path, index, pressureKPa, marginKPa, pass });
      return pass;
    }).every(Boolean);
    const pass = speedOK && lossOK && pressureOK;
    rows.push({
      path, ...load, ...loss, diameterMm: pipe.diameterMm, pressureKPa, speedOK, lossOK, pressureOK, pass,
    });
    for (const child of pipe.children) visit(child, pressureKPa, path);
  }
  visit(root, positive(source.pressureKPa, true), []);
  const governing = taps.reduce((a, b) => a.marginKPa <= b.marginKPa ? a : b);
  return { rows, taps, governing, pass: rows.every(row => row.pass) };
}
