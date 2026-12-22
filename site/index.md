<script setup>
import Riser from './Riser.vue'
</script>

# aich-plumb

Estimate residential water demand, check pressure at each tap and size sanitary drains.

[Size a branch](./examples.md) · [Guide](./guide.md) · [API](./api.md) · [Validation](./validation.md) ·
[Changelog](./changelog.md)

## Two-storey house

Tick a fixture to run it. Try opening the bath while the main shower runs.
A down arrow marks pressure below the fixture’s minimum.

<Riser />

The two floors share a copper main. The upper manifold sits 3 m above the ground manifold.
The floor headings show speed in the riser and incoming main. Pipe sizes are internal diameters.
Timing covers supply and drainage calculations in the browser.

Each open tap draws its individual cold design flow. Pressure includes elevation, fitting and
Hazen–Williams losses. Closed taps show standing pressure at their manifold.
Negative pressure means the supply cannot sustain the requested flows.
The assumed minimums apply to this house only.

Drain labels show the selected nominal sizes for all installed fixtures, even when off.
Each trap has a 3 m unvented branch at 2% fall to a shared swept stack (System I, intermittent use).

## Why use it

<!--@include: ../README.md#why-->

## Performance

<!--@include: ../README.md#performance-->

[Worked examples and tolerances](./validation.md)

## Install

Run `npm install aich-plumb` with Node.js 22 or later. Use ES modules.

## Shower feed

<!--@include: ../README.md#quick-->
