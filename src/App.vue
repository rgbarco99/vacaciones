<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import AbroadPanel from './components/AbroadPanel.vue'
import AgendaList from './components/AgendaList.vue'
import AppIcon from './components/AppIcon.vue'
import CalendarStage, { type Tool, type View } from './components/CalendarStage.vue'
import DayCounter from './components/DayCounter.vue'
import DayForm from './components/DayForm.vue'
import EventForm from './components/EventForm.vue'
import MorphSheet from './components/MorphSheet.vue'
import PenTray from './components/PenTray.vue'
import SegmentedControl from './components/SegmentedControl.vue'
import SettingsForm from './components/SettingsForm.vue'
import YearSentence from './components/YearSentence.vue'
import { abroadMarks } from './domain/abroad'
import { costOf, monthIndex, yearOfMonth, type Book } from './domain/book'
import { balanceOf, placeIn, sheetIn, WorkCalendar } from './domain/count'
import { aMonths, capital, eachDay, monthOf, sayCount, sayDays, sayLong, sayRange, today, yearOf, type Day } from './domain/dates'
import { EPOCH, HOLIDAYS_PEN, type CalendarEvent, type DayMark, type Pen } from './domain/types'
import { abroad } from './lib/abroad'
import { refreshHolidays } from './lib/holidays'
import { session } from './lib/session'
import { store } from './lib/store'
import AccessView from './views/AccessView.vue'

const { sState } = session
const { oDoc, oSettings, bReady, sStatus, sError, iPending } = store
const { needRefresh: bNewVersion, updateServiceWorker: updateApp } = useRegisterSW()
const bInside = computed(() => sState.value === 'open' || sState.value === 'demo')

/* --- What is on the table ----------------------------------------------------------------- */

const VIEW_KEY = 'vacaciones:view'
const savedView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'month' ? 'month' : 'year'
  } catch {
    return 'year'
  }
}
const sToday = ref(today())
const iMonth = ref(monthIndex(sToday.value))
const sView = ref<View>(savedView())
const aViews: { value: View; label: string }[] = [{ value: 'year', label: 'Año' }, { value: 'month', label: 'Mes' }]
const oTool = ref<Tool | null>(null)
const oRange = ref<{ from: Day; to: Day } | null>(null) // being drawn right now
const sFresh = ref('') // the event just written: its line is drawn in sight
watch(sView, (sNew) => {
  try {
    localStorage.setItem(VIEW_KEY, sNew)
  } catch {
    /* private window */
  }
})

const iYear = computed(() => yearOfMonth(iMonth.value))
const oCalendar = computed(() => new WorkCalendar(oDoc.value))
/** Of the other countries, those of the year in sight and the ones at its sides, that show while the page moves. */
const mAbroad = computed(() => abroadMarks(abroad.aCountries.value, abroad.isShown, abroad.mSheets.value, [iYear.value - 1, iYear.value, iYear.value + 1]))
const oBook = computed<Book>(() => ({ doc: oDoc.value, calendar: oCalendar.value, pens: new Map(oSettings.value.pens.map((oPen) => [oPen.id, oPen])), today: sToday.value, abroad: mAbroad.value }))
const aBalances = computed(() => oSettings.value.pens.map((oPen) => balanceOf(oDoc.value, oCalendar.value, oPen, iYear.value, sToday.value)))
const bShowsToday = computed(() => (sView.value === 'year' ? iYear.value === yearOf(sToday.value) : iMonth.value === monthIndex(sToday.value)))
const aAsked = ref<number[]>([]) // years whose holidays have been looked for since it opened
const bUnpublished = computed(() => bReady.value && aAsked.value.includes(iYear.value) && !sheetIn(oDoc.value, iYear.value).updatedAt)

const oDaySheet = ref<InstanceType<typeof MorphSheet>>()
const oEventSheet = ref<InstanceType<typeof MorphSheet>>()
const oSettingsSheet = ref<InstanceType<typeof MorphSheet>>()
const oStage = ref<InstanceType<typeof CalendarStage>>()
const oAppElement = ref<HTMLElement>()
const sDay = ref<Day>('')
const oEvent = ref<{ event: Omit<CalendarEvent, 'updatedAt'>; isNew: boolean }>()
const bWelcome = ref(false)

