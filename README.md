# aich-plumb

Residential supply and sanitary drainage calculations for Node.js 22+ (TypeScript, ESM).
Run `npm ci` and `npm test` for numeric lint, compilation and tests.
`npm run build` emits JavaScript and declarations in `dist`.

## Supply

```ts
import { checkSupply, materials } from "aich-plumb";

const report = checkSupply({
  id: "bathroom",
  diameterMm: 16,
  lengthM: 12,
  riseM: 3,
  elevationM: 3,
  minorK: 4,
  resistance: {
    method: "darcy",
    viscosityM2s: 1.004e-6,
    roughnessMm: materials.copper.roughnessMm,
  },
  maxSpeedMs: 2,
  maxLossM: 5,
  fixtures: [{ outlet: "shower", minimumKPa: 100 }],
  children: [],
}, { model: "en", side: "cold", densityKgM3: 998, pressureKPa: 250 });

console.log(report.governing.path, report.governing.pressureKPa, report.pass);
```

Declare a separate tree per circuit. Each node represents one pipe ending at its fixtures
and child connections. IDs must be unique. Every leaf needs a fixture. Demand uses all
descendant fixtures once per pipe. For hot water set `side: "hot"` and supply the density
and viscosity at design temperature. Use `combined` for the common supply, counting each
mixed outlet once. Tanks take cold water only. Model each high point as a pipe end.
Lengths must be positive in m. The library accepts bores of 1–1000 mm, water density
950–1000 kg/m³ and kinematic viscosity 2e-7–2e-6 m²/s. These are input checks.

Each pipe requires its signed outlet `elevationM` relative to the source (0 m).
It must equal the inlet elevation plus the segment's signed `riseM` within 1e-9 m.
Use positive rises for uphill segments and negative rises for descents.
Hazen C is dimensionless and ranges from 60 to 170 inclusive. Absolute roughness
must be 0–5 mm inclusive and strictly below 5% of the bore.

Pressure at each outlet equals inlet pressure less ρg times the signed rise and total head loss.
The governing path minimizes residual pressure minus the fixture minimum. Rows check local
velocity, head loss, local taps and gauge pressure at both ends. Source `minimumKPa`
defaults to 0 and sets the pressure floor throughout the tree. Tap `minimumKPa` applies
at that fixture. `governing.pressurePass` checks the fixture minimum alone.
The network passes when every row passes.
For sizing, evaluate each proposed bore with the same tree and limits.

- EN 806-3:2006 Table 2 supplies LU. Tables 3.2 and 3.7 give copper and PVC-C internal
  diameters. CPVC roughness follows [TiSoft][rough].
  [Annex B Figure B.1][curve] is approximated by log-log interpolation through the
  plotted endpoints in Figure 2. Use the 2 LU line for multiple 1 LU outlets. The
  lines meet near 300 LU at 1.7 L/s and end near 5000 LU at 9 L/s. Standard intermittent
  installations only.
  The 0.93 L/s reference at 50 LU with a 4 LU bath is library-computed.
- `ipc` uses [2015 IPC E103.3(2)][ipc] private weights and the [E103.3(3) flush-tank
  table][hunter]. The 8 lb washer contributes 1 WSFU per side and 1.4 combined.
  The automatic dishwasher contributes 1.4 hot or combined and has no cold entry.
  These weights are unverified against the official table.
- `upc` uses UPC 610.3 weights as published in the [2022 California Plumbing Code][upc]
  (2021 UPC basis). The washer contributes 4 WSFU and the dishwasher 1.5.
  Note 3 permits 75% per side for fixtures with both connections; the dishwasher is hot-only. Supply `upcTable` as ascending
  positive `[WSFU, US gpm]` pairs from the applicable [UPC flush-tank curve][chart].
  Exact UPC samples are unverified and omitted. Flow must be nondecreasing.
- `upcIpc` means **UPC 610.3 fixture units with the IPC E103.3(3) flush-tank demand curve**.
  The [Phoenix worksheet][worksheet] lists both codes for weights and conversion.
  Approval of this particular combination is unverified. IPC samples end at 50 WSFU.
  All US modes round up to the next sample without extrapolation. Tanks use gravity
  cisterns (UPC 1.6 gpf). Flush valves and continuous demands are excluded.
- Darcy–Weisbach uses 64/Re through 2000 and the Colebrook–White equation from 4000,
  interpolating friction factor linearly between endpoints. Minor head is ΣK v²/(2g).
  Alternatively supply `{ method: "hazen", c: 130 }` with the applicable coefficient.
  Hazen–Williams uses 10.67 L (Q/C)^1.852 / D^4.87 in m and m³/s.
  Static and friction calculations omit endpoint velocity-head differences.

### Pipe reference inputs

Select coefficients for the installed product. The columns can refer to different products.

| materials key | Hazen C (`c`) | Absolute roughness (`roughnessMm`) |
| --- | --- | --- |
| pex | [Uponor PEX-a 163][pex] | [Uponor PE-X 0.0005][pexk] |
| ppr | [Aquatherm 150][pp] | [Aquatherm Blue Pipe 0.007][ppk] |
| copper | [Aquatherm comparison 135][cu] | [KME 0.0015][cuk] |
| pvc | [IPEX 150][pvc] | [Vinidex PVC-U and PVC-O 0.003][pvck] |

