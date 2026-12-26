# Capacity of a building drain: method and test set

`checkDrain` sizes branches and stacks from tables. A drain that takes a stack, or several branches,
has no row there. This page fixes how its capacity is calculated, what the caller states, and the
published values that the calculation is compared with. It was written before the code.

## 1. Formula

Steady, uniform flow with a free surface in a round pipe. The filling is `y = h/d`, the water depth over
the bore. With `φ = acos(1 − 2y)` and `sin φ = 2·√(y(1 − y))`:

```text
A = d²/4 · (φ − sin φ · cos φ)            area of the water
R = d/4  · (1 − sin φ · cos φ / φ)        hydraulic radius, d/4 at y = 0.5 and at y = 1
s = √(8 · g · R · i)                      i = gradient, m/m
v = −2 · s · log10( k / (4 · 3.7 · R) + 2.51 · ν / (4 · R · s) )
Q = A · v
```

This is the Colebrook-White formula with `4R` in place of the diameter. It uses the constants that the
library already has in `frictionFactor`, so a full section gives the same loss as `headLoss`.

**Why not Manning.** [Swaffield and Bridge, NBS Journal of Research 88 (1983)][swaffield] measured partly
filled 100 mm drains. Manning's `n` changed with the slope and with the flow, and they call it unsuitable
for bores below about 1 m. They give the formula above for normal depth.

**What speaks against it.** The formula comes from full pipes.
- The [University of Manchester notes, Hydraulics 2, section 2.3][manchester] call it unsatisfactory for
  open conduits, because the shear stress is not constant along the wetted wall.
- [Koutsospyrou et al., Processes 13 (2025) 1089][processes] measured 175 flows in PVC pipes of 102 and
  152 mm. The formula could match them, but only with a roughness at least ten times the usual value for
  PVC. The usual Manning values fitted without that change.

So the roughness must be a value for a drain in use, not for a new pipe. The library has no default for it.

**Where the formula ends.** The flow is largest near `y = 0.94` and falls again up to the full section. A
filling is therefore searched only below 0.93, where each flow has one depth. Below a Reynolds number of
4000 there is no answer. A flow of 0.3 l/s in a 150 mm bore at 0.5 % is still at about 9000.

## 2. Limits, and who states them

The library sets none of these. They are examples of what a caller can state, with the source.

| Source | Filling | Gradient | Speed | Bore |
|---|---|---|---|---|
| [Geberit 2022][geberit], pp. 39 and 47, German practice, inside a building | 0.5, or 0.7 after a pumped inflow | 0.5 % or more | 0.5 m/s or more | |
| the same, outside a building | 0.7 | 1 : DN or more | 0.7 to 2.5 m/s | |
| [Approved Document H 2015][adh], 2.33, Table 6 and Diagram 9, England | 0.75 | 1:40, 1:80 or 1:150, by flow, size and WCs | none | 75 mm, or 100 mm with a WC |

| Source | Roughness |
|---|---|
| [Geberit 2022][geberit], tables 15 to 30 | 1.0 mm, called operating roughness |
| [NBS Monograph 86][nbs], Table 4, measured, average for each drain | plastic 0.005 to 0.02 mm, new metal 0.04 to 0.18 mm, cast iron from before 1939 0.7 to 0.8 mm |

The bore matters more than the temperature. At 1 %, `y = 0.5` and 1.0 mm, a DN 100 pipe carries 2.5 l/s
with a bore of 96 mm and 3.0 l/s with 103 mm. Water at 20 °C instead of 10 °C changes the capacity by
0.3 %. At 10 °C the viscosity is 1.307e-6 m²/s ([Kestin et al. 1978][viscosity], table 2), and the
comparisons below use it unless they say otherwise.

## 3. Interface

```ts
interface DrainSection {
  diameterMm: number;      // inside diameter
  gradientPct: number;     // > 0
  roughnessMm: number;     // > 0
  viscosityM2s: number;    // 2e-7 to 2e-6, as for a supply
  filling: number;         // highest h/d, > 0 and <= 1
}

interface BuildingDrain extends DrainSection {
  kind: "building drain";
  id: string;
  dn: number;
  fixtures: readonly Appliance[];                     // connected to this pipe directly
  children: readonly (BuildingDrain | Drain)[];       // drains, stacks and branches that enter it
  continuousLs: number;    // enters here without interruption, 0 if none
  pumpedLs: number;        // enters here from a pump, 0 if none
  minSpeedMs: number;      // 0 states that there is no limit
  minSpeedAt: "filling" | "flow";
  maxSpeedMs: number;
  minGradientPct: number;  // 0 states that there is no limit
}

partFullFlow(section: DrainSection): { capacityLs, speedMs, hydraulicRadiusMm, reynolds }
checkBuildingDrain(root: BuildingDrain, system: System, k: number): { rows, stacks, governing, pass }
```

- Every field is required. Nothing that makes a pass easier is assumed.
- `dn` alone is not enough: no table turns it into a bore, because makers differ. A bore more than 8 %
  above `dn` is refused, as it is most likely an outside diameter, such as 110 mm for DN 100. Published
  bores reach 6.8 % above ([ACO][aco], DN 80 with 85.4 mm). This does not find every such mistake: 160 mm for DN 150 is 6.7 % above.
- The flow is `max(K·√ΣDU, largest DU) + Σ continuous + Σ pumped`, with everything upstream. The discharge
  units are added before the root, so diversity is applied once and not for each stack. Geberit takes
  the larger of `K·√ΣDU + continuous + pumped` and the largest DU, which is never more than this.