const goToday = (): void => {
  iMonth.value = monthIndex(sToday.value)
}
const goTo = async (sTarget: Day): Promise<void> => {
  iMonth.value = monthIndex(sTarget)
  sView.value = 'month'
  if (!matchMedia('(min-width: 1000px)').matches) oAppElement.value?.scrollIntoView({ behavior: 'smooth' })
}

/* --- Session ------------------------------------------------------------------------------- */

watch(bInside, async (bNow) => {
  if (!bNow) return store.reset()
  await store.init()
  bWelcome.value = sState.value === 'open' && sStatus.value === 'idle' && oSettings.value.updatedAt === EPOCH
}, { immediate: true })
// With the first data in sight, before the network answers: later it would move the page under the finger
watch(bReady, (bNow) => {
  if (!bNow) return
  // In the last days of December, with nothing left to enjoy, one is thinking about the next year
  const iNow = yearOf(sToday.value)
  const bLeft = Object.values(oDoc.value.days).some((oMark) => oMark.pen && oMark.date >= sToday.value && yearOf(oMark.date) === iNow)
  iMonth.value = monthOf(sToday.value) === 11 && !bLeft ? (iNow + 1) * 12 : monthIndex(sToday.value)
}, { flush: 'sync' })

const oSync = computed(() => {
  if (sState.value === 'demo') return { icon: 'cloud' as const, text: 'Ejemplo', loud: true }
  if (sStatus.value === 'offline') return { icon: 'offline' as const, text: iPending.value ? 'Sin red, por enviar' : 'Sin red', loud: true }
  if (sStatus.value === 'error') return { icon: 'alert' as const, text: 'Sin guardar', loud: true }
  if (sStatus.value === 'saving') return { icon: 'cloud' as const, text: 'Guardando', loud: true }
  return { icon: 'cloud' as const, text: sStatus.value === 'loading' ? 'Actualizando' : 'Todo guardado', loud: false }
})

/* The holidays are asked for on their own: the year on screen, this one and, from September, the next */
let iAskTimer: ReturnType<typeof setTimeout> | undefined
const keepHolidays = async (): Promise<void> => {
  const iNow = yearOf(sToday.value)
  const iNext = monthOf(sToday.value) >= 8 ? iNow + 1 : iNow
  for (const iAsked of new Set([iYear.value, iNow, iNext])) {
    if (iAsked < iNow - 3 || iAsked > iNow + 2) {
      aAsked.value = [...aAsked.value, iAsked]
      continue
    }
    const bKnown = oDoc.value.holidays[iAsked]?.ine === placeIn(oSettings.value, iAsked).ine
    const sOutcome = await refreshHolidays(iAsked)
    aAsked.value = [...aAsked.value, iAsked]
    if (sOutcome === 'new' && !bKnown && iAsked === iNow + 1 && !bWelcome.value) notify(`Ya están los festivos de ${iAsked} en ${placeIn(oSettings.value, iAsked).name}`)
  }
}
let iAbroadTimer: ReturnType<typeof setTimeout> | undefined
watch([bReady, iYear, () => JSON.stringify(oSettings.value.countries), abroad.aShown], () => {
  clearTimeout(iAbroadTimer)
  const iNow = yearOf(sToday.value)
  if (bReady.value && Math.abs(iYear.value - iNow) <= 3) iAbroadTimer = setTimeout(() => void abroad.load([iYear.value]), 250)
}, { immediate: true })
watch([bReady, iYear, () => JSON.stringify(oSettings.value.places)], () => {
  clearTimeout(iAskTimer)
  if (bReady.value) iAskTimer = setTimeout(() => void keepHolidays(), 700)
}, { immediate: true })

/* --- Notices --------------------------------------------------------------------------------- */

const oToast = ref<{ text: string; action?: { label: string; run: () => void } } | null>(null)
let iToastTimer: ReturnType<typeof setTimeout> | undefined
function notify(sText: string, oAction?: { label: string; run: () => void }): void {
  clearTimeout(iToastTimer)
  oToast.value = { text: sText, action: oAction }
  iToastTimer = setTimeout(() => (oToast.value = null), oAction ? 7000 : 3600)
}
const undo = (aBefore: Omit<DayMark, 'updatedAt'>[]) => ({
  label: 'Deshacer',
  run: () => {
    void store.saveDays(aBefore)
    oToast.value = null
  },
})

