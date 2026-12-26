import { describe, expect, it } from 'vitest'
import { agenda, allowanceOf, balanceOf, holidaysIn, placeIn, restAround, stretches, WorkCalendar } from './count'
import { addDays, daysBetween, eachDay, easter, monthLength, sayRange, sayUntil, today, weekday } from './dates'
import { expectedHolidays, readFestivos, readNager, sameHolidays, shortName } from './holidays'
import { applyOps, emptyDoc, MADRID, parseDoc, type DataDoc, type DayMark, type HolidaySheet, type Place } from './types'

const VALENCIA: Place = { ine: '46250', name: 'València', region: 'ES-VC' }
const festivo = (date: string, es: string, level = 'national') => ({ date, name: { es }, level, source: { ref: 'BOE', url: 'https://www.boe.es/x' } })
/** Madrid in 2027, as festivos.io gives it. */
const oMadrid2027 = {
  year: 2027,
  holidays: [
    festivo('2027-01-01', 'Año Nuevo'), festivo('2027-01-06', 'Epifanía del Señor'), festivo('2027-03-19', 'San José'), festivo('2027-03-25', 'Jueves Santo'), festivo('2027-03-26', 'Viernes Santo'),
    festivo('2027-05-01', 'Fiesta del Trabajo'), festivo('2027-05-15', 'San Isidro Labrador', 'local'), festivo('2027-08-16', 'Lunes siguiente a asunción de la Virgen'), festivo('2027-10-12', 'Fiesta Nacional de España'),
    festivo('2027-11-01', 'Todos los Santos'), festivo('2027-11-09', 'Nuestra Señora de la Almudena', 'local'), festivo('2027-12-06', 'Día de la Constitución Española'), festivo('2027-12-08', 'Inmaculada Concepción'), festivo('2027-12-25', 'Natividad del Señor'),
  ],
}
const oSheet = readFestivos(oMadrid2027, 2027, MADRID, '2026-12-26T00:00:00Z')
const mark = (date: string, pen: string | null = 'vacaciones', oMore: Partial<DayMark> = {}): DayMark => ({ date, pen, half: false, note: '', updatedAt: '2026-12-26T10:00:00Z', ...oMore })
const paint = (sFrom: string, sTo: string, pen = 'vacaciones'): DayMark[] => [...eachDay(sFrom, sTo)].map((sDay) => mark(sDay, pen))
const build = (...aDays: DayMark[]): DataDoc => applyOps(emptyDoc(), [{ kind: 'holidays', sheet: oSheet }, { kind: 'days', days: aDays }])
const left = (oDoc: DataDoc, sToday = '2027-01-01'): number | null => balanceOf(oDoc, new WorkCalendar(oDoc), oDoc.settings.pens[0], 2027, sToday).left

