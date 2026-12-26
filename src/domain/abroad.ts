/* Public holidays of other countries, those of the people one works with. They are only
   looked at: they never count as days off nor change how many are left. */

import { yearOf, type Day } from './dates'

/** A country to look at. region: ISO code without the country, or '' for the whole of it. */
export interface Country {
  code: string
  region: string
}
/** Each country has its own colour and its own place under the number: there is room for five. */
export const MOST_COUNTRIES = 5

export interface AbroadDay {
  date: Day
  name: string
  regions: string[] | null // null: in the whole country
}
export interface AbroadSheet {
  year: number
  items: AbroadDay[]
  complete: boolean // false: the ones of that region are not published yet
}
export interface AbroadMark {
  code: string
  slot: number
  name: string
}

/** India keeps one list per state; everywhere else one list says in which regions each day applies. */
export const sheetKey = (oCountry: Country, iYear: number): string => `${oCountry.code}:${oCountry.code === 'IN' ? oCountry.region : ''}:${iYear}`

/** Everything Nager.Date has, and India. Spain is the calendar itself. */
export const aCountryCodes =
  'AD AG AI AL AM AO AR AT AU AW AX BA BB BD BE BF BG BH BI BJ BL BM BO BQ BR BS BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ET FI FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IM IN IQ IS IT JE JM JP KE KH KI KM KN KR KY KZ LC LI LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MN MP MQ MR MS MT MW MX MZ NA NC NE NF NG NI NL NO NR NU NZ PA PE PF PG PH PL PM PN PR PT PW PY RO RS RU RW SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TK TN TO TR TT TV TZ UA UG US UY VA VC VE VG VI VN VU WF WS YE ZA ZM ZW'.split(' ')
const oNames = new Intl.DisplayNames('es', { type: 'region' })
export const countryName = (sCode: string): string => oNames.of(sCode) ?? sCode

/** In the same words as the ones of here, so that the same day is recognised as the same. */
const mSpanish: Record<string, string> = {
  "New Year's Day": 'Año Nuevo',
  Epiphany: 'Reyes',
  'Maundy Thursday': 'Jueves Santo',
  'Good Friday': 'Viernes Santo',
  'Holy Saturday': 'Sábado Santo',
  'Easter Sunday': 'Domingo de Pascua',
  'Easter Monday': 'Lunes de Pascua',
  'Labour Day': 'Día del Trabajo',
  'Labor Day': 'Día del Trabajo',
  'May Day': 'Día del Trabajo',
  'Ascension Day': 'Ascensión',
  Pentecost: 'Pentecostés',
  'Whit Monday': 'Lunes de Pentecostés',
  'Assumption Day': 'Asunción',
  'Assumption of the Virgin Mary': 'Asunción',
  "All Saints' Day": 'Todos los Santos',
  "All Souls' Day": 'Difuntos',
  'Immaculate Conception': 'Inmaculada',
  'Christmas Eve': 'Nochebuena',
  'Christmas Day': 'Navidad',
  Christmas: 'Navidad',
  "St. Stephen's Day": 'San Esteban',
  'Boxing Day': 'San Esteban',
  "New Year's Eve": 'Nochevieja',
  'Independence Day': 'Independencia',
  'Republic Day': 'Día de la República',
  'Constitution Day': 'Constitución',
  'National Day': 'Fiesta Nacional',
  "International Women's Day": 'Día de la Mujer',
  "World Children's Day": 'Día del Niño',
  'Reformation Day': 'Día de la Reforma',
  'Repentance and Prayer Day': 'Penitencia y Oración',
  'German Unity Day': 'Unidad Alemana',
  'Victory in Europe Day': 'Victoria de 1945',
  'Bastille Day': 'Fiesta Nacional',
  'Armistice Day': 'Armisticio',
  "Saint Joseph's Day": 'San José',
  'Thanksgiving Day': 'Acción de Gracias',
  "Mahatma Gandhi's Birthday": 'Gandhi Jayanti',
  "Guru Nanak's Birthday": 'Guru Nanak Jayanti',
  'Budha Purnima': 'Buddha Purnima',
}
export function abroadName(sName: string): string {
  const sClean = sName.replace(/\s*\([^)]*\)/g, '').split(/ or | \/ /)[0].trim()
  return mSpanish[sClean] ?? sClean
}

