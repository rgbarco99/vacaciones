<script setup lang="ts">
/* How many days are left, in words and as little boxes that get coloured in. While a stroke
   is being drawn its days are coloured too. */
import { computed } from 'vue'
import { sayCount, sayDays } from '../domain/dates'
import type { Balance } from '../domain/count'
import RollNumber from './RollNumber.vue'

const oProps = defineProps<{ balance: Balance; more: number; past: boolean }>()

const fUsed = computed(() => oProps.balance.taken + oProps.balance.planned + oProps.more)
const fLeft = computed(() => (oProps.balance.total ?? 0) - fUsed.value)
const oWords = computed(() => {
  const { total: fTotal } = oProps.balance
  if (fTotal === null) return { before: oProps.balance.pen.name, figure: sayCount(fUsed.value), after: fUsed.value === 1 ? 'día' : 'días' }
  if (fLeft.value < 0) return { before: oProps.past ? 'Te pasaste' : 'Te pasas', figure: sayCount(-fLeft.value), after: `${fLeft.value === -1 ? 'día' : 'días'} de los ${sayCount(fTotal)}` }
  const bOne = fLeft.value === 1
  return { before: oProps.past ? (bOne ? 'Te quedó' : 'Te quedaron') : bOne ? 'Te queda' : 'Te quedan', figure: sayCount(fLeft.value), after: `de ${sayDays(fTotal)}` }
})
/** Share of each box that is filled, and whether those days are already gone. */
const aBoxes = computed(() => {
  const fTotal = Math.ceil(oProps.balance.total ?? 0)
  if (!fTotal || fTotal > 45) return []
  return Array.from({ length: fTotal }, (_, i) => ({ fill: Math.min(1, Math.max(0, fUsed.value - i)), gone: i < Math.floor(oProps.balance.taken) }))
})
</script>

<template>
  <section class="counter" :class="{ 'is-over': fLeft < 0 && balance.total !== null }" :style="{ '--ink-tone': `var(--ink-${balance.pen.ink})` }" aria-label="Días de vacaciones">
    <p class="counter-words"><span>{{ oWords.before }}</span><RollNumber :value="oWords.figure" /><span>{{ oWords.after }}</span></p>
    <div v-if="aBoxes.length" class="counter-boxes" aria-hidden="true">
      <span v-for="(oBox, iIndex) in aBoxes" :key="iIndex" :class="{ 'is-gone': oBox.gone }" :style="{ '--fill': oBox.fill }"></span>
    </div>
    <p class="counter-detail">
      <template v-if="balance.taken">{{ sayDays(balance.taken) }} ya disfrutados. </template>{{ balance.planned ? `${sayDays(balance.planned)} por delante, ya marcados.` : 'Aún no has marcado ninguno por delante.' }}
    </p>
  </section>
</template>

<style scoped>
.counter-words { display: flex; align-items: baseline; gap: 0.34em; font-size: clamp(0.8125rem, 4.1vw, 1rem); font-weight: 600; font-stretch: 90%; white-space: nowrap; }
.counter-words :deep(.roll) { font-size: 2.125rem; font-weight: 800; font-stretch: 74%; line-height: 1; letter-spacing: -0.01em; }
.is-over .counter-words { color: var(--holiday); }
.counter-boxes { display: flex; gap: 3px; margin-top: 6px; }
.counter-boxes span { position: relative; flex: 1; height: 13px; border-radius: 3px; overflow: clip; box-shadow: inset 0 0 0 1.5px var(--box-line); background: var(--paper); }
.counter-boxes span::before { content: ''; position: absolute; inset: 0; background: var(--ink-tone); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ink) 22%, transparent); border-radius: 3px; transform: scaleX(var(--fill)); transform-origin: left; transition: transform 240ms var(--ease-soft); }
.counter-boxes .is-gone::before { background: var(--ink-soft); }
.counter-detail { display: none; }
@media (min-width: 1000px) {
  .counter-words { flex-wrap: wrap; font-size: 1.25rem; }
  .counter-words :deep(.roll) { font-size: 5.5rem; }
  .counter-boxes { flex-wrap: wrap; gap: 5px; margin-top: 12px; }
  .counter-boxes span { flex: 0 0 19px; height: 19px; border-radius: 5px; }
  .counter-boxes span::before { border-radius: 5px; }
  .counter-detail { display: block; margin-top: 12px; font-size: 0.9375rem; color: var(--ink-soft); }
}
</style>
