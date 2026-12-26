/* Public holidays as each service gives them. */

import { addDays, easter, type Day } from './dates'
import type { Holiday, HolidayLevel, HolidaySheet, Place } from './types'

/** Shorter than the official wording: they have to fit in the box of a day. */
const mShort: Record<string, string> = {
  'Epifanía del Señor': 'Reyes',
  'Fiesta del Trabajo': 'Día del Trabajo',
  'Asunción de la Virgen': 'Asunción',
  'Fiesta Nacional de España': 'Fiesta Nacional',
  'Día de la Constitución Española': 'Constitución',
  'Inmaculada Concepción': 'Inmaculada',
  'Natividad del Señor': 'Navidad',
  'San Isidro Labrador': 'San Isidro',
  'Nuestra Señora de la Almudena': 'La Almudena',
}
export function shortName(sName: string): string {
  const sClean = sName.split(',')[0].trim()
  const oMoved = sClean.match(/^Lunes siguiente a (.+)$/i)
  const sWhole = oMoved ? oMoved[1].charAt(0).toUpperCase() + oMoved[1].slice(1) : sClean
  const sBase = sWhole.replace(/^(Fiesta|Día) de la (?=Comunidad|Comunitat|Región)/, '')
  const sShort = mShort[sBase] ?? sBase
  return oMoved ? `${sShort} (traslado)` : sShort
}

const isDay = (vValue: unknown): vValue is Day => typeof vValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(vValue)
const byDate = (oLeft: Holiday, oRight: Holiday): number => oLeft.date.localeCompare(oRight.date)
const levelOf = (vLevel: unknown): HolidayLevel => (vLevel === 'local' ? 'local' : vLevel === 'regional' ? 'regional' : 'national')

/** festivos.io: one file per municipality and year, with the official document of each one. */
export function readFestivos(oRaw: unknown, iYear: number, oPlace: Place, sNow: string): HolidaySheet {
  const oFile = oRaw as { year?: number; local_status?: string; holidays?: { date?: string; name?: { es?: string } | string; level?: string; source?: { url?: string } }[] }
  if (oFile?.year !== iYear || !Array.isArray(oFile.holidays)) throw new Error('Not a holiday file')
  const aItems = oFile.holidays.flatMap((oItem): Holiday[] => {
    const sName = typeof oItem.name === 'string' ? oItem.name : oItem.name?.es
    if (!isDay(oItem.date) || !sName) return []
    const sUrl = oItem.source?.url
    return [{ date: oItem.date, name: shortName(sName), level: levelOf(oItem.level), ...(sUrl?.startsWith('https://') ? { url: sUrl } : {}) }]
  })
  if (aItems.length < 6) throw new Error('Too few holidays')
  return { year: iYear, ine: oPlace.ine, items: aItems.sort(byDate), complete: oFile.local_status !== 'pending', updatedAt: sNow }
}

/** Nager.Date: the spare one. Whole country and regions, never the two local days. */
export function readNager(oRaw: unknown, iYear: number, oPlace: Place, sNow: string): HolidaySheet {
  if (!Array.isArray(oRaw)) throw new Error('Not a holiday list')
  const aItems = (oRaw as { date?: string; localName?: string; counties?: string[] | null }[]).flatMap((oItem): Holiday[] => {
    if (!isDay(oItem.date) || !oItem.localName || (oItem.counties && !oItem.counties.includes(oPlace.region))) return []
    return [{ date: oItem.date, name: shortName(oItem.localName), level: oItem.counties ? 'regional' : 'national' }]
  })
  if (aItems.length < 6) throw new Error('Too few holidays')
  return { year: iYear, ine: oPlace.ine, items: aItems.sort(byDate), complete: false, updatedAt: sNow }
}

/** The ones that never move from their date, for years that are not published yet. */
export function expectedHolidays(iYear: number, oPlace: Place): HolidaySheet {
  const aItems: Holiday[] = [
    ['01-01', 'Año Nuevo'], ['01-06', 'Reyes'], ['05-01', 'Día del Trabajo'], ['08-15', 'Asunción'], ['10-12', 'Fiesta Nacional'],
    ['11-01', 'Todos los Santos'], ['12-06', 'Constitución'], ['12-08', 'Inmaculada'], ['12-25', 'Navidad'],
  ].map(([sDate, sName]) => ({ date: `${iYear}-${sDate}`, name: sName, level: 'national' }))
  aItems.push({ date: addDays(easter(iYear), -2), name: 'Viernes Santo', level: 'national' })
  return { year: iYear, ine: oPlace.ine, items: aItems.sort(byDate), complete: false, updatedAt: '' }
}

export const sameHolidays = (oLeft: HolidaySheet | undefined, oRight: HolidaySheet): boolean =>
  !!oLeft && oLeft.ine === oRight.ine && oLeft.complete === oRight.complete && JSON.stringify(oLeft.items) === JSON.stringify(oRight.items)
