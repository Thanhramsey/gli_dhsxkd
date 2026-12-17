<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import '../../plugins/echarts'
import type { HuuTuyenRow, HuuTuyenSummary } from '../../types/huu-tuyen'
import { huuNumber as fmt, huuService, huuSummaries, huuSum } from '../../utils/huu-tuyen'
import { kpiServiceColor } from '../../utils/kpi-service-color'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'

const props = defineProps<{ rows: HuuTuyenRow[]; units: HuuTuyenSummary[]; dimension?: 'territory' | 'unit'; fromDate: string; toDate: string; metric: 'count' | 'charge'; comparePlan: boolean }>()
const emit = defineEmits<{ service: [value: string]; unit: [value: string] }>()
const theme = useTheme()
const themed = <T,>(option: T) => adaptChartOptionForTheme(option, theme.global.current.value.dark)
const services = computed(() => huuSummaries(props.rows, 'service'))
const value = (row: HuuTuyenSummary) => props.metric === 'count' ? row.count : row.charge
const title = computed(() => props.metric === 'count' ? 'Sản lượng' : 'Cước')
const dimensionTitle = computed(() => props.dimension === 'territory' ? 'địa bàn thuê bao' : 'đơn vị phát triển')
const unitLabel = computed(() => props.metric === 'count' ? 'thuê bao' : 'triệu đồng')
const amount = (number: number | null) => number == null ? null : props.metric === 'count' ? number : number / 1_000_000
const share = (item: HuuTuyenSummary) => {
  const total = props.metric === 'count' ? props.rows.length : huuSum(props.rows.map(row => row.charge))
  const current = value(item)
  return total != null && total > 0 && current != null ? `${fmt(current / total * 100)}%` : '—'
}
const font = { fontFamily: 'Be Vietnam Pro', color: '#526a7b', fontSize: 12 }
const lineColor = '#e56224'
const lineMarker = computed(() => ({ color: lineColor, borderColor: theme.global.current.value.dark ? '#233443' : '#fff', borderWidth: 2 }))
const pie = computed(() => themed({
  textStyle: font, tooltip: { trigger: 'item', valueFormatter: (n: number) => `${fmt(n)} ${unitLabel.value}` },
  series: [{ type: 'pie', radius: ['55%', '76%'], center: ['50%', '50%'],
    label: { show: false }, itemStyle: { borderColor: theme.global.current.value.dark ? '#233443' : '#fff', borderWidth: 3 },
    data: services.value.filter(row => (value(row) ?? 0) > 0).map(row => ({ name: row.name, value: amount(value(row)), itemStyle: { color: kpiServiceColor(row.key) } })),
  }],
}))
const days = computed(() => {
  const result: string[] = []
  const date = new Date(`${props.fromDate}T00:00:00Z`)
  while (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) <= props.toDate && result.length < 31) {
    result.push(date.toISOString().slice(0, 10)); date.setUTCDate(date.getUTCDate() + 1)
  }
  return result
})
const timeline = computed(() => themed({
  textStyle: font, tooltip: { trigger: 'axis' }, legend: { top: 8, textStyle: font },
  grid: { left: 65, right: 75, top: 70, bottom: 45 },
  xAxis: { type: 'category', data: days.value.map(day => day.slice(8)), axisTick: { show: false }, axisLabel: font },
  yAxis: [{ type: 'value', name: 'Thuê bao', minInterval: 1, splitLine: { lineStyle: { color: '#e8eef3' } } },
    { type: 'value', name: 'Triệu đồng', splitLine: { show: false } }],
  series: [{ name: 'Sản lượng PTM', type: 'bar', barMaxWidth: 26, itemStyle: { color: '#1674c6', borderRadius: [3, 3, 0, 0] },
    label: { show: true, position: 'top', fontWeight: 700, color: '#244252', formatter: (p: { value: number }) => p.value ? fmt(p.value) : '' },
    data: days.value.map(day => props.rows.filter(row => row.completedDate === day).length) },
  { name: 'Cước', type: 'line', yAxisIndex: 1, z: 10, itemStyle: lineMarker.value,
    lineStyle: { color: lineColor, type: 'solid', width: 3, shadowColor: theme.global.current.value.dark ? '#233443' : '#fff', shadowBlur: 2 }, symbol: 'circle', symbolSize: 8,
    data: days.value.map(day => { const rows = props.rows.filter(row => row.completedDate === day); return rows.length ? huuSum(rows.map(row => row.charge)) : 0 }).map(n => n == null ? null : n / 1_000_000),
    tooltip: { valueFormatter: (n: number | null) => n == null ? 'Chưa có cước đầy đủ' : `${fmt(n)} triệu đồng` } }],
}))
const orderedUnits = computed(() => [...props.units].sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || a.name.localeCompare(b.name, 'vi')))
const comparison = computed(() => themed({
  textStyle: font, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  legend: { top: 8, left: 24, textStyle: font }, grid: { left: 70, right: 45, top: 65, bottom: 95 },
  xAxis: { type: 'category', data: orderedUnits.value.map(row => row.name), axisTick: { show: false },
    axisLabel: { ...font, interval: 0, rotate: orderedUnits.value.length > 10 ? 25 : 0, width: 110, overflow: 'truncate' } },
  yAxis: { type: 'value', name: unitLabel.value, minInterval: props.metric === 'count' ? 1 : undefined, splitLine: { lineStyle: { color: '#e8eef3' } } },
  series: [{ name: `${title.value} thực hiện`, type: 'bar', barMaxWidth: 42,
    label: { show: true, position: 'top', color: '#244252', fontWeight: 700, formatter: (p: { value: number | null }) => fmt(p.value) },
    itemStyle: { color: '#1674c6', borderRadius: [3, 3, 0, 0] },
    data: orderedUnits.value.map(row => amount(value(row))) },
  ...(props.comparePlan ? [{ name: 'Kế hoạch tháng', type: 'line', z: 10, symbol: 'diamond', symbolSize: 10, itemStyle: lineMarker.value,
    lineStyle: { color: lineColor, type: 'solid', width: 3, shadowColor: theme.global.current.value.dark ? '#233443' : '#fff', shadowBlur: 2 }, connectNulls: true,
    data: orderedUnits.value.map(row => amount(props.metric === 'count' ? row.quantityPlan : row.revenuePlan)) }] : [])],
}))
function chooseService(params: { name?: string }) { const item = services.value.find(row => row.name === params.name); if (item) emit('service', item.key) }
function chooseUnit(params: { componentType?: string; dataIndex?: number }) { if (params.componentType === 'series' && params.dataIndex != null) { const item = orderedUnits.value[params.dataIndex]; if (item) emit('unit', item.key) } }
</script>

