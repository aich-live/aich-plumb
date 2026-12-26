# Changelog

## Unreleased

- Documented which pipe counts the hot side, the cold side and both. The earlier advice to count each
  mixed outlet once gives too little flow for the pipe before the heater with EN loading units.
- Documented that the branch tables do not hold for a drain behind a stack, and that `stackVentDn` is
  the real DN of the ventilating pipe. Calculations are unchanged.
- Added `checkBuildingDrain` for a drain that takes stacks, branches or other drains, and `partFullFlow` for
  the capacity of a drain at a stated filling. Roughness, filling and the limits have no defaults, and a
  missing one throws. `maxSpeedMs: null`, `minSpeedMs: 0` and `minGradientPct: 0` state that there is no
  limit, and `limitsNotSet` in the result names them.
- A WC in the `fixtures` of a building drain throws. Declare it as a branch, so that its least DN is checked.
- Added the dependency `@stdlib/math-base-special-acos`.

## 0.2.1 (2026-12-20)

- Added an API reference, executable examples and an interactive branch sizing calculator.
- Added package links and tag-based release automation. Calculations are unchanged.

## 0.2.0 (2026-12-19)

- Added discharge units for DN 50, DN 70 and DN 100 floor gullies in Systems I, II and IV.
  System III has no tabulated values, so calculations with these gullies throw a `RangeError`.
