# Guide

## From fixtures to flow

Start with one circuit. A shower and a basin contribute 2 and 1 loading units (LU)
under EN 806-3:2006 Table 2. The Annex B estimate uses both the sum and the largest load.
For example, four basins and one bath each total 4 LU but yield different flows.
The [calculator](./examples.md) lets you compare bores at a fixed fixture mix.

For US fixtures choose 2015 IPC E103.3 or 2021 UPC Table 610.3 weights.
Keep water supply fixture units (WSFU) separate from LU. The [API](./api.md)
describes which demand curves are available and where they end.

## Follow the pressure

At each fork, collect all downstream fixtures before estimating the pipe flow in L/s.
Compute speed from the internal bore in mm. Subtract friction, fitting losses and signed
rise in metres of water from the available head. A downhill run recovers static pressure.
Compare each tap's remaining pressure in kPa with its minimum. The smallest margin
identifies the governing tap, even if a different pipe fails the speed limit.

## Follow the waste

EN 12056-2:2000 §§6.2–6.5 use discharge units and a frequency factor.
Work from the traps toward the stack. Check both nominal size (DN) and actual bore (mm).
A branch can carry the design flow and still fail on gradient, bends or vent dimensions.
See [validation](./validation.md) for numerical checks.

## Limits

<!--@include: ../README.md#limits-->

<!--@include: ../README.md#sources-->
