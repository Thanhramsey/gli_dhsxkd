<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import { kpiApi } from '../../api/kpi.api'
import { getAuthErrorMessage } from '../../api/auth.api'
import type { KpiV2OperatingRow } from '../../types/kpi'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import { kpiServiceColor } from '../../utils/kpi-service-color'
import { operatingFields as fieldsByGroup, operatingDefaultMetric, operatingMetricKey, operatingPreviousMonth, operatingMonthlyChange, operatingRankColor, operatingRankColors, debtRecoverySlices, debtCollectionGroups, formatOperating as format, operatingUnitLabel as unitLabel, type OperatingPeriod } from '../../utils/kpi-operating'
import '../../plugins/echarts'

const props = defineProps<{ rows: KpiV2OperatingRow[]; group: 'psc' | 'debt'; month: string; scope: 'province' | 'unit'; unitCode: string | null; selectedKpi: string }>()
const emit = defineEmits<{ 'update:selectedKpi': [value: string]; selectUnit: [value: string | null] }>()
const theme = useTheme()
const fields = computed(() => fieldsByGroup[props.group])
const tableFields = computed(() => fields.value.filter(field => props.scope !== 'province' || field.key !== 'DIEM'))
const period = ref<OperatingPeriod>('monthly')
const previousRows = ref<KpiV2OperatingRow[]>([])
const loadingPrevious = ref(false)
const previousError = ref('')
let previousVersion = 0
watch(() => [props.group, props.month, props.scope] as const, async () => {
  const version = ++previousVersion
  previousRows.value = []
  previousError.value = ''
  loadingPrevious.value = false
  if (props.scope !== 'unit' || props.group !== 'debt') return
  loadingPrevious.value = true
  try {
    const report = await kpiApi.v2Report(operatingPreviousMonth(props.month), props.group)
    if (version === previousVersion) previousRows.value = report.operatingRows ?? []
  } catch (cause) { if (version === previousVersion) previousError.value = getAuthErrorMessage(cause) }
  finally { if (version === previousVersion) loadingPrevious.value = false }
}, { immediate: true })
const previousRow = (kpi: string, code: string) => previousRows.value.find(row => row.kpi === kpi && row.unitCode === code)
const monthlyChange = (kpi: string, code: string) => operatingMonthlyChange(props.rows.find(row => row.kpi === kpi && row.unitCode === code), previousRow(kpi, code), props.group)
const displayedChange = (kpi: string, code: string) => props.group === 'psc' && period.value === 'cumulative'
  ? props.rows.find(row => row.kpi === kpi && row.unitCode === code)?.metrics.TB_THUC_TANG_LK ?? null
  : monthlyChange(kpi, code)
const changeText = (value: number | null) => value == null ? '—' : `${value > 0 ? '+' : ''}${format(value, props.group === 'psc' ? 'count' : 'money')}`
const changeColor = (value: number | null) => value == null || value === 0 ? undefined : value > 0 ? '#20984f' : '#d5424b'
const changeIcon = (value: number | null) => value == null || value === 0 ? 'mdi-minus' : value > 0 ? 'mdi-trending-up' : 'mdi-trending-down'
watch(() => props.group, () => { period.value = 'monthly' })
const kpiOptions = computed(() => [...new Map(props.rows.map(row => [row.kpi, { value: row.kpi, title: `${row.kpi} · ${row.chartName}` }])).values()])
const kpiTitle = computed(() => props.rows.find(row => row.kpi === props.selectedKpi)?.chartName ?? props.selectedKpi)
const selectedRows = computed(() => props.rows.filter(row => row.kpi === props.selectedKpi))
const summaryRow = computed(() => selectedRows.value.find(row => row.unitCode === (props.scope === 'unit' && props.unitCode ? props.unitCode : '237')))
const unitName = computed(() => props.unitCode ? props.rows.find(row => row.unitCode === props.unitCode)?.unitName ?? props.unitCode : 'Toàn tỉnh')
const comparisonRows = computed(() => selectedRows.value.filter(row => row.unitCode !== '237').sort((a, b) => (a.rank && a.rank > 0 ? a.rank : Infinity) - (b.rank && b.rank > 0 ? b.rank : Infinity) || a.unitName.localeCompare(b.unitName, 'vi')))
const tableRows = computed(() => props.rows.filter(row => row.unitCode === (props.scope === 'province' ? '237' : props.unitCode)))
const matrixUnits = computed(() => [...new Map(props.rows.filter(row => row.unitCode !== '237').map(row => [row.unitCode, { code: row.unitCode, name: row.unitName.replace(/^Trung tâm Viễn thông\s*/i, '') }])).values()].sort((a, b) => (comparisonRows.value.find(row => row.unitCode === a.code)?.rank ?? Infinity) - (comparisonRows.value.find(row => row.unitCode === b.code)?.rank ?? Infinity)))
const matrixRow = (kpi: string, code: string) => props.rows.find(row => row.kpi === kpi && row.unitCode === code)
const matrixValue = (kpi: string, code: string, key: string, unit: 'count' | 'money' | 'percent' | 'point') => format(matrixRow(kpi, code)?.metrics[operatingMetricKey(props.group, key, period.value)], unit)
const isHistory = computed(() => props.scope === 'unit' && !!props.unitCode)
const provinceRows = computed(() => props.rows.filter(row => row.unitCode === '237'))
const provinceComposition = computed(() => props.group === 'psc'
  ? provinceRows.value.map(row => ({ name: row.chartName.replace(/^Tỷ lệ thuê bao\s*/i, '').replace(/\s*ngưng PSC\/PSC.*$/i, ''), value: row.metrics[operatingMetricKey('psc', 'PSC_THANG_BC', period.value)], color: kpiServiceColor(row.kpi, row.chartName) }))
  : debtRecoverySlices(summaryRow.value))
