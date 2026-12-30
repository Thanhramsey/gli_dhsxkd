<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TerritoryMapChart from './charts/TerritoryMapChart.vue'
import geometry from '../assets/gia-lai-service-centers.json'
import { bscAreaKey } from '../utils/bsc'
import { cnttMoney, cnttMoneyScale, cnttSummaries } from '../utils/business-cntt'
import { huuMapBands, huuNumber as fmt } from '../utils/huu-tuyen'
import type { BusinessCnttRow } from '../types/business-cntt'
import type { TerritoryMapArea } from '../types/territory-map'

const props = defineProps<{ modelValue: boolean; rows: BusinessCnttRow[]; period: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; select: [key: string] }>()
const open = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const selected = ref<string | null>(null)
const regions = geometry.features.map(feature => feature.properties)
const units = computed(() => cnttSummaries(props.rows, 'unit'))
const regionFor = (name: string) => regions.find(region => region.centerKey === bscAreaKey(name))
// Ambiguous multiple development units sharing one area are listed, never silently merged or overwritten.
const mapped = computed(() => units.value.filter(unit => {
  const region = regionFor(unit.name)
  return region && units.value.filter(other => regionFor(other.name)?.centerKey === region.centerKey).length === 1
}))
const unmapped = computed(() => units.value.filter(unit => !mapped.value.some(item => item.key === unit.key)))
const focused = computed(() => units.value.find(unit => unit.key === selected.value) ?? mapped.value[0])
const bands = computed(() => huuMapBands(mapped.value.map(unit => unit.revenue)))
const legendScale = computed(() => cnttMoneyScale(bands.value.map(band => band.max)))
const color = (amount: number | null | undefined) => amount == null ? '#8193a3' : bands.value.find(band => amount <= band.max)?.color ?? '#8193a3'
const areas = computed<TerritoryMapArea[]>(() => regions.map(region => {
  const unit = mapped.value.find(item => regionFor(item.name)?.centerKey === region.centerKey)
  return { id: region.centerKey, featureName: region.name, label: region.displayName,
    labelPoint: [region.labelPoint[0]!, region.labelPoint[1]!] as [number, number], color: color(unit?.revenue),
    tooltipTitle: unit?.name ?? region.displayName, tooltipLines: unit ? [
      { label: 'Doanh thu', value: cnttMoney(unit.revenue).text },
      { label: 'Trả trước', value: cnttMoney(unit.prepaidRevenue).text },
      { label: 'Thiết bị', value: cnttMoney(unit.equipmentRevenue).text },
      { label: 'Hồ sơ phát sinh', value: fmt(unit.count) },
    ] : [{ label: 'Số liệu', value: 'Chưa có đơn vị khớp ranh giới' }] }
}))
function selectArea(id: string | null) { if (id) selected.value = mapped.value.find(item => regionFor(item.name)?.centerKey === id)?.key ?? selected.value }
watch(() => props.rows, () => { selected.value = null })
</script>