/* --- Drawing ---------------------------------------------------------------------------------- */

const take = (oNew: Tool | null): void => {
  oTool.value = oNew
  oToast.value = null
  if (oNew && !oStage.value?.canDraw()) notify('Toca un mes y arrastra el dedo sobre los días')
}
/** A single day that already has that ink: the same tap takes it away. */
const isRemoving = (oPen: Pen, sFrom: Day, sTo: Day): boolean => sFrom === sTo && oDoc.value.days[sFrom]?.pen === oPen.id
const leftAfter = (oPen: Pen, sFrom: Day, sTo: Day): number | null => {
  const { left: fLeft } = balanceOf(oDoc.value, oCalendar.value, oPen, yearOf(sFrom), sToday.value)
  return fLeft === null ? null : fLeft - costOf(oBook.value, oPen, sFrom, sTo).more
}
const sBubble = computed(() => {
  if (!oRange.value || !oTool.value) return ''
  const { from: sFrom, to: sTo } = oRange.value
  const sDates = sayRange(sFrom, sTo)
  if (oTool.value.kind === 'eraser') return `Borrar ${sDates}`
  if (oTool.value.kind === 'pen') return `Evento, ${sDates}`
  const { pen: oPen } = oTool.value
  if (isRemoving(oPen, sFrom, sTo)) return `Quitar ${sDates}`
  const { days: fDays } = costOf(oBook.value, oPen, sFrom, sTo)
  const fLeft = leftAfter(oPen, sFrom, sTo)
  if (!fDays) return `${sDates}, no gasta`
  return `${sDates}, ${sayDays(fDays)}${fLeft === null ? '' : fLeft < 0 ? `, te pasas ${sayCount(-fLeft)}` : `, quedan ${sayCount(fLeft)}`}`
})
/** Holidays that the stroke under way adds or takes away. */
const fMore = computed(() => {
  if (!oRange.value || !oTool.value || oTool.value.kind === 'pen' || yearOf(oRange.value.from) !== iYear.value) return 0
  const { from: sFrom, to: sTo } = oRange.value
  const oHolidays = oSettings.value.pens[0]
  if (oTool.value.kind === 'marker' && oTool.value.pen.id === HOLIDAYS_PEN && !isRemoving(oHolidays, sFrom, sTo)) return costOf(oBook.value, oHolidays, sFrom, sTo).more
  let fTaken = 0
  for (const sEach of eachDay(sFrom, sTo)) {
    const oMark = oDoc.value.days[sEach]
    if (oMark?.pen === HOLIDAYS_PEN) fTaken -= oCalendar.value.cost(sEach, oHolidays, oMark.half)
  }
  return fTaken
})

const onRange = (oNew: { from: Day; to: Day } | null): void => {
  if (oNew && !oRange.value) oToast.value = null
  oRange.value = oNew
}
const onStroke = (sFrom: Day, sTo: Day, oElement: HTMLElement): void => {
  if (!oTool.value) return
  if (oTool.value.kind === 'pen') return openEvent(null, sFrom, sTo, oElement)
  const aBefore = [...eachDay(sFrom, sTo)].map(store.dayMark)
  if (oTool.value.kind === 'eraser') {
    const aMarked = aBefore.filter((oMark) => oMark.pen)
    if (!aMarked.length) return notify('Ahí no hay nada marcado')
    void store.saveDays(aMarked.map((oMark) => ({ ...oMark, pen: null, half: false })))
    return notify(`Borrado ${sayRange(sFrom, sTo)}`, undo(aMarked))
  }
  const { pen: oPen } = oTool.value
  if (isRemoving(oPen, sFrom, sTo)) {
    void store.saveDays(aBefore.map((oMark) => ({ ...oMark, pen: null, half: false })))
    return notify(`Quitado ${sayRange(sFrom, sTo)}`, undo(aBefore))
  }
  const { days: fDays } = costOf(oBook.value, oPen, sFrom, sTo)
  const fLeft = leftAfter(oPen, sFrom, sTo)
  void store.saveDays(aBefore.map((oMark) => ({ ...oMark, pen: oPen.id, half: false })))
  const sLeft = fLeft === null ? '' : fLeft < 0 ? `. Te pasas ${sayDays(-fLeft)}` : ''
  notify(fDays ? `${oPen.name}: ${sayRange(sFrom, sTo)}, ${sayDays(fDays)}${sLeft}` : 'Marcado, pero no gasta: esos días no trabajas', undo(aBefore))
}

