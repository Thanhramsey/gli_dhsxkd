<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import type { BscUnit } from '../../types/bsc'
import { bscNumber as fmt, bscRankColor } from '../../utils/bsc'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import '../../plugins/echarts'

const props = defineProps<{ units: BscUnit[]; allUnits: BscUnit[] }>()
const emit = defineEmits<{ selectUnit: [code: string] }>()
const theme = useTheme()
const option = computed(() => adaptChartOptionForTheme({
  textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif' },
  grid: { top: 25, left: 180, right: 125, bottom: 35 },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } },
    backgroundColor: '#fff', borderColor: '#d5e2ed', textStyle: { color: '#244252', fontFamily: 'Be Vietnam Pro, sans-serif', fontSize: 12 },
    formatter: (items: Array<{ dataIndex: number }>) => {
      const unit = props.units[items[0]?.dataIndex ?? -1]
      const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
      return unit ? `${escape(unit.name)}<br/>Tổng điểm BSC: ${fmt(unit.score)}<br/>Hạng chung: ${fmt(unit.rank)}<br/>${unit.count} KPI` : ''
    } },
  xAxis: { type: 'value', name: 'Điểm BSC', minInterval: .1, splitLine: { lineStyle: { color: 'rgba(129,152,173,.15)' } } },
  yAxis: { type: 'category', inverse: true,
    data: props.units.map(unit => ({ value: unit.name,
      textStyle: unit.count ? undefined : { color: '#8193a3', fontStyle: 'italic' } })),
    axisTick: { show: false }, axisLabel: { width: 165, overflow: 'truncate', fontSize: 12 } },
  series: [{ name: 'Tổng điểm BSC', type: 'bar', barMaxWidth: 24, cursor: 'pointer',
    data: props.units.map(unit => ({ value: unit.score, itemStyle: { color: bscRankColor(unit, props.allUnits), borderRadius: [0,4,4,0] } })),
    label: {
      show: true, position: 'right', distance: 8,
      formatter: ({ dataIndex }: { dataIndex: number }) =>
        `{score|${fmt(props.units[dataIndex]?.score)}}  {rank${dataIndex}|#${props.units[dataIndex]?.rank ?? '—'}}`,
      rich: {
        score: { color: theme.global.current.value.dark ? '#bbccda' : '#526a7b', fontSize: 12 },
        ...Object.fromEntries(props.units.map((unit, index) => [`rank${index}`, {
          color: '#fff', backgroundColor: bscRankColor(unit, props.allUnits),
          fontSize: 13, fontWeight: 700, padding: [4, 7], borderRadius: 4,
        }])),
      },
    } }],
}, theme.global.current.value.dark))
function select(event: { dataIndex?: number }) { const unit = props.units[event.dataIndex ?? -1]; if (unit) emit('selectUnit', unit.code) }
</script>

<template><VChart :option="option" :style="{ height: `${Math.max(260, units.length * 34 + 65)}px` }" autoresize @click="select" /></template>
