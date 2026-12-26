<script setup lang="ts">
/* One month. The big one is worked with: each day is a button with its words. The small one
   is one of the twelve of a year. Underneath the numbers of both goes the ink. */
import { computed } from 'vue'
import { groupMarks } from '../domain/abroad'
import { aMonths, monthOf, type Day } from '../domain/dates'
import { eventRuns, firstDay, firstNumber, labelsOf, runsOf, sayDay, slotsOf, yearOfMonth, type Book, type Slot } from '../domain/book'
import { markerPath, ringPath, underlinePath } from '../domain/ink'
import InkPreview from './InkPreview.vue'
import type { Preview } from './InkPreview.vue'

const oProps = defineProps<{ book: Book; month: number; big?: boolean; cell: { w: number; h: number }; preview: Preview | null; fresh?: string; active?: Day }>()

const aSlots = computed(() => slotsOf(oProps.book, oProps.month, !!oProps.big))
const sName = computed(() => aMonths[monthOf(firstDay(oProps.month))])

/* The strip of each box where the number goes, and with it the ink */
const oBand = computed(() => {
  const { w: fWidth, h: fHeight } = oProps.cell
  if (!oProps.big) return { top: fHeight * 0.09, height: fHeight * 0.82 }
  const fBand = Math.min(36, Math.max(24, Math.min(fHeight * 0.4, fWidth * 0.62)))
  return { top: 5, height: fBand }
})
const xOf = (iColumn: number): number => iColumn * oProps.cell.w
const yOf = (iRow: number): number => iRow * oProps.cell.h + oBand.value.top

const aStrokes = computed(() => {
  if (!oProps.cell.w) return []
  const fGap = Math.min(3, oProps.cell.w * 0.05)
  const { height: fBand } = oBand.value
  // Weekends and holidays inside a stretch get a paler pass: they are not spent
  return [
    ...runsOf(aSlots.value, (oSlot) => oSlot.pen ?? null).map((oRun) => ({ ...oRun, tone: 'pale' as const })),
    ...runsOf(aSlots.value, (oSlot) => (oSlot.cost === 1 ? (oSlot.pen ?? null) : null)).map((oRun) => ({ ...oRun, tone: 'full' as const })),
    ...runsOf(aSlots.value, (oSlot) => (oSlot.cost === 0.5 ? (oSlot.pen ?? null) : null)).map((oRun) => ({ ...oRun, tone: 'half' as const })),
  ].map((oRun) => {
    const bHalf = oRun.tone === 'half'
    const fFrom = xOf(oRun.from) + fGap
    const fTo = xOf(oRun.to + 1) - fGap
    const fTop = yOf(oRun.row) + (bHalf ? fBand * 0.52 : 0)
    const fHeight = bHalf ? fBand * 0.48 : fBand
    return {
      key: `${oRun.tone}-${oRun.first}`, tone: oRun.tone, ink: oRun.value.ink,
      body: markerPath(fFrom, fTo, fTop, fHeight, `${oRun.value.id}${oRun.row}`),
      // Where the tip stops it leaves more ink
      end: oRun.tone === 'pale' ? '' : markerPath(fTo - fBand * 0.17, fTo, fTop, fHeight, 'end'),
    }
  })
})
/** Also the days under the ink that is still being laid. */
const isInked = (oSlot: Slot): boolean => {
  const { preview: oPreview } = oProps
  return oSlot.cost === 1 || (oPreview?.tool === 'marker' && oSlot.day >= oPreview.from && oSlot.day <= oPreview.to)
}
const aEvents = computed(() => eventRuns(oProps.book, aSlots.value))
const isRinged = (oSlot: Slot): boolean => aEvents.value.some((oRun) => oRun.single && oRun.first === oSlot.day)
const aPenLines = computed(() => {
  if (!oProps.cell.w) return []
  const { height: fBand } = oBand.value
  return aEvents.value.map((oRun) => ({
    key: `${oRun.value.id}-${oRun.row}`, id: oRun.value.id, kind: oRun.value.kind,
    path: oRun.single
      ? ringPath(xOf(oRun.from) + oProps.cell.w / 2, yOf(oRun.row) + fBand / 2, Math.min(oProps.cell.w * 0.96, fBand * (oProps.big ? 1.42 : 1.2)), fBand * (oProps.big ? 1.06 : 1.12), oRun.value.id)
      : underlinePath(xOf(oRun.from) + 3, xOf(oRun.to + 1) - 3, yOf(oRun.row) + fBand + (oProps.big ? 1 : -0.5), `${oRun.value.id}${oRun.row}`),
  }))
})

