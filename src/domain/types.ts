import type { Country } from './abroad'
import type { Day } from './dates'

export type Ink = 'yellow' | 'pink' | 'green' | 'orange' | 'blue' | 'violet'
export const aInks: Ink[] = ['yellow', 'pink', 'green', 'orange', 'blue', 'violet']

/** A highlighter: a kind of day off. The first one is always the holidays. */
export interface Pen {
  id: string
  name: string
  ink: Ink
  days: number | null // how many a year, null when there is no limit
  counting: 'work' | 'natural' // natural: weekends and public holidays are spent too
}
export const HOLIDAYS_PEN = 'vacaciones'

export interface Place {
  ine: string // number of the municipality in the INE
  name: string
  region: string // ISO code of the region, "ES-MD"
}

/** What is written on one day. */
export interface DayMark {
  date: Day
  pen: string | null
  half: boolean
  note: string
  updatedAt: string
}

export type EventKind = 'company' | 'personal'
export interface CalendarEvent {
  id: string
  kind: EventKind
  title: string
  from: Day
  to: Day
  updatedAt: string
}

export type HolidayLevel = 'national' | 'regional' | 'local' | 'company'
export interface Holiday {
  date: Day
  name: string
  level: HolidayLevel
  url?: string // the official document
}
/** Public holidays of one year in one place, as they were published. */
export interface HolidaySheet {
  year: number
  ine: string
  items: Holiday[]
  complete: boolean // false: the local ones or the whole year are not published yet
  updatedAt: string
}

/** A day off that the company gives, or a public holiday the list does not have. */
export interface OwnHoliday {
  id: string
  name: string
  date: Day
  yearly: boolean
}

export interface Settings {
  pens: Pen[]
  /** Both by the first year they apply to: they stay until another year says otherwise. */
  places: Record<string, Place>
  allowance: Record<string, number>
  extra: Record<string, number> // days carried over from the year before
  workdays: number[]
  own: OwnHoliday[]
  worked: Day[] // public holidays on which there is work all the same
  countries: Country[] // the ones whose holidays are looked at, in the order of their colours
  updatedAt: string
}

/** Everything the app stores. It is encrypted as a whole before leaving the device. */
export interface DataDoc {
  v: 1
  days: Record<Day, DayMark>
  events: CalendarEvent[]
  deleted: Record<string, string> // id -> when, so an old copy on another device never brings it back
  holidays: Record<string, HolidaySheet>
  settings: Settings
}

export type Op =
  | { kind: 'days'; days: DayMark[] }
  | { kind: 'event'; event: CalendarEvent }
  | { kind: 'forget'; id: string; at: string }
  | { kind: 'holidays'; sheet: HolidaySheet }
  | { kind: 'settings'; settings: Settings }

export const EPOCH = '1970-01-01T00:00:00.000Z'
export const MADRID: Place = { ine: '28079', name: 'Madrid', region: 'ES-MD' }

export const emptyDoc = (): DataDoc => ({
  v: 1,
  days: {},
  events: [],
  deleted: {},
  holidays: {},
  settings: {
    pens: [
      { id: HOLIDAYS_PEN, name: 'Vacaciones', ink: 'yellow', days: 22, counting: 'work' },
      { id: 'permiso', name: 'Permiso', ink: 'pink', days: null, counting: 'work' },
    ],
    places: { '2000': MADRID },
    allowance: {},
    extra: {},
    workdays: [0, 1, 2, 3, 4],
    own: [],
    worked: [],
    countries: ['IN', 'FR', 'DE'].map((sCode) => ({ code: sCode, region: '' })),
    updatedAt: EPOCH,
  },
})

export const isBlank = (oMark: DayMark): boolean => !oMark.pen && !oMark.note

