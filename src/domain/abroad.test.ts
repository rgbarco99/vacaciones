import { describe, expect, it } from 'vitest'
import { abroadMarks, aCountryCodes, countryName, groupMarks, holidaysAbroad, readIndia, readWorld, sayCountries, sheetKey } from './abroad'
import { labelsOf, monthIndex, sayDay, slotsOf, type Book } from './book'
import { balanceOf, WorkCalendar } from './count'
import { emptyDoc, parseDoc } from './types'

const aGermany = [
  { date: '2027-01-01', name: "New Year's Day", nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] },
  { date: '2027-01-06', name: 'Epiphany', nationalHoliday: false, subdivisionCodes: ['DE-BW', 'DE-BY', 'DE-ST'], holidayTypes: ['Public'] },
  { date: '2027-05-01', name: 'Labour Day', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] },
  { date: '2027-05-04', name: 'School thing', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['School'] },
  { date: '2027-05-17', name: 'Whit Monday', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] },
]
const aFrance = [
  { date: '2027-05-01', name: 'Labour Day', counties: null, types: ['Public'] },
  { date: '2027-05-17', name: 'Whit Monday', counties: null, types: ['Public'] },
]
const oIndia = {
  country: 'IN', year: 2027,
  data: [
    { name: "New Year's Day", date: '2027-01-01', type: 'restricted_holiday' },
    { name: 'Id-ul-Zuha (Bakrid)', date: '2027-05-17', type: 'gazetted_holiday' },
    { name: 'Independence Day', date: '2027-08-15', type: 'gazetted_holiday' },
    { name: "Milad-un-Nabi or Id-e-Milad (Prophet Mohammad's Birthday)", date: '2027-08-15', type: 'gazetted_holiday' },
  ],
}
const aCountries = ['IN', 'FR', 'DE'].map((sCode) => ({ code: sCode, region: '' }))
const mSheets = { [sheetKey(aCountries[0], 2027)]: readIndia(oIndia, 2027, true), [sheetKey(aCountries[1], 2027)]: readWorld(aFrance, 2027), [sheetKey(aCountries[2], 2027)]: readWorld(aGermany, 2027) }

describe('holidays of other countries', () => {
  it('reads both services in the same words as here', () => {
    expect(readWorld(aGermany, 2027).items.map((oItem) => oItem.name)).toEqual(['Año Nuevo', 'Reyes', 'Día del Trabajo', 'Lunes de Pentecostés'])
    // The ones that each person chooses are not days when the office closes
    expect(readIndia(oIndia, 2027, true).items.map((oItem) => oItem.name)).toEqual(['Id-ul-Zuha', 'Independencia', 'Milad-un-Nabi'])
    expect(() => readWorld({ error: 1 }, 2027)).toThrow()
    expect(() => readIndia(null, 2027, true)).toThrow()
  })
  it('adds the days of a region only when it is chosen', () => {
    const oSheet = readWorld(aGermany, 2027)
    expect(holidaysAbroad(oSheet, { code: 'DE', region: '' })).toHaveLength(3)
    expect(holidaysAbroad(oSheet, { code: 'DE', region: 'BY' }).map((oDay) => oDay.name)).toContain('Reyes')
    expect(holidaysAbroad(oSheet, { code: 'DE', region: 'HH' })).toHaveLength(3)
  })
  it('puts together the ones that celebrate the same, and keeps the place of each country', () => {
    const mMarks = abroadMarks(aCountries, (sCode) => sCode !== 'FR', mSheets, [2026, 2027])
    expect(mMarks.get('2027-05-17')?.map((oMark) => [oMark.code, oMark.slot])).toEqual([['IN', 0], ['DE', 2]])
    const aGroups = groupMarks(abroadMarks(aCountries, () => true, mSheets, [2027]).get('2027-05-17') ?? [])
    expect(aGroups.map((oGroup) => [oGroup.name, sayCountries(oGroup.marks)])).toEqual([['Id-ul-Zuha', 'India'], ['Lunes de Pentecostés', 'Francia y Alemania']])
    expect(mMarks.get('2027-08-15')).toEqual([{ code: 'IN', slot: 0, name: 'Independencia, Milad-un-Nabi' }])
  })
  it('never changes what is spent, and says it all in the month', () => {
    const oDoc = emptyDoc()
    oDoc.days['2027-05-17'] = { date: '2027-05-17', pen: 'vacaciones', half: false, note: '', updatedAt: '2027-01-01T00:00:00.000Z' }
    const oBook: Book = { doc: oDoc, calendar: new WorkCalendar(oDoc), pens: new Map(oDoc.settings.pens.map((oPen) => [oPen.id, oPen])), today: '2027-01-01', abroad: abroadMarks(aCountries, () => true, mSheets, [2027]) }
    expect(balanceOf(oDoc, oBook.calendar, oDoc.settings.pens[0], 2027, '2027-01-01').planned).toBe(1)
    const aSlots = slotsOf(oBook, monthIndex('2027-05-01'), true)
    const aLabels = labelsOf(aSlots, [], 4, 14).filter((oLabel) => oLabel.tone === 'abroad')
    // The first of May is a holiday here too: only their codes
    expect(aLabels.find((oLabel) => oLabel.key.startsWith('abroad-2027-05-01'))).toMatchObject({ text: '', marks: [{ code: 'FR' }, { code: 'DE' }] })
    expect(aLabels.filter((oLabel) => oLabel.key.startsWith('abroad-2027-05-17')).map((oLabel) => oLabel.text)).toEqual(['Id-ul-Zuha', 'Lunes de Pentecostés'])
    expect(sayDay(oBook, aSlots.find((oSlot) => oSlot.day === '2027-05-17')!)).toContain('festivo en Francia y Alemania, Lunes de Pentecostés')
  })
  it('knows its countries in Spanish, and older data get the first three', () => {
    expect(aCountryCodes).toContain('IN')
    expect(aCountryCodes).not.toContain('ES')
    expect(aCountryCodes.every((sCode) => countryName(sCode) !== sCode)).toBe(true)
    const oOld = emptyDoc()
    delete (oOld.settings as Partial<typeof oOld.settings>).countries
    expect(parseDoc(JSON.parse(JSON.stringify(oOld))).settings.countries.map((oCountry) => oCountry.code)).toEqual(['IN', 'FR', 'DE'])
  })
})
