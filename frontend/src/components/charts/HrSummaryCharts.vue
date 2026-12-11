<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import type { HrSummary } from '../../types/hr'
import { hrCategory, hrNumber } from '../../utils/hr'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import '../../plugins/echarts'

const props = defineProps<{ rows: HrSummary[]; training?: boolean; compact?: boolean; selectedUnit: string | null; title: string }>()
const emit = defineEmits<{ selectUnit: [value: string | null] }>()
const theme = useTheme()
const categories = computed(() => props.training ? ['Đã làm bài', 'Chưa làm bài'] : [...new Set(props.rows.map(row => row.category || 'Chưa phân loại'))])
const colors = ['#1674c6', '#16a6a0', '#8660cd', '#d18a22', '#8193a3']
const color = (category: string, index: number) => category === 'DAT' || category === 'Đã làm bài' ? '#20984f' : category === 'KHONG_DAT' ? '#d5424b' : category === 'Chưa làm bài' ? '#E4AD61' : category === 'Tuyển dụng mới' ? '#1674c6' : category === 'Điều động đến' ? '#16a6a0' : colors[index % colors.length]
const units = computed(() => [...new Set(props.rows.map(row => row.unit))].sort((a, b) => {
  const rowsA = props.rows.filter(row => row.unit === a), rowsB = props.rows.filter(row => row.unit === b)
  if (props.training) return (rowsA[0]?.rank ?? Infinity) - (rowsB[0]?.rank ?? Infinity) || a.localeCompare(b, 'vi')
  return rowsB.reduce((sum, row) => sum + (row.total ?? 0), 0) - rowsA.reduce((sum, row) => sum + (row.total ?? 0), 0) || a.localeCompare(b, 'vi')
}))
const count = (unit: string | null, category: string) => props.rows.filter(row => !unit || row.unit === unit).reduce((sum, row) => sum + (props.training ? category === 'Đã làm bài' ? row.done ?? 0 : row.pending ?? 0 : row.category === category ? row.total ?? 0 : 0), 0)
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const bar = computed(() => adaptChartOptionForTheme({
  textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
  legend: { top: 8, data: categories.value.map(hrCategory), textStyle: { fontSize: 12 } },
  grid: { top: props.training ? 52 : 65, bottom: props.training ? 35 : 95, left: props.training ? 195 : 65, right: props.training ? 165 : 80 },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } }, backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 12 },
    formatter: (items: Array<{ dataIndex: number }>) => { const unit = units.value[items[0]?.dataIndex ?? -1]; if (!unit) return ''; const row = props.rows.find(row => row.unit === unit); return [escape(unit), ...categories.value.map(category => `${escape(hrCategory(category))}: ${hrNumber(count(unit, category))}`), ...(props.training ? [`Tỷ lệ đã làm: ${hrNumber(row?.rate)}%`, `Xếp hạng đợt: ${hrNumber(row?.rank)}`] : [])].join('<br/>') } },
  xAxis: props.training ? [{ type: 'value', min: 0, minInterval: 1, splitLine: { lineStyle: { color: 'rgba(129,152,173,.15)' } } }]
    : [{ type: 'category', data: units.value, axisTick: { show: false }, axisLabel: { interval: 0, width: 105, overflow: 'truncate', rotate: 25, fontSize: 12,
      formatter: (value: string) => value.replace(/^Trung tâm Viễn thông\s*/i, 'TTVT ') } }],
  yAxis: props.training ? { type: 'category', inverse: true, data: units.value, axisTick: { show: false }, axisLabel: { width: 178, overflow: 'truncate', fontSize: 12, formatter: (value: string) => value.replace(/^Trung tâm Viễn thông\s*/i, 'TTVT ') } }
    : [
      { type: 'value', min: 0, minInterval: 1, name: 'Hồ sơ', splitLine: { lineStyle: { color: 'rgba(129,152,173,.15)' } } },
    ],
  series: categories.value.map((category, index) => ({ name: hrCategory(category), type: 'bar', stack: 'total', barMaxWidth: 26, cursor: 'pointer',
    itemStyle: { color: color(category, index) }, data: units.value.map(unit => ({ value: count(unit, category), itemStyle: {
      borderRadius: categories.value.slice(index + 1).every(next => !count(unit, next)) ? props.training ? [0, 3, 3, 0] : [3, 3, 0, 0] : 0,
    } })),
    label: { show: true, position: index === categories.value.length - 1 ? props.training ? 'right' : 'top' : 'inside', fontSize: index === categories.value.length - 1 ? 12 : 11, fontWeight: 700, color: index === categories.value.length - 1 ? '#244252' : '#fff', distance: 8,
      rich: {
        value: { fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: index === categories.value.length - 1 ? 12 : 11, fontWeight: 700, color: index === categories.value.length - 1 ? '#244252' : '#fff' },
        rate: { fontSize: 12, fontWeight: 700, color: '#244252', padding: [0, 8, 0, 0] },
        topRank: { fontSize: 13, fontWeight: 800, color: '#fff', backgroundColor: '#1674c6', borderRadius: 5, padding: [5, 8], lineHeight: 24 },
        rank: { fontSize: 12, fontWeight: 750, color: theme.global.current.value.dark ? '#91ceff' : '#0866ad', backgroundColor: theme.global.current.value.dark ? '#23445e' : '#e6f1fa', borderRadius: 5, padding: [5, 8], lineHeight: 24 },
      },
      formatter: ({ value, dataIndex }: { value: number; dataIndex: number }) => { if (props.training && index === categories.value.length - 1) { const row = props.rows.find(row => row.unit === units.value[dataIndex]); return row?.rate == null ? '' : `{rate|${hrNumber(row.rate)}%}{${row.rank != null && row.rank <= 3 ? 'topRank' : 'rank'}|Hạng ${row.rank ?? '—'}}` } return value > 0 ? `{value|${hrNumber(value)}}` : '' } },
  })),
}, theme.global.current.value.dark))
const slices = computed(() => categories.value.map((category, index) => ({ name: hrCategory(category), value: count(null, category), itemStyle: { color: color(category, index) } })).filter(item => item.value > 0))
const pie = computed(() => adaptChartOptionForTheme({ textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif' },
  tooltip: { trigger: 'item', valueFormatter: (value: number) => `${hrNumber(value)} ${props.training ? 'nhân viên' : 'hồ sơ'}` },
  legend: { bottom: 12, type: 'scroll', textStyle: { fontSize: 12 } },
  series: [{ type: 'pie', radius: ['52%', '73%'], center: ['50%', '44%'], label: { show: false },
    itemStyle: { borderWidth: 3, borderColor: theme.global.current.value.dark ? '#1c2c38' : '#fff' }, data: slices.value }],
}, theme.global.current.value.dark))
function select(event: { dataIndex?: number }) { const unit = units.value[event.dataIndex ?? -1]; if (unit) emit('selectUnit', props.selectedUnit === unit ? null : unit) }
</script>