/* --- Sheets ----------------------------------------------------------------------------------- */

const openDay = (sWhich: Day, oElement: HTMLElement): void => {
  sDay.value = sWhich
  void oDaySheet.value?.open(oElement)
}
const saveDay = async (oMark: Omit<DayMark, 'updatedAt'>, bWorked: boolean | null): Promise<void> => {
  if (JSON.stringify(oMark) !== JSON.stringify(store.dayMark(oMark.date))) await store.saveDays([oMark])
  if (bWorked !== null) await store.changeSettings((oDraft) => (oDraft.worked = bWorked ? [...oDraft.worked, oMark.date] : oDraft.worked.filter((sOther) => sOther !== oMark.date)))
  oDaySheet.value?.close()
}
function openEvent(oExisting: CalendarEvent | null, sFrom: Day, sTo: Day, oElement: HTMLElement): void {
  oEvent.value = oExisting ? { event: { ...oExisting }, isNew: false } : { event: { id: crypto.randomUUID(), kind: 'company', title: '', from: sFrom, to: sTo }, isNew: true }
  void oEventSheet.value?.open(oElement)
}
const saveEvent = async (oNew: Omit<CalendarEvent, 'updatedAt'>): Promise<void> => {
  if (oEvent.value?.isNew) {
    sFresh.value = oNew.id
    setTimeout(() => (sFresh.value = ''), 1800)
  }
  await store.saveEvent(oNew)
  await nextTick()
  oEventSheet.value?.close()
}
const removeEvent = async (): Promise<void> => {
  const oGone = oDoc.value.events.find((oItem) => oItem.id === oEvent.value?.event.id)
  oEventSheet.value?.close()
  if (!oGone) return
  await store.removeEvent(oGone.id)
  notify(`Borrado: ${oGone.title}`, { label: 'Deshacer', run: () => { void store.saveEvent(oGone); oToast.value = null } })
}
const finishWelcome = (): void => {
  bWelcome.value = false
  void store.changeSettings(() => undefined)
}

/* --- Keyboard, and the day that changes while the app is open ------------------------------------ */

