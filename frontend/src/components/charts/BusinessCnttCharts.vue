<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import '../../plugins/echarts'
import type { BusinessCnttRow, BusinessCnttSummary } from '../../types/business-cntt'
import { cnttMoney, cnttMoneyScale, cnttOtherRevenue, cnttServiceColor, cnttSummaries } from '../../utils/business-cntt'
import { huuNumber as fmt, huuSum } from '../../utils/huu-tuyen'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'

const props = defineProps<{ rows: BusinessCnttRow[]; units: BusinessCnttSummary[]; fromDate: string; toDate: string }>()
const emit = defineEmits<{ service: [key: string]; unit: [key: string] }>()
const theme = useTheme()
const themed = <T,>(option: T) => adaptChartOptionForTheme(option, theme.global.current.value.dark)
const font = { fontFamily: 'Be Vietnam Pro', fontSize: 12, color: '#526a7b' }
const total = computed(() => huuSum(props.rows.map(row => row.revenue)))
const services = computed(() => cnttSummaries(props.rows, 'service'))
const showAllServices = ref(false)
const showAllUnits = ref(false)
const orderedUnits = computed(() => [...props.units].sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity) || a.name.localeCompare(b.name, 'vi')))
const visibleUnits = computed(() => showAllUnits.value ? orderedUnits.value : orderedUnits.value.slice(0, 8))
const visibleServices = computed(() => showAllServices.value ? services.value : services.value.slice(0, 8))
const maxServiceRevenue = computed(() => Math.max(0, ...services.value.map(item => item.revenue ?? 0)))
const serviceBar = (value: number | null) => value != null && maxServiceRevenue.value > 0 ? Math.max(0, value / maxServiceRevenue.value * 100) : 0
watch(() => props.rows, () => { showAllServices.value = false; showAllUnits.value = false })
const groups = computed(() => [
  { name: 'Nhóm A', value: huuSum(props.rows.map(row => row.groupARevenue)), color: '#1674c6' },
  { name: 'Nhóm B', value: huuSum(props.rows.map(row => row.groupBRevenue)), color: '#12a6a3' },
  { name: 'Nhóm C', value: huuSum(props.rows.map(row => row.groupCRevenue)), color: '#8b61cf' },
  { name: 'Dịch vụ khác', value: huuSum(props.rows.map(cnttOtherRevenue)), color: '#8193a3' },
])
const groupTotal = computed(() => huuSum(groups.value.map(group => group.value)))
const groupsComplete = computed(() => total.value != null && groupTotal.value != null && Math.abs(total.value - groupTotal.value) < .01)
const share = (value: number | null) => total.value != null && total.value > 0 && value != null ? `${fmt(value / total.value * 100)}%` : '—'
const groupPie = computed(() => themed({ textStyle: font,
  tooltip: { trigger: 'item', valueFormatter: (n: number) => cnttMoney(n).text },
  series: [{ type: 'pie', radius: ['55%', '77%'], label: { show: false },
    itemStyle: { borderWidth: 3, borderColor: theme.global.current.value.dark ? '#233443' : '#fff' },
    data: groups.value.filter(item => item.value != null && item.value > 0).map(item => ({ name: item.name, value: item.value!, itemStyle: { color: item.color } })) }],
}))
const days = computed(() => {
  const result: string[] = [], date = new Date(`${props.fromDate}T00:00:00Z`)
  while (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) <= props.toDate && result.length < 31) {
    result.push(date.toISOString().slice(0, 10)); date.setUTCDate(date.getUTCDate() + 1)
  }
  return result
})
const dailyRows = computed(() => {
  const result = new Map<string, BusinessCnttRow[]>()
  for (const row of props.rows) if (row.completedDate) {
    if (!result.has(row.completedDate)) result.set(row.completedDate, [])
    result.get(row.completedDate)!.push(row)
  }
  return result
})
const dailyRevenue = computed(() => days.value.map(day => {
  const rows = dailyRows.value.get(day)
  return rows ? huuSum(rows.map(row => row.revenue)) : 0
}))
const dailyScale = computed(() => cnttMoneyScale(dailyRevenue.value))
const unitScale = computed(() => cnttMoneyScale(visibleUnits.value.flatMap(row => [row.revenue, row.prepaidRevenue, row.equipmentRevenue])))
const daily = computed(() => themed({ textStyle: font, tooltip: { trigger: 'axis', confine: true }, legend: { top: 4, textStyle: font },
  grid: { left: 65, right: 65, top: 65, bottom: 40 },
  xAxis: { type: 'category', data: days.value.map(day => day.slice(8)), axisTick: { show: false } },
  yAxis: [{ type: 'value', name: dailyScale.value.unit, splitNumber: 4, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
    { type: 'value', name: 'Hồ sơ', splitNumber: 4, minInterval: 1, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { show: false } }],
  series: [{ name: 'Doanh thu', type: 'bar', barMaxWidth: 27,
    itemStyle: { color: '#1674c6', borderRadius: [3, 3, 0, 0] },
    label: { show: false },
    tooltip: { valueFormatter: (n: number | null) => cnttMoney(n == null ? null : n * dailyScale.value.divisor).text },
    data: dailyRevenue.value.map(value => value == null ? null : value / dailyScale.value.divisor) },
  { name: 'Hồ sơ phát sinh', type: 'line', yAxisIndex: 1, symbol: 'circle', symbolSize: 6, showSymbol: false, z: 10,
    label: { show: false }, tooltip: { valueFormatter: (n: number) => `${fmt(n)} hồ sơ` },
    lineStyle: { color: '#e56224', width: 3, type: 'solid' },
    itemStyle: { color: '#e56224', borderWidth: 2, borderColor: theme.global.current.value.dark ? '#233443' : '#fff' },
    data: days.value.map(day => dailyRows.value.get(day)?.length ?? 0) }],
}))
const unitChart = computed(() => themed({ textStyle: font, tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
  legend: { top: 4, left: 20, textStyle: font }, grid: { left: 210, right: 105, top: 50, bottom: 35 },
  xAxis: { type: 'value', name: unitScale.value.unit, axisLabel: { formatter: (n: number) => fmt(n) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
  yAxis: { type: 'category', inverse: true, data: visibleUnits.value.map(row => row.name), axisTick: { show: false }, axisLabel: { width: 190, overflow: 'truncate', fontWeight: 600 } },
  series: [
    { name: 'Trả trước', key: 'prepaidRevenue', color: '#1674c6', radius: [0, 0, 0, 0] },
    { name: 'Thiết bị', key: 'equipmentRevenue', color: '#12a6a3', radius: [0, 3, 3, 0] },
  ].map(series => ({ name: series.name, type: 'bar', stack: 'revenue', barMaxWidth: 25,
    itemStyle: { color: series.color, borderRadius: series.radius },
    tooltip: { valueFormatter: (n: number | null) => n == null ? '—' : `${fmt(n * unitScale.value.divisor)} đồng` },
    data: visibleUnits.value.map(row => { const n = row[series.key as 'prepaidRevenue' | 'equipmentRevenue']; return n == null ? null : n / unitScale.value.divisor }),
    ...(series.key === 'equipmentRevenue' ? { label: { show: true, position: 'right', fontWeight: 700,
      formatter: (p: { dataIndex: number }) => { const money = cnttMoney(visibleUnits.value[p.dataIndex]?.revenue); return `${money.amount}${money.shortUnit ? ` ${money.shortUnit}` : ''}` } } } : {}),
  })),
}))
function selectUnit(event: { componentType?: string; dataIndex?: number }) {
  if (event.componentType !== 'series' || event.dataIndex == null) return
  const item = visibleUnits.value[event.dataIndex]; if (item) emit('unit', item.key)
}
</script>

<template>
  <v-row>
    <v-col cols="12" lg="4"><v-card class="cntt-panel cntt-chart-panel" elevation="0">
      <h3>Cơ cấu doanh thu theo nhóm</h3><p>Nhóm A / B / C / Dịch vụ khác · {{ rows.length }} hồ sơ trong phạm vi lọc</p>
      <div class="cntt-donut"><VChart :option="groupPie" autoresize /><div v-if="groupsComplete" class="cntt-donut-center"><small>Tổng doanh thu</small><strong>{{ cnttMoney(total).text }}</strong></div></div>
      <div class="cntt-group-legend"><div v-for="item in groups" :key="item.name"><i :style="{ background: item.color }" /><span><b>{{ item.name }}</b><small>{{ cnttMoney(item.value).text }}</small></span><strong>{{ share(item.value) }}</strong></div></div>
      <p v-if="!groupsComplete" class="cntt-chart-note">Có dữ liệu nhóm chưa xác định hoặc tổng A/B/C vượt doanh thu; cần đối chiếu nguồn.</p>
    </v-card></v-col>
    <v-col cols="12" lg="8"><v-card class="cntt-panel cntt-chart-panel" elevation="0">
      <h3>Doanh thu theo dịch vụ</h3><p>Nhấn dịch vụ để lọc toàn bộ báo cáo</p>
      <div class="cntt-service-columns" aria-hidden="true"><span>Dịch vụ</span><span>Quy mô doanh thu</span><span>Doanh thu</span><span>Tỷ trọng</span></div>
      <v-list class="cntt-service-list" bg-color="transparent"><v-list-item v-for="item in visibleServices" :key="item.key" :aria-label="`${item.name}: ${cnttMoney(item.revenue).text}, ${share(item.revenue)}, ${fmt(item.count)} hồ sơ`" @click="emit('service', item.key)">
        <div class="cntt-service-row"><span class="cntt-service-name">{{ item.name }}</span>
          <v-progress-linear :model-value="serviceBar(item.revenue)" :color="cnttServiceColor(item.key)" height="9" rounded />
          <strong class="cntt-service-amount">{{ cnttMoney(item.revenue).amount }} <small>{{ cnttMoney(item.revenue).shortUnit }}</small></strong><span class="cntt-service-share">{{ share(item.revenue) }}</span>
        </div>
        <v-tooltip activator="parent" location="top" :offset="10" :open-delay="180" :close-delay="80" content-class="cntt-service-tooltip">
          <div class="cntt-tip-heading"><i :style="{ background: cnttServiceColor(item.key) }" /><strong>{{ item.name }}</strong></div>
          <div class="cntt-tip-body"><span class="cntt-tip-label">Doanh thu</span><div class="cntt-tip-revenue"><strong>{{ cnttMoney(item.revenue).amount }}</strong><span>{{ cnttMoney(item.revenue).unit }}</span></div><span v-if="item.revenue != null" class="cntt-tip-exact">{{ fmt(item.revenue) }} đồng</span>
            <div class="cntt-tip-details"><div><span class="cntt-tip-label">Hồ sơ phát sinh</span><b>{{ fmt(item.count) }} <small>hồ sơ</small></b></div><div><span class="cntt-tip-label">Tỷ trọng doanh thu</span><b>{{ share(item.revenue) }}</b></div></div>
          </div>
        </v-tooltip>
      </v-list-item></v-list>
      <div v-if="services.length > 8" class="cntt-service-footer"><v-btn variant="text" color="primary" size="small" :append-icon="showAllServices ? 'mdi-chevron-up' : 'mdi-chevron-down'" @click="showAllServices = !showAllServices">{{ showAllServices ? 'Thu gọn' : `Xem tất cả (${services.length})` }}</v-btn></div>
    </v-card></v-col>
    <v-col cols="12" lg="6"><v-card class="cntt-panel cntt-chart-panel" elevation="0"><h3>Diễn biến doanh thu theo ngày</h3><p>Doanh thu và số hồ sơ phát sinh trong khoảng ngày báo cáo</p><VChart class="cntt-daily-chart" :option="daily" autoresize /></v-card></v-col>
    <v-col cols="12" lg="6"><v-card class="cntt-panel cntt-chart-panel" elevation="0"><h3>Doanh thu theo đơn vị phát triển</h3><p>Trả trước và thiết bị · {{ !showAllUnits && units.length > 8 ? 'Top 8 doanh thu cao nhất · ' : '' }}Nhấn thanh để lọc đơn vị</p><div class="cntt-unit-scroll"><VChart :style="{ height: `${Math.max(360, visibleUnits.length * 34 + 88)}px` }" :option="unitChart" autoresize @click="selectUnit" /></div><div v-if="units.length > 8" class="cntt-service-footer"><v-btn variant="text" color="primary" size="small" :append-icon="showAllUnits ? 'mdi-chevron-up' : 'mdi-chevron-down'" @click="showAllUnits = !showAllUnits">{{ showAllUnits ? 'Thu gọn' : `Xem tất cả (${units.length})` }}</v-btn></div></v-card></v-col>
  </v-row>
</template>

<style scoped>
.cntt-chart-panel{height:100%;padding:20px 16px;min-width:0}.cntt-chart-panel h3{text-align:center;font-size:16px;font-weight:750}.cntt-chart-panel p{text-align:center;font-size:12px;opacity:.65;margin:6px 0 14px}.cntt-donut{height:245px;position:relative}.cntt-donut>.echarts{height:100%}.cntt-donut-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}.cntt-donut-center small{font-size:11px;opacity:.65}.cntt-donut-center strong{font-size:17px;margin-top:4px}.cntt-group-legend{display:grid;gap:6px}.cntt-group-legend>div{display:flex;align-items:center;gap:9px;border-bottom:1px solid rgba(var(--v-border-color),.12);padding:8px 0}.cntt-group-legend i,.cntt-service-dot{width:11px;height:11px;border-radius:2px;flex-shrink:0}.cntt-group-legend span{flex:1;font-size:12px}.cntt-group-legend small{display:block;font-size:11px;opacity:.65;margin-top:3px}.cntt-group-legend strong{font-size:13px}.cntt-service-list{height:400px;overflow:auto}.cntt-service-list :deep(.v-list-item){border-bottom:1px solid rgba(var(--v-border-color),.1);padding-top:9px;padding-bottom:9px}.cntt-service-list :deep(.v-list-item-title){font-size:13px;font-weight:650;white-space:normal}.cntt-service-list :deep(.v-list-item-subtitle){font-size:11px;margin-top:3px}.cntt-service-dot{display:inline-block;margin-right:10px}.cntt-service-amount{text-align:right;margin-left:12px;font-variant-numeric:tabular-nums}.cntt-service-amount strong{display:block;color:rgb(var(--v-theme-primary));font-size:14px}.cntt-service-amount small{font-size:11px;opacity:.65}.cntt-daily-chart{height:370px}.cntt-unit-scroll{height:370px;overflow:auto}.cntt-chart-note{line-height:1.7}
.cntt-service-columns,.cntt-service-row{display:grid;grid-template-columns:minmax(140px,1.1fr) minmax(70px,1.5fr) 125px 72px;align-items:center;gap:12px}.cntt-service-columns{padding:8px 12px;font-size:11px;opacity:.65;border-bottom:1px solid rgba(var(--v-border-color),.12)}.cntt-service-columns>span:nth-last-child(-n+2){text-align:right}.cntt-service-list{height:auto;max-height:344px;padding:0}.cntt-service-list :deep(.v-list-item){min-height:42px;padding:9px 12px}.cntt-service-name{font-size:12px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cntt-service-amount{font-size:13px;color:rgb(var(--v-theme-primary));margin:0;white-space:nowrap}.cntt-service-share{font-size:12px;text-align:right;opacity:.7;font-variant-numeric:tabular-nums}.cntt-service-footer{display:flex;justify-content:center;border-top:1px solid rgba(var(--v-border-color),.1);padding-top:4px}@media(max-width:600px){.cntt-service-columns,.cntt-service-row{grid-template-columns:minmax(70px,1fr) minmax(20px,.6fr) 85px 44px;gap:6px}.cntt-service-columns{font-size:10px}.cntt-service-name,.cntt-service-share{font-size:11px}.cntt-service-amount{font-size:12px}.cntt-service-list :deep(.v-list-item){padding-left:4px;padding-right:4px}.cntt-service-columns{padding-left:4px;padding-right:4px}}
</style>

<style>
.v-tooltip>.v-overlay__content.cntt-service-tooltip{padding:0;min-width:260px;max-width:min(340px,calc(100vw - 32px));border-radius:var(--app-panel-radius,5px);background:rgb(var(--v-theme-surface));color:rgb(var(--v-theme-on-surface));border:1px solid rgba(var(--v-theme-primary),.2);box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.16);font-family:'Be Vietnam Pro',sans-serif;line-height:1.5;overflow:hidden}
.cntt-tip-heading{display:flex;align-items:center;gap:9px;padding:11px 14px;background:rgba(var(--v-theme-primary),.07);border-bottom:1px solid rgba(var(--v-border-color),.1)}.cntt-tip-heading i{width:10px;height:10px;flex-shrink:0;border-radius:2px}.cntt-tip-heading strong{font-size:13px;font-weight:700;overflow-wrap:anywhere}.cntt-tip-body{padding:12px 14px 14px}.cntt-tip-label{display:block;font-size:11px;color:rgba(var(--v-theme-on-surface),.65)}.cntt-tip-revenue{display:flex;align-items:baseline;gap:7px;margin-top:2px;font-variant-numeric:tabular-nums}.cntt-tip-revenue>strong{font-size:23px;font-weight:750;color:rgb(var(--v-theme-primary))}.cntt-tip-revenue>span{font-size:11px;opacity:.65}.cntt-tip-exact{display:block;font-size:10px;opacity:.6;margin-top:2px}.cntt-tip-details{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:11px;padding-top:11px;border-top:1px solid rgba(var(--v-border-color),.12)}.cntt-tip-details>div+div{border-left:1px solid rgba(var(--v-border-color),.12);padding-left:14px}.cntt-tip-details b{display:block;margin-top:4px;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}.cntt-tip-details small{font-size:11px;font-weight:400;opacity:.65}
</style>
