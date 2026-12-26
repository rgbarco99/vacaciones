<script setup lang="ts">
/* A search on the whole screen, with the box at the top before the keyboard comes up.
   Otherwise iOS moves the page to keep the box in sight and the first rows end up off it.
   With a mouse there is no keyboard to fit around: it is a card in the middle. */
import { onBeforeUnmount, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { reducedMotion } from '../motion/spring'

const oProps = defineProps<{ label: string; placeholder: string; listId: string; activeId?: string }>()
const oEmit = defineEmits<{ key: [oEvent: KeyboardEvent]; closed: [] }>()
const sSearch = defineModel<string>('search', { required: true })

const oDialog = ref<HTMLDialogElement>()
const oInput = ref<HTMLInputElement>()
const bShown = ref(false)
const bCard = ref(false)
let oOpener: HTMLElement | null = null
let bLeaving = false

/** The part of the screen the keyboard leaves free, wherever iOS has moved it. */
const fitToKeyboard = (): void => {
  const oView = window.visualViewport
  if (!oView || !oDialog.value || oView.scale > 1.02) return
  oDialog.value.style.setProperty('--view-top', `${oView.offsetTop}px`)
  oDialog.value.style.setProperty('--view-height', `${oView.height}px`)
}
const followKeyboard = (bFollow: boolean): void => {
  for (const sName of ['resize', 'scroll'] as const) {
    if (bFollow) window.visualViewport?.addEventListener(sName, fitToKeyboard)
    else window.visualViewport?.removeEventListener(sName, fitToKeyboard)
  }
}

/** It opens from what was pressed and goes back to it. Only the window moves: the box is in its place from the start. */
const unfold = (bOpening: boolean): Promise<unknown> => {
  if (reducedMotion() || !oDialog.value) return Promise.resolve()
  let aFrames: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }]
  if (!bCard.value && oOpener?.isConnected) {
    const oRect = oOpener.getBoundingClientRect()
    aFrames = [
      { clipPath: `inset(${oRect.top}px ${innerWidth - oRect.right}px ${Math.max(0, innerHeight - oRect.bottom)}px ${oRect.left}px round 14px)` },
      { clipPath: 'inset(0px 0px 0px 0px round 0px)' },
    ]
  }
  const iTime = bCard.value ? 160 : bOpening ? 380 : 260
  return oDialog.value
    .animate(bOpening ? aFrames : aFrames.reverse(), { duration: iTime, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: bOpening ? 'none' : 'forwards' })
    .finished.catch(() => undefined)
}

/* All in one go: iOS only brings up the keyboard inside the tap */
function open(oFrom: HTMLElement): void {
  if (oDialog.value?.open) return
  oOpener = oFrom
  sSearch.value = ''
  bShown.value = true
  bCard.value = matchMedia('(min-width: 720px) and (pointer: fine)').matches
  fitToKeyboard()
  followKeyboard(true)
  oDialog.value!.showModal()
  oInput.value!.focus({ preventScroll: true })
  void unfold(true)
}
async function close(): Promise<void> {
  if (bLeaving || !oDialog.value?.open) return
  bLeaving = true
  hideKeyboard()
  await unfold(false)
  followKeyboard(false)
  oDialog.value?.close()
  oDialog.value?.getAnimations().forEach((oAnimation) => oAnimation.cancel())
  bShown.value = false
  bLeaving = false
  oEmit('closed')
}
function hideKeyboard(): void {
  if (!bCard.value || bLeaving) oInput.value?.blur()
}

/** Without this, iOS drags the whole page when the finger is not on a list that scrolls. */
const holdPage = (oEvent: TouchEvent): void => {
  const oList = (oEvent.target as HTMLElement).closest('.rows-list')
  if ((!oList || oList.scrollHeight <= oList.clientHeight) && oEvent.cancelable) oEvent.preventDefault()
}
const onKey = (oEvent: KeyboardEvent): void => {
  if (oEvent.key === 'Escape') {
    // Closes the search, not the whole form
    oEvent.preventDefault()
    oEvent.stopPropagation()
    return void close()
  }
  oEmit('key', oEvent)
}
onBeforeUnmount(() => followKeyboard(false))
defineExpose({ open, close, hideKeyboard })
</script>

<template>
  <dialog ref="oDialog" class="finder" :class="{ 'finder--card': bCard }" :aria-label="oProps.label" @cancel.prevent.stop="close" @touchmove="holdPage" @click.self="close">
    <div class="finder-view">
      <div class="finder-bar">
        <div class="finder-box">
          <AppIcon name="search" :size="20" />
          <input
            ref="oInput" v-model="sSearch" class="input" type="text" role="combobox" :aria-label="label" aria-autocomplete="list" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"
            :placeholder="placeholder" :aria-expanded="bShown" :aria-controls="listId" :aria-activedescendant="activeId" @keydown="onKey"
          />
          <button v-if="sSearch" type="button" class="finder-clear" aria-label="Vaciar búsqueda" @pointerdown.prevent @click="sSearch = ''"><AppIcon name="close" :size="18" /></button>
        </div>
        <button type="button" class="finder-cancel" @pointerdown.prevent @click="close">Cancelar</button>
      </div>
      <slot v-if="bShown" />
    </div>
  </dialog>
</template>

<style scoped>
.finder { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: var(--paper); color: var(--ink); overflow: clip; font-size: 1rem; font-weight: 400; font-stretch: 100%; line-height: 1.45; text-align: left; }
.finder::backdrop { background: none; }
.finder-view {
  position: absolute; inset: var(--view-top, 0px) 0 auto; height: var(--view-height, 100%); max-width: 640px; margin-inline: auto;
  display: flex; flex-direction: column;
}
.finder-view > :deep(.rows) { flex: 1; }
.finder-bar { flex: none; display: flex; align-items: center; gap: 4px; padding: calc(10px + env(safe-area-inset-top)) 6px 6px var(--edge); }
.finder-box { position: relative; flex: 1; }
.finder-box .input { padding: 0 48px 0 42px; text-overflow: ellipsis; }
.finder-box > svg { position: absolute; left: 13px; top: 50%; translate: 0 -50%; color: var(--ink-soft); pointer-events: none; }
.finder-clear { position: absolute; right: 2px; top: 50%; translate: 0 -50%; width: 44px; height: 44px; display: grid; place-items: center; color: var(--ink-soft); }
.finder-cancel { flex: none; min-height: 44px; padding: 0 12px; font-weight: 600; color: var(--focus); }
.finder--card { background: var(--scrim); }
.finder--card .finder-view { inset: 12vh 0 auto; height: min(560px, 76vh); max-width: 480px; border-radius: 20px; background: var(--paper); overflow: clip; }
</style>
