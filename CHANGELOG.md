# Changelog

## 0.3.1 (2026-12-27)

- `checkBuildingDrain` accepts a terminal building drain with no appliances when a pump
  or a continuous source supplies it. It adds the declared flows once downstream and assigns
  no discharge units to them. An empty terminal with zero inflow is still rejected.
- Check the inlet and outlet of a lifting plant separately. The receiving drain takes the
  pump discharge. This calculation does not select a pump.

## 0.3.0 (2026-12-27)

- Browser bundles can import flow and velocity without the friction or part-full pipe solvers.
  The public entry points and formulas of the existing functions are unchanged.
- Added `checkBuildingDrain` for a drain that takes stacks, branches or other drains. It compares the flow, speed
  and gradient with a filling and limits that you state, and the DN with that of each pipe that enters.
- Added `partFullFlow` for the capacity and speed of a drain at a stated filling.
- In a building drain, roughness, filling and the limits have no defaults, and a missing one throws. There
  `maxSpeedMs: null`, `minSpeedMs: 0` and `minGradientPct: 0` state that there is no limit, and
  `limitsNotSet` names them. For branches and stacks a `maxSpeedMs` of null still throws.
- A WC in the `fixtures` of a building drain throws. Declare it as a branch, so that its least DN is checked.
- Added the dependency `@stdlib/math-base-special-acos`.
- Documented which pipe counts the hot side, the cold side and both. The earlier advice to count each
  mixed outlet once gives too little flow for the pipe before the heater with EN loading units.
- Documented that the branch tables do not hold for a drain behind a stack, and that `stackVentDn` is
  the real DN of the ventilating pipe.
- Not covered: the vents of a building drain, and a drain with pumped or continuous flow alone
  ([#8](https://github.com/aich-live/aich-plumb/issues/8)).
- Results of the functions from 0.2.1 are unchanged.

## 0.2.1 (2026-12-20)

- Added an API reference, executable examples and an interactive branch sizing calculator.
- Added package links and tag-based release automation. Calculations are unchanged.

## 0.2.0 (2026-12-19)

- Added discharge units for DN 50, DN 70 and DN 100 floor gullies in Systems I, II and IV.
  System III has no tabulated values, so calculations with these gullies throw a `RangeError`.
