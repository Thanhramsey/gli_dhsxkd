<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TerritoryMapChart from './charts/TerritoryMapChart.vue'
import geometry from '../assets/gia-lai-service-centers.json'
import { bscAreaKey } from '../utils/bsc'
import { adPercent, adStatuses } from '../utils/attack-defense'
import { huuNumber as fmt } from '../utils/huu-tuyen'
import type { AdMetrics, AdSummary } from '../types/attack-defense'
import type { TerritoryMapArea } from '../types/territory-map'

const props = defineProps<{ modelValue: boolean; items: AdSummary[]; baseline: AdMetrics; period: string; serviceTitle: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; select: [key: string] }>()
const open = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const selected = ref<string | null>(null)
const regions = geometry.features.map(feature => feature.properties)
const regionFor = (item: AdSummary) => regions.find(region => region.centerKey === bscAreaKey(item.name))
const mapped = computed(() => props.items.filter(item => {
  const region = regionFor(item)
  return region && props.items.filter(other => regionFor(other)?.centerKey === region.centerKey).length === 1
}))
const unmapped = computed(() => props.items.length - mapped.value.length)
const focused = computed(() => props.items.find(item => item.key === selected.value) ?? props.items[0])
const areas = computed<TerritoryMapArea[]>(() => regions.map(region => {
  const item = mapped.value.find(unit => regionFor(unit)?.centerKey === region.centerKey)
  return { id: region.centerKey, featureName: region.name, label: region.displayName,
    labelPoint: [region.labelPoint[0]!, region.labelPoint[1]!] as [number, number], color: adStatuses[item?.status ?? 'unknown'].color,
    tooltipTitle: item?.name ?? region.displayName, tooltipLines: item ? [
      { label: 'Hiện hữu đầu kỳ', value: `${fmt(item.current.existing)} thuê bao` }, { label: 'PTM', value: `${fmt(item.current.developed)} thuê bao` },
      { label: 'Tấn công', value: adPercent(item.current.attack) }, { label: 'Thanh lý hiện hữu', value: adPercent(item.current.churn) },
      { label: 'Giữ chân', value: adPercent(item.current.retention) }, { label: 'Đánh giá', value: adStatuses[item.status].title },
    ] : [{ label: 'Số liệu', value: 'Chưa có dữ liệu phù hợp' }] }
}))
function selectArea(id: string) { const item = mapped.value.find(unit => regionFor(unit)?.centerKey === id); if (item) selected.value = item.key }
watch(() => props.items, () => { selected.value = null })
</script>

