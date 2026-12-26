/* What a sheet of the calendar needs to be printed: its days, the strokes over them and the
   words written inside. */

import { addDays, aWeekdays, eachDay, makeDay, monthLength, monthOf, sayLong, toNumber, weekday, yearOf, type Day } from './dates'
import { groupMarks, sayCountries, type AbroadMark } from './abroad'
import type { WorkCalendar } from './count'
import type { CalendarEvent, DataDoc, DayMark, EventKind, Holiday, Pen } from './types'

/** Everything that is written, ready to be looked up. */
export interface Book {
  doc: DataDoc
  calendar: WorkCalendar
  pens: Map<string, Pen>
  today: Day
  abroad: Map<Day, AbroadMark[]> // only the countries in sight
}

/** Months are counted one after another, so that January follows December. */
export const monthIndex = (sDay: Day): number => yearOf(sDay) * 12 + monthOf(sDay)
export const yearOfMonth = (iMonth: number): number => Math.floor(iMonth / 12)
export const firstDay = (iMonth: number): Day => makeDay(yearOfMonth(iMonth), iMonth % 12, 1)

export interface Slot {
  day: Day
  number: number
  column: number
  row: number
  outside: boolean // of the month before or after
  off: boolean // nobody works
  holiday?: Holiday
  mark?: DayMark
  pen?: Pen
  cost: number
  abroad?: AbroadMark[]
}

/** The days of a month in six weeks. bWhole: also the days around it that fill the first and last weeks. */
export function slotsOf(oBook: Book, iMonth: number, bWhole: boolean): Slot[] {
  const sFirst = firstDay(iMonth)
  const iBefore = weekday(sFirst)
  const sFrom = bWhole ? addDays(sFirst, -iBefore) : sFirst
  const iCount = bWhole ? 42 : monthLength(yearOfMonth(iMonth), iMonth % 12)
  const iShift = bWhole ? 0 : iBefore
  return [...eachDay(sFrom, addDays(sFrom, iCount - 1))].map((sDay, i) => {
    const oMark = oBook.doc.days[sDay]
    const oPen = oMark?.pen ? oBook.pens.get(oMark.pen) : undefined
    return {
      day: sDay, number: Number(sDay.slice(8)), column: (i + iShift) % 7, row: Math.floor((i + iShift) / 7), outside: monthIndex(sDay) !== iMonth,
      off: !oBook.calendar.isWork(sDay), holiday: oBook.calendar.holiday(sDay), mark: oMark, pen: oPen, cost: oPen ? oBook.calendar.cost(sDay, oPen, oMark.half) : 0,
      abroad: oBook.abroad.get(sDay),
    }
  })
}

export interface Run<T> {
  row: number
  from: number // columns, both included
  to: number
  first: Day
  value: T
}
/** Days in a row, in the same week, for which the answer is the same. */
export function runsOf<T>(aSlots: Slot[], fnValue: (oSlot: Slot) => T | null): Run<T>[] {
  const aRuns: Run<T>[] = []
  let oOpen: Run<T> | null = null
  for (const oSlot of aSlots) {
    const vValue = fnValue(oSlot)
    if (oOpen && vValue === oOpen.value && oSlot.row === oOpen.row && oSlot.column === oOpen.to + 1) oOpen.to = oSlot.column
    else if (vValue === null) oOpen = null
    else aRuns.push((oOpen = { row: oSlot.row, from: oSlot.column, to: oSlot.column, first: oSlot.day, value: vValue }))
  }
  return aRuns
}

export interface EventRun extends Run<CalendarEvent> {
  single: boolean
  starts: boolean
}
export function eventRuns(oBook: Book, aSlots: Slot[]): EventRun[] {
  const sFirst = aSlots[0].day
  const sLast = aSlots[aSlots.length - 1].day
  return oBook.doc.events
    .filter((oEvent) => oEvent.to >= sFirst && oEvent.from <= sLast)
    .flatMap((oEvent) => runsOf(aSlots, (oSlot) => (oSlot.day >= oEvent.from && oSlot.day <= oEvent.to ? oEvent : null)).map((oRun) => ({ ...oRun, single: oEvent.from === oEvent.to, starts: oRun.first === oEvent.from })))
}

