<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import SegmentedControl from './SegmentedControl.vue'
import WordSelect from './WordSelect.vue'
import YearSentence from './YearSentence.vue'
import { DATA_REPO, GITHUB_OWNER, MIN_PASSWORD_LENGTH } from '../config'
import { sheetIn, placeIn } from '../domain/count'
import { aWeekdayLetters, aWeekdays, sayCount, sayShort, today, weekday } from '../domain/dates'
import { aInks, HOLIDAYS_PEN, type HolidayLevel, type Pen } from '../domain/types'
import { aAsking, refreshHolidays } from '../lib/holidays'
import { applyTheme, sTheme, type Theme } from '../lib/theme'
import { session } from '../lib/session'
import { store } from '../lib/store'

const oProps = defineProps<{ year: number }>()
const oEmit = defineEmits<{ done: []; notify: [sText: string, oAction?: { label: string; run: () => void }] }>()
const bDemo = session.sState.value === 'demo'
const { oSettings } = store

/* --- The year ------------------------------------------------------------------------------- */

const iYear = ref(oProps.year)
const oSheet = computed(() => sheetIn(store.oDoc.value, iYear.value))
const oPlace = computed(() => placeIn(oSettings.value, iYear.value))
const bAsking = computed(() => aAsking.value.includes(iYear.value))
const sHolidays = computed(() => {
  const iCount = oSheet.value.items.length
  if (bAsking.value) return `Buscando los festivos de ${oPlace.value.name}…`
  if (!oSheet.value.updatedAt) return `Los festivos de ${iYear.value} aún no se han publicado. De momento salen los ${iCount} que nunca cambian.`
  const iLocal = oSheet.value.items.filter((oItem) => oItem.level === 'local').length
  return iLocal ? `${iCount} festivos, ${iLocal} de ellos locales.` : `${iCount} festivos. Faltan los locales, que se añadirán solos cuando se publiquen.`
})
const mLevels: Record<HolidayLevel, string> = { national: 'nacional', regional: 'de la comunidad', local: 'local', company: 'de la empresa' }
watch([iYear, () => oPlace.value.ine], () => void refreshHolidays(iYear.value))
const askAgain = async (): Promise<void> => {
  const sOutcome = await refreshHolidays(iYear.value, true)
  oEmit('notify', { new: `Festivos de ${iYear.value} actualizados`, same: 'No ha cambiado nada', unpublished: `Los de ${iYear.value} aún no están publicados`, failed: 'No se han podido descargar. Prueba más tarde.' }[sOutcome])
}

/* --- Days that the company gives --------------------------------------------------------------- */

const oOwn = reactive({ open: false, name: '', date: '', yearly: true })
const addOwn = (): void => {
  if (!oOwn.name.trim() || !oOwn.date) return
  const oNew = { id: crypto.randomUUID().slice(0, 8), name: oOwn.name.trim(), date: oOwn.date, yearly: oOwn.yearly }
  void store.changeSettings((oDraft) => void oDraft.own.push(oNew))
  Object.assign(oOwn, { name: '', date: '', open: false })
}
const removeOwn = (sId: string): void => void store.changeSettings((oDraft) => (oDraft.own = oDraft.own.filter((oItem) => oItem.id !== sId)))

/* --- Highlighters ------------------------------------------------------------------------------ */

const aCounting = [{ value: 'work', label: 'laborables' }, { value: 'natural', label: 'naturales' }] as { value: Pen['counting']; label: string }[]
const mInkNames = { yellow: 'amarillo', pink: 'rosa', green: 'verde', orange: 'naranja', blue: 'azul', violet: 'violeta' }
const changePen = (sId: string, oChange: Partial<Pen>): void => void store.changeSettings((oDraft) => Object.assign(oDraft.pens.find((oPen) => oPen.id === sId) ?? {}, oChange))
const nextInk = (oPen: Pen): void => changePen(oPen.id, { ink: aInks[(aInks.indexOf(oPen.ink) + 1) % aInks.length] })
const rename = (oPen: Pen, oEvent: Event): void => {
  const oInput = oEvent.target as HTMLInputElement
  if (oInput.value.trim()) changePen(oPen.id, { name: oInput.value.trim() })
  else oInput.value = oPen.name
}
const limit = (oPen: Pen, oEvent: Event): void => {
  const oInput = oEvent.target as HTMLInputElement
  const fDays = Number(oInput.value.trim().replace(',', '.'))
  if (oInput.value.trim() && !(fDays >= 0 && fDays <= 366)) oInput.value = oPen.days === null ? '' : sayCount(oPen.days)
  else changePen(oPen.id, { days: oInput.value.trim() ? fDays : null })
}
const addPen = (): void => {
  const aUsed = oSettings.value.pens.map((oPen) => oPen.ink)
  void store.changeSettings((oDraft) => void oDraft.pens.push({ id: crypto.randomUUID().slice(0, 8), name: 'Asuntos propios', ink: aInks.find((sInk) => !aUsed.includes(sInk)) ?? 'green', days: null, counting: 'work' }))
}
const removePen = (oPen: Pen): void => {
  const iPlace = oSettings.value.pens.findIndex((oItem) => oItem.id === oPen.id)
  void store.changeSettings((oDraft) => void oDraft.pens.splice(iPlace, 1))
  oEmit('notify', `Quitado ${oPen.name}`, { label: 'Deshacer', run: () => void store.changeSettings((oDraft) => void oDraft.pens.splice(iPlace, 0, { ...oPen })) })
}
const toggleWorkday = (iDay: number): void => void store.changeSettings((oDraft) => {
  oDraft.workdays = oDraft.workdays.includes(iDay) ? oDraft.workdays.filter((iOther) => iOther !== iDay) : [...oDraft.workdays, iDay].sort()
})

