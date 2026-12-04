<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { BscReport, BscUnit } from '../types/bsc'
import type { TerritoryMapArea } from '../types/territory-map'
import { bscApi } from '../api/bsc.api'
import { getAuthErrorMessage } from '../api/auth.api'
import { bscAreaKey, bscNumber as fmt, bscRankColor } from '../utils/bsc'
import TerritoryMapChart from './charts/TerritoryMapChart.vue'
import ReportMonthPicker from './ReportMonthPicker.vue'
import geometry from '../assets/gia-lai-service-centers.json'

const props = defineProps<{ report: BscReport }>()
const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{ selectUnit: [code: string, month: string] }>()
const local = ref(props.report)
const month = ref('')
const group = ref('TTVT')
const selected = ref<string | null>(null)
const hovered = ref<string | null>(null)
const loading = ref(false)
const error = ref('')
let version = 0
let hoverTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(hoverTimer))
const regions = geometry.features.map(feature => feature.properties)
const units = computed(() => local.value.units.filter(unit => unit.group === group.value && regions.some(region => region.centerKey === bscAreaKey(unit.name))))
const focused = computed(() => units.value.find(unit => unit.code === (hovered.value ?? selected.value)) ?? units.value[0])
const regionFor = (unit: BscUnit) => regions.find(region => region.centerKey === bscAreaKey(unit.name))
const selectedArea = computed(() => { const unit = units.value.find(unit => unit.code === selected.value); return unit ? regionFor(unit)?.centerKey : null })
const areas = computed<TerritoryMapArea[]>(() => regions.map(region => {
  const unit = units.value.find(unit => bscAreaKey(unit.name) === region.centerKey)
  return { id: region.centerKey, featureName: region.name, label: region.displayName,
    labelPoint: region.labelPoint as [number, number], color: unit ? bscRankColor(unit, local.value.units) : '#8193a3',
    tooltipTitle: unit?.name ?? region.displayName,
    tooltipLines: unit ? [{ label: 'Tổng điểm BSC', value: fmt(unit.score) }, { label: 'Hạng chung', value: fmt(unit.rank) }, { label: 'Số KPI', value: String(unit.count) }]
      : [{ label: 'BSC', value: 'Chưa có dữ liệu' }] }
}))
function hover(area: string | null) {
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => { hovered.value = area ? units.value.find(unit => bscAreaKey(unit.name) === area)?.code ?? null : null }, area ? 70 : 200)
}
function select(area: string) { selected.value = units.value.find(unit => bscAreaKey(unit.name) === area)?.code ?? null }
watch(open, value => {
  ++version
  clearTimeout(hoverTimer)
  if (value) { local.value = props.report; month.value = props.report.month; group.value = 'TTVT'; selected.value = null; hovered.value = null; error.value = ''; loading.value = false }
})
async function changeMonth(value: string) {
  const request = ++version
  loading.value = true; error.value = ''; selected.value = null; hovered.value = null
  clearTimeout(hoverTimer)
  local.value = { month: value, rows: [], units: [], updatedAt: null }
  try { const report = await bscApi.report(value); if (request === version && open.value) local.value = report }
  catch (cause) { if (request === version) error.value = getAuthErrorMessage(cause) }
  finally { if (request === version) loading.value = false }
}
watch(group, () => { clearTimeout(hoverTimer); selected.value = null; hovered.value = null })
</script>