export interface Label {
  key: string
  row: number
  column: number
  span: number
  line: number
  lines: number
  text: string
  tone: 'holiday' | EventKind | 'note' | 'abroad'
  marks?: AbroadMark[]
}
/** Words under the numbers. Each one takes the first free line of its days; the ones with no room are left out. */
export function labelsOf(aSlots: Slot[], aEvents: EventRun[], iLines: number, fLettersPerDay: number): Label[] {
  const mTaken = new Map<number, Set<number>>()
  const aLabels: Label[] = []
  const put = (oLabel: Omit<Label, 'line' | 'lines'>): void => {
    const iWanted = oLabel.span === 1 ? Math.min(3, iLines, Math.ceil((oLabel.text.length + (oLabel.marks?.length ?? 0) * 3) / fLettersPerDay)) : 1
    const aCells = Array.from({ length: oLabel.span }, (_, i) => oLabel.row * 7 + oLabel.column + i)
    const isFree = (iLine: number): boolean => aCells.every((iCell) => !mTaken.get(iCell)?.has(iLine))
    for (let iLine = 0; iLine < iLines; iLine++) {
      if (!isFree(iLine)) continue
      let iTall = 1
      while (iTall < iWanted && iLine + iTall < iLines && isFree(iLine + iTall)) iTall++
      for (const iCell of aCells) for (let i = 0; i < iTall; i++) mTaken.set(iCell, (mTaken.get(iCell) ?? new Set()).add(iLine + i))
      aLabels.push({ ...oLabel, line: iLine, lines: iTall })
      return
    }
  }
  // The long ones first: they need the same line on all their days
  for (const oRun of [...aEvents].sort((oLeft, oRight) => oRight.to - oRight.from - (oLeft.to - oLeft.from))) {
    put({ key: `${oRun.value.id}-${oRun.row}`, row: oRun.row, column: oRun.from, span: oRun.to - oRun.from + 1, text: oRun.value.title, tone: oRun.value.kind })
  }
  for (const oSlot of aSlots) if (oSlot.holiday) put({ key: `holiday-${oSlot.day}`, row: oSlot.row, column: oSlot.column, span: 1, text: oSlot.holiday.name, tone: 'holiday' })
  for (const oSlot of aSlots) if (oSlot.mark?.note) put({ key: `note-${oSlot.day}`, row: oSlot.row, column: oSlot.column, span: 1, text: oSlot.mark.note, tone: 'note' })
  // Other countries take what is left. If it is the same holiday as here, their code says it all
  for (const oSlot of aSlots) {
    groupMarks(oSlot.abroad ?? []).forEach((oGroup, i) => {
      put({ key: `abroad-${oSlot.day}-${i}`, row: oSlot.row, column: oSlot.column, span: 1, text: oGroup.name === oSlot.holiday?.name ? '' : oGroup.name, tone: 'abroad', marks: oGroup.marks })
    })
  }
  return aLabels
}

/** Everything about a day in one sentence, for whoever does not see the drawing. */
export function sayDay(oBook: Book, oSlot: Slot): string {
  const aParts = [`${sayLong(oSlot.day)} de ${yearOf(oSlot.day)}`]
  if (oSlot.day === oBook.today) aParts.push('hoy')
  if (oSlot.holiday) aParts.push(`festivo, ${oSlot.holiday.name}`)
  if (oSlot.pen) aParts.push(oSlot.mark?.half ? `${oSlot.pen.name}, medio día` : oSlot.pen.name)
  for (const oEvent of oBook.doc.events) if (oSlot.day >= oEvent.from && oSlot.day <= oEvent.to) aParts.push(oEvent.title)
  if (oSlot.mark?.note) aParts.push(`nota: ${oSlot.mark.note}`)
  for (const oGroup of groupMarks(oSlot.abroad ?? [])) aParts.push(`festivo en ${sayCountries(oGroup.marks)}, ${oGroup.name}`)
  return aParts.join('. ')
}

/** What a stroke between two days would spend: only what those days do not spend yet. */
export function costOf(oBook: Book, oPen: Pen, sFrom: Day, sTo: Day): { days: number; more: number } {
  let fDays = 0
  let fMore = 0
  for (const sDay of eachDay(sFrom, sTo)) {
    const oMark = oBook.doc.days[sDay]
    const fCost = oBook.calendar.cost(sDay, oPen)
    fDays += fCost
    fMore += fCost - (oMark?.pen === oPen.id ? oBook.calendar.cost(sDay, oPen, oMark.half) : 0)
  }
  return { days: fDays, more: fMore }
}

export const firstNumber = (aSlots: Slot[]): number => toNumber(aSlots[0].day) - (aSlots[0].row * 7 + aSlots[0].column)
export const sayWeekdays = (aDays: number[]): string => aDays.map((iDay) => aWeekdays[iDay]).join(', ')
