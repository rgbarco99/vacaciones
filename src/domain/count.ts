/* What counts as a day off, how many are left, and what comes next. */

import { addDays, daysBetween, eachDay, makeDay, weekday, yearOf, type Day } from './dates'
import { expectedHolidays } from './holidays'
import { HOLIDAYS_PEN, type CalendarEvent, type DataDoc, type Holiday, type HolidaySheet, type Pen, type Place, type Settings } from './types'

/** Value for a year: the one of that year or the last one before it. */
function inForce<T>(mByYear: Record<string, T>, iYear: number): T | undefined {
  const aYears = Object.keys(mByYear).map(Number).sort((iLeft, iRight) => iLeft - iRight)
  const iFound = aYears.filter((iFrom) => iFrom <= iYear).at(-1) ?? aYears[0]
  return iFound === undefined ? undefined : mByYear[iFound]
}
export const placeIn = (oSettings: Settings, iYear: number): Place => inForce(oSettings.places, iYear) as Place

/** Days a year with one pen. The holidays may change from one year to the next, and bring some from the year before. */
export function allowanceOf(oSettings: Settings, oPen: Pen, iYear: number): number | null {
  if (oPen.id !== HOLIDAYS_PEN) return oPen.days
  const aFrom = Object.keys(oSettings.allowance).map(Number).filter((iFrom) => iFrom <= iYear)
  const fBase = aFrom.length ? oSettings.allowance[Math.max(...aFrom)] : (oPen.days ?? 0)
  return fBase + (oSettings.extra[iYear] ?? 0)
}

/** The published ones, if they are of the place of that year. Until they arrive, the ones that never change. */
export function sheetIn(oDoc: DataDoc, iYear: number): HolidaySheet {
  const oPlace = placeIn(oDoc.settings, iYear)
  const oSheet = oDoc.holidays[iYear]
  return oSheet?.ine === oPlace.ine ? oSheet : expectedHolidays(iYear, oPlace)
}

/** Every day without work of a year, apart from weekends: the public ones and the ones of the company. */
export function holidaysIn(oDoc: DataDoc, iYear: number): Map<Day, Holiday> {
  const mResult = new Map<Day, Holiday>()
  const { own: aOwn, worked: aWorked } = oDoc.settings
  for (const oItem of sheetIn(oDoc, iYear).items) mResult.set(oItem.date, oItem)
  for (const oItem of aOwn) {
    if (!oItem.yearly && yearOf(oItem.date) !== iYear) continue
    const sDate = oItem.yearly ? `${iYear}${oItem.date.slice(4)}` : oItem.date
    // 29 February only exists some years
    if (oItem.yearly && makeDay(iYear, Number(oItem.date.slice(5, 7)) - 1, Number(oItem.date.slice(8))) !== sDate) continue
    if (!mResult.has(sDate)) mResult.set(sDate, { date: sDate, name: oItem.name, level: 'company' })
  }
  for (const sDay of aWorked) mResult.delete(sDay)
  return mResult
}

/** Says of any day whether there is work. Keeps the years it has already looked at. */
export class WorkCalendar {
  private oDoc: DataDoc
  private mYears = new Map<number, Map<Day, Holiday>>()
  constructor(oDoc: DataDoc) {
    this.oDoc = oDoc
  }
  holiday(sDay: Day): Holiday | undefined {
    const iYear = yearOf(sDay)
    let mYear = this.mYears.get(iYear)
    if (!mYear) this.mYears.set(iYear, (mYear = holidaysIn(this.oDoc, iYear)))
    return mYear.get(sDay)
  }
  isWork(sDay: Day): boolean {
    return this.oDoc.settings.workdays.includes(weekday(sDay)) && !this.holiday(sDay)
  }
  /** What one marked day spends. */
  cost(sDay: Day, oPen: Pen, bHalf = false): number {
    if (oPen.counting === 'work' && !this.isWork(sDay)) return 0
    return bHalf ? 0.5 : 1
  }
}

