/* Strokes that look made by hand, in pixels. The same stroke always comes out the same: the
   wobble depends on the place, not on chance, so a stroke does not shiver while it grows. */

const hash = (sText: string): number => {
  let iState = 2166136261
  for (const sChar of sText) iState = Math.imul(iState ^ sChar.charCodeAt(0), 16777619)
  return iState | 0
}
/** Between -0.5 and 0.5, always the same for the same place. */
const noise = (iSeed: number, iPlace: number): number => {
  let i = Math.imul(iSeed ^ Math.imul(iPlace + 1, 0x9e3779b1), 0x85ebca6b)
  i = Math.imul(i ^ (i >>> 13), 0xc2b2ae35)
  return ((i ^ (i >>> 16)) >>> 0) / 4294967296 - 0.5
}

type Point = [number, number]
const say = ([fX, fY]: Point): string => `${fX.toFixed(1)} ${fY.toFixed(1)}`
const middle = (oFrom: Point, oTo: Point): Point => [(oFrom[0] + oTo[0]) / 2, (oFrom[1] + oTo[1]) / 2]
/** Smooth line from the first point, where the pen already is, to the last. */
const curve = (aPoints: Point[]): string => {
  let sPath = ''
  for (let i = 1; i < aPoints.length - 1; i++) sPath += `Q${say(aPoints[i])} ${say(i === aPoints.length - 2 ? aPoints[i + 1] : middle(aPoints[i], aPoints[i + 1]))}`
  return aPoints.length > 2 ? sPath : `L${say(aPoints[1])}`
}
/** Both ends, and the marks of an invisible ruler in between. */
const places = (fFrom: number, fTo: number, fStep: number): number[] => {
  const aResult = [fFrom]
  for (let i = Math.ceil(fFrom / fStep + 0.35); i * fStep < fTo - fStep * 0.35; i++) aResult.push(i * fStep)
  return [...aResult, fTo]
}

/** One pass of a highlighter, with the slanted ends of a chisel tip. */
export function markerPath(fFrom: number, fTo: number, fTop: number, fHeight: number, sSeed: string): string {
  const iSeed = hash(sSeed)
  const fStep = fHeight * 1.7
  const fSlant = Math.min(fHeight * 0.2, (fTo - fFrom) * 0.25)
  const edge = (fY: number, fShift: number, iSide: number): Point[] =>
    places(fFrom, fTo, fStep).map((fX, i, aAll) => {
      const bEnd = i === 0 || i === aAll.length - 1
      return [bEnd ? fX + fShift : fX, fY + (bEnd ? 0 : noise(iSeed + iSide, Math.round(fX / fStep)) * fHeight * 0.13)]
    })
  const aTop = edge(fTop, fSlant / 2, 1)
  const aBottom = edge(fTop + fHeight, -fSlant / 2, 2).reverse()
  return `M${say(aTop[0])}${curve(aTop)}L${say(aBottom[0])}${curve(aBottom)}Z`
}

/** A circle around a number, which never closes exactly where it began. */
export function ringPath(fX: number, fY: number, fWidth: number, fHeight: number, sSeed: string): string {
  const iSeed = hash(sSeed)
  const fStart = -2.6 + noise(iSeed, 40)
  const fTilt = noise(iSeed, 41) * 0.5
  const aPoints = Array.from({ length: 13 }, (_, i): Point => {
    const fAngle = fStart + (i / 12) * (Math.PI * 2 + 0.6)
    const fGrow = 0.95 + (i / 12) * 0.12 + noise(iSeed, i) * 0.08
    const fAcross = Math.cos(fAngle) * fGrow
    const fDown = Math.sin(fAngle) * fGrow
    return [fX + ((fAcross * Math.cos(fTilt) - fDown * Math.sin(fTilt)) * fWidth) / 2, fY + ((fAcross * Math.sin(fTilt) + fDown * Math.cos(fTilt)) * fHeight) / 2]
  })
  return `M${say(aPoints[0])}${curve(aPoints)}`
}

/** A line under several days, drawn with a pen. */
export function underlinePath(fFrom: number, fTo: number, fY: number, sSeed: string): string {
  const iSeed = hash(sSeed)
  const aPoints = places(fFrom, fTo, 19).map((fX, i): Point => [fX, fY + noise(iSeed, i) * 1.9])
  return `M${say(aPoints[0])}${curve(aPoints)}`
}
