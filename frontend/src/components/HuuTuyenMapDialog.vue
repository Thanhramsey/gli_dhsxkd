<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TerritoryMapChart from './charts/TerritoryMapChart.vue'
import geometry from '../assets/gia-lai-service-centers.json'
import { bscAreaKey } from '../utils/bsc'
import { huuMapBands, huuNumber as fmt, huuSummaries } from '../utils/huu-tuyen'
import type { HuuTuyenRow } from '../types/huu-tuyen'
import type { TerritoryMapArea } from '../types/territory-map'

const props = defineProps<{ modelValue: boolean; rows: HuuTuyenRow[]; period: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; select: [code: string] }>()
const open = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const metric = ref<'count' | 'charge'>('count')
const selected = ref<string | null>(null)
const hovered = ref<string | null>(null)
let hoverTimer: ReturnType<typeof setTimeout> | undefined
const regions = geometry.features.map(feature => feature.properties)
const units = computed(() => huuSummaries(props.rows, 'territory').sort((a, b) => (b[metric.value] ?? -Infinity) - (a[metric.value] ?? -Infinity)))
const regionFor = (name: string) => regions.find(region => region.centerKey === bscAreaKey(name))
const mapped = computed(() => units.value.filter(unit => regionFor(unit.name)))
const unmapped = computed(() => units.value.filter(unit => !regionFor(unit.name)).length)
const focused = computed(() => mapped.value.find(unit => regionFor(unit.name)?.centerKey === (hovered.value ?? selected.value)) ?? mapped.value[0])
const value = (n: number | null) => `${fmt(n)} ${metric.value === 'count' ? 'thuê bao' : 'đồng'}`
const bands = computed(() => huuMapBands(mapped.value.map(unit => unit[metric.value])))
const areaColor = (amount: number | null | undefined) => amount == null ? '#8193a3' : bands.value.find(band => amount <= band.max)?.color ?? '#8193a3'
const areas = computed<TerritoryMapArea[]>(() => regions.map(region => {
  const unit = mapped.value.find(unit => regionFor(unit.name)?.centerKey === region.centerKey)
  return { id: region.centerKey, featureName: region.name, label: region.displayName,
    labelPoint: [region.labelPoint[0]!, region.labelPoint[1]!] as [number, number],
    color: areaColor(unit?.[metric.value]),
    tooltipTitle: unit?.name ?? region.displayName,
    tooltipLines: unit ? [{ label: 'Sản lượng PTM', value: `${fmt(unit.count)} thuê bao` }, { label: 'Cước', value: `${fmt(unit.charge)} đồng` }] : [{ label: 'Số liệu', value: 'Chưa có dữ liệu' }],
  }
}))
function hover(id: string | null) { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => { hovered.value = id }, 80) }
watch(() => props.rows, () => { clearTimeout(hoverTimer); hovered.value = null; selected.value = null })
watch(open, () => { clearTimeout(hoverTimer); hovered.value = null })
onBeforeUnmount(() => clearTimeout(hoverTimer))
</script>

