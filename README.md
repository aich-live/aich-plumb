# aich-plumb

Calculate residential water demand, pipe pressure losses and sanitary drain capacity.

[![CI](https://github.com/aich-live/aich-plumb/actions/workflows/ci.yml/badge.svg)][ci]
[![npm](https://img.shields.io/npm/v/aich-plumb)](https://www.npmjs.com/package/aich-plumb)
[![License](https://img.shields.io/badge/license-MIT_OR_Apache--2.0-blue)](#license)

[![Two-storey house with the pressure at every tap and the drain sizes](https://raw.githubusercontent.com/aich-live/aich-plumb/main/docs/demo.webp)](https://plumb.aich.live)

**[Live demo](https://plumb.aich.live)** · [Guide](https://plumb.aich.live/guide) · [Examples](https://plumb.aich.live/examples) · [API](https://plumb.aich.live/api) · [Validation](https://plumb.aich.live/validation)

**Speed:** 31,332 checks per second of a two-storey house with 15 fixtures. [Conditions and more figures](#performance)

## Why use it
<!-- #region why -->
- Estimate demand from EN 806-3 loading units or IPC and UPC weights at each fork in the supply tree.
- Find the tap with the least pressure to spare, even when other taps have lower pressure.
- Separate fitting losses from pipe friction with Darcy–Weisbach or Hazen–Williams.
- Check drain bends, fall and vent sizes as well as flow capacity (EN 12056-2 §§6.2–6.5).
- Check the drain that collects the stacks at a stated filling, gradient and speed.

Branch and stack checks do not predict water depth in partly filled pipes.
<!-- #endregion why -->
## Performance
<!-- #region performance -->
Median of 55 one-second batches after one warm-up batch on Intel Xeon Platinum 8255C at 2.50 GHz (Linux x64), Node v22.23.3.
Each run checks a two-storey house with four taps open and all 15 fixtures connected to the stack.

| Runs/s | µs/run | Worked examples within tolerance |
| ---: | ---: | ---: |
| 31,332 | 31.9 | 4 of 4 |
<!-- #endregion performance -->
## Install
Run `npm install aich-plumb`. Use ES modules on Node.js 22+ on Linux, macOS or Windows.
## Quick start
<!-- #region quick -->
Find the speed in a 16 mm copper shower feed.

```js
import { demand, velocity } from "aich-plumb";
const load = demand({ model: "en", side: "cold" }, ["shower"]);
const speed = velocity(load.flowLs, 16);
console.log(load.flowLs, "L/s", speed.toFixed(2), "m/s");
```

```text
0.2 L/s 0.99 m/s
```
<!-- #endregion quick -->
## API
<!-- #region api -->
Use L/s, mm for bores, m for lengths and head, m/s for speed and kPa for gauge pressure.
Use finite numbers. Invalid ranges and unsupported loads throw `RangeError`.
For both trees, give each node a unique nonblank `id`, a `fixtures` array and a `children` array.
Each leaf needs at least one fixture.
### Supply demand · demand
    demand(circuit: Circuit, fixtures: readonly Outlet[])

| Parameter | Unit | Meaning |
| --- | --- | --- |
| circuit | — | Model and side |
| fixtures | — | Nonempty outlet list, one entry per fixture |

Returns `{ units, flowLs }` in loading units (LU) or water supply fixture units (WSFU) and L/s.
`Outlet` is a key of `loadingUnits` (EN LU). `Circuit` pairs `model` with `side`
(cold, hot or combined). Invalid connections and out-of-table loads throw.
`ipc` stores [per side, combined] weights and `upc` stores full weights.
`hunter` covers 0–20 WSFU by ones and `hunterLarge` covers 20–50 by fives in US gpm.
### EN design flow · enFlow
    enFlow(total: number, largest: number): number

| Parameter | Unit | Meaning |
| --- | --- | --- |
| total | LU | Integer sum from 1 to 5000 |
| largest | LU | Largest individual load, at most total |

Returns L/s. Choose 1 or a key of `enStarts` (2, 3, 4, 5, 8, 15). Other loads throw.
`enStarts` maps LU to initial L/s. `enJoin` and `enEnd` are [LU, L/s] points.

- EN 806-3:2006 Tables 2, 3.2 and 3.7 supply LU and copper and PVC-C bores.
  Use [Annex B][curve] Figure B.1 approximated by log-log interpolation through Figure 2
  of the linked study. Multiple 1 LU outlets use the 2 LU line.
- `ipc` uses [2015 IPC E103.3(2)][ipc] private weights (unverified) and
  [E103.3(3)][hunter] flush-tank demand. US dishwashers accept hot or combined only.
- `upc` uses [2022 California Plumbing Code Table 610.3][upc] with 75% per side for mixed outlets.
  Supply `upcTable` as positive [WSFU, US gpm] pairs from the [applicable curve][chart].
  Increase WSFU strictly and never decrease flow. Exact UPC samples are unverified and omitted.
- `upcIpc` combines UPC weights and IPC flow. [Phoenix][worksheet] lists both codes.
  Approval of this combination is unverified. US modes round up without extrapolation.
  IPC flow ends at 50 WSFU. Tanks use gravity cisterns (UPC 1.6 gpf).
### Pipe speed · velocity
    velocity(flowLs: number, diameterMm: number): number

| Parameter | Unit | Meaning |
| --- | --- | --- |
| flowLs | L/s | Positive flow |
| diameterMm | mm | Internal diameter, 1–1000 |

Returns full-area speed in m/s. Zero flow and invalid bores throw.
### Darcy factor · frictionFactor
    frictionFactor(re: number, relativeRoughness: number): number

| Parameter | Unit | Meaning |
| --- | --- | --- |
| re | — | Positive Reynolds number |
| relativeRoughness | — | Absolute roughness divided by bore, 0 inclusive to 1 exclusive |

Returns the dimensionless Darcy factor. Out-of-range inputs throw.
### Pipe losses · headLoss
    headLoss(flowLs: number, pipe: Pipe)

| Parameter | Unit | Meaning |
| --- | --- | --- |
| flowLs | L/s | Positive flow |
| pipe | mixed | Bore, length, fittings and resistance |

Returns `speedMs` and the heads `majorM`, `minorM` and `lossM` (sum).
`Pipe` needs `diameterMm`, positive `lengthM`, nonnegative `minorK` and `resistance`.
`Resistance` selects `method: "darcy"` with `roughnessMm` and `viscosityM2s` or
`method: "hazen"` with `c`. Invalid methods and water properties throw.

- Darcy–Weisbach uses 64/Re through 2000 and the Colebrook–White equation from 4000,
  interpolating friction factor linearly between endpoints. Minor head is ΣK v²/(2g).
  Hazen–Williams uses 10.67 L (Q/C)^1.852 / D^4.87 in m and m³/s.
  Static and friction calculations omit endpoint velocity-head differences.
### Pipe reference inputs · materials
Select coefficients for the installed product. The columns can refer to different products.

| materials key | Hazen C (`c`) | Absolute roughness (`roughnessMm`) |
| --- | --- | --- |
| pex | [Uponor PEX-a 163][pex] | [Uponor PE-X 0.0005][pexk] |
| ppr | [Aquatherm 150][pp] | [Aquatherm Blue Pipe 0.007][ppk] |
| copper | [Aquatherm comparison 135][cu] | [KME 0.0015][cuk] |
| cpvc | — | [TiSoft 0.0015][rough] |
| pvc | [IPEX 150][pvc] | [Vinidex PVC-U and PVC-O 0.003][pvck] |
### Supply network · checkSupply
    checkSupply(root: Supply, source: Source)

| Parameter | Unit | Meaning |
| --- | --- | --- |
| root | mixed | First pipe in the circuit |
| source | mixed | Circuit with pressureKPa, densityKgM3 and optional minimumKPa |

Returns `rows` (one `SupplyRow` per pipe with demand, losses, path, bore, pressure and checks),
`taps`, `governing` and `pass`. Invalid trees or inconsistent elevations throw.
`Supply` adds tree fields, rise, elevation, positive `maxSpeedMs` and nonnegative `maxLossM` to
`Pipe`. Each `Tap` pairs an `outlet` with nonnegative `minimumKPa`.

Use one tree per circuit and count the connections that each pipe feeds. A flat with a shower,
a basin, a bath, a sink and a toilet tank gives:

| Pipe | Connections | EN loading units | L/s |
| --- | --- | --- | --- |
| Hot, after the heater | Hot | 9 | 0.525 |
| Cold, after the branch to the heater | Cold | 10 | 0.544 |
| Before the branch to the heater | Both | 19 | 0.674 |

With `en`, `side: "combined"` does not add the hot side. On a pipe that feeds both, list a mixed
outlet twice, once for cold and once for hot, as [Tindall and Pendle][both] add them. In a cold tree,
put the hot outlets on the pipe that ends at the heater. The `combined` weights of `ipc`, `upc` and
`upcIpc` hold both sides, so list a mixed outlet once. With these, check the pipes after the branch
in a separate tree, because a tree has one `side`.

Tanks take cold water only. Use density (950–1000 kg/m³) and viscosity (2e-7–2e-6 m²/s)
at design temperature. Use Hazen C of 60–170 or roughness of 0–5 mm below 5% of bore.
Model each high point as a pipe end. From source elevation 0 m, each `elevationM` must
equal inlet elevation plus signed `riseM` within 1e-9 m. Positive rise goes uphill.
Subtract ρg times rise plus loss from inlet pressure. The smallest tap margin governs.
`governing.pressurePass` checks that tap alone. Every row must pass speed, loss, tap minima
and the source pressure floor (default 0 kPa) at both ends. Try each proposed bore in turn.
### Wastewater flow · waste
    waste(system: System, k: number, fixtures: readonly Appliance[])

| Parameter | Unit | Meaning |
| --- | --- | --- |
| system | — | A System from systems (I–IV) |
| k | — | Usage factor from frequency |
| fixtures | — | Nonempty list of Appliance keys from du |

Returns `totalDu` (discharge units), `qwwLs` and design `flowLs`. Invalid factors or appliances throw.
`du` columns follow `systems` order.

EN 12056-2:2000 clauses 6.2–6.5, Tables 2–12 supply the data in `src/tables.ts`.
Appliance keys are `basin`, `bidet`, `shower`, `pluggedShower`, `bath`, `sink`, `dishwasher`,
`washer6kg`, `washer12kg`, `wc6`, `wc7_5`, `wc9`, `floorGully50`, `floorGully70` and `floorGully100`.
The floor gully suffix gives the outlet DN. Systems I, II and IV have discharge units for all
three sizes. In System III, `waste` and `checkDrain` throw a `RangeError` for any floor gully.

Table 3 permits K of 0.5, 0.7, 1 or 1.2. Qww = K √ΣDU.
Capacity checks use the larger of Qww and the largest appliance discharge.
No pumped or continuous inputs are included here. `checkBuildingDrain` adds them. Valve airflow uses Qww
as Qtot.
### Drain network · checkDrain
    checkDrain(root: Drain, system: System, k: number)

| Parameter | Unit | Meaning |
| --- | --- | --- |
| root | mixed | Drain tree with appliance fixtures |
| system | — | I, II, III or IV |
| k | — | Usage factor from frequency |

Returns `rows`, `governing` and `pass`. Invalid trees and mixed System IV loads throw.
A `Drain` has `dn`, `diameterMm`, positive `maxSpeedMs` and tree fields.
A `Branch` (kind `branch`) has no children and needs `lengthM`, `gradientPct`, `dropM`,
`bends90`, `directionChangeDeg` and `ventDn`. A `Stack` (kind `stack`) needs
`stackVentDn`, `secondaryDn` and boolean `swept` (otherwise `TypeError`).

`branches` stores `Size` tuples [DN, capacity in L/s, vent DN].
`limits` lists minimum slope (%) and maximum length, bends and drop.
`singleIII` gives appliance-specific geometry. `stacks` lists square and swept capacities
with and without secondary ventilation. `branchAir` and `stackAir` multiply Qww for valve airflow.

Declare stacks from the drain toward upstream branches. A branch covers the complete
trap-to-stack run. The branch tables do not hold for a drain behind a stack, which also carries
the discharge of that stack. `checkDrain` cannot recognize one that is declared as a `branch`. Use
`checkBuildingDrain` for it. Use nominal DN for lookup and bore in mm for velocity. Positive vent
diameters declare vented branches or secondary ventilation.

State `stackVentDn` as the real DN of the ventilating pipe at the top of the stack, and 0 where
there is none. A stack fails with a vent below its own DN. Do not fill in the stack DN for a vent
that nobody stated: the check would then pass a stack without one.

`dropM` covers steep drops, excluding the ordinary gradient. Exclude the connection bend
from `bends90`. Include all changes in `directionChangeDeg`.

`selectedDn` is the first eligible hydraulic size for the declared ventilation mode and
geometry. A null selection means no supported size. Check vent dimensions at the actual DN.
Unlisted System II DN 100 WC branches and oversized System III branches return
`status: "outside table range"` and `pass: null` when other checks pass.
Failures govern over unknowns, then passes. Ties use the larger capacity or velocity ratio.
Velocity is a full-area equivalent Q/A. Gravity head loss is null because the tables do
not solve water depth or energy grade. These checks do not model partly filled flow.
### Partly filled drain · partFullFlow
    partFullFlow(section: DrainSection)

| Parameter | Unit | Meaning |
| --- | --- | --- |
| diameterMm | mm | Inside diameter |
| gradientPct | % | Fall, above 0 and up to 20. 1:80 is 1.25 |
| roughnessMm | mm | Roughness of a drain in use, not of a new pipe |
| viscosityM2s | m²/s | 1.307e-6 at [10 °C][water] |
| filling | — | Water depth over bore, above 0 and up to 1 |

Returns `capacityLs`, `speedMs`, `hydraulicRadiusMm` and `reynolds` for steady, uniform flow at that filling.
Every value is required.

**State the roughness of a drain in use.** [Geberit][geberit] calculates its tables with 1.0 mm. Do not
take it from `materials`, which describes new pipes: with 0.003 mm a DN 100 drain seems to carry 43 % more.

**Two sources speak against the formula.** It is Colebrook–White with four times the hydraulic radius in
place of the bore, and it comes from full pipes. The [University of Manchester notes][manchester], section
2.3, call that unsatisfactory for open conduits. [Koutsospyrou et al. (2025)][processes] could match 175
measured flows in PVC drains only with at least ten times the usual roughness of PVC.
[Swaffield and Bridge (1983)][swaffield] prefer it to Manning's formula for bores below about 1 m.
[Method and test set][method] has the equations and the comparison.

A Reynolds number below 4000 throws, as do a roughness above 5 mm or from 5 % of the bore.
### Building drain · checkBuildingDrain
    checkBuildingDrain(root: BuildingDrain, system: System, k: number)

| Parameter | Unit | Meaning |
| --- | --- | --- |
| root | mixed | Drain with the stacks, branches and drains that enter it |
| system | — | I, II, III or IV |
| k | — | Usage factor from frequency |

Read the two paragraphs in bold under `partFullFlow` first. They hold for every result of this check.

A `BuildingDrain` (kind `building drain`) takes the values of `partFullFlow`, tree fields and `dn`. Its
`filling` is the highest one allowed. State each of these as well, because none has a default. A missing one
throws:

| Field | Unit | Meaning |
| --- | --- | --- |
| continuousLs, pumpedLs | L/s | Flow without interruption, or from a pump, that enters at this pipe. 0 if none |
| minSpeedMs | m/s | Least speed. 0 if there is no limit |
| minSpeedAt | — | `"filling"` compares the speed at the stated filling, `"flow"` the speed at the design flow |
| maxSpeedMs | m/s | Highest speed, compared with the higher of the two. `null` if there is no limit |
| minGradientPct | % | Least gradient. 0 if there is no limit |

The two speeds differ. In a bore of 152 mm at 1 %, 2 L/s runs at 0.63 m/s, and the half full pipe at 0.94 m/s.

The design flow is the larger of K √ΣDU and the largest appliance, plus all continuous and pumped flow.
Discharge units of everything upstream are added before the root, so diversity applies once.

Returns `rows` (one for each building drain, upstream first), `stacks` (the `checkDrain` result of each
stack or branch that enters a building drain), `governing` and `pass` over both. A row has the loads,
`capacityLs`, `utilization`, `filling` and `speedMs` at the design flow, `speedAtFillingMs`, the stated
`limits`, `reasons`, `status` and `pass`.

- `reasons` lists what fails: `capacity`, `speed below minimum`, `speed above maximum`,
  `gradient below minimum` or `DN below a pipe that enters`.
- `capacityLs` is always that at the stated filling. From a filling of 0.94 up to 1 it falls again, so a flow
  can fail there although a lower depth would carry it.
- `filling` and `speedMs` are null if the flow does not fit with a free surface.
- `outside formula range` with `pass: null` marks a Reynolds number below 4000.
- `limitsNotSet` lists the limits that you state as none: `highest speed` for a `maxSpeedMs` of null, and
  `least speed` or `least gradient` for a 0. Without a highest speed `speedRatio` is null. The list does not
  hold what this check never covers, such as the vents below. It belongs to one row, so look at every row and
  not only at `governing`, and mind that JSON turns `NaN` and `Infinity` into `null`, which here means no limit.
- A roughness below 0.2 mm throws. In [NBS Monograph 86][nbs], Table 4, the averages for each drain are at
  most 0.18 mm in new pipes and at least 0.67 mm in cast iron from before 1939. Single values reach 0.23 mm
  in a new pipe and 0.49 mm in an old one.
- A bore more than 8 % above `dn` throws, as it is most likely the outside diameter. This finds 110 mm for
  DN 100. It does not find 75 mm for DN 70, 90 mm for DN 90, 125 mm for DN 125 or 160 mm for DN 150.
- A WC in the `fixtures` of a drain throws. Declare it as a branch, so that `checkDrain` checks its least DN.
  The drain then fails if its own DN is smaller.
- System IV waste and soil stacks stay separate and may enter the same building drain.
- A terminal building drain with no appliances needs a positive `continuousLs` or `pumpedLs`.
  Its discharge units and `qwwLs` are zero. For a lifting plant, check the upstream pipework separately
  and enter only the pump flow in the receiving drain. The library does not size or verify the pump.
- Vents of the drain are not checked. A drain without a stack, as in a house of one storey, needs one of at
  least DN 70 through the roof by [Geberit 2022][geberit], p. 39.
<!-- #endregion api -->
## Worked examples
<!-- #region worked -->
### Cast iron main
UT Austin example 10.3 gives 12.2 m from a chart. Compare the calculated loss below.

```js
import { headLoss } from "aich-plumb";
const pipe = {
  diameterMm: 200, lengthM: 1000, minorK: 0,
  resistance: { method: "darcy", roughnessMm: 0.12, viscosityM2s: 1e-6 },
};
console.log(Math.round(headLoss(50, pipe).lossM), "m");
```

```text
12 m
```
### Kitchen sink
EN 12056-2:2000 Tables 2–4 give 0.8 DU and a plain System I DN 50 capacity of 0.8 L/s.
The sink discharge exceeds the intermittent estimate, so it sets the design flow.

```js
import { checkDrain, frequency } from "aich-plumb";
const branch = {
  kind: "branch", id: "sink", dn: 50, diameterMm: 46, maxSpeedMs: 3,
  gradientPct: 2, lengthM: 3, dropM: 0, bends90: 1, directionChangeDeg: 90,
  ventDn: 0, fixtures: ["sink"], children: [],
};
const row = checkDrain(branch, "I", frequency.intermittent).governing;
console.log(row.flowLs, "L/s", "DN", row.selectedDn, row.status);
```

```text
0.8 L/s DN 50 pass
```
### Building drain
Two stacks enter a DN 100 drain at 1 %. The filling, roughness and least speed are those that
[Geberit][geberit] gives on pages 39 and 40 for a drain inside a building in Germany. Take yours from the
code that applies.

```js
import { checkBuildingDrain, frequency } from "aich-plumb";
const stack = (id, fixtures) => ({
  kind: "stack", id, dn: 100, diameterMm: 101, maxSpeedMs: 3,
  swept: true, stackVentDn: 100, secondaryDn: 0, fixtures, children: [],
});
const main = {
  kind: "building drain", id: "main", dn: 100, diameterMm: 101, gradientPct: 1,
  roughnessMm: 1, viscosityM2s: 1.307e-6, filling: 0.5, continuousLs: 0, pumpedLs: 0.3,
  minSpeedMs: 0.5, minSpeedAt: "flow", maxSpeedMs: 2.5, minGradientPct: 0.5, fixtures: [],
  children: [stack("bath", ["wc6", "basin", "shower"]), stack("kitchen", ["sink", "dishwasher"])],
};
const { rows: [row], pass } = checkBuildingDrain(main, "I", frequency.intermittent);
console.log(row.flowLs, "of", row.capacityLs.toFixed(2), "L/s");
console.log(row.filling.toFixed(2), "full,", row.speedMs.toFixed(2), "m/s", pass);
```

```text
2.3 of 2.86 L/s
0.44 full, 0.67 m/s true
```
<!-- #endregion worked -->
## Validation
<!-- #region validation -->
The [test suite](https://github.com/aich-live/aich-plumb/tree/main/test) checks supply and drain
trees, invalid inputs, published examples and all four printed outputs.

- [UT Austin, Pipes B][ut], examples 10.2 and 10.3, give 9.83 m laminar oil head
  (recomputed in the test; `headLoss` accepts water properties only) and
  12.2 m turbulent water head (ν = 1e-6 m²/s). Tests allow 0.03 m and 0.35 m for rounding and
  chart reading.
- [Shamsi, Fluid Mechanics][ysu], example 17.2, gives Moody f ≈ 0.028 at Re 400000
  and ε/D = 0.004. The chart tolerance is 0.001. Independent Colebrook residual checks
  use 1e-10. Example 17.4 prints 90.3 ft. Recomputing in SI with
  300 US gpm, 1000 ft, 0.3355 ft bore and C = 100 gives 90.4 ft (tolerance 0.1 ft).

`partFullFlow` is compared with 118 published values. [Method and test set][method] says how they were
picked, and names the values that are left out with the reason.

| Source | Values | Accepted beyond half of the last printed digit |
| --- | ---: | ---: |
| [Geberit][geberit], calculated, filling 0.5 and 0.7, stated roughness 1.0 mm | 76 | 0.07 % |
| [Düker][dueker], calculated, filling 0.5, 0.7 and 1.0, compared at 1.0 mm | 24 | 0.1 % |

| Source | Values | Accepted deviation |
| --- | ---: | ---: |
| [NBS Monograph 86][nbs], measured, drains that are just full | 14 | 5 % |
| [Approved Document H][adh], Table 6, filling 0.75, compared at 0.6 mm | 4 | 6 % |

The makers calculate too, so they confirm the arithmetic and not the flow in a real drain. The measured
flows are for a full section. No open table of measured depths in partly filled drains was found.
<!-- #endregion validation -->
## Limits
<!-- #region limits -->
Use intermittent residential loads. US fixture weights and the System III vent minimum
need independent confirmation. No flush valves.

`checkDrain` has no pumped or continuous flow and no partial-flow depths. `checkBuildingDrain` covers steady
flow in a straight, round drain. It does not cover surcharge, backflow, rain in the same pipe, manholes,
bends, junctions, the wave of a flush or the transport of solids. It does not check ventilation, or the
least DN for a WC that is listed in its own `fixtures`: declare that WC as a branch.

System III covers selected single-appliance branches (Tables 6 and 9, minimum 1.8%,
DN 40 basins and DN 100 swept WC connections). WC loads use the upper range.
Washers and WC9 are excluded throughout. Under [Approved Document H §1.24][vent],
use `ventDn` in mm, minimum 25 or 32 above 15 m or five bends.
Optional `ventLengthM` and `ventBends90` default to branch values. See the row’s `basis`.
Separate System IV soil and waste trees. System II plain drops are limited to 3 m through
DN 70 and 1 m for mixed WC runs. Check seals, fittings, long vents, valves and local rules separately.
<!-- #endregion limits -->
## Determinism and platforms
Calculations run synchronously without network access. Keep fixture order fixed for ties.
Allow for floating-point rounding across platforms.
## Development
Run `npm ci`, then `npm test` for lint, compilation and tests. Use `npm run build` followed by
`node --test test/readme.mjs` for examples alone. Run `npm run site:dev` or `npm run site:build`.
## License
MIT OR Apache-2.0. Standards remain the property of their owners.
The @stdlib numerical dependencies use Apache-2.0. See NOTICE and the bundled license files.
<!-- #region sources -->
[ci]: https://github.com/aich-live/aich-plumb/actions/workflows/ci.yml
[ut]: https://caee.webhost.utexas.edu/prof/kinnas/319LAB/slides_s23/pipes_b.pdf
[ysu]: https://ushamsi.people.ysu.edu/PSU/1-Fluid.pdf
[rough]: https://www.ti-soft.com/en/support/help/heatingdesign/project/parameters/hydronic-settings/pipe-roughness/absolute_pipe_roughness
[ipc]: https://codes.iccsafe.org/content/IPC2015/appendix-e-sizing-of-the-water-piping-system
[upc]: https://www.mcwd.dst.ca.us/files/3c54d4925/Table-610.3.pdf
[hunter]: https://www.csu.org/hubfs/39606065/Document%20Library/CommercialWaterMeterSizing.pdf#page=5
[curve]: https://researchportal.northumbria.ac.uk/ws/files/2986026/JT_JP_Oversizing_DCWS_CIBSE_ref_no_63.pdf#page=7

[both]: https://researchportal.northumbria.ac.uk/ws/files/2986026/JT_JP_Oversizing_DCWS_CIBSE_ref_no_63.pdf#page=10
[vent]: https://assets.publishing.service.gov.uk/media/5a80cf9ded915d74e33fc8ae/BR_PDF_AD_H_2015.pdf#page=12
[adh]: https://assets.publishing.service.gov.uk/media/5a80cf9ded915d74e33fc8ae/BR_PDF_AD_H_2015.pdf#page=18
[dueker]: https://www.tab.de/download/356158/SML.pdf#page=38
[geberit]: https://www.heinze.de/m2/52/62052/pdf/36/15230736px595x842.pdf#page=39
[manchester]: https://web.archive.org/web/2023/https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics2/t2.pdf#page=28
[method]: https://github.com/aich-live/aich-plumb/blob/main/docs/building-drain.md
[nbs]: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph86.pdf#page=24
[processes]: https://www.mdpi.com/2227-9717/13/4/1089
[swaffield]: https://nvlpubs.nist.gov/nistpubs/jres/088/jresv88n6p389_A1b.pdf
[water]: https://srd.nist.gov/jpcrdreprint/1.555581.pdf#page=5
[chart]: https://iapmo.org/media/2jidam5p/2018-upc-errata-3rd-print.pdf
[worksheet]: https://www.phoenix.gov/content/dam/phoenix/pddsite/documents/trt/external/dsd_trt_pdf_00529.pdf
[pex]: https://www.uponor.com/getmedia/cc801bf5-7a90-426b-a4a9-5811dc4ca101/pex-piping-systems-design-and-installation-manual.pdf?sitename=USA#page=53
[pexk]: https://brandportal.uponor.com/m/50821372924b4313/original/PI-PEX-tap-water-heating-UK-1142160.pdf#page=2
[pp]: https://aquatherm.com/faq/
[ppk]: https://www.aquatherm.de/fileadmin/user_upload/IN-aquatherm-tuberias-de-PPR-en-sector-naval.pdf#page=23
[cu]: https://aquatherm.com/wp-content/uploads/2018/10/aquatherm_PSDMay09.pdf#page=2
[cuk]: https://www.kme.com/fileadmin/SERVICE_AND_MEDIA/MEDIA/COPPER_PRODUCTS/COPPER_TUBES/SCT_General_Catalogue_EN.pdf#page=20
[pvc]: https://ipexna.com/wp-content/uploads/2025/09/Manual-EN-IPEX-Pressure-Piping-Systems.pdf#page=51
[pvck]: https://www.vinidex.com.au/app/uploads/pdf/VIN162-Supermain-PVC-O-Catalogue.pdf#page=6
<!-- #endregion sources -->
