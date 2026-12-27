# Capacity of a building drain: method and test set

`checkDrain` sizes branches and stacks from tables. A drain that takes a stack, or several branches,
has no row there. This page fixes how its capacity is calculated, what the caller states, and the
published values that the calculation is compared with. The formula and the sources were fixed before the code.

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
It matters: with 0.003 mm, a value for new PVC, a bore of 101 mm at 1 % and half filling seems to carry
4.1 l/s, and with 1.0 mm it carries 2.9 l/s.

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

**Not checked.** Geberit asks for more than this table holds. A collecting drain without a stack needs at
least one vent of DN 70 through the roof (p. 39), and a house of one storey without a stack is that case. An
example on p. 77 adds a highest gradient of 2 %. The library knows neither the vents of a drain nor a highest
gradient.

The bore matters more than the temperature. At 1 %, `y = 0.5` and 1.0 mm, a DN 100 pipe carries 2.5 l/s
with a bore of 96 mm and 3.0 l/s with 103 mm. Water at 20 °C instead of 10 °C changes the capacity by
0.3 %. At 10 °C the viscosity is 1.307e-6 m²/s ([Kestin et al. 1978][viscosity], table 2), and the
comparisons below use it unless they say otherwise.

## 3. Interface

`partFullFlow` gives the capacity of one pipe. `checkBuildingDrain` checks a tree of building drains and the
stacks and branches that enter them. The [README][api] lists every field. These are the reasons behind it:

- Every input is required, and a missing one is refused. Some codes have no highest speed. A `maxSpeedMs` of
  `null` states that, as a 0 does for the least speed and gradient, and the result names each of them in
  `limitsNotSet`. Nothing that makes a pass easier is assumed.
- A WC in the `fixtures` of the drain itself is refused. As a branch it gets the least DN that `checkDrain`
  has for it, and the drain fails below the DN of what enters.
- `dn` alone is not enough: no table turns it into a bore, because makers differ. A bore more than 8 %
  above `dn` is refused, as it is most likely an outside diameter, such as 110 mm for DN 100. Published
  bores reach 6.8 % above ([ACO][aco], DN 80 with 85.4 mm). This does not find every such mistake: 75 mm
  for DN 70 is 7.1 % above, 160 mm for DN 150 is 6.7 % above, and 90 mm for DN 90 and 125 mm for DN 125 are
  equal to it. All four are accepted.
- `checkBuildingDrain` refuses a roughness below 0.2 mm, because it is that of a new pipe. In NBS Monograph
  86 the averages for each drain are at 0.18 mm or less in new pipes and at 0.67 mm or more in old ones.
  Single values reach 0.23 mm in a new pipe and 0.49 mm in an old one. `partFullFlow` accepts it, as the
  comparison with those measurements needs it.
- A gradient above 20 % is refused. It is most likely 1:80 given as 80.
- The flow is `max(K·√ΣDU, largest DU) + Σ continuous + Σ pumped`, with everything upstream. The discharge
  units are added before the root, so diversity is applied once and not for each stack. Geberit takes
  the larger of `K·√ΣDU + continuous + pumped` and the largest DU, which is never more than this.
- `minSpeedAt` names which speed has to reach `minSpeedMs`, that at the design flow or that at the stated
  filling. They differ: 2 l/s in a 152 mm bore at 1 % runs at 0.63 m/s, and at half filling the same pipe
  runs at 0.94 m/s. Both are returned. `maxSpeedMs` is compared with the higher of the two.
- In System IV the waste and soil stacks stay separate trees. They may enter the same building drain.
- A Reynolds number below 4000 gives `pass: null`, or an error in `partFullFlow`.

One dependency is added, `@stdlib/math-base-special-acos`, from the same publisher and under the same
licence as the two that are there. The filling is found with 50 bisections. Loads are added up once for each
pipe, so the time grows with the number of pipes and not with its square.

## 4. Test set

The values are picked by their position in each source, not by result, and no more than a tenth of any
maker's table is used. The formula was tried on these sources before the tolerances were written, so the
tolerances are not blind. The trial column covers all values of the source and not only the picked ones.

