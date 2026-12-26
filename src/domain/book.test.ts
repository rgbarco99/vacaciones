import { describe, expect, it } from 'vitest'
import { costOf, eventRuns, labelsOf, monthIndex, runsOf, slotsOf, type Book } from './book'
import { WorkCalendar } from './count'
import { markerPath, ringPath, underlinePath } from './ink'
import { emptyDoc, type DataDoc } from './types'

const sAt = '2027-01-01T00:00:00.000Z'
const bookOf = (oDoc: DataDoc): Book => ({ doc: oDoc, calendar: new WorkCalendar(oDoc), pens: new Map(oDoc.settings.pens.map((oPen) => [oPen.id, oPen])), today: '2027-03-01', abroad: new Map() })
const marked = (...aDays: string[]): DataDoc => {
  const oDoc = emptyDoc()
  for (const sDay of aDays) oDoc.days[sDay] = { date: sDay, pen: 'vacaciones', half: false, note: '', updatedAt: sAt }
  return oDoc
}

describe('sheet of a month', () => {
  it('fills six weeks from Monday, or only its own days', () => {
    const oBook = bookOf(emptyDoc())
    const aWhole = slotsOf(oBook, monthIndex('2027-08-15'), true)
    expect([aWhole.length, aWhole[0].day, aWhole[41].day]).toEqual([42, '2027-07-26', '2027-09-05'])
    const aOwn = slotsOf(oBook, monthIndex('2027-08-15'), false)
    expect([aOwn.length, aOwn[0].column, aOwn[0].row, aOwn[1].row]).toEqual([31, 6, 0, 1])
  })
  it('cuts the strokes at the end of each week', () => {
    const oBook = bookOf(marked('2027-08-05', '2027-08-06', '2027-08-07', '2027-08-08', '2027-08-09'))
    const aSlots = slotsOf(oBook, monthIndex('2027-08-01'), true)
    expect(runsOf(aSlots, (oSlot) => oSlot.pen ?? null).map(({ row, from, to }) => [row, from, to])).toEqual([[1, 3, 6], [2, 0, 0]])
    // Saturday and Sunday are under the ink but are not spent
    expect(runsOf(aSlots, (oSlot) => (oSlot.cost ? 'spent' : null)).map(({ from, to }) => [from, to])).toEqual([[3, 4], [0, 0]])
  })
  it('gives each word its own line, and the same one to all the days of an event', () => {
    const oDoc = emptyDoc()
    oDoc.events = [
      { id: 'long', kind: 'company', title: 'Entrega', from: '2027-05-10', to: '2027-05-14', updatedAt: sAt },
      { id: 'short', kind: 'personal', title: 'Cena', from: '2027-05-12', to: '2027-05-12', updatedAt: sAt },
    ]
    const aSlots = slotsOf(bookOf(oDoc), monthIndex('2027-05-01'), true)
    const aLabels = labelsOf(aSlots, eventRuns(bookOf(oDoc), aSlots), 3, 10)
    expect(aLabels.find((oLabel) => oLabel.text === 'Entrega')).toMatchObject({ span: 5, line: 0 })
    expect(aLabels.find((oLabel) => oLabel.text === 'Cena')).toMatchObject({ span: 1, line: 1 })
  })
  it('counts only what a stroke adds', () => {
    const oBook = bookOf(marked('2027-08-02', '2027-08-03'))
    expect(costOf(oBook, oBook.doc.settings.pens[0], '2027-08-02', '2027-08-08')).toEqual({ days: 5, more: 3 })
  })
})

describe('ink', () => {
  it('is the same every time and closes its shape', () => {
    expect(markerPath(0, 90, 4, 28, 'a')).toBe(markerPath(0, 90, 4, 28, 'a'))
    expect(markerPath(0, 90, 4, 28, 'a')).toMatch(/^M.+Z$/)
    expect(`${ringPath(20, 20, 40, 30, 'a')}${underlinePath(0, 200, 30, 'a')}${markerPath(3, 9, 1, 14, 'b')}`).not.toMatch(/NaN|undefined/)
  })
})
