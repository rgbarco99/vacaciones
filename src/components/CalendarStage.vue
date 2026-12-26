<script setup lang="ts">
/* The year and the month are the same sheet seen from two distances. A single spring says
   how close the eye is: 0 the whole year, 1 one month. Tapping a month, the switch at the
   top or two fingers only move that spring, so it can turn back halfway.

   With something in the hand, the finger draws instead of moving the sheet. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { addDays, aWeekdayLetters, aWeekdays, toNumber, type Day } from '../domain/dates'
import { firstDay, monthIndex, yearOfMonth, type Book } from '../domain/book'
import type { Pen } from '../domain/types'
import { clamp, loop, reducedMotion, Spring, tick } from '../motion/spring'
import type { Preview } from './InkPreview.vue'
import MonthGrid from './MonthGrid.vue'

export type View = 'year' | 'month'
export type Tool = { kind: 'marker'; pen: Pen } | { kind: 'pen' } | { kind: 'eraser' }

const oProps = defineProps<{ book: Book; tool: Tool | null; bubble: string; fresh?: string }>()
const oEmit = defineEmits<{ range: [oRange: { from: Day; to: Day } | null]; stroke: [sFrom: Day, sTo: Day, oElement: HTMLElement]; pick: [sDay: Day, oElement: HTMLElement] }>()
const iMonth = defineModel<number>('month', { required: true })
const sView = defineModel<View>('view', { required: true })

const PAGE_GAP = 24
const MIN_CELL_TO_DRAW = 23 // smaller than this a finger cannot choose a day

const oStage = ref<HTMLElement>()
const oYearLayer = ref<HTMLElement>()
const oMonthLayer = ref<HTMLElement>()
const oYearTrack = ref<HTMLElement>()
const oMonthTrack = ref<HTMLElement>()
const oSmall = ref({ w: 0, h: 0 })
const oLarge = ref({ w: 0, h: 0 })
const bNeighbours = ref(false)
const aPlaces = computed(() => (bNeighbours.value ? [-1, 0, 1] : [0]))
const iYear = computed(() => yearOfMonth(iMonth.value))
const bCanDraw = computed(() => !!oProps.tool && (sView.value === 'month' || oSmall.value.w >= MIN_CELL_TO_DRAW))
const oPreview = shallowRef<Preview | null>(null)
const isUnder = (iWhich: number): boolean => !!oPreview.value && monthIndex(oPreview.value.from) <= iWhich && monthIndex(oPreview.value.to) >= iWhich
const oFinger = ref({ x: 0, y: 0 })
const sFocused = ref<Day>('')
const sActive = computed<Day>(() => {
  if (sFocused.value && monthIndex(sFocused.value) === iMonth.value) return sFocused.value
  return monthIndex(oProps.book.today) === iMonth.value ? oProps.book.today : firstDay(iMonth.value)
})

/* --- Measures. Neither offsetLeft nor the computed width change with transforms ------------- */

interface Box { x: number; y: number; w: number; h: number }
const sizeOf = (oElement: Element | null | undefined): { w: number; h: number } => {
  if (!oElement) return { w: 0, h: 0 }
  const oStyle = getComputedStyle(oElement)
  return { w: parseFloat(oStyle.width) || 0, h: parseFloat(oStyle.height) || 0 }
}
const boxOf = (oElement: HTMLElement): Box => {
  let iX = 0
  let iY = 0
  for (let oNode: HTMLElement | null = oElement; oNode && oNode !== oStage.value; oNode = oNode.offsetParent as HTMLElement | null) {
    iX += oNode.offsetLeft
    iY += oNode.offsetTop
  }
  return { x: iX, y: iY, ...sizeOf(oElement) }
}
const smallDays = (): HTMLElement | null => oYearLayer.value?.querySelector<HTMLElement>(`.is-current [data-month="${iMonth.value}"] [data-days]`) ?? null
const largeDays = (): HTMLElement | null => oMonthLayer.value?.querySelector<HTMLElement>('.is-current [data-days]') ?? null
const measure = (): void => {
  const oSmallSize = sizeOf(smallDays())
  const oLargeSize = sizeOf(largeDays())
  oSmall.value = { w: oSmallSize.w / 7, h: oSmallSize.h / 6 }
  oLarge.value = { w: oLargeSize.w / 7, h: oLargeSize.h / 6 }
  oBoxes = null
  render()
}
const pageWidth = (): number => (oStage.value?.clientWidth ?? 0) + PAGE_GAP

