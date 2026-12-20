<script setup>
import BranchCalculator from './BranchCalculator.vue'
</script>

# Examples

## Size a cold water branch

Each basin adds 1 EN loading unit. Try increasing the load until the smallest passing
copper bore changes. The result uses the residual gauge pressure at the taps.

<BranchCalculator />

This synthetic branch runs 12 m and rises 3 m. The inlet supplies 250 kPa.
The calculation uses Hazen–Williams C = 135, fitting loss coefficient 4 and density 998 kg/m³.
A bore passes at up to 2 m/s and 5 m head loss with at least 100 kPa remaining.
These limits are illustrative. A larger individual fixture can change demand at the same total LU.

## Worked examples

<!--@include: ../README.md#worked-->

<!--@include: ../README.md#sources-->