<template>
  <v-dialog v-model="open" max-width="1780" scrollable><v-card class="tcpt-map-dialog">
    <v-card-title class="tcpt-map-header"><v-avatar color="primary" variant="tonal" rounded="sm"><v-icon icon="mdi-map-marker-radius-outline" /></v-avatar><div><small>ĐIỀU HÀNH KINH DOANH</small><h2>Bản đồ tấn công – phòng thủ</h2><p>{{ period }} · {{ serviceTitle }}</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng bản đồ" @click="open = false" /></v-card-title>
    <v-card-text><p class="tcpt-map-note">Bình quân tỉnh: tấn công {{ adPercent(baseline.attack) }}, thanh lý hiện hữu {{ adPercent(baseline.churn) }}. Màu đánh giá theo hai tỷ lệ này.</p><v-alert v-if="unmapped" type="info" variant="tonal" class="mb-4">{{ unmapped }} đơn vị chưa khớp ranh giới, vẫn nằm trong danh sách và báo cáo.</v-alert>
      <div class="tcpt-map-layout"><div class="tcpt-panel tcpt-map-surface"><TerritoryMapChart map-name="gia-lai-attack-defense" :geo-json="geometry" :areas="areas" :selected-area-id="focused ? regionFor(focused)?.centerKey : null" @select="selectArea" /><div class="tcpt-map-legend"><span v-for="(status, key) in adStatuses" :key="key"><i :style="{ background: status.color }" />{{ status.title }}</span></div></div>
        <aside class="tcpt-panel tcpt-map-side"><h3>Đánh giá đơn vị</h3><div v-if="focused" class="tcpt-map-focus"><strong>{{ focused.name }}</strong><v-chip label size="small" :color="adStatuses[focused.status].color" class="my-2">{{ adStatuses[focused.status].title }}</v-chip><v-row><v-col v-for="item in [{ label: 'Tấn công', value: focused.current.attack }, { label: 'TL hiện hữu', value: focused.current.churn }, { label: 'Giữ chân', value: focused.current.retention }]" :key="item.label" cols="4"><small>{{ item.label }}</small><b>{{ adPercent(item.value) }}</b></v-col></v-row><p>Hiện hữu {{ fmt(focused.current.existing) }} · PTM {{ fmt(focused.current.developed) }} · Thanh lý hiện hữu {{ fmt(focused.current.existingTerminated) }}</p><v-btn size="small" color="primary" variant="tonal" prepend-icon="mdi-table-search" @click="emit('select', focused.key); open = false">Xem khu vực</v-btn></div>
          <v-list bg-color="transparent" class="tcpt-map-list"><v-list-item v-for="item in items" :key="item.key" :active="focused?.key === item.key" @click="selected = item.key"><template #prepend><i :style="{ background: adStatuses[item.status].color }" /></template><v-list-item-title>{{ item.name }}</v-list-item-title><v-list-item-subtitle>TC {{ adPercent(item.current.attack) }} · Giữ chân {{ adPercent(item.current.retention) }}</v-list-item-subtitle><template #append><v-icon :icon="adStatuses[item.status].icon" :color="adStatuses[item.status].color" size="18" /></template></v-list-item></v-list>
        </aside></div>
    </v-card-text>
  </v-card></v-dialog>
</template>

<style scoped>
.tcpt-map-dialog{border-radius:5px!important}.tcpt-map-header{display:flex;align-items:center;gap:14px;padding:18px 20px;background:rgba(var(--v-theme-primary),.12);border-bottom:1px solid rgba(var(--v-border-color),.15);white-space:normal}.tcpt-map-header small{font-size:11px;color:rgb(var(--v-theme-primary));font-weight:750}.tcpt-map-header h2{font-size:20px;font-weight:750}.tcpt-map-header p,.tcpt-map-note{font-size:12px;opacity:.75;margin-top:4px}.tcpt-map-note{margin-bottom:16px}.tcpt-map-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(330px,1fr);gap:18px}.tcpt-map-surface{background:rgba(var(--v-theme-primary),.04);padding:14px;min-width:0}.tcpt-map-surface>.echarts{height:520px}.tcpt-map-legend{display:flex;flex-wrap:wrap;gap:10px 18px;font-size:12px;padding:12px;background:rgb(var(--v-theme-surface));border-radius:5px}.tcpt-map-legend span{display:inline-flex;align-items:center;gap:7px}.tcpt-map-legend i,.tcpt-map-list i{width:11px;height:11px;border-radius:2px;flex-shrink:0}.tcpt-map-side{padding:16px;min-width:0}.tcpt-map-side h3{font-size:17px;margin-bottom:12px}.tcpt-map-focus{padding:16px;background:rgba(var(--v-theme-primary),.09);border-radius:5px}.tcpt-map-focus>strong{display:block}.tcpt-map-focus small{display:block;font-size:11px;opacity:.7}.tcpt-map-focus b{display:block;font-size:17px;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums;margin:6px 0}.tcpt-map-focus p{font-size:11px;line-height:1.7;margin-bottom:10px}.tcpt-map-list{max-height:305px;overflow:auto;margin-top:10px}.tcpt-map-list i{margin-right:10px}.tcpt-map-list :deep(.v-list-item-title){font-size:12px;font-weight:650;white-space:normal}.tcpt-map-list :deep(.v-list-item-subtitle){font-size:11px;margin-top:4px}@media(max-width:1000px){.tcpt-map-layout{grid-template-columns:1fr}.tcpt-map-surface>.echarts{height:400px}}
</style>