/* --- Moving the sheet ------------------------------------------------------------------------ */

const oZoom = new Spring(sView.value === 'month' ? 1 : 0, { stiffness: 230, damping: 29 })
const oShift = new Spring(0, { stiffness: 260, damping: 31 })
const oStart = new Spring(0, { stiffness: 900, damping: 52 })
const oEnd = new Spring(0, { stiffness: 900, damping: 52 })
let oBoxes: { small: Box; large: Box } | null = null
let fnStop: (() => void) | null = null
let bHeld = false // a finger holds the sheet: the springs wait

const smooth = (fValue: number, fLow: number, fHigh: number): number => {
  const f = clamp((fValue - fLow) / (fHigh - fLow))
  return f * f * (3 - 2 * f)
}
const place = (oLayer: HTMLElement, sTransform: string, fOpacity: number): void => {
  oLayer.style.transform = sTransform
  oLayer.style.opacity = fOpacity === 1 ? '' : fOpacity.toFixed(3)
  oLayer.style.visibility = fOpacity === 0 ? 'hidden' : ''
}
function render(): void {
  if (!oYearLayer.value || !oMonthLayer.value) return
  const fZoom = oZoom.value
  const bBetween = fZoom > 0.002 && fZoom < 0.998
  const sSlide = oShift.value ? `translate3d(${oShift.value.toFixed(2)}px, 0, 0)` : ''
  oYearTrack.value!.style.transform = sView.value === 'year' ? sSlide : ''
  oMonthTrack.value!.style.transform = sView.value === 'month' ? sSlide : ''
  oStage.value!.classList.toggle('is-zooming', bBetween)
  if (!bBetween) {
    place(oYearLayer.value, '', fZoom < 0.5 ? 1 : 0)
    place(oMonthLayer.value, '', fZoom < 0.5 ? 0 : 1)
    return
  }
  const oSmallElement = smallDays()
  const oLargeElement = largeDays()
  if (!oSmallElement || !oLargeElement) return
  oBoxes ??= { small: boxOf(oSmallElement), large: boxOf(oLargeElement) }
  const { small: oFrom, large: oTo } = oBoxes
  // The window through which the month is seen, growing at a steady pace for the eye
  const fWidth = oFrom.w * (oTo.w / oFrom.w) ** fZoom
  const fHeight = oFrom.h * (oTo.h / oFrom.h) ** fZoom
  const fX = oFrom.x + ((oTo.x - oFrom.x) * (fWidth - oFrom.w)) / (oTo.w - oFrom.w || 1)
  const fY = oFrom.y + ((oTo.y - oFrom.y) * (fHeight - oFrom.h)) / (oTo.h - oFrom.h || 1)
  const onto = (oBox: Box): string => {
    const fAcross = fWidth / oBox.w
    const fDown = fHeight / oBox.h
    return `translate3d(${(fX - oBox.x * fAcross).toFixed(2)}px, ${(fY - oBox.y * fDown).toFixed(2)}px, 0) scale(${fAcross.toFixed(4)}, ${fDown.toFixed(4)})`
  }
  place(oYearLayer.value, onto(oFrom), 1 - smooth(fZoom, 0.4, 0.85) || 0.001)
  place(oMonthLayer.value, onto(oTo), smooth(fZoom, 0.12, 0.6) || 0.001)
}

const wake = (): void => {
  if (fnStop) return
  fnStop = loop((fSeconds) => {
    if (!bHeld) {
      oZoom.step(fSeconds)
      oShift.step(fSeconds)
    }
    if (oPreview.value) {
      oStart.step(fSeconds)
      oEnd.step(fSeconds)
      oPreview.value = { ...oPreview.value, start: oStart.value, end: oEnd.value }
    }
    const bStill = (bHeld || (oZoom.isSettled(0.002) && oShift.isSettled(0.3))) && (!oPreview.value || (oStart.isSettled(0.004) && oEnd.isSettled(0.004)))
    if (bStill && !bHeld) {
      oZoom.set(oZoom.target)
      oShift.set(0)
    }
    render()
    if (bStill) fnStop = null
    return !bStill
  })
}

