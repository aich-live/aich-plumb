// EN 12056-2:2000, residential subset. Column order I, II, III, IV.
// Table 2 uses the upper end of each System III WC range.
export const systems = ["I", "II", "III", "IV"] as const;
export type System = typeof systems[number];

export const du = {
  basin: [0.5, 0.3, 0.3, 0.3],
  bidet: [0.5, 0.3, 0.3, 0.3],
  shower: [0.6, 0.4, 0.4, 0.4],
  pluggedShower: [0.8, 0.5, 1.3, 0.5],
  bath: [0.8, 0.6, 1.3, 0.5],
  sink: [0.8, 0.6, 1.3, 0.5],
  dishwasher: [0.8, 0.6, 0.2, 0.5],
  washer6kg: [0.8, 0.6, 0.6, 0.5],
  washer12kg: [1.5, 1.2, 1.2, 1],
  wc6: [2, 1.8, 1.7, 2],
  wc7_5: [2, 1.8, 1.8, 2],
  wc9: [2.5, 2, 2, 2.5],
  // EN 12056-2:2000, clause 6.2.2, Table 2. System III has no gully values.
  floorGully50: [0.8, 0.9, undefined, 0.6],
  floorGully70: [1.5, 0.9, undefined, 1],
  floorGully100: [2, 1.2, undefined, 1.3],
} as const;
export type Appliance = keyof typeof du;

// Tables 3 and 10, clause 6.5.3
export const frequency = { intermittent: 0.5, frequent: 0.7, congested: 1, special: 1.2 };
Object.freeze(frequency);
export const branchAir = { I: 1, II: 2, III: 2, IV: 1 };
export const stackAir = 8;

// Tables 4 and 7. DN, L/s, vent DN (0 for unventilated).
export type Size = readonly [number, number, number];
const small: Size[] = [[30, 0.4, 0], [40, 0.5, 0], [50, 1, 0], [60, 1.5, 0], [70, 2, 0], [80, 2.25, 0]];
const vent = [
  [30, 0.6, 30], [40, 0.75, 30], [50, 1.5, 30], [60, 2.25, 30],
  [70, 3, 40], [80, 3.4, 40], [90, 3.75, 50],
] as const;

export const branches = {
  I: {
    plain: [[40, 0.5, 0], [50, 0.8, 0], [60, 1, 0], [70, 1.5, 0], [80, 2, 0], [90, 2.25, 0], [100, 2.5, 0]],
    vent: [[50, 0.75, 40], [60, 1.5, 40], [70, 2.25, 50], [80, 3, 50], [90, 3.4, 60], [100, 3.75, 60]],
  },
  II: { plain: [...small, [90, 2.5, 0]], vent },
  IV: { plain: [...small, [100, 2.5, 0]], vent },
} as const;

// Tables 5 and 8. Minimum gradient %, maximum length m, bends, drop m.
// System II plain drop for DN 70 and below is constrained separately.
export const limits = {
  I: { plain: [1, 4, 3, 1], vent: [0.5, 10, Infinity, 3] },
  II: { plain: [1.5, 10, 1, 6], vent: [1.5, Infinity, Infinity, 3] },
  IV: { plain: [1, 10, 3, 1], vent: [0.5, 10, Infinity, 3] },
} as const;

// Tables 6 and 9. Single fixture, selected DN, maximum plain length,
// plain gradient ceiling %, plain bends and drop, vented length, bends and drop.
const bath = [40, Infinity, 9, Infinity, 1.5, Infinity, Infinity, Infinity] as const;
const basin = [40, 3, 4.4, 2, 0, 3, Infinity, 3] as const;
const wc = [100, Infinity, Infinity, Infinity, 1.5, Infinity, Infinity, 1.5] as const;
export const singleIII = {
  basin, bidet: basin, shower: bath, pluggedShower: bath, bath, sink: bath,
  dishwasher: [40, 3, 4.4, Infinity, 1.5, Infinity, Infinity, 3],
  wc6: wc, wc7_5: wc,
} as const;

// Tables 11 and 12. DN, square/swept L/s, secondary vent DN, secondary square/swept L/s.
export const stacks = [
  [60, 0.5, 0.7, 50, 0.7, 0.9],
  [70, 1.5, 2, 50, 2, 2.6],
  [80, 2, 2.6, 50, 2.6, 3.4],
  [90, 2.7, 3.5, 50, 3.5, 4.6],
  [100, 4, 5.2, 50, 5.6, 7.3],
  [125, 5.8, 7.6, 70, 7.6, 10],
  [150, 9.5, 12.4, 80, 12.4, 18.3],
  [200, 16, 21, 100, 21, 27.3],
] as const;
