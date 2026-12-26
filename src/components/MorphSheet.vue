<script setup lang="ts">
/* A dialog that is the thing you pressed, grown: it opens from the shape, place and
   colour of its origin and goes back to it. After saving it can go somewhere else, such
   as the row it has just created.

   How: the panel is always laid out at its final size, so nothing inside is stretched.
   What moves is the window through which it is seen (clip-path) and its position, both
   driven by springs. Close it halfway, or throw it down with a finger, and the same
   springs carry on from the current place and speed. */
import { nextTick, onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { clamp, loop, reducedMotion, Spring, springs, tick } from '../motion/spring'

/** One sheet can open another: the page is free again when the last one closes. */
const freePage = (): void => {
  if (!document.querySelector('dialog.sheet[open]')) document.documentElement.classList.remove('is-locked')
}

const oProps = defineProps<{ title: string; coverLabel?: string }>()
const oEmit = defineEmits<{ closed: [] }>()

const oDialog = ref<HTMLDialogElement>()
const oPanel = ref<HTMLElement>()
const oCover = ref<HTMLElement>()
const oBody = ref<HTMLElement>()
const oScrim = ref<HTMLElement>()
const bMounted = ref(false)
const sCoverTone = ref('')
const sCoverInk = ref('')
const bCoverLabel = ref(true)

let oOrigin: HTMLElement | null = null
let oTarget: HTMLElement | null = null
let bClosing = false
let bFromPaper = false // a table row: it stays in sight and the panel fades over it
let fnStop: (() => void) | null = null
let oFinal = { cx: 0, cy: 0, w: 0, h: 0, r: 0 }
let iPanelHeight = 0
let oHeightObserver: ResizeObserver | null = null

const oX = new Spring(0, springs.sheetAcross)
const oY = new Spring(0, springs.sheet)
const oW = new Spring(0, springs.sheetAcross)
const oH = new Spring(0, springs.sheet)
const oRadius = new Spring(0, springs.sheet)
const oProgress = new Spring(0, springs.sheet)
const aSprings = [oX, oY, oW, oH, oRadius, oProgress]

const measure = (oElement: HTMLElement) => {
  const oRect = oElement.getBoundingClientRect()
  const fRadius = parseFloat(getComputedStyle(oElement).borderTopLeftRadius) || 0
  return { cx: oRect.left + oRect.width / 2, cy: oRect.top + oRect.height / 2, w: oRect.width, h: oRect.height, r: Math.min(fRadius, oRect.height / 2) }
}

const clearInline = (): void => {
  const oStyle = oPanel.value!.style
  oStyle.transform = oStyle.clipPath = oStyle.opacity = ''
  oBody.value!.style.cssText = ''
  oCover.value!.style.opacity = '0'
}

const measurePanel = (): void => {
  clearInline()
  oFinal = measure(oPanel.value!)
}

const render = (): void => {
  const fInsetX = (oFinal.w - oW.value) / 2
  const fInsetY = (oFinal.h - oH.value) / 2
  const fProgress = clamp(oProgress.value)
  oPanel.value!.style.transform = `translate3d(${oX.value - oFinal.cx}px, ${oY.value - oFinal.cy}px, 0)`
  oPanel.value!.style.clipPath = `inset(${fInsetY}px ${fInsetX}px round ${Math.max(0, oRadius.value)}px)`
  // The colour of the button gives way to the form early on; a touch of blur ties the two
  const fCover = clamp(1 - fProgress * 2.4)
  const fContent = clamp((fProgress - 0.22) / 0.5)
  oCover.value!.style.opacity = String(fCover)
  oBody.value!.style.opacity = String(fContent)
  oBody.value!.style.filter = fContent < 1 ? `blur(${((1 - fContent) * 5).toFixed(2)}px)` : ''
  oPanel.value!.style.opacity = bFromPaper ? String(clamp(fProgress / 0.16)) : ''
  oScrim.value!.style.opacity = String(fProgress)
}

const run = (fnEnd: () => void): void => {
  fnStop?.()
  fnStop = loop((fSeconds) => {
    for (const oSpring of aSprings) oSpring.step(fSeconds)
    render()
    const bDone = [oX, oY, oW, oH].every((oSpring) => oSpring.isSettled(0.4)) && oProgress.isSettled(0.006)
    if (bDone) {
      fnStop = null
      fnEnd()
    }
    return !bDone
  })
}

const aim = (oPlace: { cx: number; cy: number; w: number; h: number; r: number }, fProgress: number): void => {
  oX.target = oPlace.cx
  oY.target = oPlace.cy
  oW.target = oPlace.w
  oH.target = oPlace.h
  oRadius.target = oPlace.r
  oProgress.target = fProgress
}

const hide = (oElement: HTMLElement | null, bHidden: boolean): void => {
  if (oElement) oElement.style.opacity = bHidden ? '0' : ''
}

/* A form that grows (a photo, a warning) unrolls instead of jumping */
const watchHeight = (): void => {
  oHeightObserver?.disconnect()
  iPanelHeight = oPanel.value!.offsetHeight
  oHeightObserver = new ResizeObserver(() => {
    if (!oPanel.value) return
    const iNew = oPanel.value.offsetHeight
    const iGrown = iNew - iPanelHeight
    iPanelHeight = iNew
    if (iGrown < 6 || bClosing || fnStop || reducedMotion()) return
    const sRadius = getComputedStyle(oPanel.value).borderTopLeftRadius
    const oStyle = getComputedStyle(document.documentElement)
    const bBottomSheet = matchMedia('(max-width: 719px)').matches
    const sFrom = bBottomSheet ? `inset(${iGrown}px 0 0 0 round ${sRadius})` : `inset(${iGrown / 2}px 0 round ${sRadius})`
    oPanel.value.animate([{ clipPath: sFrom }, { clipPath: `inset(0 0 0 0 round ${sRadius})` }], {
      duration: 420,
      easing: oStyle.getPropertyValue('--ease-soft').trim() || 'ease-out',
    })
  })
  oHeightObserver.observe(oPanel.value!)
}

async function open(oFrom: HTMLElement): Promise<void> {
  if (bMounted.value) return
  oOrigin = oFrom
  oTarget = oFrom
  bClosing = false
  const oStyle = getComputedStyle(oFrom)
  bFromPaper = oFrom.dataset.morph === 'paper'
  bCoverLabel.value = !bFromPaper
  sCoverTone.value = bFromPaper ? 'var(--paper)' : oStyle.backgroundColor
  sCoverInk.value = oStyle.color
  bMounted.value = true
  await nextTick()
  oDialog.value!.showModal()
  document.documentElement.classList.add('is-locked')
  measurePanel()
  if (reducedMotion()) {
    oScrim.value!.style.opacity = '1'
    clearInline()
    watchHeight()
    return
  }
  const oStart = measure(oFrom)
  oX.set(oStart.cx); oY.set(oStart.cy); oW.set(oStart.w); oH.set(oStart.h); oRadius.set(oStart.r); oProgress.set(0)
  oX.config = oW.config = springs.sheetAcross
  oY.config = oH.config = oRadius.config = oProgress.config = springs.sheet
  aim(oFinal, 1)
  render()
  hide(oFrom, !bFromPaper)
  tick()
  run(() => {
    clearInline()
    watchHeight()
  })
}

/** oTo: where it ends, the origin unless said otherwise. */
function close(oTo?: HTMLElement | null): void {
  if (!bMounted.value || bClosing) return
  const bResting = fnStop === null
  bClosing = true
  oHeightObserver?.disconnect()
  if (oTo && oTo !== oOrigin) {
    hide(oOrigin, false)
    bFromPaper = oTo.dataset.morph === 'paper'
    bCoverLabel.value = false
    sCoverTone.value = bFromPaper ? 'var(--paper)' : getComputedStyle(oTo).backgroundColor
    hide(oTo, !bFromPaper)
  }
  oTarget = oTo ?? (oOrigin?.isConnected ? oOrigin : null)
  if (reducedMotion() || !oTarget) return finish()
  if (bResting && !bDragging) {
    measurePanel()
    oX.set(oFinal.cx); oY.set(oFinal.cy); oW.set(oFinal.w); oH.set(oFinal.h); oRadius.set(oFinal.r); oProgress.set(1)
  }
  for (const oSpring of aSprings) oSpring.config = springs.sheetClose
  aim(measure(oTarget), 0)
  run(finish)
}

function finish(): void {
  hide(oTarget, false)
  hide(oOrigin, false)
  oDialog.value?.close()
  freePage()
  bMounted.value = false
  bClosing = false
  oTarget?.focus?.({ preventScroll: true })
  oEmit('closed')
}

/* Dragging the header down puts the sheet away. Upwards it resists. */
let bDragging = false
let iPointer = -1
let fDragStart = 0
let aTrail: { fY: number; fTime: number }[] = []

const startDrag = (oEvent: PointerEvent): void => {
  if (iPointer !== -1 || bClosing || (oEvent.target as HTMLElement).closest('button, input')) return
  if (oEvent.pointerType === 'mouse' && oEvent.button !== 0) return
  iPointer = oEvent.pointerId
  ;(oEvent.currentTarget as HTMLElement).setPointerCapture(iPointer)
  fnStop?.()
  fnStop = null
  measurePanel()
  oX.set(oFinal.cx); oY.set(oFinal.cy); oW.set(oFinal.w); oH.set(oFinal.h); oRadius.set(oFinal.r); oProgress.set(1)
  bDragging = true
  fDragStart = oEvent.clientY
  aTrail = [{ fY: oEvent.clientY, fTime: oEvent.timeStamp }]
}
const moveDrag = (oEvent: PointerEvent): void => {
  if (!bDragging || oEvent.pointerId !== iPointer) return
  const fMoved = oEvent.clientY - fDragStart
  aTrail = [...aTrail.filter((oPoint) => oEvent.timeStamp - oPoint.fTime < 90), { fY: oEvent.clientY, fTime: oEvent.timeStamp }]
  const fPull = fMoved > 0 ? fMoved : -Math.sqrt(-fMoved) * 2
  const fShare = clamp(fMoved / oFinal.h)
  oY.value = oFinal.cy + fPull
  oW.value = oFinal.w * (1 - fShare * 0.16)
  oRadius.value = oFinal.r + fShare * 30
  oProgress.value = 1 - fShare * 0.35
  render()
}
const endDrag = (oEvent: PointerEvent): void => {
  if (!bDragging || oEvent.pointerId !== iPointer) return
  iPointer = -1
  const oFirst = aTrail[0]
  const fElapsed = Math.max(1, oEvent.timeStamp - oFirst.fTime)
  const fSpeed = (oEvent.clientY - oFirst.fY) / fElapsed // px per ms
  const fMoved = oEvent.clientY - fDragStart
  oY.velocity = fSpeed * 1000
  if (fSpeed > 0.45 || (fMoved > oFinal.h * 0.3 && fSpeed > -0.2)) {
    close()
    bDragging = false
    return
  }
  bDragging = false
  aim(oFinal, 1)
  run(clearInline)
}

/* The page behind must not scroll. Hiding its scrollbar would make everything jump sideways */
const onWheel = (oEvent: WheelEvent): void => {
  const oContent = (oEvent.target as HTMLElement).closest('.sheet-content')
  if (!oContent || oContent.scrollHeight <= oContent.clientHeight) oEvent.preventDefault()
}
const onCancel = (oEvent: Event): void => {
  oEvent.preventDefault()
  close()
}
onBeforeUnmount(() => {
  fnStop?.()
  oHeightObserver?.disconnect()
  oDialog.value?.close()
  freePage()
})
defineExpose({ open, close, isOpen: bMounted, panel: oPanel, dialog: oDialog })
</script>

<template>
  <dialog v-if="bMounted" ref="oDialog" class="sheet" :aria-label="oProps.title" @cancel="onCancel" @wheel="onWheel">
    <div ref="oScrim" class="sheet-scrim" @click="close()"></div>
    <div ref="oPanel" class="sheet-panel">
      <div ref="oBody" class="sheet-body">
        <header class="sheet-header" @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="endDrag">
          <h2 class="print">{{ title }}</h2>
          <button type="button" class="sheet-close press" aria-label="Cerrar" @click="close()"><AppIcon name="close" /></button>
        </header>
        <div class="sheet-content"><slot :close="close" /></div>
      </div>
      <div ref="oCover" class="sheet-cover" :style="{ background: sCoverTone, color: sCoverInk }" aria-hidden="true">
        <span v-if="coverLabel && bCoverLabel"><AppIcon name="plus" />{{ coverLabel }}</span>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.sheet {
  position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none;
  margin: 0; padding: 0; border: 0; background: none; color: var(--ink);
  overflow: clip; /* unlike hidden, a focused field cannot scroll it out of place */
}
.sheet::backdrop { background: none; }
.sheet-scrim { position: absolute; inset: 0; background: var(--scrim); opacity: 0; }
.sheet-panel {
  position: absolute; background: var(--paper); will-change: transform, clip-path;
  /* 40px below the screen: the spring may overshoot without showing a gap */
  inset: auto 0 -40px; max-height: calc(94dvh + 40px); border-radius: 26px 26px 0 0;
  display: flex; flex-direction: column;
}
.sheet-body { display: flex; flex-direction: column; min-height: 0; border-radius: inherit; overflow: clip; }
.sheet-header {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 22px 14px 12px var(--edge); touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab;
}
.sheet-header:active { cursor: grabbing; }
.sheet-header h2 { font-size: 1.5rem; line-height: 1.15; }
.sheet-close { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; color: var(--ink-soft); }
.sheet-content {
  overflow-y: auto; overscroll-behavior: contain;
  padding: 4px var(--edge) calc(40px + 20px + env(safe-area-inset-bottom));
}
.sheet-cover {
  position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; opacity: 0;
  font-weight: 640; white-space: nowrap;
}
.sheet-cover span { display: inline-flex; align-items: center; gap: 10px; }
@media (hover: hover) and (pointer: fine) { .sheet-close:hover { background: var(--hover); } }
@media (min-width: 720px) {
  .sheet-panel { inset: 0; margin: auto; width: min(560px, 92vw); height: fit-content; max-height: min(92dvh, 860px); border-radius: 24px; }
  .sheet-content { padding-bottom: 24px; }
}
</style>