- `rows` has one row for each building drain: the loads as in `checkDrain`, then `capacityLs`,
  `utilization`, `filling` and `speedMs` at the design flow, `speedAtFillingMs` at the stated filling, the
  stated limits, `reasons`, `status` and `pass`.
- `minSpeedAt` names which of the two speeds has to reach `minSpeedMs`. They differ: 2 l/s in a 152 mm bore
  at 1 % runs at 0.63 m/s, and at half filling the same pipe runs at 0.94 m/s.
- `reasons` lists each limit that is not met: capacity, speed, gradient, or a `dn` smaller than a pipe that
  enters it. `filling` is `null` if the flow has no depth below 0.93.
- `pass` is `null` with the reason "outside formula range" for a Reynolds number below 4000.
- `stacks` has the results of `checkDrain` for the stacks and branches that enter, so one call checks the
  whole tree, and `pass` is true only if all of it passes.
- In System IV the waste and soil stacks stay separate trees. They may enter the same building drain.
- A gradient, roughness or bore of 0 or less, a filling outside 0 to 1, and a repeated `id` throw a
  `RangeError`, as elsewhere in the library.

One dependency is added, `@stdlib/math-base-special-acos`, from the same publisher and under the same
licence as the two that are there. The filling is found with a fixed number of bisections. Loads are added
up once per pipe, so the time grows with the number of pipes and not with its square.

## 4. Test set

The sample is chosen by position in each source, not by result. The formula was tried on these sources
before the tolerances were written, so the tolerances are not blind. The last column gives that trial.

| Source | What it shows | Values | Accepted | Trial |
|---|---|---|---|---|
| [Geberit 2022][geberit], tables 15 to 18, all six bores (44 to 148 mm), 0.5, 1, 2 and 5 %, filling 0.5 and 0.7, stated roughness 1.0 mm | same result as a maker's own calculation | 48 flows, 48 speeds | half of the last printed digit + 0.1 % | all 1,280 values of tables 15 to 30: + 0.07 % at most |
| [Düker 2011][dueker], p. 74, all eight bores (51 to 314 mm), 0.5, 1, 2 and 3 %, filling 0.5, 0.7 and 1.0, roughness not stated, compared at 1.0 mm | a third filling and larger bores | 96 flows | half of the last printed digit + 0.5 % | sample: + 0.40 % at most; all 432 flows of the page: one outside, see below |
| [NBS Monograph 86][nbs], Table 4, drains just full, bores 74 to 165 mm, measured, at the average roughness of each drain and 1.0e-6 m²/s | measured flows, full section only | 14 flows | 5 % | −3.2 to +1.8 % |
| [Approved Document H][adh], Table 6, filling 0.75, roughness not stated, compared at 0.6 mm | published capacities outside German practice | 5 flows | 6 % for the bores of 75 and 100 mm | −5.2 to +1.8 % |

Three more sources check the shape without a table. The largest flow lies near 0.94 in the
[Manchester notes][manchester] and near 0.95 in [NPTEL, module 7, lecture 8][nptel]. The
[TU Delft slides][delft] have the same speed at half and at full filling, and half the flow.

Tests without a published value: a full section agrees with `headLoss`; capacity rises with bore and
gradient and falls with roughness; the filling found for a flow gives that flow back.

**Outliers.** A value is set aside only for a reason in its source, never for the size of its deviation,
and each one is named here.
- NBS marks six flows of two older drains as estimated, and one of the two bores as nominal. They are
  reported (−5.3 to +2.1 %) and not judged.
- Approved Document H, 150 mm at 1:150, 15.0 l/s: the calculation gives 13.1 l/s, 13 % less. No single
  roughness fits this row and the other four. It is reported and not judged.
- Düker, 51 mm at 1.3 % and filling 0.7, prints 0.8 l/s and the calculation gives 0.88. It is outside the
  sample.

**What the set does not show.** Geberit and Düker calculate, so they confirm the arithmetic and the German
practice, not the flow in a real drain. The measured flows are for a full section, and their roughness
comes from the same measurements. No open table of measured depths in partly filled drains was found.

The 210 judged values stay in the tests with their source. Whole tables are not copied.

## 5. What it does not do

- Surcharge, backflow, or a drain that runs under pressure.
- Rain in the same pipe. A caller that adds it as a continuous flow has to state its size.
- Manholes, bends, junctions, and the hydraulic jump at the foot of a stack.
- The wave of a flush, its attenuation along the drain, and the transport of solids. The speed is a stated
  limit, not a proof of self-cleaning.
- Ventilation of the drain, and drains that are not round.
- The choice of a filling, a roughness, a speed or a gradient. These come from the code that applies.

[aco]: https://www.heinze.de/m2/20/65020/etc/44/48648744.pdf
[adh]: https://assets.publishing.service.gov.uk/media/5a80cf9ded915d74e33fc8ae/BR_PDF_AD_H_2015.pdf
[delft]: https://ocw.tudelft.nl/wp-content/uploads/2.5_Hydraulic_design_of_urban_drainage_systems.pdf
[dueker]: https://www.tab.de/download/356158/SML.pdf
[geberit]: https://www.heinze.de/m2/52/62052/pdf/36/15230736px595x842.pdf
[manchester]: https://web.archive.org/web/2023/https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics2/t2.pdf
[nbs]: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph86.pdf
[nptel]: https://archive.nptel.ac.in/content/storage2/courses/105105048/M7L8.pdf
[processes]: https://www.mdpi.com/2227-9717/13/4/1089
[swaffield]: https://nvlpubs.nist.gov/nistpubs/jres/088/jresv88n6p389_A1b.pdf
[viscosity]: https://srd.nist.gov/jpcrdreprint/1.555581.pdf
