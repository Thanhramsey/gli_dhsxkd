<script setup lang="ts">
import { computed, ref, watch } from 'vue'

defineProps<{ disabled?: boolean }>()
const model = defineModel<string>({ required: true })
const open = ref(false)
const year = ref(new Date().getFullYear())
const month = ref(new Date().getMonth())
const view = ref<'month' | 'months' | 'year'>('months')
const label = computed(() => model.value ? `Tháng ${Number(model.value.slice(5))}/${model.value.slice(0, 4)}` : 'Chọn tháng')
watch(open, value => {
  if (!value) return
  year.value = model.value ? Number(model.value.slice(0, 4)) : new Date().getFullYear()
  month.value = model.value ? Number(model.value.slice(5)) - 1 : new Date().getMonth()
  view.value = 'months'
})
function select(value: number) {
  model.value = `${year.value}-${String(value + 1).padStart(2, '0')}`
  open.value = false
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false">
    <template #activator="{ props: activatorProps }"><v-text-field v-bind="activatorProps" :model-value="label" label="Tháng báo cáo" prepend-inner-icon="mdi-calendar-month-outline" variant="outlined" density="compact" hide-details readonly :disabled="disabled" /></template>
    <v-date-picker :month="month" :year="year" v-model:view-mode="view" hide-header color="primary" @update:month="select" @update:year="year = $event" />
  </v-menu>
</template>