<template>
  <v-row :class="compact ? 'ma-0 h-100' : 'mb-1'" :no-gutters="compact">
    <v-col cols="12" :lg="training ? 8 : 12">
      <v-card class="hr-panel hr-chart-panel" :class="{ 'hr-chart-panel-compact': compact }" elevation="0">
        <div class="hr-chart-heading"><h3>{{ title }}</h3><p>Nhấn vào {{ training ? 'thanh' : 'cột' }} để xem đơn vị · nhấn lại để về tất cả</p></div>
        <div v-if="units.length" :class="training ? 'hr-chart-scroll' : 'hr-chart-horizontal-scroll'"><VChart :option="bar" :style="training ? { height: `${Math.max(340, units.length * 37 + 90)}px` } : { height: compact ? '340px' : '440px', minWidth: `${Math.max(650, units.length * (compact ? 75 : 95))}px`, width: '100%' }" autoresize @click="select" /></div>
        <v-alert v-else class="ma-4" type="info" variant="tonal">Chưa có dữ liệu phù hợp bộ lọc.</v-alert>
      </v-card>
    </v-col>
    <v-col v-if="training" cols="12" lg="4"><v-card class="hr-panel hr-chart-panel" elevation="0"><h3>Tiến độ làm bài</h3><p>{{ selectedUnit || 'Tất cả đơn vị trong phạm vi lọc' }}</p><VChart v-if="slices.length" :option="pie" style="height:340px" autoresize /><v-alert v-else class="ma-4" type="info" variant="tonal">Chưa có dữ liệu cơ cấu.</v-alert></v-card></v-col>
  </v-row>
</template>

<style scoped>
.hr-chart-panel{height:100%;min-height:400px}.hr-chart-panel h3{text-align:center;font-size:16px;font-weight:750;padding:20px 16px 0}.hr-chart-panel p{text-align:center;font-size:12px;opacity:.65;margin:8px 16px 10px}.hr-chart-scroll{max-height:490px;overflow-y:auto}
.hr-chart-horizontal-scroll{overflow-x:auto}
.hr-chart-panel-compact .hr-chart-heading{min-height:100px;display:flex;flex-direction:column;justify-content:center;padding:16px 16px 10px}
.hr-chart-panel-compact .hr-chart-heading h3{padding:0}
.hr-chart-panel-compact .hr-chart-heading p{margin:8px 0 0}
</style>