/** Applies one change; an operation older than what is already there changes nothing. */
export function applyOp(oDoc: DataDoc, oOp: Op): DataDoc {
  switch (oOp.kind) {
    case 'days': {
      const mDays = { ...oDoc.days }
      // A blank day stays as a mark that it was erased: an older copy must not bring it back
      for (const oMark of oOp.days) if (!mDays[oMark.date] || mDays[oMark.date].updatedAt <= oMark.updatedAt) mDays[oMark.date] = oMark
      return { ...oDoc, days: mDays }
    }
    case 'event': {
      const oNew = oOp.event
      if ((oDoc.deleted[oNew.id] ?? '') >= oNew.updatedAt) return oDoc
      const oCurrent = oDoc.events.find((oEvent) => oEvent.id === oNew.id)
      if (oCurrent && oCurrent.updatedAt > oNew.updatedAt) return oDoc
      const mDeleted = { ...oDoc.deleted }
      delete mDeleted[oNew.id]
      const aEvents = [...oDoc.events.filter((oEvent) => oEvent.id !== oNew.id), oNew]
      return { ...oDoc, deleted: mDeleted, events: aEvents.sort((oLeft, oRight) => oLeft.from.localeCompare(oRight.from) || oLeft.title.localeCompare(oRight.title)) }
    }
    case 'forget': {
      const oCurrent = oDoc.events.find((oEvent) => oEvent.id === oOp.id)
      if (oCurrent && oCurrent.updatedAt > oOp.at) return oDoc
      return { ...oDoc, events: oDoc.events.filter((oEvent) => oEvent.id !== oOp.id), deleted: { ...oDoc.deleted, [oOp.id]: oOp.at } }
    }
    case 'holidays': {
      const oCurrent = oDoc.holidays[oOp.sheet.year]
      return oCurrent && oCurrent.updatedAt > oOp.sheet.updatedAt ? oDoc : { ...oDoc, holidays: { ...oDoc.holidays, [oOp.sheet.year]: oOp.sheet } }
    }
    case 'settings':
      return oOp.settings.updatedAt >= oDoc.settings.updatedAt ? { ...oDoc, settings: oOp.settings } : oDoc
  }
}
export const applyOps = (oDoc: DataDoc, aOps: Op[]): DataDoc => aOps.reduce(applyOp, oDoc)

/* --- Reading a file or an older version ------------------------------------------------------ */

const isDay = (vValue: unknown): vValue is Day => typeof vValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(vValue)
const text = (vValue: unknown): string => (typeof vValue === 'string' ? vValue : '')
const ERASED_FOR_DAYS = 90

export function parseDoc(oRaw: Partial<DataDoc>, dNow = new Date()): DataDoc {
  const oEmpty = emptyDoc()
  const sNow = dNow.toISOString()
  const sOldErased = new Date(dNow.getTime() - ERASED_FOR_DAYS * 86_400_000).toISOString()
  const mDays: DataDoc['days'] = {}
  for (const oItem of Object.values(oRaw.days ?? {})) {
    if (!isDay(oItem?.date)) continue
    const oMark: DayMark = { date: oItem.date, pen: text(oItem.pen) || null, half: oItem.half === true, note: text(oItem.note), updatedAt: text(oItem.updatedAt) || sNow }
    if (!isBlank(oMark) || oMark.updatedAt > sOldErased) mDays[oMark.date] = oMark
  }
  const oSettings = { ...oEmpty.settings, ...oRaw.settings }
  if (!Array.isArray(oSettings.pens) || oSettings.pens[0]?.id !== HOLIDAYS_PEN) oSettings.pens = oEmpty.settings.pens
  if (!Object.keys(oSettings.places ?? {}).length) oSettings.places = oEmpty.settings.places
  if (!Array.isArray(oSettings.countries)) oSettings.countries = oEmpty.settings.countries
  return {
    v: 1,
    days: mDays,
    events: (oRaw.events ?? []).filter((oEvent) => isDay(oEvent?.from) && isDay(oEvent?.to) && !!oEvent.id && oEvent.from <= oEvent.to),
    deleted: oRaw.deleted ?? {},
    holidays: oRaw.holidays ?? {},
    settings: oSettings,
  }
}