watch([iMonth, sView], ([iNew, sNewView], [iOld, sOldView]) => {
  oBoxes = null
  if (sNewView !== sOldView) {
    oShift.set(0)
    oZoom.target = sNewView === 'month' ? 1 : 0
    if (reducedMotion()) oZoom.set(oZoom.target)
  } else {
    // The page has already changed: it starts from where the other one was and slides in
    const iPages = sNewView === 'year' ? yearOfMonth(iNew) - yearOfMonth(iOld) : iNew - iOld
    if (iPages && !reducedMotion()) oShift.value = clamp(oShift.value + Math.sign(iPages) * pageWidth(), -pageWidth(), pageWidth())
    oShift.target = 0
  }
  render()
  wake()
}, { flush: 'post' })

/* --- Fingers --------------------------------------------------------------------------------- */

const mFingers = new Map<number, { x: number; y: number }>()
let oSwipe: { id: number; x: number; y: number; from: number; moving: boolean; trail: { x: number; time: number }[] } | null = null
let oPinch: { distance: number; zoom: number } | null = null
let oDrawing: { id: number; anchor: Day; day: Day; element: HTMLElement } | null = null
let bMoved = false // what ends now was not a tap

const dayAt = (fX: number, fY: number): HTMLElement | null => {
  if (sView.value === 'month') {
    // Out of the sheet, the nearest day still counts
    const oRect = largeDays()?.getBoundingClientRect()
    if (!oRect) return null
    fX = clamp(fX, oRect.left + 2, oRect.right - 2)
    fY = clamp(fY, oRect.top + 2, oRect.bottom - 2)
  }
  return (document.elementFromPoint(fX, fY)?.closest('.is-current [data-day]') as HTMLElement | null) ?? null
}
const gapBetween = (): number => {
  const [oOne, oTwo] = [...mFingers.values()]
  return Math.max(20, Math.hypot(oOne.x - oTwo.x, oOne.y - oTwo.y))
}

const drawTo = (oElement: HTMLElement): void => {
  if (!oDrawing) return
  const sDay = oElement.dataset.day as Day
  const { anchor: sAnchor } = oDrawing
  Object.assign(oDrawing, { day: sDay, element: oElement })
  const [sFrom, sTo] = sAnchor <= sDay ? [sAnchor, sDay] : [sDay, sAnchor]
  oStart.target = toNumber(sFrom)
  oEnd.target = toNumber(sTo) + 1
  if (reducedMotion()) {
    oStart.set(oStart.target)
    oEnd.set(oEnd.target)
  }
  const oTool = oProps.tool as Tool
  oPreview.value = { tool: oTool.kind, ink: oTool.kind === 'marker' ? oTool.pen.ink : undefined, from: sFrom, to: sTo, start: oStart.value, end: oEnd.value }
  oEmit('range', { from: sFrom, to: sTo })
  tick(5)
  wake()
}
const stopDrawing = (): void => {
  oDrawing = null
  oPreview.value = null
  oEmit('range', null)
}
const follow = (oEvent: PointerEvent): void => {
  const oRect = oStage.value!.getBoundingClientRect()
  oFinger.value = { x: clamp(oEvent.clientX - oRect.left, 96, oRect.width - 96), y: oEvent.clientY - oRect.top }
}

const onDown = (oEvent: PointerEvent): void => {
  if (oEvent.pointerType === 'mouse' && oEvent.button !== 0) return
  mFingers.set(oEvent.pointerId, { x: oEvent.clientX, y: oEvent.clientY })
  if (mFingers.size === 2) return startPinch()
  if (mFingers.size > 2) return
  bMoved = false
  if (bCanDraw.value) {
    const oElement = (oEvent.target as HTMLElement).closest<HTMLElement>('.is-current [data-day]')
    if (!oElement) return
    oStage.value!.setPointerCapture(oEvent.pointerId)
    const sDay = oElement.dataset.day as Day
    oStart.set(toNumber(sDay) + 0.3)
    oEnd.set(toNumber(sDay) + 0.7)
    oDrawing = { id: oEvent.pointerId, anchor: sDay, day: sDay, element: oElement }
    follow(oEvent)
    drawTo(oElement)
    return
  }
  oSwipe = { id: oEvent.pointerId, x: oEvent.clientX, y: oEvent.clientY, from: oShift.value, moving: false, trail: [] }
}