/* Words, only in the big one */
const oLine = computed(() => {
  const bWide = oProps.cell.w > 84
  const fHeight = bWide ? 17 : 12
  const fTop = oBand.value.top + oBand.value.height + (bWide ? 5 : 4)
  return { height: fHeight, top: fTop, count: Math.max(0, Math.floor((oProps.cell.h - fTop) / fHeight)), size: bWide ? 13 : 10.5, letters: (oProps.cell.w - 4) / (bWide ? 6 : 4.1), stretch: bWide ? '74%' : '62%' }
})
const aLabels = computed(() => (oProps.big && oProps.cell.w ? labelsOf(aSlots.value, aEvents.value, oLine.value.count, oLine.value.letters) : []))
const oWritten = computed(() => new Set(aLabels.value.map((oLabel) => oLabel.key)))
/** Small lines under the number: always in a year; in a month, only when the words did not fit. */
const ticksOf = (oSlot: Slot): number[] => {
  if (!oSlot.abroad) return []
  const bWritten = !!oProps.big && groupMarks(oSlot.abroad).every((_, i) => oWritten.value.has(`abroad-${oSlot.day}-${i}`))
  return bWritten ? [] : oSlot.abroad.map((oMark) => oMark.slot)
}
const placeOf = (iSlot: number): number => (iSlot + 0.5) / Math.max(1, oProps.book.doc.settings.countries.length)
const sBox = computed(() => `0 0 ${oProps.cell.w * 7 || 1} ${oProps.cell.h * 6 || 1}`)
</script>

