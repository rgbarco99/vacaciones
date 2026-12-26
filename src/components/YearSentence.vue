<script setup lang="ts">
/* The two things that change from one year to another, the place and the days, said in a
   sentence. What is chosen for a year stays for the following ones. */
import { computed, ref, watch } from 'vue'
import PlacePicker from './PlacePicker.vue'
import WordSelect from './WordSelect.vue'
import { allowanceOf, placeIn } from '../domain/count'
import { sayCount } from '../domain/dates'
import { HOLIDAYS_PEN, type Pen, type Place } from '../domain/types'
import { store } from '../lib/store'

const oProps = defineProps<{ short?: boolean }>()
const iYear = defineModel<number>('year', { required: true })
const iNow = new Date().getFullYear()
const aYears = computed(() => [...new Set([iNow - 1, iNow, iNow + 1, iNow + 2, iYear.value])].sort().map((iValue) => ({ value: iValue, label: String(iValue) })))
const { oSettings } = store

const oPlace = computed({
  get: () => placeIn(oSettings.value, iYear.value),
  set: (oNew: Place) => void store.changeSettings((oDraft) => {
    // The first choice of all is also the one of every year before it
    if (oProps.short) oDraft.places = { '2000': oNew }
    else oDraft.places[iYear.value] = oNew
  }),
})
const oPen = computed(() => oSettings.value.pens.find((oItem) => oItem.id === HOLIDAYS_PEN) as Pen)
const fExtra = computed(() => oSettings.value.extra[iYear.value] ?? 0)
const fDays = computed(() => (allowanceOf(oSettings.value, oPen.value, iYear.value) ?? 0) - fExtra.value)

const sDays = ref('')
const sExtra = ref('')
watch([fDays, fExtra], () => {
  sDays.value = sayCount(fDays.value)
  sExtra.value = sayCount(fExtra.value)
}, { immediate: true })
const read = (sText: string, fMost: number): number | null => {
  const fValue = Number(sText.trim().replace(',', '.'))
  return sText.trim() && Number.isFinite(fValue) && fValue >= 0 && fValue <= fMost ? Math.round(fValue * 2) / 2 : null
}
const saveDays = (): void => {
  const fNew = read(sDays.value, 99)
  if (fNew === null) sDays.value = sayCount(fDays.value)
  else if (fNew !== fDays.value) void store.changeSettings((oDraft) => {
    if (oProps.short) oDraft.allowance = { '2000': fNew }
    else oDraft.allowance[iYear.value] = fNew
  })
}
const saveExtra = (): void => {
  const fNew = read(sExtra.value, 60)
  if (fNew === null) sExtra.value = sayCount(fExtra.value)
  else if (fNew !== fExtra.value) void store.changeSettings((oDraft) => (oDraft.extra[iYear.value] = fNew))
}
const leave = (oEvent: KeyboardEvent): void => (oEvent.target as HTMLElement).blur()
</script>

<template>
  <div class="sentence">
    <p v-if="short">Trabajo en <PlacePicker v-model="oPlace" /> y tengo <input v-model="sDays" class="sentence-number" inputmode="decimal" aria-label="Días de vacaciones al año" @change="saveDays" @keydown.enter.prevent="leave" /> días de vacaciones al año.</p>
    <template v-else>
      <p>En <WordSelect v-model="iYear" :options="aYears" label="Año" /> trabajo en <PlacePicker v-model="oPlace" /> y tengo <input v-model="sDays" class="sentence-number" inputmode="decimal" aria-label="Días de vacaciones" @change="saveDays" @keydown.enter.prevent="leave" /> días de vacaciones.</p>
      <p class="hint">Vale también para los años siguientes, hasta que cambies uno.</p>
      <p>De {{ iYear - 1 }} me traigo <input v-model="sExtra" class="sentence-number" inputmode="decimal" aria-label="Días del año anterior" @change="saveExtra" @keydown.enter.prevent="leave" /> más.</p>
    </template>
  </div>
</template>

<style scoped>
.sentence { display: grid; gap: 8px; }
.sentence p:not(.hint) { font-size: 1.25rem; font-weight: 520; font-stretch: 92%; line-height: 1.95; }
.sentence-number { width: 3.1ch; padding: 0 0 1px; border: 0; border-bottom: 2px solid var(--word-line); border-radius: 0; background: none; text-align: center; font-weight: 720; line-height: 1.35; appearance: none; }
.sentence-number:focus { outline: none; border-bottom-color: var(--focus); box-shadow: 0 2px 0 var(--focus); }
</style>