/* --- Look and copies --------------------------------------------------------------------------- */

const aThemes: { value: Theme; label: string }[] = [{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]
const sModelTheme = computed({ get: () => sTheme.value, set: (sValue: Theme) => applyTheme(sValue) })

const oFile = ref<HTMLInputElement>()
const sError = ref('')
const exportJson = (): void => {
  const sUrl = URL.createObjectURL(new Blob([JSON.stringify({ app: 'vacaciones', ...store.oDoc.value }, null, 2)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: sUrl, download: `vacaciones-${today()}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(sUrl), 2000)
}
const importFile = async (oEvent: Event): Promise<void> => {
  const oInput = oEvent.target as HTMLInputElement
  const oChosen = oInput.files?.[0]
  oInput.value = ''
  if (!oChosen) return
  sError.value = ''
  try {
    const iCount = await store.importDoc(JSON.parse(await oChosen.text()))
    oEmit('notify', `Copia recuperada: ${iCount} días y eventos`)
    oEmit('done')
  } catch {
    sError.value = 'Ese fichero no es una copia de Vacaciones.'
  }
}

/* --- Access ------------------------------------------------------------------------------------ */

const oAccess = reactive({ current: '', next: '', token: '', expires: '' })
const sOpen = ref<'' | 'password' | 'token' | 'code'>('')
const sCode = ref('')
const sAccessError = ref('')
const bBusy = ref(false)
const show = (sWhich: 'password' | 'token' | 'code'): void => {
  sOpen.value = sOpen.value === sWhich ? '' : sWhich
  sCode.value = sAccessError.value = ''
}
const attempt = async (fnTask: () => Promise<string>): Promise<void> => {
  sAccessError.value = ''
  bBusy.value = true
  try {
    const sDone = await fnTask()
    Object.assign(oAccess, { current: '', next: '', token: '', expires: '' })
    if (sOpen.value !== 'code') sOpen.value = ''
    oEmit('notify', sDone)
  } catch (oError) {
    sAccessError.value = oError instanceof TypeError ? 'Sin conexión con GitHub.' : oError instanceof Error ? oError.message : String(oError)
  } finally {
    bBusy.value = false
  }
}
const savePassword = () =>
  attempt(async () => {
    if (oAccess.next.length < MIN_PASSWORD_LENGTH) throw new Error(`La contraseña nueva necesita ${MIN_PASSWORD_LENGTH} caracteres o más.`)
    if (!(await session.changePassword({ password: oAccess.current }, oAccess.next))) throw new Error('La contraseña actual no es correcta.')
    return 'Contraseña cambiada'
  })
const saveToken = () =>
  attempt(async () => {
    await session.replaceToken(oAccess.token.trim(), oAccess.expires || null)
    void store.sync()
    return 'Token cambiado'
  })
const renewCode = () =>
  attempt(async () => {
    const sNew = await session.newCode(oAccess.current)
    if (!sNew) throw new Error('La contraseña no es correcta.')
    sCode.value = sNew
    return 'Código nuevo. El anterior ya no sirve'
  })
const leave = async (): Promise<void> => {
  oEmit('done')
  if (bDemo) session.leaveDemo()
  else await session.logout()
}
</script>

<template>
  <div class="settings">
    <div class="block">
      <YearSentence v-model:year="iYear" />
      <div class="holidays">
        <p role="status">{{ sHolidays }}</p>
        <button type="button" class="link" :disabled="bAsking" @click="askAgain">Volver a buscarlos</button>
        <details>
          <summary>Ver la lista</summary>
          <ul class="rows">
            <li v-for="oItem in oSheet.items" :key="oItem.date"><b class="is-holiday">{{ sayShort(oItem.date) }}</b><span>{{ oItem.name }}<small>{{ aWeekdays[weekday(oItem.date)] }}, {{ mLevels[oItem.level] }}</small></span></li>
          </ul>
          <p class="hint">De <a href="https://festivos.io" target="_blank" rel="noopener">festivos.io</a> (CC BY 4.0), que los toma de los boletines oficiales. Si no responde, de Nager.Date.</p>
        </details>
      </div>
    </div>

    <div class="block">
      <h3>Subrayadores</h3>
      <ul class="pens">
        <li v-for="oPen in oSettings.pens" :key="oPen.id">
          <button type="button" class="swatch" :style="{ background: `var(--ink-${oPen.ink})` }" :aria-label="`Color ${mInkNames[oPen.ink]}, cambiar`" @click="nextInk(oPen)"></button>
          <input class="input" :value="oPen.name" maxlength="24" aria-label="Nombre" @change="rename(oPen, $event)" />
          <input v-if="oPen.id !== HOLIDAYS_PEN" class="input pens-days" :value="oPen.days === null ? '' : sayCount(oPen.days)" inputmode="decimal" placeholder="Sin límite" :aria-label="`Días al año de ${oPen.name}`" @change="limit(oPen, $event)" />
          <button v-if="oPen.id !== HOLIDAYS_PEN" type="button" class="icon" :aria-label="`Quitar ${oPen.name}`" @click="removePen(oPen)"><AppIcon name="trash" :size="21" /></button>
          <p class="hint">Cuenta días <WordSelect :model-value="oPen.counting" :options="aCounting" :label="`Días de ${oPen.name}`" @update:model-value="changePen(oPen.id, { counting: $event })" /></p>
        </li>
      </ul>
      <button type="button" class="button button--line" @click="addPen"><AppIcon name="plus" :size="20" />Añadir otro tipo de día</button>
    </div>

    <div class="block">
      <h3>Fiestas de la empresa</h3>
      <p class="hint">Días que no se trabajan y que no salen en el calendario oficial, como el 24 y el 31 de diciembre.</p>
      <ul v-if="oSettings.own.length" class="rows">
        <li v-for="oItem in oSettings.own" :key="oItem.id"><b class="is-holiday">{{ sayShort(oItem.date) }}</b><span>{{ oItem.name }}<small>{{ oItem.yearly ? 'cada año' : `solo en ${oItem.date.slice(0, 4)}` }}</small></span><button type="button" class="icon" :aria-label="`Quitar ${oItem.name}`" @click="removeOwn(oItem.id)"><AppIcon name="trash" :size="21" /></button></li>
      </ul>
      <form v-if="oOwn.open" @submit.prevent="addOwn">
        <div class="pair">
          <label class="field"><span>Nombre</span><input v-model="oOwn.name" class="input" maxlength="40" placeholder="Nochebuena" /></label>
          <label class="field"><span>Día</span><input v-model="oOwn.date" class="input" type="date" /></label>
        </div>
        <label class="check"><input v-model="oOwn.yearly" type="checkbox" /><span>Se repite cada año</span></label>
        <button type="submit" class="button button--main" :disabled="!oOwn.name.trim() || !oOwn.date">Añadir fiesta</button>
      </form>
      <button v-else type="button" class="button button--line" @click="oOwn.open = true"><AppIcon name="plus" :size="20" />Añadir fiesta</button>
    </div>

    <fieldset class="chips">
      <legend class="title">Días que trabajo</legend>
      <label v-for="(sLetter, iDay) in aWeekdayLetters" :key="iDay" class="chip"><input type="checkbox" :checked="oSettings.workdays.includes(iDay)" :aria-label="aWeekdays[iDay]" @change="toggleWorkday(iDay)" /><span aria-hidden="true">{{ sLetter }}</span></label>
    </fieldset>

    <div class="block">
      <h3>Aspecto</h3>
      <SegmentedControl v-model="sModelTheme" :options="aThemes" label="Aspecto" small />
    </div>

    <div class="block">
      <h3>Copia de tus datos</h3>
      <div class="row">
        <button type="button" class="button button--line" @click="exportJson"><AppIcon name="download" :size="20" />Descargar copia</button>
        <button type="button" class="button button--line" @click="oFile?.click()"><AppIcon name="upload" :size="20" />Recuperar copia</button>
      </div>
      <p class="hint">El fichero descargado no va cifrado.</p>
      <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
      <input ref="oFile" type="file" accept="application/json,.json" hidden @change="importFile" />
    </div>

    <div v-if="!bDemo" class="block">
      <h3>Acceso</h3>
      <p class="hint">
        Los datos están en <a :href="`https://github.com/${GITHUB_OWNER}/${DATA_REPO}`" target="_blank" rel="noopener">{{ DATA_REPO }}</a>, cifrados con AES-256.
        <template v-if="session.iTokenDaysLeft.value !== null">El token caduca en {{ session.iTokenDaysLeft.value }} días.</template>
      </p>
      <div class="row">
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'password'" @click="show('password')">Contraseña</button>
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'token'" @click="show('token')">Token</button>
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'code'" @click="show('code')">Código de recuperación</button>
      </div>
      <form v-if="sOpen === 'password'" @submit.prevent="savePassword">
        <label class="field"><span>Contraseña actual</span><input v-model="oAccess.current" class="input" type="password" autocomplete="current-password" /></label>
        <label class="field"><span>Contraseña nueva</span><input v-model="oAccess.next" class="input" type="password" autocomplete="new-password" /></label>
        <button type="submit" class="button button--main" :disabled="bBusy">Cambiar contraseña</button>
      </form>
      <form v-else-if="sOpen === 'token'" @submit.prevent="saveToken">
        <label class="field"><span>Token nuevo</span><input v-model="oAccess.token" class="input" type="password" autocomplete="off" placeholder="github_pat_…" /></label>
        <label class="field"><span>Caduca el (opcional)</span><input v-model="oAccess.expires" class="input" type="date" /></label>
        <button type="submit" class="button button--main" :disabled="bBusy || !oAccess.token">Cambiar token</button>
      </form>
      <template v-else-if="sOpen === 'code'">
        <p v-if="sCode" class="code" translate="no">{{ sCode }}</p>
        <form v-else @submit.prevent="renewCode">
          <p class="hint">Crea un código nuevo. El que guardaste dejará de servir.</p>
          <label class="field"><span>Contraseña</span><input v-model="oAccess.current" class="input" type="password" autocomplete="current-password" /></label>
          <button type="submit" class="button button--main" :disabled="bBusy">Crear código nuevo</button>
        </form>
      </template>
      <p v-if="sAccessError" class="form-error" role="alert">{{ sAccessError }}</p>
    </div>

    <button type="button" class="button button--plain leave" @click="leave">{{ bDemo ? 'Salir del ejemplo' : 'Cerrar sesión en este dispositivo' }}</button>
  </div>
</template>

<style scoped>
.settings, form, .block { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.settings { gap: 32px; }
.block > .button, form .button { justify-self: start; }
h3, .title { font-size: 1.125rem; font-weight: 720; font-stretch: 88%; }
.holidays { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; justify-items: start; }
.link { min-height: 40px; font-weight: 600; color: var(--focus); }
summary { min-height: 40px; display: list-item; align-content: center; font-weight: 600; color: var(--focus); cursor: pointer; }
.holidays details { width: 100%; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: grid; grid-template-columns: 4.2rem minmax(0, 1fr) auto; align-items: center; gap: 0 10px; min-height: 46px; padding: 6px 0; border-top: 1px solid var(--line); }
.rows b { font-stretch: 78%; font-weight: 740; }
.rows small { display: block; font-size: 0.875rem; color: var(--ink-soft); }
.is-holiday { color: var(--holiday); }
details .hint { padding-top: 10px; border-top: 1px solid var(--line); }
.pens { display: grid; gap: 14px; list-style: none; margin: 0; padding: 0; }
.pens li { display: grid; grid-template-columns: 44px minmax(0, 1fr) 6.6rem 40px; align-items: center; gap: 4px 10px; }
.pens li:first-child .input { grid-column: 2 / -1; }
.pens .hint { grid-column: 2 / -1; font-size: 0.9375rem; }
.swatch { width: 44px; height: 44px; border-radius: 12px; transition: background-color 200ms; }
.icon { width: 40px; height: 44px; display: grid; place-items: center; color: var(--ink-soft); }
.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.row { display: flex; flex-wrap: wrap; gap: 8px; }
.row .button { padding: 0 16px; }
.button[aria-expanded='true'] { background: var(--hover); }
.code { font-weight: 640; font-size: 1.125rem; padding: 14px 16px; border-radius: 14px; background: var(--field); color: var(--field-ink); overflow-wrap: anywhere; user-select: all; }
.leave { justify-self: start; margin-left: -10px; }
</style>
