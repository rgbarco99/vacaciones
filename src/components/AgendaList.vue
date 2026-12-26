<script setup lang="ts">
/* The year as a list: what is coming and, folded, what has already been. */
import { computed, ref, watch } from 'vue'
import { agenda, type AgendaItem } from '../domain/count'
import { addDays, aWeekdays, sayDays, sayRange, sayUntil, weekday, type Day } from '../domain/dates'
import type { Book } from '../domain/book'
import { groupMarks, sayCountries } from '../domain/abroad'
import type { HolidayLevel } from '../domain/types'

const oProps = defineProps<{ book: Book; year: number }>()
const oEmit = defineEmits<{ go: [sDay: Day] }>()
const bPast = ref(false)
watch(() => oProps.year, () => (bPast.value = false))

const mLevels: Record<HolidayLevel, string> = { national: 'festivo nacional', regional: 'festivo de la comunidad', local: 'festivo local', company: 'fiesta de la empresa' }
const say = (oItem: AgendaItem): { title: string; detail: string; tone: string } => {
  const sWeekday = aWeekdays[weekday(oItem.from)]
  switch (oItem.kind) {
    case 'off': {
      const sRest = oItem.rest > 2 && oItem.rest > oItem.days ? `, ${oItem.rest} seguidos sin trabajar` : ''
      return { title: oItem.pen.name, detail: `${oItem.from === oItem.to ? `${sWeekday}, ` : ''}${oItem.days === 0.5 ? 'medio día' : sayDays(oItem.days)}${sRest}`, tone: oItem.pen.ink }
    }
    case 'holiday':
      return { title: oItem.holiday.name, detail: `${sWeekday}, ${mLevels[oItem.holiday.level]}`, tone: 'holiday' }
    case 'event':
      return { title: oItem.event.title, detail: `${oItem.from === oItem.to ? `${sWeekday}, ` : ''}${oItem.event.kind === 'company' ? 'empresa' : 'personal'}`, tone: oItem.event.kind }
    case 'note':
      return { title: oItem.note, detail: `${sWeekday}, nota`, tone: 'note' }
  }
}
const aRows = computed(() => {
  const sFrom = `${oProps.year}-01-01`
  const sTo = `${oProps.year}-12-31`
  const aHere = agenda(oProps.book.doc, oProps.book.calendar, sFrom, sTo).map((oItem, i) => ({ key: `${oItem.kind}-${oItem.from}-${i}`, from: oItem.from, to: oItem.to, dates: sayRange(oItem.from, oItem.to), kind: oItem.kind as string, ...say(oItem) }))
  // The same holiday in another country goes in the same row; the rest have their own
  const aAbroad: typeof aHere = []
  for (const [sDay, aMarks] of oProps.book.abroad) {
    if (sDay < sFrom || sDay > sTo) continue
    const oHere = aHere.find((oRow) => oRow.kind === 'holiday' && oRow.from === sDay)
    for (const oGroup of groupMarks(aMarks)) {
      if (oHere?.title === oGroup.name) oHere.detail += `. También en ${sayCountries(oGroup.marks)}`
      else aAbroad.push({ key: `abroad-${sDay}-${oGroup.name}`, from: sDay, to: sDay, dates: sayRange(sDay, sDay), kind: 'abroad', title: oGroup.name, detail: `${aWeekdays[weekday(sDay)]}, ${sayCountries(oGroup.marks)}`, tone: 'abroad' })
    }
  }
  return [...aHere, ...aAbroad].sort((oLeft, oRight) => oLeft.from.localeCompare(oRight.from))
})
const bThisYear = computed(() => oProps.year === Number(oProps.book.today.slice(0, 4)))
const aNext = computed(() => (bThisYear.value ? aRows.value.filter((oRow) => oRow.to >= oProps.book.today) : aRows.value))
const aBefore = computed(() => (bThisYear.value ? aRows.value.filter((oRow) => oRow.to < oProps.book.today) : []))
const aShown = computed(() => (bPast.value ? aRows.value : aNext.value))
const until = (oRow: { from: Day; to: Day }): string => {
  const { today: sToday } = oProps.book
  if (oRow.to < sToday) return ''
  if (oRow.from < sToday) return 'ahora'
  // Beyond a couple of months the number of days says nothing
  return oRow.from <= addDays(sToday, 60) ? sayUntil(oRow.from, sToday) : ''
}
</script>

<template>
  <section class="agenda">
    <header>
      <h2>{{ bThisYear ? (aNext.length ? 'Lo que viene' : `No queda nada en ${year}`) : `Todo ${year}` }}</h2>
      <button v-if="aBefore.length" type="button" @click="bPast = !bPast">{{ bPast ? 'Ocultar lo pasado' : 'Ver lo pasado' }}</button>
    </header>
    <ul>
      <li v-for="oRow in aShown" :key="oRow.key" :class="{ 'is-past': oRow.to < book.today }">
        <button type="button" @click="oEmit('go', oRow.from)">
          <span class="agenda-dates" :class="[`is-${oRow.kind}`, `tone-${oRow.tone}`]" :style="oRow.kind === 'off' ? { '--ink-tone': `var(--ink-${oRow.tone})` } : undefined"><span>{{ oRow.dates }}</span></span>
          <span class="agenda-title">{{ oRow.title }}</span>
          <span class="agenda-until">{{ until(oRow) }}</span>
          <small>{{ oRow.detail }}</small>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 4px; }
h2 { font-size: 1.1875rem; font-weight: 720; font-stretch: 86%; }
header button { min-height: 40px; font-size: 0.9375rem; font-weight: 600; color: var(--focus); }
ul { list-style: none; margin: 0; padding: 0; }
li + li { border-top: 1px solid color-mix(in srgb, var(--ink) 13%, transparent); }
li button { width: 100%; display: grid; grid-template-columns: 6.75rem minmax(0, 1fr) auto; gap: 0 12px; align-items: baseline; padding: 11px 2px; text-align: left; }
.agenda-dates { font-weight: 720; font-stretch: 78%; font-size: 1.0625rem; white-space: nowrap; }
.agenda-dates span { position: relative; display: inline-block; padding: 0 7px; margin-left: -2px; line-height: 1.5; }
.is-off span { background: var(--ink-tone); color: var(--on-ink); clip-path: polygon(5px 0, 100% 4%, calc(100% - 5px) 100%, 0 96%); }
.is-holiday span { color: var(--holiday); }
.is-abroad, .is-abroad + .agenda-title { color: var(--ink-soft); font-weight: 560; }
.is-event span { box-shadow: inset 0 -2px 0 var(--pen-tone); padding-inline: 0; margin-inline: 5px; }
.tone-company { --pen-tone: var(--company); }
.tone-personal { --pen-tone: var(--personal); }
.agenda-title { font-weight: 600; overflow-wrap: anywhere; }
.agenda-until { font-size: 0.875rem; color: var(--ink-soft); white-space: nowrap; }
small { grid-column: 2 / -1; font-size: 0.875rem; color: var(--ink-soft); }
.is-past { opacity: 0.6; }
@media (hover: hover) and (pointer: fine) { li button:hover .agenda-title { text-decoration: underline; text-underline-offset: 3px; } }
</style>
