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
mixed outlet once. Tanks take cold water only. Geometry and material properties are inputs.

Pressure at each outlet equals inlet pressure less ρg times the signed rise and total head loss.
The governing path minimizes residual pressure minus the fixture minimum. Rows check local
velocity, head loss and local taps. The network passes when every row passes.
For sizing, evaluate each proposed bore with the same tree and limits.

- EN 806-3:2006 Table 2 supplies LU. Tables 3.2 and 3.7 give copper and PVC-C internal
  diameters. Typical smooth-pipe roughness follows [TiSoft][rough].
  [Annex B Figure B.1][curve] is approximated by log-log interpolation through the
  plotted endpoints in Figure 2. Use the 2 LU line for multiple 1 LU outlets. The
  lines meet near 300 LU at 1.7 L/s and end near 5000 LU at 9 L/s. Standard intermittent
  installations only.
- [IPC Appendix E][ipc] E103.3(2) and [UPC Table 610.3][upc] give private fixture weights.
  UPC separate mixed branches use note 3. Tank denotes a gravity cistern (UPC 1.6 gpf).
  Both US models use the [IPC tank Hunter demand table][hunter] E103.3(3), rounding up
  to the next sampled load through 50 WSFU. UPC weights with IPC demand are an explicit
  hybrid estimate. Flush valves and continuous demands are excluded.
- Darcy–Weisbach uses 64/Re through 2000 and the Colebrook–White equation from 4000,
  interpolating friction factor linearly between endpoints. Minor head is ΣK v²/(2g).
  Alternatively supply `{ method: "hazen", c: 130 }` with the applicable coefficient.
  Hazen–Williams uses 10.67 L (Q/C)^1.852 / D^4.87 in m and m³/s.
  Static and friction calculations omit endpoint velocity-head differences.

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
Qww = K √ΣDU. Capacity checks use the larger of Qww and the largest appliance discharge.
No pumped or continuous inputs are included. Valve airflow uses Qww as Qtot.
`selectedDn` is the first eligible hydraulic size for the declared ventilation mode and
geometry. A null selection means no supported size. Check vent dimensions at the actual DN.
The governing row prioritizes failures then the larger of capacity and velocity utilization.
Velocity is a full-area equivalent Q/A. Gravity head loss is null because the tables do
not solve water depth or energy grade. These checks do not model partly filled flow.

System III supports selected single-appliance runs from Tables 6 and 9 with 1.8% minimum,
DN 40 basins and DN 100 swept WC connections. WC loads use the upper range. Washer runs
and groups are excluded. These rows have no tabulated flow capacity or vent diameter.
System IV requires separate soil and waste trees. System II plain branches conservatively
limit drops to 3 m through DN 70 and 1 m for mixed WC runs. Trap seals, fitting details,
long vent adjustments, valve suitability and local amendments require separate checks.

## Numerical references

- [UT Austin, Pipes B][ut], examples 10.2 and 10.3, give 9.83 m laminar oil head
  and 12.2 m turbulent water head. Tests allow 0.03 m and 0.35 m for rounding and
  chart reading.
- [Shamsi, Fluid Mechanics][ysu], example 17.2, gives Moody f ≈ 0.028 at Re 400000
  and ε/D = 0.004. The chart tolerance is 0.001. Independent Colebrook residual checks
  use 1e-10. See also examples 17.3–17.4 for the pipe loss methods.

[ut]: https://caee.webhost.utexas.edu/prof/kinnas/319LAB/slides_s23/pipes_b.pdf
[ysu]: https://ushamsi.people.ysu.edu/PSU/1-Fluid.pdf
[rough]: https://www.ti-soft.com/en/support/help/heatingdesign/project/parameters/hydronic-settings/pipe-roughness/absolute_pipe_roughness
[ipc]: https://www.cityofwheeleror.gov/media/10056#page=4
[upc]: https://www.mcwd.dst.ca.us/files/3c54d4925/Table-610.3.pdf
[hunter]: https://www.csu.org/hubfs/39606065/Document%20Library/CommercialWaterMeterSizing.pdf#page=5
[curve]: https://researchportal.northumbria.ac.uk/ws/files/2986026/JT_JP_Oversizing_DCWS_CIBSE_ref_no_63.pdf#page=7