<template>
  <v-dialog v-model="open" width="96vw" max-width="1800" scrollable>
    <v-card class="bsc-map">
      <v-card-title class="map-header"><v-avatar color="primary" variant="tonal" rounded="sm"><v-icon icon="mdi-map-marker-radius-outline" /></v-avatar><div><small>BSC TẬP THỂ</small><h2>Bản đồ điểm BSC · {{ group }}</h2><p>{{ month.slice(5) }}/{{ month.slice(0, 4) }} · Xếp hạng chung toàn bộ đơn vị</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng bản đồ" @click="open = false" /></v-card-title>
      <v-card-text>
        <v-row class="mb-2"><v-col cols="12" md="6"><ReportMonthPicker v-model="month" :disabled="loading" @update:model-value="changeMonth" /></v-col><v-col cols="12" md="6"><v-select v-model="group" :items="['TTVT', 'VNPT']" label="Khối đơn vị" variant="outlined" density="compact" hide-details /></v-col></v-row>
        <v-progress-linear v-if="loading" indeterminate color="primary" />
        <v-alert v-if="error" type="error" variant="tonal" class="mb-3">{{ error }}</v-alert>
        <div v-else class="map-layout" :class="{ 'is-loading': loading }">
          <div class="map-panel"><TerritoryMapChart class="map-chart" map-name="gia-lai-bsc" :geo-json="geometry" :areas="areas" :selected-area-id="selectedArea" @select="select" @hover="hover" /><div class="map-legend"><span><i style="background:#1674c6" />Top 3</span><span><i style="background:#20984f" />Các hạng khác</span><span><i style="background:#d5424b" />3 hạng cuối</span><span><i style="background:#8193a3" />Chưa có điểm</span></div></div>
          <aside class="map-side"><h3>Điểm BSC theo địa bàn</h3><div v-if="focused" class="map-focus"><strong>{{ focused.name }}</strong><v-row class="mt-1"><v-col cols="6"><small>Tổng điểm BSC</small><b>{{ fmt(focused.score) }}</b></v-col><v-col cols="6"><small>Hạng chung</small><b :style="{ color: bscRankColor(focused, local.units) }">{{ fmt(focused.rank) }}</b></v-col></v-row><small>{{ focused.count }} KPI · Trọng số {{ fmt(focused.weight == null ? null : focused.weight * 100) }}%</small><v-btn class="mt-3" size="small" variant="tonal" color="primary" prepend-icon="mdi-table-search" @click="emit('selectUnit', focused.code, month); open = false">Xem chi tiết đơn vị</v-btn></div>
            <v-list bg-color="transparent" class="map-unit-list"><v-list-item v-for="unit in units" :key="unit.code" :active="focused?.code === unit.code" rounded="sm" @click="selected = unit.code; hovered = null"><template #prepend><v-chip size="small" color="primary" label class="mr-2">#{{ unit.rank ?? '—' }}</v-chip></template><v-list-item-title>{{ unit.name }}</v-list-item-title><v-list-item-subtitle>{{ unit.count }} KPI</v-list-item-subtitle><template #append><strong :style="{ color: bscRankColor(unit, local.units) }">{{ fmt(unit.score) }}</strong></template></v-list-item></v-list>
            <v-alert v-if="!units.length" type="info" variant="tonal">Chưa có dữ liệu {{ group }} trong tháng này.</v-alert>
          </aside>
        </div>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.bsc-map{border-radius:5px!important}.map-header{display:flex;align-items:center;gap:14px;padding:18px 20px;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 12%,rgb(var(--v-theme-surface)))}.map-header small{font-size:11px;color:rgb(var(--v-theme-primary));font-weight:700;letter-spacing:.08em}.map-header h2{font-size:19px;margin:3px 0}.map-header p{font-size:12px;opacity:.7}.map-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(310px,1fr);gap:18px}.map-panel,.map-side{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px;box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)}.map-panel{background:color-mix(in srgb,rgb(var(--v-theme-primary)) 5%,rgb(var(--v-theme-surface)));padding:12px}.map-chart{height:65vh;min-height:380px}.map-side{padding:16px}.map-side h3{font-size:16px;margin-bottom:12px}.map-focus{padding:14px;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 10%,rgb(var(--v-theme-surface)));border:1px solid rgba(var(--v-theme-primary),.18);border-radius:5px;min-height:175px}.map-focus small,.map-focus b{display:block}.map-focus small{font-size:11px;opacity:.75}.map-focus b{font-size:22px;margin-top:4px}.map-unit-list{max-height:43vh;overflow-y:auto}.map-unit-list :deep(.v-list-item-title){font-size:13px;font-weight:650}.map-unit-list :deep(.v-list-item-subtitle){font-size:11px}.map-legend{display:flex;justify-content:space-around;flex-wrap:wrap;gap:12px;padding:16px;background:rgb(var(--v-theme-surface));font-size:12px;border-radius:5px}.map-legend span{display:flex;gap:7px;align-items:center}.map-legend i{width:11px;height:11px;border-radius:2px}.is-loading{opacity:.5;pointer-events:none}@media(max-width:950px){.map-layout{grid-template-columns:1fr}.map-chart{height:50vh}}
</style>
