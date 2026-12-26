/* Asks for the public holidays on its own: the year on screen, the current one and, from
   September, the next. They are kept with the rest of the data, so they are asked for once
   and are there without network. Only the municipality and the year leave the device. */

import { ref } from 'vue'
import { placeIn } from '../domain/count'
import { readFestivos, readNager, sameHolidays } from '../domain/holidays'
import type { HolidaySheet, Place } from '../domain/types'
import { idbGet, idbSet } from './idb'
import { store } from './store'

const DAY_MS = 86_400_000
const TOWNS_URL = 'https://festivos.io/v1/ref/municipios.json'

export type Outcome = 'new' | 'same' | 'unpublished' | 'failed'
export const aAsking = ref<number[]>([])

const get = async (sUrl: string): Promise<{ status: number; body: unknown }> => {
  const oResponse = await fetch(sUrl, { credentials: 'omit', signal: AbortSignal.timeout(12_000) })
  return { status: oResponse.status, body: oResponse.ok ? await oResponse.json() : null }
}

async function ask(iYear: number, oPlace: Place): Promise<HolidaySheet | 'unpublished' | null> {
  let bUnpublished = false
  try {
    const { status: iStatus, body: vBody } = await get(`https://festivos.io/v1/${iYear}/municipio/${oPlace.ine}.json`)
    if (vBody) return readFestivos(vBody, iYear, oPlace, '')
    bUnpublished = iStatus === 404
  } catch {
    /* no network, or something that is not the file: the spare one */
  }
  if (bUnpublished) return 'unpublished'
  try {
    const { body: vBody } = await get(`https://date.nager.at/api/v3/PublicHolidays/${iYear}/ES`)
    if (vBody) return readNager(vBody, iYear, oPlace, '')
  } catch {
    /* neither of them */
  }
  return null
}

/** Unfinished lists are asked for every day; finished ones, twice a month in case they are corrected. */
export async function refreshHolidays(iYear: number, bForce = false): Promise<Outcome> {
  if (aAsking.value.includes(iYear)) return 'same'
  const oPlace = placeIn(store.oSettings.value, iYear)
  const oKnown = store.oDoc.value.holidays[iYear]
  const bMine = oKnown?.ine === oPlace.ine
  // Without a list at hand there is only one reason to wait: that they were not published a while ago
  const sKey = `${bMine ? 'asked' : 'unpublished'}:${iYear}:${oPlace.ine}`
  const iWait = bMine && oKnown.complete ? 14 * DAY_MS : bMine ? DAY_MS : 6 * 3_600_000
  const iAsked = (await idbGet<number>(sKey).catch(() => 0)) ?? 0
  if (!bForce && Date.now() - iAsked < iWait) return 'same'
  aAsking.value = [...aAsking.value, iYear]
  try {
    const vFound = await ask(iYear, oPlace)
    if (!vFound) return 'failed'
    await idbSet(`${vFound === 'unpublished' ? vFound : 'asked'}:${iYear}:${oPlace.ine}`, Date.now()).catch(() => undefined)
    if (vFound === 'unpublished') return 'unpublished'
    // The place may have changed while it was on its way, and a poorer list never replaces a better one
    if (placeIn(store.oSettings.value, iYear).ine !== vFound.ine || (bMine && oKnown.complete && !vFound.complete) || sameHolidays(oKnown, vFound)) return 'same'
    await store.saveHolidays(vFound)
    return 'new'
  } finally {
    aAsking.value = aAsking.value.filter((iOther) => iOther !== iYear)
  }
}

/* --- Municipalities ------------------------------------------------------------------------ */

export interface Town extends Place {
  province: string
}
export const aTowns = ref<Town[]>([])
export const sTownsState = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')

export async function loadTowns(): Promise<void> {
  if (sTownsState.value === 'loading' || sTownsState.value === 'ready') return
  sTownsState.value = 'loading'
  try {
    const { body: vBody } = await get(TOWNS_URL)
    const aRaw = (vBody as { municipalities?: { ine: string; name: string; province_name: string; ccaa_iso: string }[] } | null)?.municipalities
    if (!aRaw?.length) throw new Error('No list')
    aTowns.value = aRaw.map((oItem) => ({ ine: oItem.ine, name: oItem.name, province: oItem.province_name, region: oItem.ccaa_iso }))
    sTownsState.value = 'ready'
  } catch {
    sTownsState.value = 'failed'
  }
}

const plain = (sText: string): string => sText.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** Capitals have low numbers in the INE only by chance: they are listed so that they come first. */
const oCapitals = new Set('28079 08019 46250 41091 50297 29067 30030 07040 35016 48020 03014 14021 47186 36057 33044 38038 15030 01059 18087 31201 39075 20069 09059 37274 02003 26089 06015 10037 45168 13034 19130 16078 40194 05019 42173 44216 22125 25120 43148 17079 12040 04013 11012 21041 23050 24089 34120 49275 27028 32054 36038 15078 51001 52001'.split(' '))
export function searchTowns(sQuery: string, iLimit = 30): Town[] {
  const sWanted = plain(sQuery)
  if (!sWanted) return aTowns.value.filter((oTown) => oCapitals.has(oTown.ine)).sort((oLeft, oRight) => oLeft.name.localeCompare(oRight.name, 'es'))
  const aWords = sWanted.split(' ')
  const rank = (oTown: Town): number => (plain(oTown.name) === sWanted ? 0 : oCapitals.has(oTown.ine) ? 1 : plain(oTown.name).startsWith(sWanted) ? 2 : 3)
  return aTowns.value
    .filter((oTown) => aWords.every((sWord) => ` ${plain(`${oTown.name} ${oTown.province}`)}`.includes(` ${sWord}`)))
    .map((oTown) => ({ oTown, iRank: rank(oTown) }))
    .sort((oLeft, oRight) => oLeft.iRank - oRight.iRank || oLeft.oTown.name.localeCompare(oRight.oTown.name, 'es'))
    .slice(0, iLimit)
    .map(({ oTown }) => oTown)
}