## Drainage

```ts
import { checkDrain, frequency } from "aich-plumb";

const result = checkDrain({
  kind: "stack", id: "main", dn: 100, diameterMm: 104, maxSpeedMs: 3,
  swept: true, stackVentDn: 100, secondaryDn: 0, fixtures: [],
  children: [{
    kind: "branch", id: "sink", dn: 50, diameterMm: 46, maxSpeedMs: 3,
    gradientPct: 2, lengthM: 3, dropM: 0, bends90: 1, directionChangeDeg: 90,
    ventDn: 0, fixtures: ["sink"], children: [],
  }],
}, "I", frequency.intermittent);
console.log(result.governing.path, result.rows);
```

Declare stacks from the drain toward upstream branches. A branch covers the complete
trap-to-stack run. Use nominal DN for lookup and bore in mm for velocity. Positive vent
diameters declare vented branches or secondary ventilation. Stack vents must cover stack DN.
`dropM` covers steep drops, excluding the ordinary gradient. Exclude the connection bend
from `bends90`. Include all changes in `directionChangeDeg`.

EN 12056-2:2000 clauses 6.2–6.5, Tables 2–12 supply the data in `src/tables.ts`.
Appliance keys are `basin`, `bidet`, `shower`, `pluggedShower`, `bath`, `sink`, `dishwasher`,
`washer6kg`, `washer12kg`, `wc6`, `wc7_5`, `wc9`, `floorGully50`, `floorGully70` and `floorGully100`.
The floor gully suffix gives the outlet DN. Systems I, II and IV have discharge units for all
three sizes. In System III, `waste` and `checkDrain` throw a `RangeError` for any floor gully.

Table 3 permits K of 0.5, 0.7, 1 or 1.2. Qww = K √ΣDU.
Capacity checks use the larger of Qww and the largest appliance discharge.
No pumped or continuous inputs are included. Valve airflow uses Qww as Qtot.
`selectedDn` is the first eligible hydraulic size for the declared ventilation mode and
geometry. A null selection means no supported size. Check vent dimensions at the actual DN.
Unlisted System II DN 100 WC branches and oversized System III branches return
`status: "outside table range"` and `pass: null` when other checks pass.
Failures govern over unknowns, then passes. Ties use the larger capacity or velocity ratio.
Velocity is a full-area equivalent Q/A. Gravity head loss is null because the tables do
not solve water depth or energy grade. These checks do not model partly filled flow.

System III supports selected single-appliance runs from Tables 6 and 9 with 1.8% minimum,
DN 40 basins and DN 100 swept WC connections. WC loads use the upper range. Washers and
WC9 are excluded on branches and stacks. Groups are excluded on branches.
Single-appliance vents follow [England Approved Document H, H1 §1.24][vent] in mm,
25 minimum or 32 for more than 15 m or more than five bends.
Supply `ventLengthM` and `ventBends90` for the vent run. Each omitted measurement
defaults to the drain branch. The row's `basis` identifies both sources.
The EN Table 9 vent minimum is unverified.
Use the vent diameter in mm for System III `ventDn`.
System IV requires separate soil and waste trees. System II plain branches conservatively
limit drops to 3 m through DN 70 and 1 m for mixed WC runs. Trap seals, fitting details,
long vent adjustments, valve suitability and local amendments require separate checks.

## Numerical references

- [UT Austin, Pipes B][ut], examples 10.2 and 10.3, give 9.83 m laminar oil head
  (recomputed in the test; `headLoss` accepts water properties only) and 12.2 m turbulent water head (ν = 1e-6 m²/s). Tests allow 0.03 m and 0.35 m for rounding and
  chart reading.
- [Shamsi, Fluid Mechanics][ysu], example 17.2, gives Moody f ≈ 0.028 at Re 400000
  and ε/D = 0.004. The chart tolerance is 0.001. Independent Colebrook residual checks
  use 1e-10. Example 17.4 prints 90.3 ft. Recomputing in SI with
  300 US gpm, 1000 ft, 0.3355 ft bore and C = 100 gives 90.4 ft (tolerance 0.1 ft).

[ut]: https://caee.webhost.utexas.edu/prof/kinnas/319LAB/slides_s23/pipes_b.pdf
[ysu]: https://ushamsi.people.ysu.edu/PSU/1-Fluid.pdf
[rough]: https://www.ti-soft.com/en/support/help/heatingdesign/project/parameters/hydronic-settings/pipe-roughness/absolute_pipe_roughness
[ipc]: https://codes.iccsafe.org/content/IPC2015/appendix-e-sizing-of-the-water-piping-system
[upc]: https://www.mcwd.dst.ca.us/files/3c54d4925/Table-610.3.pdf
[hunter]: https://www.csu.org/hubfs/39606065/Document%20Library/CommercialWaterMeterSizing.pdf#page=5
[curve]: https://researchportal.northumbria.ac.uk/ws/files/2986026/JT_JP_Oversizing_DCWS_CIBSE_ref_no_63.pdf#page=7

[vent]: https://assets.publishing.service.gov.uk/media/5a80cf9ded915d74e33fc8ae/BR_PDF_AD_H_2015.pdf#page=12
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