const debtBalance = computed(() => {
  const total = summaryRow.value?.metrics.TONG_NO
  const paid = summaryRow.value?.metrics.TONG_TRA
  return total == null || paid == null ? null : total - paid
})
const debtGroups = computed(() => debtCollectionGroups(summaryRow.value))
const debtRateColor = (rate: number | null) => rate == null ? '#8193a3' : rate < 0 ? '#d5424b' : rate >= 100 ? '#20984f' : '#d18a22'
const debtRateOptions = computed(() => debtGroups.value.map(group => adaptChartOptionForTheme({
  textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
  grid: { left: 25, right: 35, top: 24, bottom: 26 },
  tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif' }, formatter: () => `${group.name}<br/>Số nợ: ${format(group.debt, 'money')} triệu đồng<br/>Đã thu: ${format(group.paid, 'money')} triệu đồng<br/>Tỷ lệ thu: ${format(group.rate, 'percent')}` },
  xAxis: { type: 'value', min: Math.floor(Math.min(0, ...debtGroups.value.map(item => item.rate ?? 0)) * 1.1 / 10) * 10, max: Math.ceil(Math.max(100, ...debtGroups.value.map(item => item.rate ?? 0)) * 1.1 / 10) * 10, axisLabel: { fontSize: 10, formatter: (value: number) => `${nf.format(value)}%` }, splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false } },
  yAxis: { type: 'category', data: [group.name], show: false },
  series: [
    { name: 'Số nợ (100%)', type: 'bar', data: [100], barWidth: 20, silent: true, itemStyle: { color: theme.global.current.value.dark ? '#344756' : '#e8eef3', borderRadius: 4 } },
    { name: 'Tỷ lệ thu', type: 'bar', data: [group.rate], barWidth: 20, barGap: '-100%', itemStyle: { color: debtRateColor(group.rate), borderRadius: 4 },
      markLine: { silent: true, symbol: 'none', label: { show: true, formatter: '100%', position: 'end', fontSize: 10, color: theme.global.current.value.dark ? '#b8cbd8' : '#526a7b' }, lineStyle: { color: '#8193a3', width: 1.5, type: 'dashed' }, data: [{ xAxis: 100 }] } },
  ],
}, theme.global.current.value.dark)))
const compositionItems = computed(() => provinceComposition.value.some(item => item.value != null && item.value < 0) ? [] : provinceComposition.value.filter((item): item is typeof item & { value: number } => item.value != null && item.value > 0))
const compositionTotal = computed(() => compositionItems.value.reduce((total, item) => total + item.value, 0))
const compositionOption = computed(() => adaptChartOptionForTheme({
  textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif' },
  tooltip: { trigger: 'item', formatter: ({ name, value, percent }: { name: string; value: number; percent: number }) => `${name}: ${format(value, props.group === 'psc' ? 'count' : 'money')} ${props.group === 'psc' ? 'thuê bao' : 'triệu đồng'} (${nf.format(percent)}%)` },
  series: [{ type: 'pie', radius: ['54%', '76%'], center: ['50%', '49%'], label: { show: false }, itemStyle: { borderWidth: 3, borderColor: theme.global.current.value.dark ? '#1c2c38' : '#fff' },
    data: compositionItems.value.map(item => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })) }],
}, theme.global.current.value.dark))
const provinceComparisonOption = computed(() => {
  const field = fields.value.find(field => field.key === operatingDefaultMetric(props.group))!
  return adaptChartOptionForTheme({
    textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
    grid: { left: 160, right: 100, top: 30, bottom: 35 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } }, valueFormatter: (value: number) => `${nf.format(value)} ${unitLabel(field)}` },
    xAxis: { type: 'value', name: unitLabel(field), splitLine: { lineStyle: { color: '#e8eef3' } } },
    yAxis: { type: 'category', inverse: true, data: provinceRows.value.map(row => row.chartName.replace(/^Tỷ lệ thuê bao\s*/i, '')), axisTick: { show: false }, axisLabel: { width: 145, overflow: 'break', fontWeight: 650 } },
    series: [{ type: 'bar', barMaxWidth: 30, cursor: 'pointer', label: { show: true, position: 'right', formatter: ({ dataIndex }: { dataIndex: number }) => format(provinceRows.value[dataIndex]?.metrics[field.key], field.unit) },
      data: provinceRows.value.map(row => ({ value: row.metrics[field.key] == null ? null : field.unit === 'money' ? row.metrics[field.key]! / 1_000_000 : row.metrics[field.key], itemStyle: { color: kpiServiceColor(row.kpi, row.chartName), borderRadius: [0, 4, 4, 0] } })) }],
  }, theme.global.current.value.dark)
})
function selectProvinceChart(event: { dataIndex?: number }) {
  const row = provinceRows.value[event.dataIndex ?? -1]
  if (row) emit('update:selectedKpi', row.kpi)
}
const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const monthLabel = computed(() => `${props.month.slice(5)}/${props.month.slice(0, 4)}`)
const previousMonthLabel = computed(() => {
  const [year, month] = props.month.split('-').map(Number)
  return month === 1 ? `12/${year! - 1}` : `${String(month! - 1).padStart(2, '0')}/${year}`
})
const history = ref<KpiV2OperatingRow[]>([])
const loadingHistory = ref(false)
const historyError = ref('')
let requestVersion = 0
watch(() => [props.group, props.month, props.scope, props.unitCode, props.selectedKpi] as const, async () => {
  const version = ++requestVersion
  history.value = []
  historyError.value = ''
  loadingHistory.value = false
  if (!isHistory.value || !props.selectedKpi) return
  loadingHistory.value = true
  try {
    const result = await kpiApi.v2OperatingTrend(props.month, props.selectedKpi, props.scope === 'unit' && props.unitCode ? props.unitCode : '237', props.group)
    if (version === requestVersion) history.value = result
  } catch (cause) { if (version === requestVersion) historyError.value = getAuthErrorMessage(cause) }
  finally { if (version === requestVersion) loadingHistory.value = false }
}, { immediate: true })
const historyRows = computed(() => Array.from({ length: Number(props.month.slice(5)) }, (_, index) => {
  const month = `${props.month.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`
  return { label: `Tháng ${index + 1}`, row: history.value.find(row => row.month === month) }
}))
const chartRows = computed(() => isHistory.value ? historyRows.value : comparisonRows.value.map(row => ({ label: row.unitName.replace(/^Trung tâm Viễn thông\s*/i, ''), row })))
const rankColor = (row: KpiV2OperatingRow) => operatingRankColor(row, props.rows, props.group)
const debtUnitOption = computed(() => {
  const items = chartRows.value
  const ranking = !isHistory.value
  const lineColor = theme.global.current.value.dark ? '#A5B4FC' : '#4338CA'
  return adaptChartOptionForTheme({
    textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
    tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 12 }, axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const item = items[params[0]?.dataIndex ?? -1]
        if (!item) return ''
        const safe = item.label.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
        return `${safe}<br/>Số đã thu: ${format(item.row?.metrics.TONG_TRA, 'money')} triệu đồng<br/>Tỷ lệ thanh toán: ${format(item.row?.metrics.TYLE_THANHTOAN, 'percent')}<br/>Tỷ lệ hoàn thành: ${format(item.row?.metrics.TYLE_HOAN_THANH, 'percent')}<br/>Điểm: ${format(item.row?.metrics.DIEM, 'point')}<br/>Hạng: ${item.row?.rank && item.row.rank > 0 ? item.row.rank : '—'}`
      } },
    grid: { left: 65, right: 70, top: 35, bottom: ranking ? 110 : 45 },
    xAxis: { type: 'category', data: items.map(item => item.label), axisTick: { alignWithLabel: true }, axisLabel: { interval: 0, width: 95, overflow: 'truncate',
      rich: Object.assign({ name: { fontSize: 12, fontWeight: 700, lineHeight: 19, color: theme.global.current.value.dark ? '#e0ecf5' : '#244252' } }, ...items.map((item, index) => ({ [`value${index}`]: { color: item.row ? rankColor(item.row) : '#8193a3', fontWeight: 700, fontSize: 11, lineHeight: 17 }, [`rank${index}`]: { color: item.row ? rankColor(item.row) : '#8193a3', fontWeight: 650, fontSize: 10, lineHeight: 16 } }))),
      formatter: (label: string, index: number) => { const row = items[index]?.row; return ranking ? `{name|${label.replace(/[{}|]/g, '')}}\n{value${index}|${format(row?.metrics.TYLE_THANHTOAN, 'percent')}}\n{rank${index}|Điểm ${format(row?.metrics.DIEM, 'point')} · Hạng ${row?.rank && row.rank > 0 ? row.rank : '—'}}` : label },
    } },
    yAxis: [
      { type: 'value', name: 'Triệu đồng', axisLabel: { formatter: (value: number) => nf.format(value) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
      { type: 'value', name: 'Tỷ lệ (%)', position: 'right', min: 0, axisLabel: { formatter: (value: number) => `${nf.format(value)}%` }, splitLine: { show: false } },
    ],
    series: [
      { name: 'Số đã thu', type: 'bar', yAxisIndex: 0, barMaxWidth: 42, cursor: 'pointer', data: items.map(item => ({ value: item.row?.metrics.TONG_TRA == null ? null : item.row.metrics.TONG_TRA / 1_000_000, itemStyle: { color: ranking && item.row ? rankColor(item.row) : '#1674c6', borderRadius: [4, 4, 0, 0] } })) },
      { name: 'Tỷ lệ thanh toán', type: 'line', yAxisIndex: 1, connectNulls: false, symbol: 'circle', symbolSize: 7, cursor: 'pointer', lineStyle: { width: 2.5, color: '#16a6a0' }, itemStyle: { color: '#16a6a0' }, data: items.map(item => item.row?.metrics.TYLE_THANHTOAN ?? null), markLine: { silent: true, symbol: 'none', label: { formatter: '100%', position: 'end', color: '#8193a3', fontSize: 10 }, lineStyle: { color: '#8193a3', type: 'dotted', width: 1 }, data: [{ yAxis: 100 }] } },
      { name: 'Tỷ lệ hoàn thành', type: 'line', yAxisIndex: 1, connectNulls: false, symbol: 'diamond', symbolSize: 8, cursor: 'pointer', lineStyle: { width: 2.5, color: lineColor, type: 'dashed' }, itemStyle: { color: lineColor }, data: items.map(item => item.row?.metrics.TYLE_HOAN_THANH ?? null) },
    ],
  }, theme.global.current.value.dark)
})
const pscFields = computed(() => ['PSC_THANG_BC', 'THUC_TANG_THANG_BC', 'TYLE_NGUNG_PSC_LK'].map(key => fieldsByGroup.psc.find(field => field.key === operatingMetricKey('psc', key, period.value))!))
const pscOverviewRows = computed(() => props.scope === 'province'
  ? provinceRows.value.map(row => ({ label: row.chartName.replace(/^Tỷ lệ thuê bao\s*/i, '').replace(/\s*ngưng PSC\/PSC.*$/i, ''), row }))
  : chartRows.value)