<template>
  <v-dialog v-model="open" max-width="1780" scrollable><v-card class="cntt-map-dialog">
    <v-card-title class="cntt-map-header"><v-avatar color="primary" variant="tonal" rounded="sm"><v-icon icon="mdi-map-marker-radius-outline" /></v-avatar><div><small>ĐIỀU HÀNH KINH DOANH · CNTT</small><h2>Doanh thu theo đơn vị phát triển</h2><p>{{ period }}</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng bản đồ" @click="open = false" /></v-card-title>
    <v-card-text>
      <v-alert type="info" variant="tonal" class="mb-4">Bản đồ thể hiện đơn vị phát triển có tên khớp địa bàn; nguồn không trả địa bàn thuê bao. {{ unmapped.length ? `${unmapped.length} đơn vị chưa gắn ranh giới vẫn được liệt kê bên phải.` : '' }}</v-alert>
      <div class="cntt-map-layout"><div class="cntt-panel cntt-map-surface"><TerritoryMapChart map-name="gia-lai-business-cntt" :geo-json="geometry" :areas="areas" :selected-area-id="focused ? regionFor(focused.name)?.centerKey : null" @select="selectArea" />
        <div class="cntt-map-legend"><strong>Doanh thu ({{ legendScale.unit }}) · Thấp → Cao</strong><span v-for="band in bands" :key="band.max"><i :style="{ background: band.color }" />{{ band.min == null ? `≤ ${fmt(band.max / legendScale.divisor)}` : `> ${fmt(band.min / legendScale.divisor)} – ${fmt(band.max / legendScale.divisor)}` }}</span><span><i style="background:#8193a3" />Chưa có dữ liệu</span></div>
      </div><aside class="cntt-panel cntt-map-side"><h3>Đơn vị phát triển</h3><div v-if="focused" class="cntt-map-focus"><strong>{{ focused.name }}</strong><v-row class="mt-2"><v-col v-for="item in [{ label: 'Doanh thu', value: focused.revenue }, { label: 'Trả trước', value: focused.prepaidRevenue }, { label: 'Thiết bị', value: focused.equipmentRevenue }]" :key="item.label" cols="12" sm="4"><small>{{ item.label }}</small><b>{{ cnttMoney(item.value).amount }}</b><small>{{ cnttMoney(item.value).unit }}</small></v-col></v-row><v-btn color="primary" variant="tonal" size="small" prepend-icon="mdi-table-search" class="mt-2" @click="emit('select', focused.key); open = false">Xem chi tiết đơn vị</v-btn></div>
        <v-list class="cntt-map-list" bg-color="transparent"><v-list-item v-for="(item, index) in units" :key="item.key" :active="focused?.key === item.key" @click="selected = item.key"><template #prepend><v-chip label size="small" color="primary" class="mr-2">#{{ index + 1 }}</v-chip></template><v-list-item-title>{{ item.name }}</v-list-item-title><v-list-item-subtitle v-if="unmapped.some(unit => unit.key === item.key)">Chưa gắn ranh giới</v-list-item-subtitle><template #append><strong>{{ cnttMoney(item.revenue).amount }} {{ cnttMoney(item.revenue).shortUnit }}</strong></template></v-list-item></v-list><small>Thứ tự theo doanh thu</small>
      </aside></div>
    </v-card-text>
  </v-card></v-dialog>
</template>

<style scoped>
.cntt-map-dialog{border-radius:5px!important}.cntt-map-header{display:flex;align-items:center;gap:14px;padding:18px 20px;background:rgba(var(--v-theme-primary),.12);border-bottom:1px solid rgba(var(--v-border-color),.15);white-space:normal}.cntt-map-header small{font-size:11px;color:rgb(var(--v-theme-primary));font-weight:750}.cntt-map-header h2{font-size:20px;font-weight:750}.cntt-map-header p{font-size:12px;opacity:.7;margin-top:4px}.cntt-map-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(330px,1fr);gap:18px}.cntt-map-surface{background:rgba(var(--v-theme-primary),.04);padding:14px;min-width:0}.cntt-map-surface>.echarts{height:540px}.cntt-map-legend{display:flex;gap:10px 16px;flex-wrap:wrap;font-size:12px;padding:12px;background:rgb(var(--v-theme-surface));border-radius:5px}.cntt-map-legend>strong{flex-basis:100%}.cntt-map-legend span{display:inline-flex;align-items:center;gap:7px}.cntt-map-legend i{width:12px;height:12px;border-radius:2px}.cntt-map-side{padding:16px;min-width:0}.cntt-map-side h3{font-size:17px;margin-bottom:12px}.cntt-map-focus{padding:16px;background:rgba(var(--v-theme-primary),.09);border-radius:5px}.cntt-map-focus small{display:block;font-size:11px;opacity:.7}.cntt-map-focus b{display:block;font-size:17px;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums;margin:6px 0}.cntt-map-list{max-height:340px;overflow:auto;margin-top:10px}.cntt-map-list :deep(.v-list-item-title){font-size:12px;font-weight:650;white-space:normal}.cntt-map-list strong{font-size:12px;color:rgb(var(--v-theme-primary));margin-left:8px}.cntt-map-side>small{font-size:11px;opacity:.65}@media(max-width:1000px){.cntt-map-layout{grid-template-columns:1fr}.cntt-map-surface>.echarts{height:400px}}
</style>
