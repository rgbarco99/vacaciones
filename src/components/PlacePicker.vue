<script setup lang="ts">
/* The town where one works, inside a sentence. Any of the 8,132 of Spain. */
import { computed, ref, useId, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import FinderDialog from './FinderDialog.vue'
import RowsList from './RowsList.vue'
import { loadTowns, searchTowns, sTownsState } from '../lib/holidays'
import type { Place } from '../domain/types'

const oPlace = defineModel<Place>({ required: true })
const sId = useId()
const sSearch = ref('')
const iActive = ref(-1)
const oFinder = ref<InstanceType<typeof FinderDialog>>()

const aFound = computed(() => (sTownsState.value === 'ready' ? searchTowns(sSearch.value) : []))
const aRows = computed(() => aFound.value.map((oTown) => ({ key: oTown.ine, title: oTown.name, detail: oTown.province === oTown.name ? '' : oTown.province })))
const sCaption = computed(() => {
  if (sTownsState.value === 'failed') return 'No se ha podido descargar la lista de municipios. Comprueba la conexión y vuelve a abrirla.'
  if (sTownsState.value !== 'ready') return 'Descargando los municipios…'
  return sSearch.value.trim() ? (aRows.value.length ? 'Elige tu municipio' : 'Ningún municipio se llama así') : 'Capitales. Escribe para buscar cualquier otro'
})
watch(sSearch, () => (iActive.value = sSearch.value.trim() ? 0 : -1))

const open = (oEvent: MouseEvent): void => {
  void loadTowns()
  oFinder.value?.open(oEvent.currentTarget as HTMLElement)
}
const choose = (sIne: string): void => {
  const oTown = aFound.value.find((oItem) => oItem.ine === sIne)
  if (oTown) oPlace.value = { ine: oTown.ine, name: oTown.name, region: oTown.region }
  void oFinder.value?.close()
}
const onKey = (oEvent: KeyboardEvent): void => {
  const iStep = { ArrowDown: 1, ArrowUp: -1 }[oEvent.key]
  if (iStep) iActive.value = Math.min(aRows.value.length - 1, Math.max(0, iActive.value + iStep))
  else if (oEvent.key === 'Enter' && aRows.value[iActive.value]) choose(aRows.value[iActive.value].key)
  else return
  oEvent.preventDefault()
}
</script>

<template>
  <span class="place">
    <button type="button" class="place-word" :aria-label="`Municipio: ${oPlace.name}`" @click="open"><b>{{ oPlace.name }}</b><AppIcon name="chevron" :size="18" /></button>
    <FinderDialog ref="oFinder" v-model:search="sSearch" label="Municipio donde trabajas" placeholder="Valencia, Getafe, Bilbao…" :list-id="`${sId}-list`" :active-id="iActive >= 0 ? `${sId}-${iActive}` : undefined" @key="onKey">
      <RowsList :id="sId" :rows="aRows" :active="iActive" :caption="sCaption" name="Municipios" source="Municipios del INE, por festivos.io (CC BY 4.0)" @choose="choose" @scrolled="oFinder?.hideKeyboard()" />
    </FinderDialog>
  </span>
</template>

<style scoped>
.place-word { display: inline-flex; align-items: center; gap: 1px; line-height: 1.35; border-bottom: 2px solid var(--word-line); text-align: left; }
.place-word b { font-weight: 720; }
.place-word svg { margin-right: -4px; color: var(--ink-soft); }
</style>
