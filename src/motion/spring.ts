/* A small spring engine. Springs, unlike fixed-length animations, can change target
   halfway and keep the speed they had: closing a sheet while it is still opening, or
   letting go of it mid-drag, feels like moving one object. */

export interface SpringConfig {
  stiffness: number
  damping: number
}

export const springs = {
  sheet: { stiffness: 300, damping: 30 },
  sheetAcross: { stiffness: 420, damping: 38 }, // a bit faster than the vertical: the path curves
  sheetClose: { stiffness: 420, damping: 40 },
  chart: { stiffness: 210, damping: 27 },
  level: { stiffness: 26, damping: 7.5 },
} satisfies Record<string, SpringConfig>

export class Spring {
  value: number
  target: number
  velocity = 0
  config: SpringConfig

  constructor(fValue: number, oConfig: SpringConfig) {
    this.value = fValue
    this.target = fValue
    this.config = oConfig
  }

  /** Moves it at once, with no speed. */
  set(fValue: number): void {
    this.value = fValue
    this.target = fValue
    this.velocity = 0
  }

  step(fSeconds: number): void {
    // Small fixed steps: a slow frame must not make it explode
    const iSteps = Math.max(1, Math.ceil(fSeconds / 0.004))
    const fStep = fSeconds / iSteps
    for (let i = 0; i < iSteps; i++) {
      this.velocity += (-this.config.stiffness * (this.value - this.target) - this.config.damping * this.velocity) * fStep
      this.value += this.velocity * fStep
    }
  }

  isSettled(fPrecision = 0.1): boolean {
    return Math.abs(this.value - this.target) < fPrecision && Math.abs(this.velocity) < fPrecision * 20
  }
}

/** Calls fnFrame with the seconds elapsed until it returns false. Returns the way to stop it. */
export function loop(fnFrame: (fSeconds: number) => boolean): () => void {
  let iHandle = 0
  let fLast = 0
  const tick = (fNow: number) => {
    const fSeconds = fLast ? Math.min(0.05, (fNow - fLast) / 1000) : 1 / 60
    fLast = fNow
    iHandle = fnFrame(fSeconds) ? requestAnimationFrame(tick) : 0
  }
  iHandle = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(iHandle)
}

const oMotionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
export const reducedMotion = (): boolean => oMotionQuery?.matches ?? false

/** The same physics as a CSS easing: linear() with the curve sampled. */
export function springEasing({ stiffness: fStiffness, damping: fDamping }: SpringConfig): { easing: string; duration: number } {
  const oSpring = new Spring(0, { stiffness: fStiffness, damping: fDamping })
  oSpring.target = 1
  const aPoints = [0]
  while (aPoints.length < 240 && !oSpring.isSettled(0.002)) {
    oSpring.step(1 / 60)
    aPoints.push(oSpring.value)
  }
  aPoints[aPoints.length - 1] = 1
  return { easing: `linear(${aPoints.map((fPoint) => +fPoint.toFixed(4)).join(',')})`, duration: Math.round((aPoints.length / 60) * 1000) }
}

/** Publishes the curves as CSS variables so stylesheets and scripts share one physics. */
export function publishEasings(): void {
  const oRoot = document.documentElement.style
  for (const [sName, oConfig] of Object.entries({ snappy: { stiffness: 420, damping: 32 }, roll: { stiffness: 130, damping: 19 }, soft: { stiffness: 220, damping: 30 } })) {
    const { easing: sEasing, duration: iDuration } = springEasing(oConfig)
    if (CSS.supports('transition-timing-function', sEasing)) oRoot.setProperty(`--ease-${sName}`, sEasing)
    oRoot.setProperty(`--time-${sName}`, `${iDuration}ms`)
  }
}

export const clamp = (fValue: number, fLow = 0, fHigh = 1): number => Math.min(fHigh, Math.max(fLow, fValue))

/** Short tap on phones that allow it (Android; Safari on iPhone does not). */
export const tick = (iMs = 8): void => {
  try {
    navigator.vibrate?.(iMs)
  } catch {
    /* not allowed here */
  }
}
