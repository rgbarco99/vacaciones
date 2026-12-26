<script setup lang="ts">
/* The pen holder. What is in the hand sticks out; pressing it again puts it back. */
import type { Balance } from '../domain/count'
import { sayCount } from '../domain/dates'
import type { Tool } from './CalendarStage.vue'

const oProps = defineProps<{ balances: Balance[]; tool: Tool | null }>()
const oEmit = defineEmits<{ take: [oTool: Tool | null] }>()

const isHeld = (oBalance: Balance): boolean => oProps.tool?.kind === 'marker' && oProps.tool.pen.id === oBalance.pen.id
const sayLeft = (oBalance: Balance): string => {
  if (oBalance.left === null) {
    const fUsed = oBalance.taken + oBalance.planned
    return fUsed ? `${sayCount(fUsed)} ${fUsed === 1 ? 'usado' : 'usados'}` : 'sin límite'
  }
  return oBalance.left < 0 ? `${sayCount(-oBalance.left)} de más` : `${oBalance.left === 1 ? 'queda' : 'quedan'} ${sayCount(oBalance.left)}`
}
</script>

<template>
  <div class="tray" role="toolbar" aria-label="Marcar en el calendario">
    <button v-for="oBalance in balances" :key="oBalance.pen.id" type="button" :aria-pressed="isHeld(oBalance)" :style="{ '--ink-tone': `var(--ink-${oBalance.pen.ink})` }" @click="oEmit('take', isHeld(oBalance) ? null : { kind: 'marker', pen: oBalance.pen })">
      <span class="tray-slot"><svg viewBox="0 0 30 74" aria-hidden="true">
        <path d="M10 3.5L20 9v10H10z" fill="var(--ink-tone)" /><path d="M8 17h14l3 13H5z" fill="var(--pen-dark)" />
        <path d="M4 30h22v44H4z" fill="var(--ink-tone)" /><path d="M8 34h4v40H8z" fill="#fff" opacity="0.55" />
      </svg></span>
      <span class="tray-name">{{ oBalance.pen.name }}</span><small>{{ sayLeft(oBalance) }}</small>
    </button>
    <button type="button" :aria-pressed="tool?.kind === 'pen'" @click="oEmit('take', tool?.kind === 'pen' ? null : { kind: 'pen' })">
      <span class="tray-slot"><svg viewBox="0 0 30 74" aria-hidden="true">
        <path d="M14.2 4h1.6l1.2 6h-4z" fill="var(--pen-dark)" /><path d="M13 9.5h4l4 16.5H9z" fill="var(--field-line)" />
        <path d="M9 26h12v48H9z" fill="var(--pen-body)" /><path d="M9 26h12v4H9z" fill="var(--pen-dark)" /><path d="M12 35h2.6v39H12z" fill="#fff" opacity="0.4" />
      </svg></span>
      <span class="tray-name">Evento</span><small>o aviso</small>
    </button>
    <button type="button" :aria-pressed="tool?.kind === 'eraser'" @click="oEmit('take', tool?.kind === 'eraser' ? null : { kind: 'eraser' })">
      <span class="tray-slot"><svg viewBox="0 0 30 74" aria-hidden="true">
        <path d="M4 14q0-7 7-7h8q7 0 7 7v18H4z" fill="#fff" /><path d="M4 28h22v46H4z" fill="var(--eraser)" /><path d="M4 36h22v5H4z" fill="#fff" opacity="0.7" />
      </svg></span>
      <span class="tray-name">Goma</span><small>borra días</small>
    </button>
  </div>
</template>

<style scoped>
.tray { position: relative; display: flex; justify-content: safe center; color: var(--field-ink); overflow-x: auto; overflow-y: clip; scrollbar-width: none; }
.tray::before { content: ''; position: absolute; inset: 52px 0 0; border-radius: 20px 20px 0 0; background: var(--field); }
.tray button { position: relative; flex: 1 0 74px; max-width: 128px; display: grid; justify-items: center; padding: 0 4px calc(8px + env(safe-area-inset-bottom)); }
.tray-slot { width: 30px; height: 52px; overflow: clip; }
.tray-slot svg { display: block; width: 30px; height: 74px; transform: translateY(15px); transition: transform var(--time-snappy) var(--ease-snappy); }
.tray button[aria-pressed='true'] svg { transform: none; }
.tray button:active svg { transform: translateY(8px); }
.tray-name { max-width: 100%; margin-top: 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.9375rem; font-weight: 640; font-stretch: 84%; line-height: 1.2; }
.tray small { font-size: 0.75rem; font-stretch: 86%; line-height: 1.35; color: var(--field-soft); white-space: nowrap; }
.tray button[aria-pressed='true'] .tray-name { text-decoration: underline 3px var(--ink-tone, var(--field-ink)); text-underline-offset: 4px; }
.tray button:focus-visible { outline-offset: -5px; outline-color: var(--field-ink); border-radius: 16px; }
@media (min-width: 1000px) { .tray { width: fit-content; max-width: 100%; margin-inline: auto; padding-inline: 18px; } .tray button { flex-basis: 112px; } }
@media (hover: hover) and (pointer: fine) { .tray button[aria-pressed='false']:hover svg { transform: translateY(8px); } }
</style>
