<script setup lang="ts">
/* The rows of a search on the whole screen. */
import { computed, ref, watch } from 'vue'

export interface Row {
  key: string
  title: string
  detail: string
}
const oProps = defineProps<{ id: string; rows: Row[]; active: number; caption: string; name: string; source: string }>()
const oEmit = defineEmits<{ choose: [sKey: string]; scrolled: [] }>()

const oListComponent = ref<{ $el: HTMLElement }>()
const oList = computed(() => oListComponent.value?.$el)
watch(() => oProps.rows, () => oList.value?.scrollTo({ top: 0 }))
watch(() => oProps.active, () => oList.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })
const onScroll = (): void => {
  if (oProps.active < 0 && (oList.value?.scrollTop ?? 0) > 12) oEmit('scrolled')
}
</script>

<template>
  <div class="rows">
    <p class="rows-top hint" role="status">{{ caption }}</p>
    <TransitionGroup :id="`${id}-list`" ref="oListComponent" tag="ul" name="glide" role="listbox" :aria-label="name" class="rows-list" @scroll.passive="onScroll">
      <li v-for="(oRow, iIndex) in rows" :id="`${id}-${iIndex}`" :key="oRow.key" role="option" :aria-selected="iIndex === active" @pointerdown.prevent @click="oEmit('choose', oRow.key)">
        <b>{{ oRow.title }}</b><span>{{ oRow.detail }}</span>
      </li>
    </TransitionGroup>
    <p class="rows-source">{{ source }}</p>
  </div>
</template>

<style scoped>
.rows { display: flex; flex-direction: column; min-height: 0; }
.rows-top { flex: none; padding: 9px var(--edge) 10px; border-bottom: 1px solid var(--line); }
.rows-list { position: relative; flex: 1; min-height: 0; list-style: none; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; }
.rows-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; align-items: baseline; min-height: 48px; padding: 12px var(--edge); cursor: pointer; background: var(--paper); }
.rows-list li + li { border-top: 1px solid var(--line); }
.rows-list li[aria-selected='true'], .rows-list li:active { background: var(--hover); }
.rows-list b { font-weight: 620; }
.rows-list span { font-size: 0.9375rem; color: var(--ink-soft); }
.rows-source { flex: none; padding: 6px var(--edge) calc(7px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); font-size: 0.75rem; color: var(--ink-soft); }
.glide-move { transition: transform 260ms var(--ease-soft); }
.glide-enter-active { transition: opacity 160ms; }
.glide-enter-from { opacity: 0; }
@media (hover: hover) and (pointer: fine) { .rows-list li:hover { background: var(--hover); } }
</style>
