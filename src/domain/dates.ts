/* Days are plain text, "2027-08-02", and every sum goes through a day number in UTC, so
   that no time zone and no change of hour can move one. Weeks start on Monday: 0 to 6. */

export type Day = string

const DAY_MS = 86_400_000
export const toNumber = (sDay: Day): number => Date.UTC(Number(sDay.slice(0, 4)), Number(sDay.slice(5, 7)) - 1, Number(sDay.slice(8, 10))) / DAY_MS
export const fromNumber = (iNumber: number): Day => new Date(iNumber * DAY_MS).toISOString().slice(0, 10)
export const addDays = (sDay: Day, iDays: number): Day => fromNumber(toNumber(sDay) + iDays)
export const daysBetween = (sFrom: Day, sTo: Day): number => toNumber(sTo) - toNumber(sFrom)
/** 1 January 1970 was a Thursday. */
export const weekday = (sDay: Day): number => (((toNumber(sDay) + 3) % 7) + 7) % 7
export const yearOf = (sDay: Day): number => Number(sDay.slice(0, 4))
export const monthOf = (sDay: Day): number => Number(sDay.slice(5, 7)) - 1
export const makeDay = (iYear: number, iMonth: number, iDay: number): Day => fromNumber(Date.UTC(iYear, iMonth, iDay) / DAY_MS)
export const monthLength = (iYear: number, iMonth: number): number => new Date(Date.UTC(iYear, iMonth + 1, 0)).getUTCDate()

export function* eachDay(sFrom: Day, sTo: Day): Generator<Day> {
  for (let iNumber = toNumber(sFrom), iLast = toNumber(sTo); iNumber <= iLast; iNumber++) yield fromNumber(iNumber)
}

/** The day it is here, not in Greenwich. */
export const today = (dNow = new Date()): Day => `${dNow.getFullYear()}-${String(dNow.getMonth() + 1).padStart(2, '0')}-${String(dNow.getDate()).padStart(2, '0')}`

/** Meeus. Easter Sunday of the Gregorian calendar. */
export function easter(iYear: number): Day {
  const a = iYear % 19
  const b = Math.floor(iYear / 100)
  const c = iYear % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const iSum = h + l - 7 * m + 114
  return makeDay(iYear, Math.floor(iSum / 31) - 1, (iSum % 31) + 1)
}

/* --- Said in Spanish ----------------------------------------------------------------------- */

export const aMonths = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const aMonthsShort = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const aWeekdays = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const aWeekdayLetters = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
export const capital = (sText: string): string => sText.charAt(0).toUpperCase() + sText.slice(1)

const dayNumber = (sDay: Day): number => Number(sDay.slice(8, 10))
export const sayShort = (sDay: Day): string => `${dayNumber(sDay)} ${aMonthsShort[monthOf(sDay)]}`
/** "viernes 14 de mayo" */
export const sayLong = (sDay: Day): string => `${aWeekdays[weekday(sDay)]} ${dayNumber(sDay)} de ${aMonths[monthOf(sDay)]}`
/** "3 al 14 ago", "30 jul al 3 ago", "15 may" */
export function sayRange(sFrom: Day, sTo: Day): string {
  if (sFrom === sTo) return sayShort(sFrom)
  return sFrom.slice(0, 7) === sTo.slice(0, 7) ? `${dayNumber(sFrom)} al ${sayShort(sTo)}` : `${sayShort(sFrom)} al ${sayShort(sTo)}`
}
/** "hoy", "mañana", "en 12 días" */
export function sayUntil(sDay: Day, sToday: Day): string {
  const iDays = daysBetween(sToday, sDay)
  if (iDays <= 0) return iDays === 0 ? 'hoy' : `hace ${-iDays} ${iDays === -1 ? 'día' : 'días'}`
  return iDays === 1 ? 'mañana' : `en ${iDays} días`
}
/** 14 or 14,5 */
export const sayCount = (fDays: number): string => String(fDays).replace('.', ',')
export const sayDays = (fDays: number): string => `${sayCount(fDays)} ${fDays === 1 ? 'día' : 'días'}`
