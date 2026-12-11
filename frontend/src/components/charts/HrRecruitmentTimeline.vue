<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import type { HrTimelineItem, HrKind } from '../../types/hr'
import { hrCategory, hrNumber } from '../../utils/hr'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import '../../plugins/echarts'

const props = defineProps<{ rows: HrTimelineItem[]; year: number; selectedMonth: number | null; unit: string | null; kind: HrKind }>()
const emit = defineEmits<{ selectMonth: [value: number | null] }>()
const theme = useTheme()
const months = Array.from({ length: 12 }, (_, index) => index + 1)
const categories = computed(() => [...new Set([...(props.kind === 'probation' ? ['DAT', 'KHONG_DAT'] : ['Tuyển dụng mới', 'Điều động đến']), ...props.rows.map(row => row.category)])])
const count = (month: number, category: string) => props.rows.filter(row => row.month === month && row.category === category).reduce((sum, row) => sum + row.total, 0)
const total = computed(() => props.rows.reduce((sum, row) => sum + row.total, 0))
const monthlyTotal = (month: number) => categories.value.reduce((sum, category) => sum + count(month, category), 0)
const peak = computed(() => Math.max(0, ...months.map(monthlyTotal)))
const color = (category: string, index: number) => ({ DAT: '#20984f', KHONG_DAT: '#d5424b', 'Tuyển dụng mới': '#1674c6', 'Điều động đến': '#16a6a0', 'Chưa phân loại': '#8193a3' }[category] ?? ['#8660cd', '#d18a22'][index % 2])
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const option = computed(() => adaptChartOptionForTheme({
  textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
  legend: { top: 6, data: categories.value.map(hrCategory), textStyle: { fontSize: 12 } },
  grid: { top: 65, left: 60, right: 28, bottom: 95 },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } },
    backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 12 },
    formatter: (data: { dataIndex: number }[]) => {
      const month = (data[0]?.dataIndex ?? -1) + 1
      if (month < 1 || month > 12) return ''
      const counts = categories.value.map(category => ({ category, value: count(month, category) }))
      const sum = counts.reduce((sum, item) => sum + item.value, 0)
      return [`Tháng ${String(month).padStart(2, '0')}/${props.year}`, ...counts.map(item => `${escape(hrCategory(item.category))}: ${hrNumber(item.value)}`), `Tổng: ${hrNumber(sum)} hồ sơ`, ...(props.kind === 'probation' ? [`Tỷ lệ đạt: ${sum ? `${hrNumber(count(month, 'DAT') / sum * 100)}%` : '—'}`] : [])].join('<br/>')
    } },
  xAxis: { type: 'category', data: months.map(month => ({ value: `Tháng ${month}`, textStyle: props.selectedMonth === month ? { color: '#0067b1', fontWeight: 800 } : undefined })),
    axisTick: { show: false }, axisLabel: { interval: 0, fontSize: 12, formatter: (value: string) => value.replace('Tháng ', 'T') } },
  yAxis: { type: 'value', min: 0, minInterval: 1, max: ({ max }: { max: number }) => max + Math.max(1, Math.ceil(max * .15)), name: 'Hồ sơ', nameGap: 20, nameTextStyle: { align: 'right', padding: [0, 12, 0, 0] }, splitLine: { lineStyle: { color: 'rgba(129,152,173,.15)' } } },
  series: categories.value.map((category, index) => ({ name: hrCategory(category), type: 'bar', stack: props.kind === 'probation' ? 'month-outcome' : undefined, barMaxWidth: props.kind === 'probation' ? 32 : 28, barGap: '15%', cursor: 'pointer',
    itemStyle: { color: color(category, index) },
    data: months.map(month => ({ value: count(month, category), itemStyle: { color: color(category, index), opacity: props.selectedMonth == null || props.selectedMonth === month ? 1 : .4, borderRadius: props.kind !== 'probation' || categories.value.slice(index + 1).every(next => !count(month, next)) ? [3, 3, 0, 0] : 0 } })),
    label: { show: true, position: props.kind === 'probation' ? 'inside' : 'top', fontSize: props.kind === 'probation' ? 11 : 12, fontWeight: 700, color: props.kind === 'probation' ? '#fff' : '#244252',
      rich: { value: { fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: props.kind === 'probation' ? 11 : 12, fontWeight: 700, color: props.kind === 'probation' ? '#fff' : '#244252' } },
      formatter: ({ value }: { value: number }) => value > 0 && (props.kind !== 'probation' || value >= Math.max(1, Math.ceil(peak.value * .12))) ? `{value|${hrNumber(value)}}` : '' },
    markPoint: props.kind === 'probation' && index === categories.value.length - 1 ? {
      symbol: 'circle', symbolSize: 0, silent: true, tooltip: { show: false },
      label: { show: true, position: 'top', distance: 8, fontSize: 12, fontWeight: 700, color: '#244252', formatter: ({ value }: { value: number }) => hrNumber(value) },
      data: months.filter(month => monthlyTotal(month) > 0).map(month => ({ coord: [`Tháng ${month}`, monthlyTotal(month)], value: monthlyTotal(month) })),
    } : undefined,
  })),
}, theme.global.current.value.dark))
function select(event: { componentType?: string; dataIndex?: number }) {
  if (event.componentType !== 'series' || event.dataIndex == null) return
  const month = event.dataIndex + 1
  if (month >= 1 && month <= 12) emit('selectMonth', props.selectedMonth === month ? null : month)
}
</script>

<template>
  <v-card class="hr-panel recruitment-timeline" elevation="0">
    <div class="timeline-heading"><h3>{{ kind === 'probation' ? 'Diễn biến kết quả học việc' : 'Diễn biến tuyển dụng' }} năm {{ year }}</h3><p>Toàn năm · {{ unit || 'Tất cả đơn vị' }} · Tổng <strong>{{ hrNumber(total) }}</strong> hồ sơ</p><p>Nhấn cột để xem tháng · nhấn lại để về cả năm</p></div>
    <div class="timeline-scroll"><VChart :option="option" class="timeline-chart" autoresize @click="select" /></div>
    <p class="timeline-note">{{ selectedMonth ? `Đang đánh dấu tháng ${String(selectedMonth).padStart(2, '0')}/${year}. ` : '' }}Tháng không có hồ sơ ghi nhận hiển thị 0.</p>
  </v-card>
</template>

<style scoped>
.recruitment-timeline{height:100%}.timeline-heading{min-height:100px;display:flex;flex-direction:column;justify-content:center;padding:16px 16px 10px;text-align:center}.timeline-heading h3{font-size:16px;font-weight:750}.timeline-heading p,.timeline-note{font-size:12px;opacity:.65;margin-top:5px}.timeline-heading strong{color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums}.timeline-scroll{overflow-x:auto}.timeline-chart{height:340px;min-width:420px}.timeline-note{padding:0 16px 12px;margin-top:0}
</style>