function startPinch(): void {
  if (oDrawing) stopDrawing()
  oSwipe = null
  bMoved = true
  const [oOne, oTwo] = [...mFingers.values()]
  if (sView.value === 'year') {
    const oUnder = document.elementFromPoint((oOne.x + oTwo.x) / 2, (oOne.y + oTwo.y) / 2)?.closest<HTMLElement>('.is-current [data-month]')
    if (oUnder) iMonth.value = Number(oUnder.dataset.month)
  }
  oBoxes = null
  bHeld = true
  oShift.set(0)
  oPinch = { distance: gapBetween(), zoom: oZoom.value }
}

const onMove = (oEvent: PointerEvent): void => {
  if (!mFingers.has(oEvent.pointerId)) return
  mFingers.set(oEvent.pointerId, { x: oEvent.clientX, y: oEvent.clientY })
  if (oPinch) {
    if (mFingers.size < 2) return
    const fReach = Math.log(Math.max(1.5, oLarge.value.w / (oSmall.value.w || 1)))
    oZoom.set(clamp(oPinch.zoom + Math.log(gapBetween() / oPinch.distance) / fReach, 0, 1))
    return render()
  }
  if (oDrawing?.id === oEvent.pointerId) {
    follow(oEvent)
    const oElement = dayAt(oEvent.clientX, oEvent.clientY)
    if (oElement && oElement.dataset.day !== oDrawing.day) drawTo(oElement)
    return
  }
  if (oSwipe?.id !== oEvent.pointerId) return
  const fMoved = oEvent.clientX - oSwipe.x
  if (!oSwipe.moving) {
    if (Math.abs(fMoved) < 9 || Math.abs(fMoved) < Math.abs(oEvent.clientY - oSwipe.y)) return
    oSwipe.moving = bMoved = bHeld = true
    oSwipe.x = oEvent.clientX
    oSwipe.from = oShift.value
    oStage.value!.setPointerCapture(oEvent.pointerId)
    return
  }
  oSwipe.trail = [...oSwipe.trail.filter((oPoint) => oEvent.timeStamp - oPoint.time < 90), { x: oEvent.clientX, time: oEvent.timeStamp }]
  oShift.set(oSwipe.from + fMoved)
  render()
}

const onUp = (oEvent: PointerEvent): void => {
  if (!mFingers.delete(oEvent.pointerId)) return
  const bCancelled = oEvent.type === 'pointercancel'
  if (oPinch) {
    const sNext: View = oZoom.value > (oPinch.zoom < 0.5 ? 0.22 : 0.78) ? 'month' : 'year'
    oPinch = null
    bHeld = false
    oZoom.target = sNext === 'month' ? 1 : 0
    sView.value = sNext
    return wake()
  }
  if (oDrawing?.id === oEvent.pointerId) {
    const { anchor: sAnchor, day: sDay, element: oElement } = oDrawing
    if (!bCancelled) oEmit('stroke', sAnchor <= sDay ? sAnchor : sDay, sAnchor <= sDay ? sDay : sAnchor, oElement)
    return stopDrawing()
  }
  if (oSwipe?.id !== oEvent.pointerId) return
  const { moving: bMoving, trail: aTrail } = oSwipe
  oSwipe = null
  bHeld = false
  if (!bMoving) return
  const oFirst = aTrail[0]
  const fSpeed = oFirst ? (oEvent.clientX - oFirst.x) / Math.max(1, oEvent.timeStamp - oFirst.time) : 0 // px per ms
  oShift.velocity = fSpeed * 1000
  const fWillReach = oShift.value + fSpeed * 180
  if (!bCancelled && Math.abs(fWillReach) > pageWidth() * 0.32) page(fWillReach < 0 ? 1 : -1)
  wake()
}

function page(iWay: 1 | -1): void {
  iMonth.value += iWay * (sView.value === 'year' ? 12 : 1)
}

/* --- Mouse and keyboard ----------------------------------------------------------------------- */