const isDay = (vValue: unknown): vValue is Day => typeof vValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(vValue)
const isText = (vValue: unknown): vValue is string => typeof vValue === 'string' && vValue !== ''
const sheetOf = (aItems: AbroadDay[], iYear: number, bComplete: boolean): AbroadSheet => {
  const aOfYear = aItems.filter((oItem) => yearOf(oItem.date) === iYear)
  if (!aOfYear.length) throw new Error('No holidays')
  return { year: iYear, items: aOfYear.sort((oLeft, oRight) => oLeft.date.localeCompare(oRight.date)), complete: bComplete }
}

/** Nager.Date, in its fourth version and in the third, which only change some names. */
export function readWorld(oRaw: unknown, iYear: number): AbroadSheet {
  if (!Array.isArray(oRaw)) throw new Error('Not a holiday list')
  const aItems = (oRaw as { date?: string; name?: string; subdivisionCodes?: string[] | null; counties?: string[] | null; holidayTypes?: string[]; types?: string[] }[]).flatMap((oItem): AbroadDay[] => {
    if (!isDay(oItem.date) || !isText(oItem.name) || !(oItem.holidayTypes ?? oItem.types ?? ['Public']).includes('Public')) return []
    const aRegions = oItem.subdivisionCodes ?? oItem.counties
    return [{ date: oItem.date, name: abroadName(oItem.name), regions: aRegions?.length ? aRegions.map((sCode) => sCode.replace(/^[A-Z]{2}-/, '')) : null }]
  })
  return sheetOf(aItems, iYear, true)
}

/** India: only the days when offices close. The "restricted" ones are chosen by each person. */
export function readIndia(oRaw: unknown, iYear: number, bComplete: boolean): AbroadSheet {
  const oFile = oRaw as { data?: unknown; holidays?: unknown } | null
  const aList = oFile?.data ?? oFile?.holidays
  if (!Array.isArray(aList)) throw new Error('Not a holiday list')
  const aItems = (aList as { date?: string; name?: string; type?: string }[]).flatMap((oItem): AbroadDay[] =>
    isDay(oItem.date) && isText(oItem.name) && !oItem.type?.startsWith('restricted') ? [{ date: oItem.date, name: abroadName(oItem.name), regions: null }] : [],
  )
  return sheetOf(aItems, iYear, bComplete)
}

/** The ones that apply in the region chosen; without one, only those of the whole country. */
export const holidaysAbroad = (oSheet: AbroadSheet, oCountry: Country): AbroadDay[] =>
  oSheet.items.filter((oItem) => !oItem.regions || (!!oCountry.region && oItem.regions.includes(oCountry.region)))

/** Who does not work each day, from the lists that are at hand. */
export function abroadMarks(aCountries: Country[], isWanted: (sCode: string) => boolean, mSheets: Record<string, AbroadSheet>, aYears: number[]): Map<Day, AbroadMark[]> {
  const mResult = new Map<Day, AbroadMark[]>()
  aCountries.forEach((oCountry, iSlot) => {
    if (!isWanted(oCountry.code)) return
    for (const iYear of aYears) {
      const oSheet = mSheets[sheetKey(oCountry, iYear)]
      if (!oSheet) continue
      for (const oItem of holidaysAbroad(oSheet, oCountry)) {
        const aDay = mResult.get(oItem.date) ?? []
        const oSame = aDay.find((oMark) => oMark.code === oCountry.code)
        // Two on the same day in the same country: one mark with both names
        if (oSame) oSame.name = `${oSame.name}, ${oItem.name}`
        else aDay.push({ code: oCountry.code, slot: iSlot, name: oItem.name })
        mResult.set(oItem.date, aDay)
      }
    }
  })
  return mResult
}

/** The countries that celebrate the same, together. */
export function groupMarks(aMarks: AbroadMark[]): { name: string; marks: AbroadMark[] }[] {
  const aGroups: { name: string; marks: AbroadMark[] }[] = []
  for (const oMark of aMarks) {
    const oGroup = aGroups.find((oOther) => oOther.name === oMark.name)
    if (oGroup) oGroup.marks.push(oMark)
    else aGroups.push({ name: oMark.name, marks: [oMark] })
  }
  return aGroups
}
const oList = new Intl.ListFormat('es', { type: 'conjunction' })
export const sayCountries = (aMarks: AbroadMark[]): string => oList.format(aMarks.map((oMark) => countryName(oMark.code)))
