/* Asks for the public holidays of other countries. They are the same for everybody, so they
   stay in this device and not with the data; which countries are chosen does travel with
   it. Whether they are in sight is up to each device. Only country, region and year leave it. */

import { computed, ref, shallowRef, watch } from 'vue'
import { MOST_COUNTRIES, readIndia, readWorld, sheetKey, type AbroadSheet, type Country } from '../domain/abroad'
import { idbGet, idbSet } from './idb'
import { store } from './store'

const DAY_MS = 86_400_000
const SHOWN_KEY = 'vacaciones:abroad'
const INDIA_URL = 'https://raw.githubusercontent.com/shrinivas-sn/calendar-api/main/backend/data'

/* --- Which ones, and which of them are in sight ---------------------------------------------- */

const readShown = (): string[] => {
  try {
    const vSaved: unknown = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]')
    return Array.isArray(vSaved) ? vSaved.filter((vCode) => typeof vCode === 'string') : []
  } catch {
    return []
  }
}
const aShown = ref<string[]>(readShown())
watch(aShown, (aNew) => {
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify(aNew))
  } catch {
    /* private window */
  }
})
const aCountries = computed<Country[]>(() => store.oSettings.value.countries)
const isShown = (sCode: string): boolean => aShown.value.includes(sCode)
const show = (sCode: string, bShow: boolean): void => {
  aShown.value = bShow ? [...new Set([...aShown.value, sCode])] : aShown.value.filter((sOther) => sOther !== sCode)
}
const add = async (sCode: string): Promise<void> => {
  const bKnown = aCountries.value.some((oCountry) => oCountry.code === sCode)
  if (!bKnown && aCountries.value.length >= MOST_COUNTRIES) return
  show(sCode, true)
  if (!bKnown) await store.changeSettings((oDraft) => void oDraft.countries.push({ code: sCode, region: '' }))
}
const remove = (sCode: string): Promise<void> => store.changeSettings((oDraft) => (oDraft.countries = oDraft.countries.filter((oCountry) => oCountry.code !== sCode)))
/** Back to the place it had, and with it to its colour. */
const restore = (oCountry: Country, iPlace: number): Promise<void> =>
  store.changeSettings((oDraft) => {
    if (!oDraft.countries.some((oOther) => oOther.code === oCountry.code)) oDraft.countries.splice(iPlace, 0, oCountry)
  })
const setRegion = (sCode: string, sRegion: string): Promise<void> =>
  store.changeSettings((oDraft) => {
    const oCountry = oDraft.countries.find((oItem) => oItem.code === sCode)
    if (oCountry) oCountry.region = sRegion
  })

/* --- The lists -------------------------------------------------------------------------------- */

const mSheets = shallowRef<Record<string, AbroadSheet>>({})
/** What happened with the ones that are not there. */
const mMissing = shallowRef<Record<string, 'unpublished' | 'failed'>>({})
const oBusy = new Set<string>()

const get = async (sUrl: string): Promise<{ status: number; body: unknown }> => {
  const oResponse = await fetch(sUrl, { credentials: 'omit', signal: AbortSignal.timeout(12_000) })
  // 204: a country that the service does not know
  return { status: oResponse.status, body: oResponse.status === 200 ? await oResponse.json() : null }
}

async function askIndia(sRegion: string, iYear: number): Promise<AbroadSheet | 'unpublished' | 'failed'> {
  try {
    if (sRegion) {
      const { body: vState } = await get(`${INDIA_URL}/${iYear}/IN/${sRegion}/holidays.json`)
      if (vState) return readIndia(vState, iYear, true)
    }
    // Until a state publishes its own, the days of the central government
    const { status: iStatus, body: vCentral } = await get(`${INDIA_URL}/${iYear}/IN/central/holidays.json`)
    if (vCentral) return readIndia(vCentral, iYear, !sRegion)
    if (iStatus === 404) return 'unpublished'
  } catch {
    /* the spare one */
  }
  try {
    const { body: vSpare } = await get(`https://klakhotia96.github.io/india-holidays/api/${iYear}.json`)
    if (vSpare) return readIndia(vSpare, iYear, false)
  } catch {
    /* neither of them */
  }
  return 'failed'
}
async function askWorld(sCode: string, iYear: number): Promise<AbroadSheet | 'failed'> {
  for (const sUrl of [`https://nagerholidays.com/api/v4/Holidays/${sCode}/${iYear}`, `https://date.nager.at/api/v3/PublicHolidays/${iYear}/${sCode}`]) {
    try {
      const { body: vBody } = await get(sUrl)
      if (vBody) return readWorld(vBody, iYear)
    } catch {
      /* the next one */
    }
  }
  return 'failed'
}

interface Kept {
  sheet: AbroadSheet
  asked: number
}
async function keep(oCountry: Country, iYear: number): Promise<void> {
  const sKey = sheetKey(oCountry, iYear)
  if (oBusy.has(sKey)) return
  oBusy.add(sKey)
  try {
    const oKept = await idbGet<Kept>(`abroad:${sKey}`).catch(() => undefined)
    if (oKept && !mSheets.value[sKey]) mSheets.value = { ...mSheets.value, [sKey]: oKept.sheet }
    if (oKept && Date.now() - oKept.asked < (oKept.sheet.complete ? 14 : 2) * DAY_MS) return
    const vFound = oCountry.code === 'IN' ? await askIndia(oCountry.region, iYear) : await askWorld(oCountry.code, iYear)
    if (typeof vFound === 'string') {
      mMissing.value = { ...mMissing.value, [sKey]: vFound }
      return
    }
    mSheets.value = { ...mSheets.value, [sKey]: vFound }
    await idbSet(`abroad:${sKey}`, { sheet: vFound, asked: Date.now() } satisfies Kept).catch(() => undefined)
  } finally {
    oBusy.delete(sKey)
  }
}
/** Has at hand the lists of those years, asking only for what is missing or old. */
const load = async (aYears: number[]): Promise<void> => {
  await Promise.all(aYears.flatMap((iYear) => aCountries.value.map((oCountry) => keep(oCountry, iYear))))
}

/* --- Regions ---------------------------------------------------------------------------------- */

const mRegionNames = shallowRef<Record<string, Record<string, string>>>({})
const loadRegions = async (): Promise<void> => {
  if (!Object.keys(mRegionNames.value).length) mRegionNames.value = (await import('../domain/regions.json')).default
}
/** To choose from: the ones that have some day of their own. */
const regionsOf = (sCode: string): { value: string; label: string }[] => {
  const mNames = mRegionNames.value[sCode] ?? {}
  const aOfCountry = Object.entries(mSheets.value).flatMap(([sKey, oSheet]) => (sKey.startsWith(`${sCode}:`) ? oSheet.items.flatMap((oItem) => oItem.regions ?? []) : []))
  const aCodes = sCode === 'IN' ? Object.keys(mNames) : [...new Set(aOfCountry)]
  if (!aCodes.length) return []
  const aOptions = aCodes.map((sRegion) => ({ value: sRegion, label: mNames[sRegion] ?? sRegion })).sort((oLeft, oRight) => oLeft.label.localeCompare(oRight.label, 'es'))
  return [{ value: '', label: 'Todo el país' }, ...aOptions]
}

export const abroad = { aCountries, aShown, mSheets, mMissing, isShown, show, add, remove, restore, setRegion, load, loadRegions, regionsOf }