const onClick = (oEvent: MouseEvent): void => {
  if (bMoved && oEvent.detail > 0) return
  const oTarget = oEvent.target as HTMLElement
  const oDay = oTarget.closest<HTMLElement>('.is-current [data-day]')
  if (oDay && (sView.value === 'month' || oSmall.value.w >= MIN_CELL_TO_DRAW)) {
    const sDay = oDay.dataset.day as Day
    // With the finger or the mouse it is already drawn; from the keyboard it comes here
    if (!oProps.tool) oEmit('pick', sDay, oDay)
    else if (oEvent.detail === 0) oEmit('stroke', sDay, sDay, oDay)
    return
  }
  const oMonth = oTarget.closest<HTMLElement>('.layer--year .is-current [data-month]')
  if (!oMonth) return
  iMonth.value = Number(oMonth.dataset.month)
  sView.value = 'month'
}
const onKey = async (oEvent: KeyboardEvent): Promise<void> => {
  const sDay = (oEvent.target as HTMLElement).dataset?.day
  const iStep = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[oEvent.key]
  if (!sDay || sView.value !== 'month' || (!iStep && oEvent.key !== 'PageUp' && oEvent.key !== 'PageDown')) return
  oEvent.preventDefault()
  sFocused.value = iStep ? addDays(sDay, iStep) : firstDay(iMonth.value + (oEvent.key === 'PageUp' ? -1 : 1))
  iMonth.value = monthIndex(sFocused.value)
  await nextTick()
  oMonthLayer.value?.querySelector<HTMLElement>(`.is-current [data-day="${sFocused.value}"]`)?.focus({ preventScroll: true })
}

/* Trackpads: two fingers sideways change page, and pinching arrives as a wheel with Ctrl */
let fWheel = 0
let iWheelRest = 0
const onWheel = (oEvent: WheelEvent): void => {
  const bPinching = oEvent.ctrlKey
  if (!bPinching && Math.abs(oEvent.deltaX) <= Math.abs(oEvent.deltaY)) return
  oEvent.preventDefault()
  if (oEvent.timeStamp < iWheelRest) return
  fWheel += bPinching ? -oEvent.deltaY * 4 : oEvent.deltaX
  if (Math.abs(fWheel) < 60) return
  if (!bPinching) page(fWheel > 0 ? 1 : -1)
  else if (fWheel > 0 && sView.value === 'year') {
    const oUnder = (oEvent.target as HTMLElement).closest<HTMLElement>('.is-current [data-month]')
    if (oUnder) iMonth.value = Number(oUnder.dataset.month)
    sView.value = 'month'
  } else if (fWheel < 0) sView.value = 'year'
  fWheel = 0
  iWheelRest = oEvent.timeStamp + 520
}
const onTouchMove = (oEvent: TouchEvent): void => {
  if ((oPinch || oDrawing) && oEvent.cancelable) oEvent.preventDefault()
}

let oObserver: ResizeObserver | null = null
let iIdle: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  measure()
  oObserver = new ResizeObserver(measure)
  oObserver.observe(oStage.value!)
  void document.fonts?.ready.then(measure)
  // The pages at the sides, once the one in sight is painted
  iIdle = setTimeout(() => (bNeighbours.value = true), 450)
})
onBeforeUnmount(() => {
  clearTimeout(iIdle)
  oObserver?.disconnect()
  fnStop?.()
})
/** Whether what is in the hand can draw on what is in sight, or it has to come closer first. */
const canDraw = (): boolean => sView.value === 'month' || oSmall.value.w >= MIN_CELL_TO_DRAW
defineExpose({ page, canDraw })
</script>