<template>
  <v-dialog v-model="open" max-width="1780" scrollable><v-card class="huu-map-dialog">
    <v-card-title class="huu-map-header"><v-avatar color="primary" variant="tonal" rounded="sm"><v-icon icon="mdi-map-marker-radius-outline" /></v-avatar><div><small>ĐIỀU HÀNH KINH DOANH · HỮU TUYẾN</small><h2>Phát triển mới theo địa bàn thuê bao</h2><p>{{ period }}</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng bản đồ" @click="open = false" /></v-card-title>
    <v-card-text><div class="d-flex align-center flex-wrap ga-3 mb-4"><strong>Số liệu trên bản đồ</strong><v-btn-toggle v-model="metric" mandatory color="primary" density="compact" variant="outlined" divided><v-btn value="count">Sản lượng PTM</v-btn><v-btn value="charge">Cước</v-btn></v-btn-toggle></div>
      <v-alert v-if="unmapped" type="info" variant="tonal" class="mb-4">Có {{ unmapped }} địa bàn chưa khớp danh mục ranh giới; số liệu vẫn nằm trong báo cáo.</v-alert>
      <div class="huu-map-layout"><div class="huu-panel huu-map-surface"><TerritoryMapChart map-name="gia-lai-huu-tuyen" :geo-json="geometry" :areas="areas" :selected-area-id="focused ? regionFor(focused.name)?.centerKey : null" @hover="hover" @select="selected = $event; hovered = null" /><div class="huu-map-legend"><strong>Quy mô {{ metric === 'count' ? '(thuê bao)' : '(đồng)' }} · Thấp → Cao</strong><span v-for="band in bands" :key="band.max" class="legend-band"><i :style="{ background: band.color }" />{{ band.min == null ? `≤ ${fmt(band.max)}` : `> ${fmt(band.min)} – ${fmt(band.max)}` }}</span><span class="legend-band"><i style="background:#8193a3" />Chưa có dữ liệu</span></div></div>
      <aside class="huu-panel huu-map-side"><h3>Địa bàn thuê bao</h3><div v-if="focused" class="huu-map-focus"><strong>{{ focused.name }}</strong><v-row class="mt-2"><v-col cols="6"><small>Sản lượng PTM</small><b>{{ fmt(focused.count) }}</b><small>thuê bao</small></v-col><v-col cols="6"><small>Cước</small><b>{{ fmt(focused.charge) }}</b><small>đồng</small></v-col></v-row><v-btn color="primary" variant="tonal" size="small" prepend-icon="mdi-table-search" class="mt-3" @click="emit('select', focused.key); open = false">Xem chi tiết địa bàn</v-btn></div>
        <v-list bg-color="transparent" class="huu-map-list"><v-list-item v-for="(item, index) in mapped" :key="item.key" :active="focused?.key === item.key" @click="selected = regionFor(item.name)?.centerKey ?? null; hovered = null"><template #prepend><v-chip label size="small" color="primary" class="mr-2">#{{ index + 1 }}</v-chip><i class="area-dot" :style="{ background: areaColor(item[metric]) }" /></template><v-list-item-title>{{ item.name }}</v-list-item-title><template #append><strong>{{ value(item[metric]) }}</strong></template></v-list-item></v-list><v-alert v-if="!mapped.length" type="info" variant="tonal">Chưa có dữ liệu địa bàn phù hợp.</v-alert>
      </aside></div>
    </v-card-text>
  </v-card></v-dialog>
</template>

<style scoped>
.huu-map-dialog{border-radius:5px!important}.huu-map-header{display:flex;align-items:center;gap:14px;padding:18px 20px;background:rgba(var(--v-theme-primary),.12);border-bottom:1px solid rgba(var(--v-border-color),.15);white-space:normal}.huu-map-header small{font-size:11px;color:rgb(var(--v-theme-primary));font-weight:750}.huu-map-header h2{font-size:20px;font-weight:750}.huu-map-header p{font-size:12px;opacity:.7;margin-top:4px}.huu-map-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(320px,1fr);gap:18px}.huu-map-surface{background:rgba(var(--v-theme-primary),.04);padding:14px;min-width:0}.huu-map-surface>.echarts{height:560px}.huu-map-legend{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;padding:12px;background:rgb(var(--v-theme-surface));border-radius:5px}.scale{width:60px;height:10px;background:linear-gradient(90deg,hsl(207,73%,82%),hsl(207,73%,42%))}.missing{width:10px;height:10px;background:#8193a3;margin-left:16px}.huu-map-side{padding:16px;min-width:0}.huu-map-side h3{font-size:17px;margin-bottom:12px}.huu-map-focus{min-height:180px;padding:16px;background:rgba(var(--v-theme-primary),.09);border-radius:5px}.huu-map-focus small{display:block;font-size:12px;opacity:.7}.huu-map-focus b{display:block;font-size:20px;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums;margin:6px 0}.huu-map-list{max-height:365px;overflow:auto;margin-top:10px}.huu-map-list :deep(.v-list-item-title){font-size:13px;font-weight:650}.huu-map-list strong{font-size:12px;color:rgb(var(--v-theme-primary));margin-left:10px}@media(max-width:1000px){.huu-map-layout{grid-template-columns:1fr}.huu-map-surface>.echarts{height:430px}}
.huu-map-legend{gap:12px 18px}.huu-map-legend>strong{flex-basis:100%;font-size:12px}.legend-band{display:inline-flex;align-items:center;gap:7px}.legend-band i,.area-dot{display:inline-block;width:12px;height:12px;border-radius:2px;flex-shrink:0}.area-dot{margin-right:10px}
</style>