function pscOption(timeline: boolean) {
  const items = timeline ? historyRows.value : pscOverviewRows.value
  const ranking = !timeline && props.scope === 'unit' && !isHistory.value
  const textColor = theme.global.current.value.dark ? '#e0ecf5' : '#244252'
  return adaptChartOptionForTheme({
    textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
    legend: { show: false },
    tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 12 },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const item = items[params[0]?.dataIndex ?? -1]
        if (!item) return ''
        const safe = item.label.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
        return [safe, ...pscFields.value.map(field => `${field.title}: ${format(item.row?.metrics[field.key], field.unit)}`), `Điểm: ${format(item.row?.metrics.DIEM, 'point')}`, `Hạng: ${item.row?.rank && item.row.rank > 0 ? item.row.rank : '—'}`].join('<br/>')
      }, axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.07)' } } },
    grid: { left: 65, right: 70, top: 35, bottom: ranking ? 110 : 55 },
    xAxis: { type: 'category', data: items.map(item => item.label), axisTick: { alignWithLabel: true }, axisLabel: { interval: 0, width: 92, overflow: 'truncate',
      rich: Object.assign({ unit: { fontSize: 12, fontWeight: 700, lineHeight: 19, color: textColor } }, ...items.map((item, index) => ({ [`score${index}`]: { fontSize: 11, fontWeight: 700, lineHeight: 16, color: item.row && ranking ? rankColor(item.row) : textColor }, [`rank${index}`]: { fontSize: 10, fontWeight: 650, lineHeight: 15, color: item.row && ranking ? rankColor(item.row) : '#657b8b' } }))),
      formatter: (label: string, position: number) => {
        const row = items[position]?.row
        return ranking ? `{unit|${label.replace(/[{}|]/g, '')}}\n{score${position}|Điểm ${format(row?.metrics.DIEM, 'point')}}\n{rank${position}|Hạng ${row?.rank && row.rank > 0 ? row.rank : '—'}}` : label
      } } },
    yAxis: [
      { type: 'value', name: 'Thuê bao', minInterval: 1, axisLabel: { formatter: (value: number) => nf.format(value) }, splitLine: { lineStyle: { color: '#e8eef3' } } },
      { type: 'value', name: 'Ngưng PSC (%)', position: 'right', axisLabel: { formatter: (value: number) => `${nf.format(value)}%` }, splitLine: { show: false } },
    ],
    series: pscFields.value.map((field, index) => ({ name: field.title, type: index === 2 ? 'line' : 'bar', yAxisIndex: index === 2 ? 1 : 0, barMaxWidth: index === 0 ? 42 : 12, symbol: 'circle', symbolSize: 7, connectNulls: false, cursor: 'pointer',
      lineStyle: { color: theme.global.current.value.dark ? '#A5B4FC' : '#4338CA', width: 2.5, type: 'dashed' }, label: { show: false },
      data: items.map(item => { const value = item.row?.metrics[field.key] ?? null; return { value, itemStyle: { color: index === 0 ? ranking && item.row ? rankColor(item.row) : '#1674c6' : index === 1 ? value != null && value < 0 ? '#d5424b' : '#16a6a0' : theme.global.current.value.dark ? '#A5B4FC' : '#4338CA', borderRadius: [4, 4, 0, 0] } } }) })),
  }, theme.global.current.value.dark)
}
const pscOverviewOption = computed(() => pscOption(false))
const pscScore = computed(() => summaryRow.value?.metrics.DIEM)
function selectPscChart(event: { dataIndex?: number }) {
  if (props.scope === 'province') selectProvinceChart(event)
  else selectChart(event)
}
function selectChart(event: { dataIndex?: number }) {
  if (props.scope === 'province') return
  if (props.unitCode) { emit('selectUnit', null); return }
  const row = chartRows.value[event.dataIndex ?? -1]?.row
  if (row) emit('selectUnit', row.unitCode)
}
function selectTable(row: KpiV2OperatingRow) {
  emit('update:selectedKpi', row.kpi)
}
</script>

