// Discharge units of appliances under EN 12056-2 Table 2.
// Internal: shared by the branch, stack and building drain checks.
import { positive } from "./pipe/flow.js";
import { du, frequency, singleIII, systems, type Appliance, type System } from "./tables.js";

export function isSupportedIII(f: Appliance): f is keyof typeof singleIII {
  return Object.hasOwn(singleIII, f);
}

export function discharge(system: System, fixtures: readonly Appliance[]) {
  const index = systems.indexOf(system);
  if (index < 0 || !fixtures.length) throw new RangeError("Missing system or fixtures");
  if (system === "III" && !fixtures.every(isSupportedIII)) {
    throw new RangeError("Unsupported System III appliance");
  }
  return fixtures.map(f => positive(du[f]?.[index]!));
}

export function wasteFlow(k: number, totalDu: number) {
  if (!Object.values(frequency).includes(k)) throw new RangeError("Expected K from Table 3");
  if (totalDu === 0) return 0;
  return positive(positive(k) * Math.sqrt(totalDu));
}