<template>
  <div class="stage-frame">
    <div
      ref="oStage" class="stage" :class="{ 'is-drawing': bCanDraw }" :data-tool="tool?.kind" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      @click="onClick" @keydown="onKey" @wheel="onWheel" @touchmove="onTouchMove" @contextmenu="bCanDraw && $event.preventDefault()"
    >
      <div ref="oYearLayer" class="layer layer--year" :inert="sView !== 'year'">
        <div ref="oYearTrack" class="track">
          <div v-for="iPlace in aPlaces" :key="iYear + iPlace" class="pane year" :class="{ 'is-current': iPlace === 0 }" :inert="iPlace !== 0" :style="{ '--place': iPlace }">
            <MonthGrid v-for="iOf in 12" :key="iOf" :book="book" :month="(iYear + iPlace) * 12 + iOf - 1" :cell="oSmall" :preview="iPlace === 0 && sView === 'year' && isUnder((iYear + iPlace) * 12 + iOf - 1) ? oPreview : null" />
          </div>
        </div>
      </div>
      <div ref="oMonthLayer" class="layer layer--month" :inert="sView !== 'month'">
        <div class="weekdays" aria-hidden="true"><span v-for="(sLetter, iIndex) in aWeekdayLetters" :key="sLetter"><span class="weekday-letter">{{ sLetter }}</span><span class="weekday-name">{{ aWeekdays[iIndex] }}</span></span></div>
        <div ref="oMonthTrack" class="track">
          <div v-for="iPlace in aPlaces" :key="iMonth + iPlace" class="pane" :class="{ 'is-current': iPlace === 0 }" :inert="iPlace !== 0" :style="{ '--place': iPlace }">
            <MonthGrid big :book="book" :month="iMonth + iPlace" :cell="oLarge" :preview="iPlace === 0 && sView === 'month' ? oPreview : null" :fresh="fresh" :active="sActive" />
          </div>
        </div>
      </div>
    </div>
    <Transition name="bubble">
      <p v-if="oPreview && bubble" class="bubble" :style="{ left: `${oFinger.x}px`, top: `${oFinger.y}px` }">{{ bubble }}</p>
    </Transition>
  </div>
</template>

<style scoped>
.stage-frame { position: relative; }
.stage {
  position: relative; height: 100%; container-type: size; overflow: clip; border-radius: 20px; background: var(--paper);
  touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
}
.stage.is-drawing { touch-action: none; }
.layer { position: absolute; inset: 0; transform-origin: 0 0; }
.track { position: absolute; inset: 0; }
.pane { position: absolute; inset: 0; transform: translateX(calc(var(--place) * (100% + 24px))); }
.is-zooming .pane:not(.is-current) { visibility: hidden; }
.is-zooming .layer { will-change: transform, opacity; pointer-events: none; }
.year { padding: 12px 12px 8px; display: grid; grid-template: repeat(4, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr)); gap: 8px 14px; }
@container (min-aspect-ratio: 11/10) { .year { grid-template: repeat(3, minmax(0, 1fr)) / repeat(4, minmax(0, 1fr)); gap: 14px 30px; padding: 20px 24px 14px; } }
.weekdays { position: absolute; inset: 0 6px auto; height: 28px; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); place-items: center; font-size: 0.8125rem; font-weight: 640; color: var(--ink-soft); }
.weekday-name { display: none; }
@container (min-width: 700px) { .weekday-letter { display: none; } .weekday-name { display: inline; font-size: 0.9375rem; } }
.layer--month .track { inset: 28px 6px 4px; }
.is-drawing :deep([data-day]) { cursor: inherit; }
.stage[data-tool='marker'].is-drawing { cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Cpath d='M3 27l3-9 6 6z' fill='%23f7df1e' stroke='%23191b3d' stroke-width='1.4'/%3E%3Cpath d='M6 18L20 4q2-2 4 0l2 2q2 2 0 4L12 24z' fill='%23fff' stroke='%23191b3d' stroke-width='1.6'/%3E%3C/svg%3E") 3 27, crosshair; }
.stage[data-tool='pen'].is-drawing { cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Cpath d='M3 27l2-7L21 4q2-1 4 1t1 4L10 25z' fill='%232b47d1' stroke='%23fff' stroke-width='1.6'/%3E%3C/svg%3E") 3 27, crosshair; }
.stage[data-tool='eraser'].is-drawing { cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Cpath d='M4 19L18 5l8 8-14 14H8l-4-4z' fill='%23fff' stroke='%23191b3d' stroke-width='1.6'/%3E%3C/svg%3E") 8 25, cell; }
.bubble {
  position: absolute; z-index: 4; translate: -50% calc(-100% - 38px); padding: 7px 13px; border-radius: 12px; pointer-events: none;
  background: var(--field); color: var(--field-ink); font-size: 0.9375rem; font-weight: 600; font-stretch: 88%; line-height: 1.3; text-align: center; white-space: nowrap;
}
.bubble-enter-active { transition: scale 220ms var(--ease-snappy), opacity 120ms; transform-origin: 50% 130%; }
.bubble-leave-active { transition: opacity 120ms; }
.bubble-enter-from { scale: 0.8; opacity: 0; }
.bubble-leave-to { opacity: 0; }
</style>
