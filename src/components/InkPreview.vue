<script lang="ts">
import type { Day } from '../domain/dates'
import type { EventKind, Ink } from '../domain/types'

/** A stroke that is still being drawn. start and end are day numbers with decimals: the ink runs after the finger. */
export interface Preview {
  tool: 'marker' | 'pen' | 'eraser'
  ink?: Ink
  kind?: EventKind
  from: Day
  to: Day
  start: number
  end: number
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { markerPath, underlinePath } from '../domain/ink'

const oProps = defineProps<{ preview: Preview; first: number; from: number; count: number; cell: { w: number; h: number }; band: { top: number; height: number } }>()

const aPaths = computed(() => {
  const { w: fWidth, h: fHeight } = oProps.cell
  const fStart = Math.max(oProps.preview.start - oProps.first, oProps.from)
  const fEnd = Math.min(oProps.preview.end - oProps.first, oProps.from + oProps.count)
  const aResult: string[] = []
  if (!fWidth || fEnd <= fStart) return aResult
  const fGap = Math.min(3, fWidth * 0.05)
  for (let iRow = Math.floor(fStart / 7); iRow * 7 < fEnd; iRow++) {
    const fFrom = (Math.max(fStart, iRow * 7) - iRow * 7) * fWidth + fGap
    const fTo = (Math.min(fEnd, iRow * 7 + 7) - iRow * 7) * fWidth - fGap
    if (fTo - fFrom < 2) continue
    const fTop = iRow * fHeight + oProps.band.top
    aResult.push(oProps.preview.tool === 'pen' ? underlinePath(fFrom, fTo, fTop + oProps.band.height + 1, String(iRow)) : markerPath(fFrom, fTo, fTop, oProps.band.height, `${oProps.preview.ink ?? ''}${iRow}`))
  }
  return aResult
})
</script>

<template>
  <g :class="`preview--${preview.tool}`" :style="preview.ink ? { '--ink-tone': `var(--ink-${preview.ink})` } : undefined">
    <path v-for="(sPath, iIndex) in aPaths" :key="iIndex" :d="sPath" />
  </g>
</template>

<style scoped>
.preview--marker { fill: var(--ink-tone); mix-blend-mode: var(--ink-blend); }
.preview--pen { fill: none; stroke: var(--company); stroke-width: 1.8; stroke-linecap: round; }
.preview--eraser { fill: var(--paper); stroke: var(--line); stroke-dasharray: 3 3; }
</style>
