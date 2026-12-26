<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import HoldButton from './HoldButton.vue'
import SegmentedControl from './SegmentedControl.vue'
import type { CalendarEvent, EventKind } from '../domain/types'

const oProps = defineProps<{ event: Omit<CalendarEvent, 'updatedAt'>; isNew: boolean }>()
const oEmit = defineEmits<{ save: [oEvent: Omit<CalendarEvent, 'updatedAt'>]; remove: [] }>()

const oForm = reactive({ ...oProps.event })
const sError = ref('')
const aKinds: { value: EventKind; label: string }[] = [{ value: 'company', label: 'Empresa' }, { value: 'personal', label: 'Personal' }]
const iDays = computed(() => Math.round((Date.parse(oProps.event.to) - Date.parse(oProps.event.from)) / 86_400_000))
// Moving the start takes the end with it
watch(() => oForm.from, (sFrom) => {
  if (sFrom && (!oForm.to || oForm.to < sFrom)) oForm.to = new Date(Date.parse(sFrom) + iDays.value * 86_400_000).toISOString().slice(0, 10)
})

const save = (): void => {
  sError.value = !oForm.title.trim() ? 'Ponle un nombre para reconocerlo en el calendario.' : !oForm.from || !oForm.to ? 'Faltan las fechas.' : oForm.to < oForm.from ? 'Termina antes de empezar.' : ''
  if (!sError.value) oEmit('save', { ...oForm, title: oForm.title.trim() })
}
</script>

<template>
  <form class="event-form" @submit.prevent="save">
    <SegmentedControl v-model="oForm.kind" :options="aKinds" label="De quién es" />
    <label class="field"><span>Qué es</span><input v-model="oForm.title" class="input" maxlength="80" :placeholder="oForm.kind === 'company' ? 'Entrega, viaje, cierre…' : 'Boda, médico, mudanza…'" enterkeyhint="done" /></label>
    <div class="pair">
      <label class="field"><span>Desde</span><input v-model="oForm.from" class="input" type="date" /></label>
      <label class="field"><span>Hasta</span><input v-model="oForm.to" class="input" type="date" :min="oForm.from" /></label>
    </div>
    <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
    <div class="actions">
      <HoldButton v-if="!isNew" @confirm="oEmit('remove')" />
      <button type="submit" class="button button--main">{{ isNew ? 'Añadir evento' : 'Guardar evento' }}</button>
    </div>
  </form>
</template>

<style scoped>
.event-form { display: grid; gap: 18px; }
.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.actions { display: flex; gap: 10px; }
.actions .button--main { flex: 1; min-height: 54px; }
</style>