describe('dates', () => {
  it('knows its calendar', () => {
    expect(weekday('2027-01-01')).toBe(4) // Friday
    expect(weekday('2026-12-26')).toBe(5)
    expect(monthLength(2028, 1)).toBe(29)
    expect([2024, 2025, 2026, 2027, 2028].map(easter)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16'])
  })
  it('does not lose a day when the clocks change', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29')
    expect(daysBetween('2027-10-30', '2027-11-02')).toBe(3)
    expect(today(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01')
  })
  it('says ranges', () => {
    expect(sayRange('2027-08-02', '2027-08-13')).toBe('2 al 13 ago')
    expect(sayRange('2027-07-30', '2027-08-03')).toBe('30 jul al 3 ago')
    expect(sayUntil('2027-01-01', '2026-12-26')).toBe('en 6 días')
  })
})

describe('holidays', () => {
  it('reads both services', () => {
    expect(oSheet.items).toHaveLength(14)
    expect(oSheet.complete).toBe(true)
    expect(oSheet.items.filter((oItem) => oItem.level === 'local').map((oItem) => oItem.name)).toEqual(['San Isidro', 'La Almudena'])
    expect(shortName('Lunes siguiente a asunción de la Virgen')).toBe('Asunción (traslado)')
    expect(shortName('San Vicente Mártir, patrón de la ciudad de València')).toBe('San Vicente Mártir')
    expect(readFestivos({ ...oMadrid2027, local_status: 'pending' }, 2027, MADRID, '').complete).toBe(false)
    expect(() => readFestivos(oMadrid2027, 2028, MADRID, '')).toThrow()
    const aNager = [...oMadrid2027.holidays.filter((oItem) => oItem.level !== 'local').map((oItem) => ({ date: oItem.date, localName: oItem.name.es, counties: null })), { date: '2027-03-29', localName: 'Lunes de Pascua', counties: ['ES-VC', 'ES-CT'] }]
    expect(readNager(aNager, 2027, MADRID, '').items.some((oItem) => oItem.name === 'Lunes de Pascua')).toBe(false)
    expect(readNager(aNager, 2027, VALENCIA, '').items.find((oItem) => oItem.name === 'Lunes de Pascua')?.level).toBe('regional')
  })
  it('expects the fixed ones of a year that is not published', () => {
    const oExpected = expectedHolidays(2029, MADRID)
    expect(oExpected.items).toHaveLength(10)
    expect(oExpected.items.find((oItem) => oItem.name === 'Viernes Santo')?.date).toBe('2029-03-30')
    expect(oExpected.complete).toBe(false)
    expect(sameHolidays(oSheet, { ...oSheet, updatedAt: 'later' })).toBe(true)
  })
  it('has another place from the year it changes', () => {
    const { settings } = applyOps(emptyDoc(), [{ kind: 'settings', settings: { ...emptyDoc().settings, places: { '2000': MADRID, '2028': VALENCIA }, updatedAt: '2026-12-26T00:00:00Z' } }])
    expect([2027, 2028, 2031].map((iYear) => placeIn(settings, iYear).name)).toEqual(['Madrid', 'València', 'València'])
  })
  it('adds the ones of the company and leaves out the ones that are worked', () => {
    const oDoc = build()
    oDoc.settings = { ...oDoc.settings, own: [{ id: 'a', name: 'Nochebuena', date: '2026-12-24', yearly: true }, { id: 'b', name: 'Mudanza de oficina', date: '2026-06-01', yearly: false }, { id: 'c', name: 'Bisiesto', date: '2024-02-29', yearly: true }], worked: ['2027-03-19'] }
    const mDays = holidaysIn(oDoc, 2027)
    expect(mDays.get('2027-12-24')).toMatchObject({ name: 'Nochebuena', level: 'company' })
    expect(mDays.has('2027-03-19')).toBe(false)
    expect(mDays.size).toBe(14)
  })
})

describe('days left', () => {
  it('spends only the days there is work', () => {
    // Two weeks in August with the 16th, a holiday, inside
    expect(left(build(...paint('2027-08-09', '2027-08-22')))).toBe(22 - 9)
    expect(left(build(mark('2027-08-02', 'vacaciones', { half: true })))).toBe(21.5)
    expect(left(build(mark('2027-08-07')))).toBe(22) // Saturday
  })
  it('spends them all when they are natural days', () => {
    const oDoc = build(...paint('2027-08-01', '2027-08-15'))
    oDoc.settings = { ...oDoc.settings, pens: [{ ...oDoc.settings.pens[0], days: 30, counting: 'natural' }] }
    expect(left(oDoc)).toBe(15)
  })
  it('separates what is gone from what is planned, and one year from another', () => {
    const oDoc = build(...paint('2027-04-05', '2027-04-09'), ...paint('2027-08-02', '2027-08-06'), ...paint('2028-01-03', '2028-01-05'))
    const oBalance = balanceOf(oDoc, new WorkCalendar(oDoc), oDoc.settings.pens[0], 2027, '2027-06-01')
    expect(oBalance).toMatchObject({ total: 22, taken: 5, planned: 5, left: 12 })
  })
  it('gives each year its own amount', () => {
    const oSettings = { ...emptyDoc().settings, allowance: { '2027': 23, '2030': 25 }, extra: { '2028': 2 } }
    expect([2026, 2027, 2028, 2029, 2030].map((iYear) => allowanceOf(oSettings, oSettings.pens[0], iYear))).toEqual([22, 23, 25, 23, 25])
    expect(allowanceOf(oSettings, oSettings.pens[1], 2027)).toBeNull()
  })
})

describe('what comes next', () => {
  it('joins the days that only a weekend or a holiday separates', () => {
    const oDoc = build(...paint('2027-08-09', '2027-08-13'), ...paint('2027-08-17', '2027-08-20'), mark('2027-09-01'))
    const oCalendar = new WorkCalendar(oDoc)
    const aFound = stretches(oDoc, oCalendar, '2027-01-01', '2027-12-31')
    expect(aFound.map((oItem) => [oItem.from, oItem.to, oItem.days, oItem.rest])).toEqual([['2027-08-09', '2027-08-20', 9, 16], ['2027-09-01', '2027-09-01', 1, 1]])
    expect(restAround(oCalendar, '2027-12-07', '2027-12-07')).toBe(5) // from Saturday 4 to Wednesday 8
  })
  it('puts everything in order', () => {
    const oDoc = applyOps(build(mark('2027-05-14', 'vacaciones', { note: 'Avisar a Ana' })), [{ kind: 'event', event: { id: 'e', kind: 'company', title: 'Auditoría', from: '2027-05-10', to: '2027-05-12', updatedAt: '2026-12-26' } }])
    expect(agenda(oDoc, new WorkCalendar(oDoc), '2027-05-11', '2027-05-31').map((oItem) => oItem.kind)).toEqual(['event', 'off', 'note', 'holiday'])
  })
})

describe('changes from two devices', () => {
  const sLater = '2026-12-27T10:00:00Z'
  it('keeps the last one, also when it erases', () => {
    const oDoc = applyOps(build(mark('2027-08-02')), [{ kind: 'days', days: [mark('2027-08-02', null, { updatedAt: sLater })] }, { kind: 'days', days: [mark('2027-08-02')] }])
    expect(oDoc.days['2027-08-02'].pen).toBeNull()
  })
  it('does not bring back an event that was deleted', () => {
    const oEvent = { id: 'e', kind: 'personal' as const, title: 'Boda', from: '2027-06-05', to: '2027-06-05', updatedAt: '2026-12-26' }
    const oDoc = applyOps(emptyDoc(), [{ kind: 'event', event: oEvent }, { kind: 'forget', id: 'e', at: sLater }, { kind: 'event', event: oEvent }])
    expect(oDoc.events).toEqual([])
  })
  it('reads what it writes, and survives a file that is not right', () => {
    const oDoc = build(...paint('2027-08-02', '2027-08-06'))
    expect(parseDoc(JSON.parse(JSON.stringify(oDoc)), new Date('2026-12-26T12:00:00Z'))).toEqual(oDoc)
    const oStrange = parseDoc({ days: { x: { date: 'nope' } }, events: [{ id: 'e', from: '2027-02-02', to: '2027-01-01' }], settings: { pens: [] } } as unknown as Partial<DataDoc>)
    expect(oStrange.days).toEqual({})
    expect(oStrange.events).toEqual([])
    expect(oStrange.settings.pens[0].id).toBe('vacaciones')
    expect((oStrange.holidays as Record<string, HolidaySheet>)[2027]).toBeUndefined()
  })
})