<template>
  <div class="operating-dashboard">
    <v-alert v-if="group === 'debt'" class="mb-4" type="info" variant="tonal" density="compact">Tháng báo cáo {{ monthLabel }} · dữ liệu tháng T−1: {{ previousMonthLabel }}.</v-alert>
    <div v-if="scope === 'unit'" class="operating-controls">
      <v-autocomplete :model-value="selectedKpi" :items="kpiOptions" label="Chọn chỉ tiêu KPI" variant="outlined" density="compact" hide-details @update:model-value="emit('update:selectedKpi', $event)" />
      <div v-if="group === 'psc'" class="operating-quick-metrics unit-period"><span>Kỳ số liệu</span><v-btn-toggle v-model="period" mandatory color="primary" variant="tonal" density="comfortable" class="operating-metric-toggle"><v-btn value="monthly">Trong tháng</v-btn><v-btn value="cumulative">Lũy kế</v-btn></v-btn-toggle></div>
      <v-btn v-if="scope === 'unit' && unitCode" variant="tonal" color="primary" prepend-icon="mdi-arrow-left" @click="emit('selectUnit', null)">Tất cả địa bàn</v-btn>
    </div>
    <div v-if="group === 'psc' && scope === 'province'" class="operating-quick-metrics province-period">
      <v-btn-toggle v-if="group === 'psc' && scope === 'province'" v-model="period" mandatory color="primary" variant="tonal" density="comfortable" class="operating-metric-toggle"><v-btn value="monthly">Trong tháng</v-btn><v-btn value="cumulative">Lũy kế</v-btn></v-btn-toggle>
    </div>
    <div v-if="scope === 'province'" class="operating-province-charts">
      <v-card class="panel province-panel" elevation="0">
        <h3>{{ group === 'psc' ? 'Cơ cấu thuê bao PSC' : 'Tiến độ thu nợ toàn tỉnh' }} · {{ monthLabel }}</h3>
        <p>{{ group === 'psc' ? period === 'cumulative' ? 'Lũy kế đến tháng báo cáo' : 'Trong tháng' : `Dữ liệu tháng ${previousMonthLabel}` }}</p>
        <div v-if="compositionItems.length" class="recovery-visual"><VChart :option="compositionOption" style="height:260px" autoresize /><div v-if="group === 'debt'" class="recovery-center"><span>Tỷ lệ thanh toán</span><strong>{{ format(summaryRow?.metrics.TYLE_THANHTOAN, 'percent') }}</strong></div></div>
        <v-alert v-else class="ma-4" type="info" variant="tonal" density="compact">Chưa có số liệu cơ cấu phù hợp.</v-alert>
        <div class="composition-legend"><div v-for="item in compositionItems" :key="item.name"><i :style="{ background: item.color }" /><span><strong>{{ item.name }}</strong><small>{{ format(item.value, group === 'psc' ? 'count' : 'money') }} {{ group === 'psc' ? 'thuê bao' : 'triệu đồng' }}</small></span><b>{{ nf.format(item.value / compositionTotal * 100) }}%</b></div></div>
        <div v-if="group === 'debt'" class="debt-summary"><div><span>Tổng nợ</span><strong>{{ format(summaryRow?.metrics.TONG_NO, 'money') }} <small>triệu đồng</small></strong></div><div v-if="debtBalance != null && debtBalance < 0"><span>Thu vượt tổng nợ</span><strong>{{ format(Math.abs(debtBalance), 'money') }} <small>triệu đồng</small></strong></div><div><span>Tỷ lệ hoàn thành</span><strong>{{ format(summaryRow?.metrics.TYLE_HOAN_THANH, 'percent') }}</strong></div></div>
      </v-card>
      <v-card class="panel province-panel" elevation="0"><h3>{{ group === 'psc' ? 'Tỷ lệ ngưng PSC lũy kế theo dịch vụ' : 'Tỷ lệ thu theo nhóm nợ' }}</h3><p>{{ monthLabel }} · {{ group === 'psc' ? 'Càng thấp càng tốt' : 'Số đã thu / số nợ · mốc 100% là thu đủ số nợ' }}</p><VChart v-if="group === 'psc'" :option="provinceComparisonOption" :style="{ height: `${Math.max(340, provinceRows.length * 55 + 90)}px` }" autoresize @click="selectProvinceChart" /><div v-else class="debt-rate-groups"><div v-for="(item, index) in debtGroups" :key="item.name" class="debt-rate-group"><div class="debt-rate-heading"><strong>{{ item.name }}</strong><b :style="{ color: debtRateColor(item.rate) }">{{ format(item.rate, 'percent') }}</b></div><div class="debt-rate-amounts"><span>Số nợ <strong>{{ format(item.debt, 'money') }}</strong></span><span>Đã thu <strong>{{ format(item.paid, 'money') }}</strong></span><small>triệu đồng</small></div><VChart v-if="item.rate != null" :option="debtRateOptions[index]" style="height:90px" autoresize /><p v-else class="debt-rate-empty">Chưa có số nợ hợp lệ để tính tỷ lệ.</p></div></div></v-card>
    </div>
    <template v-else-if="group === 'psc'">
      <v-card class="panel ranking-panel psc-panel mb-5" elevation="0">
        <div class="psc-heading"><div><h3>{{ isHistory ? 'Diễn biến PSC' : 'So sánh PSC theo địa bàn' }} · {{ kpiTitle }}</h3><p>{{ monthLabel }} · {{ period === 'cumulative' ? 'Lũy kế' : 'Trong tháng' }}{{ !unitCode ? ' · Sắp theo xếp hạng' : ` · ${unitName}` }}</p></div><div v-if="summaryRow && unitCode" class="psc-score"><span>Điểm <strong>{{ format(pscScore, 'point') }}</strong></span><span v-if="summaryRow.rank && summaryRow.rank > 0">Hạng <strong>{{ summaryRow.rank }}</strong></span></div></div>
        <v-progress-linear v-if="isHistory && loadingHistory" indeterminate color="primary" />
        <v-alert v-if="isHistory && historyError" class="ma-4" type="error" variant="tonal" density="compact">{{ historyError }}</v-alert>
        <div class="rank-legend psc-legend"><span v-if="scope === 'unit' && !unitCode"><i :style="{ background: operatingRankColors.top }" />Top 3</span><span v-if="scope === 'unit' && !unitCode"><i :style="{ background: operatingRankColors.achieved }" />Các hạng khác</span><span v-if="scope === 'unit' && !unitCode"><i :style="{ background: operatingRankColors.bottom }" />3 hạng cuối</span><span v-else><i style="background:#1674c6" />{{ pscFields[0]?.title }}</span><span><i style="background:#16a6a0" />{{ pscFields[1]?.title }} (âm: đỏ)</span><span><i class="psc-line-key" />Tỷ lệ ngưng PSC lũy kế</span></div>
        <div v-if="!isHistory || !historyError" class="ranking-scroll"><VChart :option="pscOverviewOption" :style="{ height: '430px', minWidth: scope === 'unit' && !unitCode ? `${Math.max(880, pscOverviewRows.length * 105)}px` : '600px' }" autoresize @click="selectPscChart" /></div>
      </v-card>
    </template>
    <template v-else>
    <v-progress-linear v-if="loadingHistory" class="mb-3" indeterminate color="primary" />
    <v-alert v-if="historyError" class="mb-3" type="error" variant="tonal" density="compact">{{ historyError }}</v-alert>
    <v-alert v-if="isHistory && !loadingHistory && !historyError && !history.length" class="mb-3" type="info" variant="tonal" density="compact">Chưa có số liệu diễn biến cho đơn vị và KPI đang chọn.</v-alert>
    <v-card v-else-if="!isHistory || !historyError" class="panel ranking-panel mb-5" elevation="0">
      <h3>{{ isHistory ? 'Diễn biến' : 'Xếp hạng địa bàn' }}: {{ kpiTitle }}</h3>
      <p>{{ isHistory ? `Năm ${month.slice(0, 4)} · ${unitName}` : monthLabel }} · cột: số đã thu (triệu đồng) · đường: tỷ lệ (%)</p>
      <div class="rank-legend debt-combo-legend">
        <template v-if="!isHistory"><span><i :style="{ background: operatingRankColors.top }" />Top 3</span><span><i :style="{ background: operatingRankColors.achieved }" />Đạt kế hoạch</span><span><i :style="{ background: operatingRankColors.warning }" />Chưa đạt kế hoạch</span><span><i :style="{ background: operatingRankColors.bottom }" />3 hạng cuối</span><span><i :style="{ background: operatingRankColors.noPlan }" />Chưa xếp hạng</span></template>
        <span v-else><i style="background:#1674c6" />Số đã thu</span>
        <span><i class="debt-line-key" style="border-color:#16a6a0" />Tỷ lệ thanh toán</span>
        <span><i class="debt-line-key is-dashed" :style="{ borderColor: theme.global.current.value.dark ? '#A5B4FC' : '#4338CA' }" />Tỷ lệ hoàn thành</span>
      </div>
      <div class="ranking-scroll"><VChart :option="debtUnitOption" :style="{ height: '430px', minWidth: isHistory ? '700px' : `${Math.max(880, chartRows.length * 105)}px` }" autoresize @click="selectChart" /></div>
    </v-card>
    </template>
    <div class="section-heading"><h2>1. {{ group === 'psc' ? 'BÁO CÁO PSC' : 'BÁO CÁO THU NỢ' }} {{ scope === 'province' ? 'TOÀN TỈNH' : 'ĐỊA BÀN CẤP 2' }}</h2><small>{{ monthLabel }} · {{ group === 'debt' ? 'Số tiền: triệu đồng · dữ liệu T−1' : 'Sản lượng: thuê bao' }}</small></div>
    <v-progress-linear v-if="loadingPrevious" class="mb-2" indeterminate color="primary" />
    <v-alert v-if="previousError" class="mb-3" type="warning" variant="tonal" density="compact">Không lấy được dữ liệu so sánh {{ previousMonthLabel }}: {{ previousError }} <v-btn size="small" variant="text" @click="previousError = ''">Đóng</v-btn></v-alert>
    <v-table v-if="scope === 'unit' && !unitCode" class="operating-table matrix-table panel" density="compact">
      <thead><tr><th>Chỉ tiêu KPI</th><th v-for="unit in matrixUnits" :key="unit.code">{{ unit.name }}</th></tr></thead>
      <tbody><tr v-for="item in kpiOptions" :key="item.value" :class="{ selected: item.value === selectedKpi }" tabindex="0" @click="emit('update:selectedKpi', item.value)" @keydown.enter.prevent="emit('update:selectedKpi', item.value)"><td><strong>{{ rows.find(row => row.kpi === item.value)?.chartName }}</strong><small>{{ item.value }}</small></td><td v-for="unit in matrixUnits" :key="unit.code"><strong>{{ matrixValue(item.value, unit.code, group === 'psc' ? 'PSC_THANG_BC' : 'TONG_TRA', group === 'psc' ? 'count' : 'money') }}</strong><small class="monthly-change" :style="{ color: changeColor(displayedChange(item.value, unit.code)) }" :title="group === 'psc' ? period === 'cumulative' ? 'Thực tăng lũy kế' : 'Thực tăng so tháng trước' : `So tháng báo cáo ${previousMonthLabel}`"><v-icon :icon="changeIcon(displayedChange(item.value, unit.code))" size="13" />{{ loadingPrevious ? '…' : changeText(displayedChange(item.value, unit.code)) }} <span>{{ group === 'psc' && period === 'cumulative' ? 'thực tăng lũy kế' : `so ${previousMonthLabel}` }}</span></small><small>{{ group === 'psc' ? 'Ngưng PSC' : 'Thanh toán' }} {{ matrixValue(item.value, unit.code, group === 'psc' ? 'TYLE_NGUNG_PSC_LK' : 'TYLE_THANHTOAN', 'percent') }} · Điểm {{ matrixValue(item.value, unit.code, 'DIEM', 'point') }}</small></td></tr></tbody>
    </v-table>
    <v-table v-else class="operating-table panel" density="compact">
      <thead><tr><th>Chỉ tiêu KPI</th><template v-if="group === 'psc'"><th colspan="3">Trong tháng</th><th colspan="5">Lũy kế đến tháng báo cáo</th><th v-if="scope === 'unit'" colspan="2">Đánh giá</th></template><template v-else><th colspan="3">Số nợ</th><th :colspan="scope === 'unit' ? 4 : 3">Số đã thu</th><th :colspan="scope === 'province' ? 2 : 4">Đánh giá</th></template></tr><tr><th>Mã / tên KPI</th><template v-for="field in tableFields" :key="field.key"><th>{{ field.title }}</th><th v-if="scope === 'unit' && group === 'debt' && field.key === 'TONG_TRA'">± so {{ previousMonthLabel }}</th></template><th v-if="scope === 'unit'">Hạng</th></tr></thead>
      <tbody><tr v-for="row in tableRows" :key="`${row.kpi}|${row.unitCode}`" tabindex="0" :class="{ selected: scope === 'unit' && row.kpi === selectedKpi }" @click="selectTable(row)" @keydown.enter.prevent="selectTable(row)" @keydown.space.prevent="selectTable(row)"><td><strong>{{ row.chartName }}</strong><small>{{ row.kpi }}</small></td><template v-for="field in tableFields" :key="field.key"><td :style="{ color: group === 'psc' && (field.key === 'THUC_TANG_THANG_BC' || field.key === 'TB_THUC_TANG_LK') ? changeColor(row.metrics[field.key] ?? null) : undefined }"><span v-if="group === 'psc' && (field.key === 'THUC_TANG_THANG_BC' || field.key === 'TB_THUC_TANG_LK')" class="monthly-change"><v-icon :icon="changeIcon(row.metrics[field.key] ?? null)" size="15" />{{ changeText(row.metrics[field.key] ?? null) }}</span><template v-else>{{ format(row.metrics[field.key], field.unit) }}</template></td><td v-if="scope === 'unit' && group === 'debt' && field.key === 'TONG_TRA'" :style="{ color: changeColor(monthlyChange(row.kpi, row.unitCode)) }"><span class="monthly-change"><v-icon :icon="changeIcon(monthlyChange(row.kpi, row.unitCode))" size="15" />{{ loadingPrevious ? '…' : changeText(monthlyChange(row.kpi, row.unitCode)) }}</span></td></template><td v-if="scope === 'unit'">{{ row.rank != null && row.rank > 0 ? row.rank : '—' }}</td></tr></tbody>
    </v-table>
    <v-alert v-if="(scope === 'province' || unitCode) && !tableRows.length" class="mt-3" type="info" variant="tonal" density="compact">Chưa có số liệu cho phạm vi đang chọn.</v-alert>
  </div>
