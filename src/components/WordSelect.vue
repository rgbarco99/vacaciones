<script setup lang="ts" generic="T extends string | number">
/* A word inside a sentence that opens a list. Where people touch the screen it is the list
   of the system, which on phones and tablets is the best there is. With a mouse, the one of
   the browser looks out of place: this one hangs from the word, and a single highlight
   slides from option to option. */
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import AppIcon from './AppIcon.vue'

const oProps = defineProps<{ options: { value: T; label: string; note?: string }[]; label: string }>()
const sModel = defineModel<T>({ required: true })

const bTouch = matchMedia('(pointer: coarse)').matches
const sId = useId()
const oRoot = ref<HTMLElement>()
const oList = ref<HTMLElement>()
const bOpen = ref(false)
const iActive = ref(0)
const oPlace = ref<{ right: boolean; height: number }>({ right: false, height: 396 })

const iChosen = computed(() => Math.max(0, oProps.options.findIndex((oOption) => oOption.value === sModel.value)))
const sShown = computed(() => oProps.options[iChosen.value]?.label ?? '')

const onOutside = (oEvent: PointerEvent): void => {
  if (!oRoot.value?.contains(oEvent.target as Node)) close()
}
const showActive = (): void => void nextTick(() => oList.value?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }))

const open = async (): Promise<void> => {
  iActive.value = iChosen.value
  bOpen.value = true
  document.addEventListener('pointerdown', onOutside)
  await nextTick()
  // Inside the window and inside the panel
  const oWord = (oRoot.value as HTMLElement).getBoundingClientRect()
  const oRoom = (oRoot.value as HTMLElement).closest('p')?.getBoundingClientRect()
  oPlace.value = { right: oWord.left + (oList.value?.offsetWidth ?? 0) > (oRoom?.right ?? innerWidth), height: Math.max(150, Math.min(396, innerHeight - oWord.bottom - 24)) }
  showActive()
}
function close(): void {
  bOpen.value = false
  document.removeEventListener('pointerdown', onOutside)
}
const choose = (iIndex: number): void => {
  sModel.value = oProps.options[iIndex].value
  close()
}

/* Typing goes to the option that starts like that: "2", "25" */
let sTyped = ''
let iTypedTimer: ReturnType<typeof setTimeout> | undefined
const onType = (sKey: string): void => {
  clearTimeout(iTypedTimer)
  iTypedTimer = setTimeout(() => (sTyped = ''), 700)
  sTyped += sKey.toLowerCase()
  const find = (sStart: string): number => oProps.options.findIndex((oOption) => oOption.label.toLowerCase().split(' ').some((sWord) => sWord.startsWith(sStart)))
  const iFound = find(sTyped)
  if (iFound >= 0) iActive.value = iFound
}

const onKey = (oEvent: KeyboardEvent): void => {
  const iLast = oProps.options.length - 1
  if (!bOpen.value) {
    if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(oEvent.key)) return
    oEvent.preventDefault()
    return void open()
  }
  const mMoves: Record<string, number> = { ArrowDown: Math.min(iLast, iActive.value + 1), ArrowUp: Math.max(0, iActive.value - 1), Home: 0, End: iLast }
  if (oEvent.key in mMoves) iActive.value = mMoves[oEvent.key]
  else if (oEvent.key === 'Enter' || oEvent.key === ' ') choose(iActive.value)
  else if (oEvent.key === 'Escape') close()
  else if (oEvent.key.length === 1 && !oEvent.ctrlKey && !oEvent.metaKey) onType(oEvent.key)
  else return
  oEvent.preventDefault()
  showActive()
}
onBeforeUnmount(close)
</script>

<template>
  <span ref="oRoot" class="word">
    <template v-if="bTouch">
      <b>{{ sShown }}</b>
      <select v-model="sModel" :aria-label="label"><option v-for="oOption in options" :key="oOption.value" :value="oOption.value">{{ oOption.label }}{{ oOption.note ? `, ${oOption.note}` : '' }}</option></select>
    </template>
    <template v-else>
      <button
        type="button" role="combobox" aria-haspopup="listbox" :aria-label="`${label}: ${sShown}`" :aria-expanded="bOpen" :aria-controls="`${sId}-list`" :aria-activedescendant="bOpen ? `${sId}-${iActive}` : undefined"
        @click="bOpen ? close() : open()" @keydown="onKey" @blur="close"
      ><b>{{ sShown }}</b><AppIcon name="chevron" :size="18" /></button>
      <Transition name="hang">
        <span v-if="bOpen" :id="`${sId}-list`" ref="oList" class="word-list" :class="{ 'is-right': oPlace.right }" role="listbox" :aria-label="label" :style="{ maxHeight: `${oPlace.height}px` }">
          <span class="word-glow" :style="{ transform: `translateY(${iActive * 100}%)` }"></span>
          <span
            v-for="(oOption, iIndex) in options" :id="`${sId}-${iIndex}`" :key="oOption.value" class="word-option" :class="{ 'is-active': iIndex === iActive }" role="option" :aria-selected="iIndex === iChosen"
            @pointermove="iActive = iIndex" @pointerdown.prevent @click="choose(iIndex)"
          >
            <span>{{ oOption.label }}<small v-if="oOption.note">{{ oOption.note }}</small></span>
            <AppIcon v-if="iIndex === iChosen" name="check" :size="18" />
          </span>
        </span>
      </Transition>
    </template>
  </span>
</template>

<style scoped>
.word { position: relative; display: inline-block; line-height: 1.35; border-bottom: 2px solid var(--word-line); white-space: nowrap; }
.word b { font-weight: 720; }
.word select { position: absolute; inset: -6px 0; width: 100%; font-size: 1rem; opacity: 0; cursor: pointer; appearance: none; }
.word:has(select:focus-visible) { outline: 3px solid var(--focus); outline-offset: 3px; border-radius: 2px; }
.word > button { display: inline-flex; align-items: center; gap: 1px; line-height: inherit; }
.word > button svg { margin-right: -4px; color: var(--ink-soft); transition: transform var(--time-snappy) var(--ease-snappy); }
.word > button[aria-expanded='true'] svg { transform: rotate(180deg); }
.word-list {
  --row: 42px;
  position: absolute; z-index: 6; left: -14px; top: calc(100% + 10px); display: block; min-width: 176px; padding: 6px; overflow-y: auto; overscroll-behavior: contain;
  border-radius: 16px; background: var(--paper); box-shadow: 0 0 0 1px var(--line), 0 18px 44px -14px rgb(20 22 58 / 0.42);
  font-size: 1rem; line-height: 1.3; transform-origin: 34px top; scrollbar-width: thin;
}
.word-list.is-right { left: auto; right: -14px; transform-origin: calc(100% - 34px) top; }
.word-option { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 18px; height: var(--row); padding: 0 12px; cursor: pointer; font-weight: 520; }
.word-option[aria-selected='true'] { font-weight: 680; }
.word-option small { margin-left: 8px; font-size: 0.875rem; font-weight: 480; color: var(--ink-soft); }
.word-option svg { flex: none; color: var(--focus); }
.word-glow { position: absolute; inset: 6px 6px auto; height: var(--row); border-radius: 11px; background: color-mix(in srgb, var(--focus) 13%, var(--paper)); transition: transform 200ms var(--ease-soft); }
.hang-enter-active { transition: transform 260ms var(--ease-snappy), opacity 120ms; }
.hang-leave-active { transition: transform 130ms ease-in, opacity 130ms; }
.hang-enter-from, .hang-leave-to { transform: scale(0.94) translateY(-8px); opacity: 0; }
</style>