export interface Balance {
  pen: Pen
  total: number | null
  taken: number // before today
  planned: number // from today on
  left: number | null
}
export function balanceOf(oDoc: DataDoc, oCalendar: WorkCalendar, oPen: Pen, iYear: number, sToday: Day): Balance {
  let fTaken = 0
  let fPlanned = 0
  for (const oMark of Object.values(oDoc.days)) {
    if (oMark.pen !== oPen.id || yearOf(oMark.date) !== iYear) continue
    const fCost = oCalendar.cost(oMark.date, oPen, oMark.half)
    if (oMark.date < sToday) fTaken += fCost
    else fPlanned += fCost
  }
  const fTotal = allowanceOf(oDoc.settings, oPen, iYear)
  return { pen: oPen, total: fTotal, taken: fTaken, planned: fPlanned, left: fTotal === null ? null : fTotal - fTaken - fPlanned }
}

/* --- What comes next --------------------------------------------------------------------------- */

export type AgendaItem =
  | { kind: 'off'; from: Day; to: Day; pen: Pen; days: number; rest: number }
  | { kind: 'event'; from: Day; to: Day; event: CalendarEvent }
  | { kind: 'holiday'; from: Day; to: Day; holiday: Holiday }
  | { kind: 'note'; from: Day; to: Day; note: string }

/** Days in a row with the same pen, also when only free days separate them. */
export function stretches(oDoc: DataDoc, oCalendar: WorkCalendar, sFrom: Day, sTo: Day): Extract<AgendaItem, { kind: 'off' }>[] {
  const mPens = new Map(oDoc.settings.pens.map((oPen) => [oPen.id, oPen]))
  const aMarks = Object.values(oDoc.days).filter((oMark) => oMark.pen && mPens.has(oMark.pen) && oMark.date >= sFrom && oMark.date <= sTo).sort((oLeft, oRight) => oLeft.date.localeCompare(oRight.date))
  const aResult: Extract<AgendaItem, { kind: 'off' }>[] = []
  for (const oMark of aMarks) {
    const oPen = mPens.get(oMark.pen as string) as Pen
    const oLast = aResult.at(-1)
    const fCost = oCalendar.cost(oMark.date, oPen, oMark.half)
    let bJoins = !!oLast && oLast.pen.id === oPen.id
    if (bJoins) for (const sBetween of eachDay(addDays(oLast!.to, 1), addDays(oMark.date, -1))) if (oCalendar.isWork(sBetween)) bJoins = false
    if (bJoins) Object.assign(oLast!, { to: oMark.date, days: oLast!.days + fCost })
    else aResult.push({ kind: 'off', from: oMark.date, to: oMark.date, pen: oPen, days: fCost, rest: 0 })
  }
  for (const oItem of aResult) oItem.rest = restAround(oCalendar, oItem.from, oItem.to)
  return aResult.filter((oItem) => oItem.days > 0)
}

/** Days in a row without work, with the weekends and holidays that touch both ends. */
export function restAround(oCalendar: WorkCalendar, sFrom: Day, sTo: Day): number {
  let sStart = sFrom
  let sEnd = sTo
  while (daysBetween(sStart, sTo) < 60 && !oCalendar.isWork(addDays(sStart, -1))) sStart = addDays(sStart, -1)
  while (daysBetween(sFrom, sEnd) < 90 && !oCalendar.isWork(addDays(sEnd, 1))) sEnd = addDays(sEnd, 1)
  return daysBetween(sStart, sEnd) + 1
}

/** Everything written between two days, in order. */
export function agenda(oDoc: DataDoc, oCalendar: WorkCalendar, sFrom: Day, sTo: Day): AgendaItem[] {
  const aItems: AgendaItem[] = [...stretches(oDoc, oCalendar, sFrom, sTo)]
  for (const oEvent of oDoc.events) if (oEvent.to >= sFrom && oEvent.from <= sTo) aItems.push({ kind: 'event', from: oEvent.from, to: oEvent.to, event: oEvent })
  for (let iYear = yearOf(sFrom); iYear <= yearOf(sTo); iYear++) {
    for (const oHoliday of holidaysIn(oDoc, iYear).values()) if (oHoliday.date >= sFrom && oHoliday.date <= sTo) aItems.push({ kind: 'holiday', from: oHoliday.date, to: oHoliday.date, holiday: oHoliday })
  }
  for (const oMark of Object.values(oDoc.days)) if (oMark.note && oMark.date >= sFrom && oMark.date <= sTo) aItems.push({ kind: 'note', from: oMark.date, to: oMark.date, note: oMark.note })
  const aOrder = ['holiday', 'off', 'event', 'note']
  return aItems.sort((oLeft, oRight) => oLeft.from.localeCompare(oRight.from) || aOrder.indexOf(oLeft.kind) - aOrder.indexOf(oRight.kind))
}