</template>

<style scoped>
.debt-combo-legend{font-size:11px!important;gap:14px!important}.debt-line-key{width:20px!important;height:0!important;border-top:2px solid;border-radius:0!important}.debt-line-key.is-dashed{border-top-style:dashed}
.debt-rate-groups{display:flex;flex-direction:column;justify-content:center;gap:24px;min-height:365px;padding:22px 26px}.debt-rate-group{padding:0 0 6px}.debt-rate-group+.debt-rate-group{border-top:1px solid rgba(var(--v-border-color),.12);padding-top:22px}.debt-rate-heading{display:flex;align-items:baseline;justify-content:space-between;gap:14px}.debt-rate-heading>strong{font-size:15px;font-weight:750}.debt-rate-heading>b{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}.debt-rate-amounts{display:flex;align-items:baseline;gap:10px 22px;flex-wrap:wrap;margin-top:8px;font-size:12px}.debt-rate-amounts span{color:rgba(var(--v-theme-on-surface),.75)}.debt-rate-amounts strong{margin-left:5px;color:rgb(var(--v-theme-on-surface));font-weight:700;font-variant-numeric:tabular-nums}.debt-rate-amounts small{font-size:10px;opacity:.6}.debt-rate-empty{padding:20px 0!important;text-align:left!important}
.recovery-visual{position:relative}.recovery-center{position:absolute;top:49%;left:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none}.recovery-center span{display:block;font-size:11px;opacity:.7;white-space:nowrap}.recovery-center strong{display:block;font-size:26px;font-weight:800;color:rgb(var(--v-theme-primary));margin-top:6px}.debt-summary{margin:0 16px 16px;border-top:1px solid rgba(var(--v-border-color),.12)}.debt-summary>div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:12px;padding:10px 0;border-bottom:1px solid rgba(var(--v-border-color),.1)}.debt-summary span{opacity:.75}.debt-summary strong{font-variant-numeric:tabular-nums}.debt-summary small{font-weight:500;opacity:.7}
.monthly-change{display:inline-flex!important;align-items:center;justify-content:flex-end;gap:3px;font-weight:700;opacity:1!important}.monthly-change span{font-weight:400;opacity:.7}
.operating-province-charts{display:grid;grid-template-columns:minmax(380px,1fr) minmax(0,2fr);gap:16px;align-items:stretch;margin-bottom:22px}.province-period{justify-content:flex-end}.unit-period{margin-bottom:0!important}.matrix-table :deep(th:not(:first-child)){text-align:center;min-width:145px}.matrix-table :deep(td small){white-space:nowrap;font-size:10px}.operating-controls{margin-top:2px}.operating-controls :deep(.v-input){max-width:580px!important}.operating-table :deep(tbody tr.selected td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 13%,rgb(var(--v-theme-surface)))!important}@media(max-width:1000px){.operating-province-charts{grid-template-columns:1fr}}
.psc-heading{position:relative;padding:26px 100px 4px;text-align:center}.psc-heading h3{padding:0!important;text-align:center!important}.psc-heading p{padding:7px 0 0!important;text-align:center!important}.psc-score{display:flex;justify-content:center;gap:14px;white-space:nowrap;color:rgba(var(--v-theme-on-surface),.65);font-size:12px;margin-top:8px}.psc-score strong{color:rgb(var(--v-theme-primary));font-size:14px;margin-left:4px}.psc-legend{font-size:11px;margin:12px 12px 0;gap:14px}.psc-line-key{width:20px!important;height:0!important;border-top:2px dashed #4338CA;border-radius:0!important}@media(max-width:700px){.psc-heading{padding:18px 16px 4px}}
.operating-quick-metrics{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 16px}.operating-quick-metrics>span{font-size:12px;font-weight:650;color:rgba(var(--v-theme-on-surface),.7)}.operating-metric-toggle{height:auto!important;flex-wrap:wrap;gap:6px;overflow:visible}.operating-metric-toggle :deep(.v-btn){border:1px solid rgba(var(--v-border-color),.18)!important;border-radius:5px!important;min-height:36px;height:36px!important;padding:0 14px;text-transform:none;letter-spacing:0;font-size:12px;font-weight:650}.operating-metric-toggle :deep(.v-btn--active){border-color:rgb(var(--v-theme-primary))!important;background:rgba(var(--v-theme-primary),.09)}
.province-panel{height:100%}.composition-legend{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;padding:0 16px 16px}.composition-legend>div{display:flex;gap:7px;align-items:center;border-bottom:1px solid rgba(var(--v-border-color),.12);padding:8px 0;font-size:12px}.composition-legend i{width:10px;height:10px;border-radius:2px;flex-shrink:0}.composition-legend span{flex:1}.composition-legend small{display:block;font-size:10px;opacity:.65;margin-top:4px}.composition-legend b{font-variant-numeric:tabular-nums}
.rank-legend{display:flex;justify-content:center;gap:18px;flex-wrap:wrap;font-size:12px;margin:14px 12px 0}.rank-legend span{display:inline-flex;align-items:center;gap:6px}.rank-legend i{width:15px;height:10px;border-radius:2px}.ranking-scroll{overflow-x:auto}.ranking-panel{overflow:hidden}

.operating-dashboard{padding:0 20px 22px}.operating-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}.operating-controls :deep(.v-input){flex:1 1 260px;max-width:560px}.context-heading{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px}.context-heading small{opacity:.65}.panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}.metric-card{padding:15px 18px;border-top:3px solid rgb(var(--v-theme-primary))}.metric-card small,.metric-card strong,.metric-card span{display:block}.metric-card small{font-weight:650;opacity:.7;font-size:12px}.metric-card strong{font-size:24px;font-weight:800;color:rgb(var(--v-theme-primary));margin:8px 0 4px;font-variant-numeric:tabular-nums}.metric-card span{font-size:11px;opacity:.6}.panel h3{text-align:center;font-size:15px;padding:16px 12px 0}.panel p{text-align:center;font-size:12px;opacity:.65;padding:6px 12px 0}.section-heading{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:baseline;margin:12px 0}.section-heading h2{font-size:18px;color:#d52d31;font-weight:800}.section-heading small{font-size:12px;opacity:.65}.operating-table :deep(table){border-spacing:0;border-collapse:separate;min-width:1100px;width:100%}.operating-table :deep(th){background:#086fb7!important;color:#fff!important;font-weight:750!important;white-space:nowrap;font-size:12px}.operating-table :deep(th:not(:first-child)),.operating-table :deep(td:not(:first-child)){text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.operating-table :deep(th:first-child),.operating-table :deep(td:first-child){position:sticky;left:0;min-width:200px;z-index:1;background:rgb(var(--v-theme-surface));box-shadow:3px 0 5px rgba(18,48,70,.06)}.operating-table :deep(th:first-child){z-index:2}.operating-table :deep(td){font-size:12px;border-bottom:1px solid rgba(var(--v-border-color),.12)}.operating-table :deep(td small){display:block;font-size:10px;opacity:.6;margin-top:4px}.operating-table :deep(tr){cursor:pointer}.operating-table :deep(tbody tr:nth-child(even) td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 3%,rgb(var(--v-theme-surface)))}.operating-table :deep(tbody tr:hover td),.operating-table :deep(tr.selected td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 9%,rgb(var(--v-theme-surface)))}.operating-table :deep(tr:focus-visible){outline:2px solid rgb(var(--v-theme-primary));outline-offset:-2px}
.operating-table :deep(td small){font-size:12px;font-weight:600;line-height:1.55;opacity:1;color:rgba(var(--v-theme-on-surface),.78);margin-top:5px}
.matrix-table :deep(td){padding:9px 12px!important}
.matrix-table :deep(td .monthly-change){display:flex!important;width:100%;margin-top:5px}
.monthly-change span{font-weight:600;opacity:.9}
</style>