<template>
  <v-row>
    <v-col cols="12" lg="4"><v-card class="huu-panel chart-card" elevation="0"><div class="chart-title"><h3>Cơ cấu {{ title.toLowerCase() }} theo dịch vụ</h3><p>Nhấn dịch vụ để lọc số liệu</p></div>
      <div class="pie-frame"><VChart :option="pie" autoresize @click="chooseService" /><div class="pie-total"><small>{{ title }} PTM</small><strong>{{ fmt(amount(metric === 'count' ? rows.length : huuSum(rows.map(row => row.charge)))) }}</strong><small>{{ unitLabel }}</small></div></div>
      <v-list density="compact" bg-color="transparent" class="service-legend"><v-list-item v-for="item in services" :key="item.key" @click="emit('service', item.key)"><template #prepend><span class="service-dot" :style="{ background: kpiServiceColor(item.key) }" /></template><v-list-item-title>{{ huuService(item.key) }}</v-list-item-title><v-list-item-subtitle>{{ fmt(amount(value(item))) }} {{ unitLabel }}</v-list-item-subtitle><template #append><strong>{{ share(item) }}</strong></template></v-list-item></v-list>
    </v-card></v-col>
    <v-col cols="12" lg="8"><v-card class="huu-panel chart-card" elevation="0"><div class="chart-title"><h3>Diễn biến phát triển mới theo ngày</h3><p>Sản lượng thuê bao và cước trong khoảng ngày báo cáo</p></div><VChart :option="timeline" style="height:365px" autoresize /></v-card></v-col>
    <v-col cols="12"><v-card class="huu-panel" elevation="0"><div class="chart-title"><h3>{{ title }} PTM theo {{ dimensionTitle }}</h3><p>{{ comparePlan ? 'Thực hiện trong khoảng ngày so với kế hoạch cả tháng' : 'Thực hiện theo bộ lọc' }} · nhấn cột để lọc {{ dimensionTitle }}</p></div><div class="unit-chart-scroll"><VChart :option="comparison" :style="{ height: '380px', minWidth: `${Math.max(700, units.length * 105)}px` }" autoresize @click="chooseUnit" /></div></v-card></v-col>
  </v-row>
</template>

<style scoped>
.chart-card{height:100%}.chart-title{padding:20px 18px 8px;text-align:center}.chart-title h3{font-size:16px;font-weight:750}.chart-title p{font-size:12px;opacity:.65;margin-top:6px}.pie-frame{position:relative;height:255px}.pie-frame>.echarts{height:100%}.pie-total{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;gap:4px}.pie-total small{font-size:12px;opacity:.7}.pie-total strong{font-size:22px;font-variant-numeric:tabular-nums}.service-legend{display:grid;grid-template-columns:1fr 1fr;padding:0 12px 12px}.service-legend :deep(.v-list-item){padding:8px;border-bottom:1px solid rgba(var(--v-border-color),.12)}.service-legend :deep(.v-list-item-title){font-size:12px;font-weight:650}.service-legend strong{font-size:12px}.service-dot{width:10px;height:10px;border-radius:2px;margin-right:8px}.unit-chart-scroll{overflow-x:auto}
</style>
