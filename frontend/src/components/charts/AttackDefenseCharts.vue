<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import AttackDefenseGroups from '../AttackDefenseGroups.vue'
import '../../plugins/echarts'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import { adDate, adEscape, adPercent, adServices, adStatuses, adTotals } from '../../utils/attack-defense'
import { huuNumber as fmt } from '../../utils/huu-tuyen'
import type { AdMetrics, AdRow, AdService, AdSummary } from '../../types/attack-defense'

const props = defineProps<{ current: AdMetrics; previous: AdMetrics; baseline: AdMetrics; items: AdSummary[]; rows: AdRow[]; dimension?: 'unit' | 'area'; fromDate: string; toDate: string; previousFromDate: string; previousToDate: string }>()
const emit = defineEmits<{ select: [key: string]; service: [service: AdService] }>()
const theme = useTheme()
const themed = <T,>(option: T) => adaptChartOptionForTheme(option, theme.global.current.value.dark)
const font = { fontFamily: 'Be Vietnam Pro', color: '#526a7b', fontSize: 12 }
const periods = computed(() => [
  `Kỳ trước\n${adDate(props.previousFromDate)} – ${adDate(props.previousToDate)}`,
  `Kỳ này\n${adDate(props.fromDate)} – ${adDate(props.toDate)}`,
])
const trend = computed(() => themed({ textStyle: font, tooltip: { trigger: 'axis', confine: true },
  legend: { top: 6, textStyle: font }, grid: { left: 65, right: 45, top: 70, bottom: 70 },
  xAxis: { type: 'category', data: periods.value, boundaryGap: true, axisTick: { show: false }, axisLabel: { lineHeight: 18, fontSize: 11 } },
  yAxis: { type: 'value', name: '%', min: 0, splitNumber: 4, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
  series: [
    { name: 'Tỷ lệ tấn công', key: 'attack', color: '#1674c6' },
    { name: 'Tỷ lệ thanh lý hiện hữu', key: 'churn', color: '#d94750' },
  ].map(series => ({ name: series.name, type: 'line', symbol: 'circle', symbolSize: 9,
    itemStyle: { color: series.color, borderWidth: 2, borderColor: theme.global.current.value.dark ? '#233443' : '#fff' },
    lineStyle: { color: series.color, width: 3 }, label: { show: true, position: 'top', distance: 8, fontWeight: 700, formatter: (p: { value: number | null }) => adPercent(p.value) },
    labelLayout: { hideOverlap: true }, tooltip: { valueFormatter: (n: number | null) => adPercent(n) },
    data: [props.previous[series.key as 'attack' | 'churn'], props.current[series.key as 'attack' | 'churn']],
  })),
}))
const points = computed(() => props.items.filter(item => item.current.attack != null && item.current.retention != null))
const limits = computed(() => {
  const attacks = points.value.map(item => item.current.attack!), retentions = points.value.map(item => item.current.retention!)
  if (props.baseline.attack != null) attacks.push(props.baseline.attack)
  if (props.baseline.retention != null) retentions.push(props.baseline.retention)
  const rawMax = Math.max(1, ...attacks) * 1.15
  const magnitude = 10 ** Math.floor(Math.log10(rawMax)), normalized = rawMax / magnitude
  const niceMax = (normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude
  return { xMax: niceMax, yMin: Math.max(0, Math.floor((Math.min(100, ...retentions) - .3) * 10) / 10), yMax: 100 }
})
const matrix = computed(() => {
  const attack = props.baseline.attack, retention = props.baseline.retention, bounds = limits.value
  const quadrants = attack == null || retention == null ? [] : [
    [{ name: 'Cần tăng PTM', xAxis: 0, yAxis: retention, itemStyle: { color: 'rgba(22,116,198,.06)' } }, { xAxis: attack, yAxis: bounds.yMax }],
    [{ name: 'Tốt cả hai', xAxis: attack, yAxis: retention, itemStyle: { color: 'rgba(27,152,83,.07)' } }, { xAxis: bounds.xMax, yAxis: bounds.yMax }],
    [{ name: 'Cần can thiệp', xAxis: 0, yAxis: bounds.yMin, itemStyle: { color: 'rgba(217,71,80,.06)' } }, { xAxis: attack, yAxis: retention }],
    [{ name: 'Cần giữ chân', xAxis: attack, yAxis: bounds.yMin, itemStyle: { color: 'rgba(208,140,27,.07)' } }, { xAxis: bounds.xMax, yAxis: retention }],
  ]
  return themed({ textStyle: font, grid: { left: 65, right: 35, top: 50, bottom: 55 },
    tooltip: { trigger: 'item', confine: true, formatter: (p: { data?: { item?: AdSummary } }) => {
      const item = p.data?.item
      return item ? `<strong>${adEscape(item.name)}</strong><br/>Hiện hữu: ${fmt(item.current.existing)} thuê bao<br/>Tấn công: ${adPercent(item.current.attack)}<br/>Thanh lý hiện hữu: ${adPercent(item.current.churn)}<br/>Giữ chân: ${adPercent(item.current.retention)}<br/><strong>${adStatuses[item.status].title}</strong>` : ''
    } },
    xAxis: { type: 'value', name: 'Tỷ lệ tấn công (%)', nameLocation: 'middle', nameGap: 32, min: 0, max: bounds.xMax, splitNumber: 4, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
    yAxis: { type: 'value', name: 'Tỷ lệ giữ chân (%)', min: bounds.yMin, max: bounds.yMax, splitNumber: 4, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
    series: [{ type: 'scatter', symbolSize: (value: number[]) => 12 + 25 * Math.sqrt(Math.max(0, value[2] ?? 0) / Math.max(1, ...points.value.map(item => item.current.existing ?? 0))),
      data: points.value.map(item => ({ value: [item.current.attack, item.current.retention, item.current.existing], name: item.name, item,
        itemStyle: { color: adStatuses[item.status].color, borderWidth: 2, borderColor: theme.global.current.value.dark ? '#233443' : '#fff' } })),
      label: { show: points.value.length <= 12, position: 'top', formatter: (p: { data: { item: AdSummary } }) => p.data.item.name.replace(/^(?:VNPT|TTVT|Trung tâm Viễn thông)\s+/i, ''), fontSize: 10, fontWeight: 600 },
      labelLayout: { hideOverlap: true },
      markArea: { silent: true, label: { show: false }, data: quadrants },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: '#8b61cf', type: 'dashed', width: 1.5 }, label: { show: false },
        data: attack != null && retention != null ? [{ xAxis: attack }, { yAxis: retention }] : [] },
    }],
  })
})
const services = computed(() => adServices.filter(service => service.value !== 'all').map(service => ({ ...service, metrics: adTotals(props.rows, service.value) })))
const serviceChart = computed(() => themed({ textStyle: font, tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
  legend: { top: 6, textStyle: font }, grid: { left: 85, right: 45, top: 50, bottom: 35 },
  xAxis: { type: 'value', name: '%', axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
  yAxis: { type: 'category', inverse: true, data: services.value.map(service => service.title), axisTick: { show: false } },
  series: [{ name: 'Tấn công', key: 'attack', color: '#1674c6' }, { name: 'Thanh lý hiện hữu', key: 'churn', color: '#d94750' }].map(series => ({
    name: series.name, type: 'bar', barMaxWidth: 14, itemStyle: { color: series.color, borderRadius: [0, 3, 3, 0] },
    data: services.value.map(service => service.metrics[series.key as 'attack' | 'churn']), tooltip: { valueFormatter: (n: number | null) => adPercent(n) },
  })),
}))
function choosePoint(event: { componentType?: string; data?: unknown }) {
  const item = (event.data as { item?: AdSummary } | null)?.item
  if (event.componentType === 'series' && item) emit('select', item.key)
}
function chooseService(event: { componentType?: string; dataIndex?: number }) {
  if (event.componentType === 'series' && event.dataIndex != null && services.value[event.dataIndex]) emit('service', services.value[event.dataIndex]!.value)
}
</script>

<template>
  <v-row>
    <v-col cols="12" lg="6"><v-card class="tcpt-panel tcpt-chart-panel" elevation="0"><h3>Kỳ này so với kỳ trước</h3><p>So sánh tỷ lệ trên số thuê bao gốc của từng kỳ</p><VChart class="tcpt-chart" :option="trend" autoresize /></v-card></v-col>
    <v-col cols="12" lg="6"><AttackDefenseGroups v-if="dimension === 'area'" :items="items" :baseline="baseline" @select="emit('select', $event)" /><v-card v-else class="tcpt-panel tcpt-chart-panel" elevation="0"><h3>Ma trận tấn công – phòng thủ</h3><p>Đường đứt: bình quân tỉnh cùng dịch vụ · Kích thước điểm: hiện hữu</p><VChart class="tcpt-chart" :option="matrix" autoresize @click="choosePoint" /><div class="tcpt-matrix-legend"><span v-for="status in ['good', 'grow', 'retain', 'critical'] as const" :key="status"><i :style="{ background: adStatuses[status].color }" />{{ adStatuses[status].title }}</span></div><p v-if="!points.length">Chưa có mẫu số hợp lệ để thể hiện trên ma trận.</p></v-card></v-col>
    <v-col cols="12" lg="6"><v-card class="tcpt-panel tcpt-chart-panel" elevation="0"><h3>Hiệu quả theo dịch vụ</h3><p>Tỷ lệ PTM và thanh lý hiện hữu trên tập đầu kỳ · Nhấn thanh để chọn dịch vụ</p><VChart class="tcpt-service-chart" :option="serviceChart" autoresize @click="chooseService" /></v-card></v-col>
    <v-col cols="12" lg="6"><slot name="recommendations" /></v-col>
  </v-row>
</template>

<style scoped>
.tcpt-chart-panel{height:100%;padding:20px 16px;min-width:0}.tcpt-chart-panel h3{text-align:center;font-size:16px;font-weight:750}.tcpt-chart-panel p{text-align:center;font-size:12px;opacity:.65;margin:6px 0 14px}.tcpt-chart{height:340px}.tcpt-service-chart{height:310px}.tcpt-matrix-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 16px;font-size:11px}.tcpt-matrix-legend span{display:inline-flex;align-items:center;gap:6px}.tcpt-matrix-legend i{width:10px;height:10px;border-radius:2px}
</style>
