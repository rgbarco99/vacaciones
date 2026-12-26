/* A made-up year to look around without an account. */

import { addDays, eachDay, today, weekday, yearOf, type Day } from '../domain/dates'
import { emptyDoc, type CalendarEvent, type DataDoc, type DayMark } from '../domain/types'

export function demoDoc(): DataDoc {
  const oDoc = emptyDoc()
  const sToday = today()
  // In December one is already looking at the next year
  const iYear = yearOf(addDays(sToday, 45))
  const sAt = new Date().toISOString()
  const monday = (sDay: Day): Day => addDays(sDay, -weekday(sDay))
  const mark = (sFrom: Day, sTo: Day, sPen: string, oMore: Partial<DayMark> = {}): void => {
    for (const sDay of eachDay(sFrom, sTo)) oDoc.days[sDay] = { date: sDay, pen: sPen, half: false, note: '', updatedAt: sAt, ...oMore }
  }
  const sSummer = monday(`${iYear}-08-04`)
  mark(sSummer, addDays(sSummer, 11), 'vacaciones')
  mark(addDays(monday(`${iYear}-05-05`), 4), addDays(monday(`${iYear}-05-05`), 4), 'vacaciones', { note: 'Vuelo a las 9:40' })
  mark(`${iYear}-12-27`, `${iYear}-12-30`, 'vacaciones')
  mark(addDays(monday(`${iYear}-02-10`), 2), addDays(monday(`${iYear}-02-10`), 2), 'permiso', { note: 'Médico por la mañana', half: true })
  const event = (sKind: CalendarEvent['kind'], sTitle: string, sFrom: Day, iDays = 0): CalendarEvent => ({ id: sTitle, kind: sKind, title: sTitle, from: sFrom, to: addDays(sFrom, iDays), updatedAt: sAt })
  oDoc.events = [
    event('company', 'Arranque del proyecto', addDays(monday(`${iYear}-01-20`), 1)),
    event('company', 'Congelación de versiones', monday(`${iYear}-04-14`), 4),
    event('personal', 'Boda de Laura', addDays(monday(`${iYear}-06-10`), 5)),
    event('company', 'Cena de verano', addDays(monday(`${iYear}-07-08`), 3)),
    event('personal', 'Mudanza', addDays(monday(`${iYear}-10-20`), 4), 1),
  ].sort((oLeft, oRight) => oLeft.from.localeCompare(oRight.from))
  oDoc.settings = { ...oDoc.settings, allowance: { [iYear]: 23 }, own: [{ id: 'nochebuena', name: 'Nochebuena', date: `${iYear}-12-24`, yearly: true }, { id: 'nochevieja', name: 'Nochevieja', date: `${iYear}-12-31`, yearly: true }], updatedAt: sAt }
  return oDoc
}
