<script setup lang="ts">
/* A globe that opens the countries one works with. Each one is put on the calendar and taken
   away with its switch, and the calendar changes behind while the panel stays open. */
import { computed, nextTick, ref, useId, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import FinderDialog from './FinderDialog.vue'
import RowsList from './RowsList.vue'
import WordSelect from './WordSelect.vue'
import { aCountryCodes, countryName, holidaysAbroad, MOST_COUNTRIES, sheetKey, type Country } from '../domain/abroad'
import { sayShort, type Day } from '../domain/dates'
import { abroad } from '../lib/abroad'

const oProps = defineProps<{ year: number; today: Day }>()
const oEmit = defineEmits<{ notify: [sText: string, oAction?: { label: string; run: () => void }] }>()
const { aCountries, mSheets, mMissing } = abroad

const sId = useId()
const oButton = ref<HTMLElement>()
const oPanel = ref<HTMLElement>()
const bOpen = ref(false)
const oSpot = ref({ top: 0, right: 0 })

const iShown = computed(() => aCountries.value.filter((oCountry) => abroad.isShown(oCountry.code)).length)
const isFull = computed(() => aCountries.value.length >= MOST_COUNTRIES)

const say = (oCountry: Country): string => {
  const sKey = sheetKey(oCountry, oProps.year)
  const oSheet = mSheets.value[sKey]
  if (!oSheet) return { unpublished: `Los de ${oProps.year} aún no están publicados`, failed: 'No se han podido descargar', none: 'Buscando sus festivos…' }[mMissing.value[sKey] ?? 'none']
  const aDays = holidaysAbroad(oSheet, oCountry)
  const oNext = aDays.find((oDay) => oDay.date >= oProps.today)
  const sCount = `${aDays.length} en ${oProps.year}`
  const sPending = oCountry.region && !oSheet.complete ? '. Los de su estado aún no están publicados' : ''
  return `${sCount}${oNext ? `. Próximo, ${sayShort(oNext.date)}: ${oNext.name}` : ''}${sPending}`
}

/** Under its button, wherever that is now. The browser opens it, and closes it with a press outside. */
const settle = (oEvent: Event): void => {
  if ((oEvent as ToggleEvent).newState !== 'open') return
  void abroad.loadRegions()
  const oRect = oButton.value!.getBoundingClientRect()
  oSpot.value = { top: oRect.bottom + 8, right: Math.max(12, document.documentElement.clientWidth - oRect.right - 6) }
}

const remove = (oCountry: Country): void => {
  const iPlace = aCountries.value.findIndex((oOther) => oOther.code === oCountry.code)
  const oCopy = { ...oCountry }
  void abroad.remove(oCountry.code)
  oEmit('notify', `Quitado ${countryName(oCountry.code)}`, { label: 'Deshacer', run: () => void abroad.restore(oCopy, iPlace) })
}

/* --- Another country -------------------------------------------------------------------------- */

const oFinder = ref<InstanceType<typeof FinderDialog>>()
const sSearch = ref('')
const iActive = ref(-1)
const plain = (sText: string): string => sText.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const aAll = aCountryCodes.map((sCode) => ({ key: sCode, title: countryName(sCode), detail: '' })).sort((oLeft, oRight) => oLeft.title.localeCompare(oRight.title, 'es'))
const aRows = computed(() => {
  const sWanted = plain(sSearch.value.trim())
  const aFree = aAll.filter((oRow) => !aCountries.value.some((oCountry) => oCountry.code === oRow.key))
  if (!sWanted) return aFree
  const aFound = aFree.filter((oRow) => plain(oRow.title).split(/[\s-]+/).some((_, i, aWords) => aWords.slice(i).join(' ').startsWith(sWanted)))
  return aFound.sort((oLeft, oRight) => Number(!plain(oLeft.title).startsWith(sWanted)) - Number(!plain(oRight.title).startsWith(sWanted)))
})
watch(sSearch, () => (iActive.value = sSearch.value.trim() ? 0 : -1))
const find = (): void => {
  oPanel.value?.hidePopover()
  oFinder.value?.open(oButton.value as HTMLElement)
}
const choose = async (sCode: string): Promise<void> => {
  await Promise.all([abroad.add(sCode), oFinder.value?.close()])
  await nextTick()
  oPanel.value?.showPopover()
}
const onKey = (oEvent: KeyboardEvent): void => {
  const iStep = { ArrowDown: 1, ArrowUp: -1 }[oEvent.key]
  if (iStep) iActive.value = Math.min(aRows.value.length - 1, Math.max(0, iActive.value + iStep))
  else if (oEvent.key === 'Enter' && aRows.value[iActive.value]) void choose(aRows.value[iActive.value].key)
  else return
  oEvent.preventDefault()
}
</script>

<template>
  <button ref="oButton" type="button" class="globe press" :class="{ 'is-on': iShown }" aria-label="Festivos de otros países" :popovertarget="`${sId}-panel`">
    <AppIcon name="globe" />
    <span v-if="iShown" class="globe-ticks"><template v-for="(oCountry, iSlot) in aCountries" :key="oCountry.code"><span v-if="abroad.isShown(oCountry.code)" :class="`abroad-${iSlot}`"></span></template></span>
  </button>

  <!-- The press that closes the panel must not also mark a day -->
  <div v-if="bOpen" class="veil"></div>
  <div :id="`${sId}-panel`" ref="oPanel" popover="auto" class="panel" role="dialog" aria-label="Festivos de otros países" :style="{ '--top': `${oSpot.top}px`, '--right': `${oSpot.right}px` }" @beforetoggle="settle" @toggle="bOpen = ($event as ToggleEvent).newState === 'open'">
    <h2 class="print">Festivos de otros países</h2>
    <p class="hint">Solo para verlos. No cambian tus días.</p>
    <ul v-if="aCountries.length">
      <li v-for="(oCountry, iSlot) in aCountries" :key="oCountry.code" :class="`abroad-${iSlot}`">
        <label>
          <span class="panel-code">{{ oCountry.code }}</span><b>{{ countryName(oCountry.code) }}</b>
          <input type="checkbox" role="switch" :checked="abroad.isShown(oCountry.code)" @change="abroad.show(oCountry.code, ($event.target as HTMLInputElement).checked)" />
        </label>
        <p class="hint">{{ say(oCountry) }}</p>
        <p class="panel-more">
          <WordSelect v-if="abroad.regionsOf(oCountry.code).length" :model-value="oCountry.region" :options="abroad.regionsOf(oCountry.code)" :label="`Región de ${countryName(oCountry.code)}`" @update:model-value="abroad.setRegion(oCountry.code, $event)" />
          <span v-else class="hint">Todo el país</span>
          <button type="button" @click="remove(oCountry)">Quitar<span class="sr-only"> {{ countryName(oCountry.code) }}</span></button>
        </p>
      </li>
    </ul>
    <button type="button" class="button button--line" :disabled="isFull" @click="find"><AppIcon name="plus" :size="20" />{{ isFull ? `Caben ${MOST_COUNTRIES} países` : 'Añadir país' }}</button>
  </div>

  <FinderDialog ref="oFinder" v-model:search="sSearch" label="País" placeholder="Reino Unido, Marruecos, Japón…" :list-id="`${sId}-list`" :active-id="iActive >= 0 ? `${sId}-${iActive}` : undefined" @key="onKey">
    <RowsList :id="sId" :rows="aRows" :active="iActive" :caption="aRows.length ? 'Elige un país' : 'No tengo festivos de ningún país que se llame así'" name="Países" source="Festivos de Nager.Date. Los de India, del portal de su gobierno" @choose="choose" @scrolled="oFinder?.hideKeyboard()" />
  </FinderDialog>
</template>

<style scoped>
.globe { position: relative; flex: none; width: 42px; height: 44px; display: grid; place-items: center; border-radius: 14px; }
.globe-ticks { position: absolute; bottom: 3px; left: 0; right: 0; display: flex; justify-content: center; gap: 2px; }
.globe-ticks span { width: 7px; height: 3px; border-radius: 1.5px; background: var(--abroad-tone); }
.veil { position: fixed; z-index: 10; inset: 0; }
.panel {
  position: fixed; inset: var(--top) var(--right) auto auto; width: 352px; margin: 0; padding: 18px 20px 20px; border: 0; border-radius: 20px; overflow: visible;
  background: var(--paper); color: var(--ink); box-shadow: 0 0 0 1px var(--line), 0 24px 60px -18px rgb(20 22 58 / 0.5); transform-origin: calc(100% - 26px) 0;
  transition: scale 260ms var(--ease-snappy), opacity 140ms, display 260ms allow-discrete, overlay 260ms allow-discrete;
}
.panel:not(:popover-open) { scale: 0.94; opacity: 0; transition-timing-function: ease-in; transition-duration: 130ms; }
@starting-style { .panel:popover-open { scale: 0.94; opacity: 0; } }
h2 { font-size: 1.25rem; line-height: 1.2; }
ul { list-style: none; margin: 10px 0 14px; padding: 0; }
li { padding: 10px 0 9px; border-top: 1px solid var(--line); }
label { display: flex; align-items: center; gap: 9px; min-height: 34px; cursor: pointer; }
.panel-code { min-width: 28px; padding: 1px 0; border-bottom: 3px solid var(--abroad-tone); color: var(--abroad-tone); font-weight: 760; font-stretch: 80%; line-height: 1.25; text-align: center; }
label b { flex: 1; font-weight: 660; line-height: 1.25; }
input[role='switch'] { position: relative; flex: none; appearance: none; width: 48px; height: 28px; margin: 0; border-radius: 14px; background: var(--box-line); cursor: pointer; transition: background-color 180ms; }
input[role='switch']::before { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: transform var(--time-snappy) var(--ease-snappy); }
input[role='switch']:checked { background: var(--field); }
input[role='switch']:checked::before { transform: translateX(20px); }
.panel-more { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; min-height: 32px; margin-top: 3px; font-size: 0.9375rem; }
.panel-more button:last-child { margin-left: auto; min-height: 32px; color: var(--ink-soft); text-decoration: underline; text-underline-offset: 3px; }
.panel-more :deep(.word) { max-width: 220px; }
.panel-more :deep(.word > b), .panel-more :deep(.word > button > b) { overflow: hidden; text-overflow: ellipsis; max-width: 200px; display: inline-block; vertical-align: bottom; }
/* On a touch screen the list of regions is the one of the system, so the panel itself can scroll */
@media (pointer: coarse) { .panel { max-height: calc(100dvh - var(--top) - 14px); overflow-y: auto; overscroll-behavior: contain; } }
@media (max-width: 480px) { .panel { inset-inline: 12px; width: auto; transform-origin: calc(100% - 60px) 0; } .globe { width: 38px; } }
@media (max-width: 380px) { .globe { width: 34px; } }
@media (hover: hover) and (pointer: fine) { .globe:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
</style>