<template>
  <section class="month" :class="big ? 'month--big' : 'month--mini'" :data-month="month" :style="big ? { '--band': `${oBand.height}px`, '--band-top': `${oBand.top}px` } : undefined">
    <h3 v-if="!big"><button type="button" :aria-label="`${sName} de ${yearOfMonth(month)}, ver el mes`">{{ sName }}</button></h3>
    <div class="days" data-days>
      <svg class="ink" :viewBox="sBox" aria-hidden="true">
        <g v-for="oStroke in aStrokes" :key="oStroke.key" class="stroke" :class="`is-${oStroke.tone}`" :style="{ '--ink-tone': `var(--ink-${oStroke.ink})` }">
          <path :d="oStroke.body" /><path v-if="oStroke.end" class="stroke-end" :d="oStroke.end" />
        </g>
        <InkPreview v-if="preview" :preview="preview" :first="firstNumber(aSlots)" :from="aSlots[0].row * 7 + aSlots[0].column" :count="aSlots.length" :cell="cell" :band="oBand" />
      </svg>
      <template v-if="big">
        <button
          v-for="oSlot in aSlots" :key="oSlot.day" type="button" class="day" :data-day="oSlot.day" data-morph="paper" :aria-label="sayDay(book, oSlot)" :tabindex="oSlot.day === active ? 0 : -1"
          :class="{ 'is-outside': oSlot.outside, 'is-off': oSlot.off, 'is-holiday': oSlot.holiday, 'is-inked': isInked(oSlot), 'is-today': oSlot.day === book.today }"
        ><span class="day-number">{{ oSlot.number }}</span><span v-if="oSlot.mark?.note && !oWritten.has(`note-${oSlot.day}`)" class="day-fold"></span><span v-for="iSlot in ticksOf(oSlot)" :key="iSlot" class="tick" :class="`abroad-${iSlot}`" :style="{ '--place': placeOf(iSlot) }"></span></button>
      </template>
      <template v-else>
        <span
          v-for="oSlot in aSlots" :key="oSlot.day" class="day" :data-day="oSlot.day" data-morph="paper" :style="oSlot.number === 1 ? { gridColumnStart: oSlot.column + 1 } : undefined"
          :class="{ 'is-off': oSlot.off, 'is-holiday': oSlot.holiday, 'is-inked': isInked(oSlot), 'is-today': oSlot.day === book.today, 'is-ringed': oSlot.day === book.today && isRinged(oSlot), 'is-noted': oSlot.mark?.note }"
        >{{ oSlot.number }}<span v-for="iSlot in ticksOf(oSlot)" :key="iSlot" class="tick" :class="`abroad-${iSlot}`" :style="{ '--place': placeOf(iSlot) }"></span></span>
      </template>
      <svg class="ink ink--pen" :viewBox="sBox" aria-hidden="true">
        <path v-for="oPath in aPenLines" :key="oPath.key" pathLength="1" :class="[`is-${oPath.kind}`, { 'is-fresh': oPath.id === fresh }]" :d="oPath.path" />
      </svg>
      <div v-if="big" class="labels" aria-hidden="true" :style="{ fontSize: `${oLine.size}px`, lineHeight: `${oLine.height}px`, fontStretch: oLine.stretch }">
        <span
          v-for="oLabel in aLabels" :key="oLabel.key" :class="[`is-${oLabel.tone}`, { 'is-outside': aSlots[oLabel.row * 7 + oLabel.column].outside }]"
          :style="{ left: `${oLabel.column * cell.w}px`, width: `${oLabel.span * cell.w}px`, top: `${oLabel.row * cell.h + oLine.top + oLabel.line * oLine.height}px`, WebkitLineClamp: oLabel.lines }"
        ><b v-for="oMark in oLabel.marks" :key="oMark.code" :class="`abroad-${oMark.slot}`">{{ oMark.code }}&nbsp;</b>{{ oLabel.text }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.month { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.days { position: relative; flex: 1; min-height: 0; display: grid; grid-template: repeat(6, minmax(0, 1fr)) / repeat(7, minmax(0, 1fr)); }
.ink { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.stroke { fill: var(--ink-tone); mix-blend-mode: var(--ink-blend); }
.stroke.is-pale { opacity: var(--ink-pale); }
.stroke-end { opacity: 0.34; }
.ink--pen path { fill: none; stroke: var(--pen-tone); stroke-width: 1.4; stroke-linecap: round; }
.ink--pen .is-company { --pen-tone: var(--company); }
.ink--pen .is-personal { --pen-tone: var(--personal); }
.ink--pen .is-fresh { stroke-dasharray: 1; animation: draw 620ms var(--ease-soft) 120ms backwards; }
@keyframes draw { from { stroke-dashoffset: 1; } }
.day { position: relative; color: var(--ink); }
.day.is-off { color: var(--ink-soft); }
.day.is-holiday { color: var(--holiday); font-weight: 760; }
.day.is-inked { color: var(--on-ink); }

.month--mini h3 { line-height: 1; }
.month--mini h3 button { display: block; padding: 2px 3px 4px; font-size: clamp(0.8125rem, 2.1cqw + 0.35rem, 1.1875rem); font-weight: 740; font-stretch: 80%; line-height: 1.1; }
.month--mini .day { display: grid; place-items: center; min-width: 0; font-size: clamp(0.625rem, 1.05cqw + 0.38rem, 0.9375rem); font-weight: 520; font-stretch: 82%; line-height: 1; font-variant-numeric: tabular-nums; }
.month--mini .day.is-holiday { font-weight: 800; }
/* Today lets see what is under it: ink, events and other countries. The edge is what makes it easy to find */
.month--mini .is-today { isolation: isolate; font-weight: 800; }
.month--mini .is-today::before {
  content: ''; position: absolute; z-index: -1; inset: 5% 4% 15%; border-radius: 28%;
  background: color-mix(in srgb, var(--today) 20%, transparent); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--today) 78%, transparent);
}
.month--mini .is-today.is-inked::before { background: color-mix(in srgb, var(--today) 9%, transparent); }
/* A one-day event already draws a circle around it: two edges together would be a blot */
.month--mini .is-today.is-ringed::before { box-shadow: none; background: color-mix(in srgb, var(--today) 28%, transparent); }
.month--mini .is-noted::after { content: ''; position: absolute; top: 4%; right: 2%; width: 4px; height: 4px; border-radius: 50%; background: var(--ink); }

.tick { position: absolute; bottom: 0; left: calc(12% + 76% * var(--place)); width: 4px; height: 2px; margin-left: -2px; border-radius: 1px; background: var(--abroad-tone); }
@container (min-width: 700px) { .tick { width: 7px; height: 3px; margin-left: -3.5px; } }
.month--big .tick { bottom: 4px; width: 9px; height: 3px; margin-left: -4.5px; }

.month--big { height: 100%; }
.month--big .day { display: flex; justify-content: center; align-items: flex-start; padding-top: var(--band-top); border-top: 1px solid var(--line); }
.month--big .day-number { display: grid; place-items: center; min-width: calc(var(--band) * 1.08); height: var(--band); font-size: calc(var(--band) * 0.76); font-weight: 640; font-stretch: 78%; line-height: 1; font-variant-numeric: tabular-nums; border-radius: calc(var(--band) * 0.27); }
.month--big .is-today .day-number { background: var(--today); color: var(--paper); }
.month--big .day.is-outside { background: color-mix(in srgb, var(--paper) 66%, transparent); }
.month--big .day.is-outside .day-number { opacity: 0.42; }
.day-fold { position: absolute; top: 0; right: 0; width: 9px; height: 9px; background: linear-gradient(45deg, transparent 50%, var(--ink-soft) 50%); }
.labels { position: absolute; inset: 0; pointer-events: none; font-weight: 580; }
.labels span { position: absolute; padding-inline: 1px; display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; text-align: center; hyphens: auto; }
.labels .is-holiday { color: var(--holiday); font-weight: 640; }
.labels .is-company { color: var(--company); }
.labels .is-personal { color: var(--personal); }
.labels .is-note, .labels .is-abroad { color: var(--ink-soft); }
.labels b { font-weight: 760; color: var(--abroad-tone); }
.labels .is-outside { opacity: 0.45; }
@media (hover: hover) and (pointer: fine) {
  .month--mini h3 button:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
  .month--big .day:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); }
}
</style>
