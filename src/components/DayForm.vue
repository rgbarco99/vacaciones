<script setup lang="ts">
/* Everything about one day: how it is marked, its note and what happens on it. */
import { computed, reactive } from 'vue'
import AppIcon from './AppIcon.vue'
import { placeIn, sheetIn } from '../domain/count'
import { sayRange, yearOf, type Day } from '../domain/dates'
import type { Book } from '../domain/book'
import { abroadMarks, groupMarks, sayCountries } from '../domain/abroad'
import type { CalendarEvent, DayMark } from '../domain/types'
import { abroad } from '../lib/abroad'
import { store } from '../lib/store'

const oProps = defineProps<{ day: Day; book: Book }>()
const oEmit = defineEmits<{ save: [oMark: Omit<DayMark, 'updatedAt'>, bWorked: boolean | null]; event: [oEvent: CalendarEvent | null, oElement: HTMLElement] }>()

const oForm = reactive(store.dayMark(oProps.day))
const bWorkedBefore = store.oSettings.value.worked.includes(oProps.day)
const oExtra = reactive({ worked: bWorkedBefore })
const oHoliday = computed(() => {
  const oPublic = sheetIn(oProps.book.doc, yearOf(oProps.day)).items.find((oItem) => oItem.date === oProps.day)
  return oPublic ?? oProps.book.calendar.holiday(oProps.day)
})
const sWhere = computed(() => {
  const oPlace = placeIn(oProps.book.doc.settings, yearOf(oProps.day))
  return { national: 'Festivo nacional', regional: 'Festivo en la comunidad', local: `Festivo en ${oPlace.name}`, company: 'Fiesta de la empresa' }[oHoliday.value?.level ?? 'national']
})
/** Here also the countries that are not on the calendar: it is where one comes to know everything. */
const aAbroad = computed(() => {
  const mMarks = abroadMarks(abroad.aCountries.value, () => true, abroad.mSheets.value, [yearOf(oProps.day)])
  return groupMarks(mMarks.get(oProps.day) ?? []).map((oGroup) => ({ name: oGroup.name === oHoliday.value?.name ? '' : oGroup.name, where: sayCountries(oGroup.marks) }))
})
const aEvents = computed(() => oProps.book.doc.events.filter((oEvent) => oProps.day >= oEvent.from && oProps.day <= oEvent.to))
const oPen = computed(() => (oForm.pen ? oProps.book.pens.get(oForm.pen) : undefined))
const bFree = computed(() => !!oPen.value && oPen.value.counting === 'work' && !oProps.book.calendar.isWork(oProps.day) && !oExtra.worked)

const save = (): void => oEmit('save', { ...oForm, note: oForm.note.trim(), half: !!oForm.pen && oForm.half }, oExtra.worked === bWorkedBefore ? null : oExtra.worked)
</script>

<template>
  <form class="day-form" @submit.prevent="save">
    <div v-if="oHoliday" class="holiday">
      <p><b>{{ oHoliday.name }}</b><span>{{ sWhere }}</span></p>
      <a v-if="oHoliday.url" :href="oHoliday.url" target="_blank" rel="noopener">Boletín oficial<AppIcon name="link" :size="18" /></a>
      <label class="check"><input v-model="oExtra.worked" type="checkbox" /><span>Ese día trabajo</span></label>
    </div>

    <ul v-if="aAbroad.length" class="abroad" aria-label="Festivo en otros países">
      <li v-for="oItem in aAbroad" :key="oItem.where"><AppIcon name="globe" :size="18" /><span>{{ oItem.name ? `Festivo en ${oItem.where}: ${oItem.name}` : `También es festivo en ${oItem.where}` }}</span></li>
    </ul>

    <fieldset class="chips">
      <legend class="field-label">Día libre</legend>
      <label class="chip"><input v-model="oForm.pen" type="radio" :value="null" /><span>Ninguno</span></label>
      <label v-for="oItem in book.pens.values()" :key="oItem.id" class="chip" :style="{ '--ink-tone': `var(--ink-${oItem.ink})` }"><input v-model="oForm.pen" type="radio" :value="oItem.id" /><span>{{ oItem.name }}</span></label>
    </fieldset>
    <label v-if="oForm.pen" class="check"><input v-model="oForm.half" type="checkbox" /><span>Solo medio día</span></label>
    <p v-if="bFree" class="hint">Ese día ya no trabajas, así que no gasta ninguno.</p>

    <label class="field"><span>Nota</span><textarea v-model="oForm.note" class="input" rows="2" maxlength="400" placeholder="Lo que quieras recordar de este día"></textarea></label>

    <div class="events">
      <button v-for="oEvent in aEvents" :key="oEvent.id" type="button" class="event" :class="`is-${oEvent.kind}`" @click="oEmit('event', oEvent, $event.currentTarget as HTMLElement)">
        <b>{{ oEvent.title }}</b><span>{{ oEvent.kind === 'company' ? 'Empresa' : 'Personal' }}, {{ sayRange(oEvent.from, oEvent.to) }}</span>
      </button>
      <button type="button" class="button button--line" @click="oEmit('event', null, $event.currentTarget as HTMLElement)"><AppIcon name="plus" :size="20" />Añadir evento</button>
    </div>

    <button type="submit" class="button button--main">Guardar</button>
  </form>
</template>

<style scoped>
.day-form { display: grid; gap: 18px; }
.holiday { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; padding-bottom: 14px; border-bottom: 1px solid var(--line); }
.holiday p { display: grid; }
.holiday b { color: var(--holiday); font-size: 1.125rem; font-weight: 740; }
.holiday a { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 0.9375rem; font-weight: 600; }
.holiday .check { grid-column: 1 / -1; }
.abroad { list-style: none; display: grid; gap: 6px; margin: 0; padding: 0; }
.abroad li { display: flex; gap: 9px; color: var(--ink-soft); }
.abroad svg { flex: none; margin-top: 2px; }
.events { display: grid; gap: 8px; justify-items: start; }
.event { width: 100%; display: grid; padding: 8px 0 8px 13px; text-align: left; border-left: 3px solid var(--pen-tone); }
.event.is-company { --pen-tone: var(--company); }
.event.is-personal { --pen-tone: var(--personal); }
.event b { font-weight: 640; }
.event span { font-size: 0.875rem; color: var(--ink-soft); }
.button--main { min-height: 54px; }
</style>
