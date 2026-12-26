<script setup lang="ts">
/* Deletes only after holding: the fill shows how much is left and runs back if released. */
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { tick } from '../motion/spring'

const HOLD_MS = 900
const oEmit = defineEmits<{ confirm: [] }>()
const bHolding = ref(false)
const bHinted = ref(false)
let iTimer: ReturnType<typeof setTimeout> | undefined

const start = (): void => {
  if (bHolding.value) return
  bHolding.value = true
  iTimer = setTimeout(() => {
    bHolding.value = false
    tick(30)
    oEmit('confirm')
  }, HOLD_MS)
}
const stop = (): void => {
  if (!bHolding.value) return
  clearTimeout(iTimer)
  bHolding.value = false
  bHinted.value = true
}
const onKey = (oEvent: KeyboardEvent): void => {
  if (oEvent.key !== 'Enter' && oEvent.key !== ' ') return
  oEvent.preventDefault()
  if (!oEvent.repeat) start()
}
</script>

<template>
  <button type="button" class="hold" :class="{ 'is-holding': bHolding }" @pointerdown="start" @pointerup="stop" @pointerleave="stop" @pointercancel="stop" @keydown="onKey" @keyup="stop" @contextmenu.prevent>
    <span class="hold-face"><AppIcon name="trash" :size="20" />{{ bHinted ? 'Mantén pulsado para borrar' : 'Borrar' }}</span>
    <span class="hold-face hold-fill" aria-hidden="true"><AppIcon name="trash" :size="20" />Sigue pulsando</span>
  </button>
</template>

<style scoped>
.hold { position: relative; border-radius: 14px; min-height: 48px; color: var(--holiday); font-weight: 600; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: none; overflow: hidden; box-shadow: inset 0 0 0 1.5px var(--line); }
.hold-face { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 18px; white-space: nowrap; }
.hold-fill { position: absolute; inset: 0; background: var(--holiday); color: var(--paper); clip-path: inset(0 100% 0 0); transition: clip-path 200ms ease-out; }
.is-holding .hold-fill { clip-path: inset(0); transition: clip-path 900ms linear; }
@media (prefers-reduced-motion: reduce) { .is-holding .hold-fill { transition-duration: 900ms !important; } }
</style>