| Source | Picked | Accepted | Trial with every value |
|---|---|---|---|
| [Geberit 2022][geberit], tables 15 to 30, stated roughness 1.0 mm | 64 flows and 12 speeds: 31 bores from 26 to 295 mm, 0.5 to 5 %, filling 0.5 and 0.7 | half of the last printed digit + 0.07 % | 1,278 of 1,280 values: + 0.07 % at most, and two left out |
| [Düker 2011][dueker], p. 74, roughness not stated, compared at 1.0 mm | 24 flows: eight bores from 51 to 314 mm, 0.6 to 3 %, filling 0.5, 0.7 and 1.0 | half of the last printed digit + 0.1 % | 432 flows: + 0.05 % at most, but for one that needs + 0.40 % (51 mm at 2 %, filling 0.5) and one left out |
| [NBS Monograph 86][nbs], Table 4, measured, drains just full, average roughness of each drain. It states no water temperature. 1.0e-6 m²/s is assumed, for 20 °C | all 14 flows that the source does not mark as estimated, bores 74 to 165 mm | 5 % | −3.2 to +1.8 %. For water at 10 °C: −4.9 to +0.2 % |
| [Approved Document H][adh], Table 6, filling 0.75, roughness not stated, compared at 0.6 mm | 4 of 5 flows, bores 75 and 100 mm | 6 % | −5.2 to +1.8 % |

The 118 values are in `test/data/part-full.json` with their source, the rule that picked them, and those
that are left out.

Three more sources check the shape without a table. The largest flow lies near 0.94 in the
[Manchester notes][manchester] and near 0.95 in [NPTEL, module 7, lecture 8][nptel]. The
[TU Delft slides][delft] have the same speed at half and at full filling, and half the flow. They put the
largest flow at 85 %, which is not what this formula gives and not what the other two have.

Tests without a published value: a full section agrees with `headLoss`; capacity rises with bore, gradient
and filling and falls with roughness; the filling found for a flow gives that flow back.

**Left out.** A value is left out only for a reason that is named here.
- Geberit, 26 mm at 0.5 % and filling 0.5, flow and speed: the Reynolds number is below 4000, and the library
  gives no answer there.
- Düker, 51 mm at 1.3 % and filling 0.7, prints 0.8 l/s. The calculation gives 0.88. It is taken for a
  misprint of 0.9: the same column prints 1.0 at 1.6 %, so at least 0.95, and the flow grows with the root
  of the gradient, so at least 0.85 at 1.3 %.
- Approved Document H, 150 mm at 1:150, 15.0 l/s: the calculation gives 13.1 l/s, 13 % less. No single
  roughness fits this row and the other four.
- NBS marks six flows of two older drains as estimated, and one of the two bores as nominal. They deviate by
  −5.3 to +2.1 %.

**What the set does not show.** Geberit and Düker calculate, so they confirm the arithmetic and the German
practice, not the flow in a real drain. The measured flows are for a full section, and their roughness
comes from the same measurements. No open table of measured depths in partly filled drains was found.

## 5. What it does not do

- Surcharge, backflow, or a drain that runs under pressure.
- Rain in the same pipe. A caller that adds it as a continuous flow has to state its size.
- Manholes, bends, junctions, and the hydraulic jump at the foot of a stack.
- The wave of a flush, its attenuation along the drain, and the transport of solids. The speed is a stated
  limit, not a proof of self-cleaning.
- Ventilation of the drain (section 2), and drains that are not round.
- Sizing or checking a lifting plant ([#8][plant]). A building drain can take a pump discharge or
  continuous inflow alone. Check the plant inlet separately to avoid counting appliances twice.
- The choice of a filling, a roughness, a speed or a gradient. These come from the code that applies.

[api]: ../README.md#building-drain--checkbuildingdrain
[aco]: https://www.heinze.de/m2/20/65020/etc/44/48648744.pdf
[adh]: https://assets.publishing.service.gov.uk/media/5a80cf9ded915d74e33fc8ae/BR_PDF_AD_H_2015.pdf
[delft]: https://ocw.tudelft.nl/wp-content/uploads/2.5_Hydraulic_design_of_urban_drainage_systems.pdf
[dueker]: https://www.tab.de/download/356158/SML.pdf
[geberit]: https://www.heinze.de/m2/52/62052/pdf/36/15230736px595x842.pdf
[manchester]: https://web.archive.org/web/2023/https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics2/t2.pdf
[nbs]: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph86.pdf
[nptel]: https://archive.nptel.ac.in/content/storage2/courses/105105048/M7L8.pdf
[plant]: https://github.com/aich-live/aich-plumb/issues/8
[processes]: https://www.mdpi.com/2227-9717/13/4/1089
[swaffield]: https://nvlpubs.nist.gov/nistpubs/jres/088/jresv88n6p389_A1b.pdf
[viscosity]: https://srd.nist.gov/jpcrdreprint/1.555581.pdf
