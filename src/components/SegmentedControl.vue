<script setup lang="ts" generic="T extends string">
/* Two copies of the labels, one per colour. The second is seen only through the pill, so
   the text changes colour along its edge while it slides, not all at once. */
import { computed } from 'vue'
import { tick } from '../motion/spring'

const oProps = defineProps<{ options: { value: T; label: string }[]; label: string; small?: boolean }>()
const sModel = defineModel<T>({ required: true })
const iIndex = computed(() => Math.max(0, oProps.options.findIndex((oOption) => oOption.value === sModel.value)))
const sClip = computed(() => {
  const fShare = 100 / oProps.options.length
  return `inset(4px calc(${100 - fShare * (iIndex.value + 1)}% + 4px) 4px calc(${fShare * iIndex.value}% + 4px) round 11px)`
})
const select = (sValue: T): void => {
  if (sValue !== sModel.value) tick(5)
  sModel.value = sValue
}
const onKey = (oEvent: KeyboardEvent): void => {
  const iStep = { ArrowRight: 1, ArrowLeft: -1 }[oEvent.key]
  if (!iStep) return
  const iNext = (iIndex.value + iStep + oProps.options.length) % oProps.options.length
  select(oProps.options[iNext].value)
  ;((oEvent.currentTarget as HTMLElement).children[iNext] as HTMLElement).focus()
}
</script>

<template>
  <div class="segments" :class="{ 'segments--small': small }">
    <div class="segments-row" role="radiogroup" :aria-label="label" @keydown="onKey">
      <button v-for="oOption in options" :key="oOption.value" type="button" role="radio" :aria-checked="oOption.value === sModel" :tabindex="oOption.value === sModel ? 0 : -1" @click="select(oOption.value)">
        {{ oOption.label }}
      </button>
    </div>
    <div class="segments-row segments-row--on" aria-hidden="true" :style="{ clipPath: sClip }">
      <span v-for="oOption in options" :key="oOption.value">{{ oOption.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.segments { position: relative; border-radius: 15px; background: color-mix(in srgb, var(--ink) 9%, transparent); }
.segments-row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
.segments-row > * { display: grid; place-items: center; min-height: 48px; padding: 0 8px; font-weight: 600; white-space: nowrap; border-radius: 15px; }
.segments-row--on { position: absolute; inset: 0; background: var(--field); color: var(--field-ink); pointer-events: none; transition: clip-path var(--time-snappy) var(--ease-snappy); }
.segments--small .segments-row > * { min-height: 42px; padding: 0 8px; font-size: 0.9375rem; }
</style>