const onKey = (oKey: KeyboardEvent): void => {
  if (document.querySelector('dialog[open]') || (oKey.target as HTMLElement).closest?.('input, textarea, select, [data-day], [role=radiogroup], [role=combobox]')) {
    if (oKey.key === 'Escape' && !document.querySelector('dialog[open]')) oTool.value = null
    return
  }
  if (oKey.key === 'Escape') oTool.value = null
  else if (oKey.key === 'ArrowLeft') oStage.value?.page(-1)
  else if (oKey.key === 'ArrowRight') oStage.value?.page(1)
}
const onVisible = (): void => {
  if (document.visibilityState === 'visible') sToday.value = today()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <div v-if="sState === 'loading'" class="splash"></div>
  <AccessView v-else-if="!bInside" />

  <div v-else ref="oAppElement" class="app">
    <header class="top">
      <button type="button" class="top-button press" :aria-label="sView === 'year' ? 'Año anterior' : 'Mes anterior'" @click="oStage?.page(-1)"><AppIcon name="back" /></button>
      <h1 class="print" aria-live="polite"><template v-if="sView === 'month'">{{ capital(aMonths[iMonth % 12]) }} <small>{{ iYear }}</small></template><template v-else>{{ iYear }}</template></h1>
      <button type="button" class="top-button press" :aria-label="sView === 'year' ? 'Año siguiente' : 'Mes siguiente'" @click="oStage?.page(1)"><AppIcon name="next" /></button>
      <button v-if="!bShowsToday" type="button" class="top-today press" @click="goToday">Hoy</button>
      <span class="top-space"></span>
      <button v-if="oSync.loud" type="button" class="top-sync" :title="sError || undefined" :aria-label="oSync.text" @click="sStatus === 'error' ? notify(sError) : store.sync()"><AppIcon :name="oSync.icon" :size="20" /><span>{{ oSync.text }}</span></button>
      <span v-else class="sr-only" role="status">{{ oSync.text }}</span>
      <AbroadPanel v-if="bReady" :year="iYear" :today="sToday" @notify="notify" />
      <button type="button" class="top-button top-settings press" aria-label="Ajustes" @click="oSettingsSheet?.open($event.currentTarget as HTMLElement)"><AppIcon name="settings" /></button>
    </header>

    <section v-if="bWelcome" class="welcome">
      <h2 class="print">Para empezar</h2>
      <YearSentence short :year="iYear" />
      <p class="hint">Los festivos se ponen solos. Luego coge un subrayador de abajo y arrastra sobre los días.</p>
      <button type="button" class="button button--main" @click="finishWelcome">Listo</button>
    </section>

    <DayCounter class="count" :balance="aBalances[0]" :more="fMore" :past="iYear < yearOf(sToday)" />
    <SegmentedControl v-model="sView" class="views" :options="aViews" label="Ver" small />

    <main class="main">
      <p v-if="!bReady" class="waiting hint">{{ sStatus === 'error' ? sError : sStatus === 'offline' ? 'Sin conexión, y en este dispositivo aún no hay copia de tus datos.' : 'Abriendo tu calendario…' }}</p>
      <CalendarStage v-else ref="oStage" v-model:month="iMonth" v-model:view="sView" class="stage-place" :book="oBook" :tool="oTool" :bubble="sBubble" :fresh="sFresh" @range="onRange" @stroke="onStroke" @pick="openDay" />
    </main>

    <aside v-if="bReady" class="side">
      <p v-if="bUnpublished" class="hint side-note">Aún no hay lista de festivos de {{ iYear }}. De momento salen los que nunca cambian de fecha.</p>
      <AgendaList :book="oBook" :year="iYear" @go="goTo" />
    </aside>

    <PenTray v-if="bReady" class="tray-place" :balances="aBalances" :tool="oTool" @take="take" />

    <MorphSheet ref="oDaySheet" :title="sDay ? capital(sayLong(sDay)) : ''">
      <DayForm :day="sDay" :book="oBook" @save="saveDay" @event="(oItem, oElement) => openEvent(oItem, sDay, sDay, oElement)" />
    </MorphSheet>
    <MorphSheet ref="oEventSheet" :title="oEvent?.isNew ? 'Nuevo evento' : 'Evento'">
      <EventForm v-if="oEvent" :event="oEvent.event" :is-new="oEvent.isNew" @save="saveEvent" @remove="removeEvent" />
    </MorphSheet>
    <MorphSheet ref="oSettingsSheet" title="Ajustes">
      <SettingsForm :year="iYear" @done="oSettingsSheet?.close()" @notify="notify" />
    </MorphSheet>
  </div>

  <div class="notices" role="status">
    <Transition name="toast">
      <p v-if="oToast" class="toast"><span>{{ oToast.text }}</span><button v-if="oToast.action" type="button" @click="oToast.action.run">{{ oToast.action.label }}</button></p>
      <p v-else-if="bNewVersion" class="toast"><span>Hay una versión nueva</span><button type="button" @click="updateApp()">Actualizar</button></p>
    </Transition>
  </div>
</template>

<style scoped>
.splash { min-height: 100svh; background: var(--ground); }
.app {
  --tray: calc(100px + env(safe-area-inset-bottom));
  display: grid; grid-template: 'top' auto 'welcome' auto 'count' auto 'main' auto 'side' auto / minmax(0, 1fr); gap: 10px;
  max-width: 860px; margin-inline: auto; padding: calc(6px + env(safe-area-inset-top)) 12px calc(var(--tray) + 28px);
}
.top { grid-area: top; display: flex; align-items: center; min-height: 46px; }
.top-button { flex: none; width: 42px; height: 44px; display: grid; place-items: center; border-radius: 14px; }
.top-button:first-child { margin-left: -10px; }
.top h1 { flex: none; min-width: 3.1ch; font-size: clamp(1.25rem, 6.6vw, 1.875rem); line-height: 1; text-align: center; white-space: nowrap; }
.top h1 small { font-size: 0.6em; font-weight: 620; color: var(--ink-soft); }
.top-today { min-height: 34px; margin-left: 4px; padding: 0 12px; border-radius: 11px; font-size: 0.9375rem; font-weight: 640; box-shadow: inset 0 0 0 1.5px var(--box-line); }
.top-space { flex: 1; }
.top-sync { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 6px; font-size: 0.875rem; font-weight: 560; font-stretch: 86%; white-space: nowrap; }
.top-settings { margin-right: -8px; }
.welcome { grid-area: welcome; display: grid; gap: 12px; padding: 20px; border-radius: 20px; background: var(--paper); }
.welcome h2 { font-size: 1.5rem; line-height: 1.1; }
.welcome .button { justify-self: start; }
.count { grid-area: count; align-self: end; min-width: 0; }
.views { grid-area: count; justify-self: end; align-self: start; width: 132px; margin-top: -3px; }
.views :deep(.segments-row > *) { min-height: 38px; }
.main { grid-area: main; min-width: 0; }
.stage-place, .waiting { height: calc(100svh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 240px); min-height: 400px; }
.waiting { display: grid; place-items: center; padding: 24px; border-radius: 20px; background: var(--paper); text-align: center; }
.side { grid-area: side; padding: 26px 6px 0; }
.side-note { margin-bottom: 14px; }
.tray-place { position: fixed; z-index: 5; inset: auto 0 0; background: linear-gradient(transparent, var(--ground) 34px); }
.notices { position: fixed; z-index: 20; inset: auto 12px calc(104px + env(safe-area-inset-bottom)); display: grid; justify-items: center; pointer-events: none; }
.toast { display: flex; align-items: center; gap: 6px; min-height: 48px; padding: 4px 18px; border-radius: 14px; background: var(--ink); color: var(--ground); font-weight: 540; line-height: 1.3; pointer-events: auto; }
.toast button { flex: none; min-height: 40px; padding: 0 0 0 12px; font-weight: 680; color: inherit; text-decoration: underline; text-underline-offset: 4px; }
.toast-enter-active { transition: transform var(--time-snappy) var(--ease-snappy), opacity 160ms; }
.toast-leave-active { transition: transform 180ms ease-in, opacity 180ms; }
.toast-enter-from, .toast-leave-to { transform: translateY(24px); opacity: 0; }
@media (max-width: 480px) { .top-sync span { display: none; } .top-sync { padding-inline: 3px; } .top-button { width: 38px; } }
@media (max-width: 380px) { .top-button { width: 35px; } .top-today { margin-left: 0; padding-inline: 8px; } .top-sync { padding-inline: 2px; } }
@media (min-width: 720px) { .app { padding-inline: 24px; } .top h1 { font-size: 2.25rem; } }
@media (min-width: 1000px) {
  .app {
    grid-template: 'count top' 52px 'count views' 0 'count main' auto 'welcome main' auto 'side main' minmax(0, 1fr) / 330px minmax(0, 1fr);
    gap: 0 40px; max-width: 1560px; height: 100svh; padding: 20px 32px 0; overflow: clip;
  }
  .count { align-self: start; padding: 4px 0 22px; }
  .top { padding-right: 160px; }
  .views { grid-area: top; align-self: center; width: 150px; margin: 0; }
  .top-settings { order: 1; }
  .main { padding-top: 10px; }
  .stage-place, .waiting { height: calc(100svh - 196px); min-height: 460px; }
  .side { overflow-y: auto; margin: 0 -10px 0 0; padding: 0 10px 24px 0; scrollbar-width: thin; scrollbar-color: var(--box-line) transparent; }
  .welcome { margin-bottom: 20px; }
  .tray-place { inset: auto 32px 0 calc(32px + 330px + 40px); background: none; }
  .notices { inset: auto 32px 112px calc(32px + 330px + 40px); }
}
@media (min-width: 1625px) {
  .tray-place, .notices { left: calc((100vw - 1560px) / 2 + 402px); right: calc((100vw - 1560px) / 2 + 32px); }
}
@media (hover: hover) and (pointer: fine) { .top-button:hover, .top-today:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
</style>
