<script setup lang="ts">
import { computed, ref } from 'vue'

defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<string>({ required: true })
const open = ref(false)
const selectedDate = computed(() => {
  if (!model.value) return null
  const [year, month, day] = model.value.split('-').map(Number)
  return new Date(year!, month! - 1, day!)
})
const labelValue = computed(() => model.value ? model.value.split('-').reverse().join('/') : '')
function select(value: unknown) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return
  model.value = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  open.value = false
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" :disabled="disabled">
    <template #activator="{ props: activatorProps }">
      <v-text-field v-bind="activatorProps" :model-value="labelValue" :label="label" prepend-inner-icon="mdi-calendar-month-outline" variant="outlined" density="compact" hide-details readonly :disabled="disabled" />
    </template>
    <v-date-picker :key="model" :model-value="selectedDate" hide-header color="primary" :first-day-of-week="1" @update:model-value="select" />
  </v-menu>
</template>
