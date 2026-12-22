<script setup lang="ts">
// Supply runs up the left edge. Direct branches drain to the stack on the right.
// Render the default network with the page, then calculate changes in the browser.
import { onBeforeUnmount, onMounted, reactive, shallowRef, ref, watch } from "vue"
import { defaults, solve } from "./house.mjs"

const settings = reactive({ ...defaults, open: [...defaults.open] })
const result = shallowRef(solve(defaults))
const time = ref("Timing…")
const failed = ref(false)
let worker: Worker | undefined
let id = 0

function update() {
  worker?.postMessage({ id: ++id, settings: { ...settings, open: [...settings.open] } })
}

onMounted(() => {
  worker = new Worker(new URL("./riser.worker.mjs", import.meta.url), { type: "module" })
  worker.onerror = () => { failed.value = true }
  worker.onmessage = ({ data }) => {
    if (data.id !== id) return
    result.value = data.result
    time.value = data.ms === 0 ? "Below timer resolution" : data.ms.toFixed(2) + " ms"
  }
  update()
})
watch(settings, update)
onBeforeUnmount(() => worker?.terminate())

function colour(speed: number) {
  if (!speed) return "var(--idle)"
  return speed < 1 ? "var(--slow)" : speed < 2 ? "var(--mid)" : "var(--fast)"
}
</script>

<template>
  <section class="house" aria-label="Two-storey cold water riser">
    <div class="controls">
      <label>Supply · {{ settings.pressure }} kPa
        <input v-model.number="settings.pressure" type="range" min="60" max="400" step="5">
      </label>
      <label>Main
        <select v-model.number="settings.main">
          <option v-for="d in [20, 25, 32, 39]" :key="d" :value="d">{{ d }} mm</option>
        </select>
      </label>
      <label>Branches
        <select v-model.number="settings.branch">
          <option v-for="d in [13, 16, 20]" :key="d" :value="d">{{ d }} mm</option>
        </select>
      </label>
    </div>
    <div class="summary" role="status">
      <template v-if="failed">Calculation unavailable. Reload to retry.</template>
      <template v-else>
        <strong>{{ result.total.toFixed(2) }} L/s</strong>
        <span :class="{ low: result.low }">{{ result.low }} below minimum</span>
        <span>{{ time }}</span>
      </template>
    </div>
    <div class="key">
      <span><i />Off</span>
      <span><i style="background:var(--slow)" />&lt;1</span>
      <span><i style="background:var(--mid)" />1–&lt;2</span>
      <span><i style="background:var(--fast)" />≥2 m/s</span>
    </div>
    <div v-for="floor in result.floors" v-show="!failed" :key="floor.name"
         class="floor" :style="{ '--feed': colour(floor.speed) }">
      <div class="line heading">
        <strong>{{ floor.name }} · {{ floor.speed.toFixed(2) }} m/s</strong>
        <span>kPa</span><span>Min</span><span>DN</span>
      </div>
      <label v-for="tap in floor.taps" :key="tap.i" class="line"
             :style="{ '--branch': colour(tap.speed) }">
        <span class="tap">
          <input v-model="settings.open" type="checkbox" :value="tap.i">
          {{ tap.name }}
        </span>
        <i class="pipe"
           :title="tap.speed.toFixed(2) + ' m/s'" />
        <strong :class="{ low: tap.low }">
          <span v-if="tap.low" aria-label="Below minimum">↓</span>{{ tap.kPa.toFixed(1) }}
        </strong>
        <span>{{ tap.min }}</span>
        <span class="drain">{{ tap.dn }}</span>
      </label>
    </div>
    <div class="ends"><strong>↑ Supply</strong><strong>Stack DN {{ result.stack }} ↓</strong></div>
  </section>
</template>

<style scoped src="./riser.css"></style>
