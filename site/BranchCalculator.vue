<script setup lang="ts">
// Compare copper bores on a single cold branch.
// Each basin contributes one loading unit.
import { computed, ref } from "vue"
import { checkSupply, materials } from "../dist/index.js"

const units = ref(4)
const result = computed(() => {
  const fixtures = Array.from({ length: units.value }, () => ({
    outlet: "basin" as const,
    minimumKPa: 100,
  }))
  for (const diameterMm of materials.copper.boresMm) {
    const report = checkSupply({
      id: "branch",
      fixtures,
      children: [],
      diameterMm,
      lengthM: 12,
      riseM: 3,
      elevationM: 3,
      minorK: 4,
      resistance: { method: "hazen", c: materials.copper.c },
      maxSpeedMs: 2,
      maxLossM: 5,
    }, { model: "en", side: "cold", densityKgM3: 998, pressureKPa: 250 })
    if (report.pass) return report.rows[0]
  }
})
</script>

<template>
  <div class="branch">
    <label for="load">Fixture load · <strong>{{ units }} LU</strong></label>
    <input id="load" v-model.number="units" type="range" min="1" max="20" step="1" />
    <output for="load" aria-live="polite">
      <template v-if="result">
        <span>Inside diameter <b>{{ result.diameterMm }} mm</b></span>
        <span>Residual pressure <b>{{ result.pressureKPa.toFixed(1) }} kPa</b></span>
        <span>Design flow <b>{{ result.flowLs.toFixed(3) }} L/s</b></span>
      </template>
      <span v-else>No listed bore meets all three limits.</span>
    </output>
  </div>
</template>

<style scoped>
.branch {
  margin: 1.5rem 0;
  padding: 1.25rem;
  background: var(--vp-c-brand-soft);
  border-radius: 8px;
}
input {
  display: block;
  margin: 1rem 0;
  width: 100%;
  appearance: auto;
  accent-color: var(--vp-c-brand-1);
}
output {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  justify-content: space-between;
}
b {
  display: block;
  color: var(--vp-c-brand-1);
  font-size: 1.35rem;
}
</style>
