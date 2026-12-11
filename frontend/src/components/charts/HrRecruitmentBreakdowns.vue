<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import type { HrBreakdown, HrRecruitmentDetailFilters, HrRecruitmentDimension } from '../../types/hr'
import { hrNumber } from '../../utils/hr'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import '../../plugins/echarts'

const props = defineProps<{ breakdowns: HrBreakdown[]; selectedFilters?: HrRecruitmentDetailFilters; compact?: boolean }>()
const emit = defineEmits<{ selectFilter: [key: HrRecruitmentDimension, value: string | null] }>()
const theme = useTheme()
const palette = ['#1674c6', '#16a6a0', '#8660cd', '#d18a22', '#e15c73']
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const charts = computed(() => [...props.breakdowns].sort((a, b) => ['job', 'gender', 'qualification'].indexOf(a.key) - ['job', 'gender', 'qualification'].indexOf(b.key)).map(dimension => {
  const total = dimension.items.reduce((sum, item) => sum + item.total, 0)
  const hasSelection = props.selectedFilters != null && Object.hasOwn(props.selectedFilters, dimension.key)
  const items = dimension.items.map((item, index) => ({ ...item, rate: total ? item.total / total * 100 : 0,
    active: hasSelection && props.selectedFilters?.[dimension.key] === item.value,
    opacity: !hasSelection || props.selectedFilters?.[dimension.key] === item.value ? 1 : .35,
    color: item.name === 'Chưa cập nhật' ? '#8193a3' : dimension.key === 'gender'
      ? item.name.toLocaleLowerCase('vi') === 'nữ' ? '#e15c73' : palette[index % palette.length] : dimension.key === 'job' ? '#1674c6' : palette[index % palette.length] }))
  const tooltip = (index: number) => { const item = items[index]; return item ? `${escape(item.name)}<br/>${hrNumber(item.total)} hồ sơ · ${hrNumber(item.rate)}%` : '' }
  const option = dimension.key === 'gender' ? {
    textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif' },
    tooltip: { trigger: 'item', formatter: ({ dataIndex }: { dataIndex: number }) => tooltip(dataIndex) },
    title: { text: hrNumber(total), subtext: 'hồ sơ', left: 'center', top: '36%', itemGap: 5,
      textStyle: { fontSize: 26, fontWeight: 800, color: '#0067b1' }, subtextStyle: { fontSize: 12, color: '#657b8b' } },
    series: [{ type: 'pie', radius: ['58%', '80%'], center: ['50%', '48%'], label: { show: false },
      itemStyle: { borderWidth: 3, borderColor: theme.global.current.value.dark ? '#1c2c38' : '#fff' },
      cursor: 'pointer', data: items.map(item => ({ name: item.name, value: item.total, itemStyle: { color: item.color, opacity: item.opacity } })) }],
  } : {
    textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif', color: '#244252' },
    grid: { left: 145, right: 108, top: 16, bottom: 30 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(18,92,146,.08)' } },
      formatter: (data: { dataIndex: number }[]) => tooltip(data[0]?.dataIndex ?? -1) },
    xAxis: { type: 'value', max: 100, splitNumber: 2, axisLabel: { formatter: '{value}%', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(129,152,173,.15)' } } },
    yAxis: { type: 'category', inverse: true, data: items.map(item => item.name), axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { width: 128, overflow: 'truncate', fontSize: 12, margin: 12 } },
    series: [{ type: 'bar', barMaxWidth: 20, showBackground: true, cursor: 'pointer',
      backgroundStyle: { color: theme.global.current.value.dark ? '#2c4050' : '#edf3f7', borderRadius: 3 },
      data: items.map(item => ({ value: item.rate, itemStyle: { color: item.color, opacity: item.opacity, borderRadius: [0, 3, 3, 0] } })),
      label: { show: true, position: 'right', distance: 7, color: '#244252', fontSize: 11, fontWeight: 650,
        formatter: ({ dataIndex }: { dataIndex: number }) => { const item = items[dataIndex]; return item ? `${hrNumber(item.total)} (${hrNumber(item.rate)}%)` : '' } } }],
  }
  return { ...dimension, total, items, option: adaptChartOptionForTheme(option, theme.global.current.value.dark) }
}))
function select(key: HrRecruitmentDimension, event: { componentType?: string; dataIndex?: number }) {
  if (event.componentType !== 'series' || event.dataIndex == null) return
  const item = props.breakdowns.find(dimension => dimension.key === key)?.items[event.dataIndex]
  if (item) emit('selectFilter', key, item.value)
}
</script>

<template>
  <v-row :class="compact ? 'ma-0 h-100' : 'mb-2'" :no-gutters="compact">
    <v-col v-for="chart in charts" :key="chart.key" cols="12" :lg="charts.length === 1 ? 12 : 4">
      <v-card class="hr-panel recruitment-breakdown" :class="{ 'breakdown-compact': compact, 'position-breakdown': chart.key === 'job' }" elevation="0">
        <div class="breakdown-heading"><h3><v-icon v-if="chart.key === 'job'" icon="mdi-briefcase-outline" size="19" color="primary" class="mr-2" />Cơ cấu {{ chart.title.toLocaleLowerCase('vi') }}</h3><p><strong v-if="chart.key === 'job'" class="position-total">{{ hrNumber(chart.total) }}</strong><template v-else>{{ hrNumber(chart.total) }}</template> hồ sơ · Nhấn nhóm để lọc bảng chi tiết</p></div>
        <template v-if="chart.total">
          <VChart v-if="chart.key === 'gender'" :option="chart.option" class="gender-chart" autoresize @click="select(chart.key, $event)" />
          <template v-else-if="chart.key === 'job'">
            <div class="position-list-wrap">
              <div class="position-list-head"><span>Vị trí công việc</span><span>Hồ sơ</span><span>Tỷ trọng</span></div>
              <v-list class="position-list" density="compact" aria-label="Phân bổ hồ sơ theo vị trí công việc">
                <v-list-item v-for="item in chart.items" :key="item.name" :active="item.active" color="primary" @click="emit('selectFilter', chart.key, item.value)">
                  <template #title><span class="position-name">{{ item.name }}</span></template>
                  <template #append><div class="position-numbers"><v-chip color="primary" variant="tonal" size="small" class="position-count">{{ hrNumber(item.total) }}</v-chip><span class="position-rate">{{ hrNumber(item.rate) }}%</span></div></template>
                </v-list-item>
              </v-list>
            </div>
          </template>
          <div v-else class="breakdown-scroll"><VChart :option="chart.option" :style="{ height: `${Math.max(245, chart.items.length * 40 + 50)}px` }" autoresize @click="select(chart.key, $event)" /></div>
          <div v-if="chart.key === 'gender'" class="gender-legend">
            <v-btn v-for="item in chart.items" :key="item.name" block variant="text" class="gender-item" :class="{ 'gender-item-active': item.active }" :aria-pressed="item.active" @click="emit('selectFilter', chart.key, item.value)"><span class="legend-name"><span class="legend-dot" :style="{ backgroundColor: item.color }" />{{ item.name }}</span><span><strong>{{ hrNumber(item.total) }}</strong><span class="legend-percent">{{ hrNumber(item.rate) }}%</span></span></v-btn>
          </div>
        </template>
        <v-alert v-else type="info" variant="tonal" density="compact" class="ma-4">Chưa có hồ sơ trong phạm vi đang chọn.</v-alert>
      </v-card>
    </v-col>
  </v-row>
</template>

<style scoped>
.recruitment-breakdown{height:100%;min-height:420px;padding-bottom:16px}
.breakdown-heading{padding:20px 16px 12px;text-align:center}.breakdown-heading h3{font-size:16px;font-weight:750}.breakdown-heading p{font-size:12px;opacity:.65;margin-top:7px}
.gender-chart{height:245px}.breakdown-scroll{max-height:340px;overflow-y:auto}.gender-legend{padding:0 20px}.gender-item{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;padding:10px 0;border-bottom:1px solid rgba(var(--v-border-color),.12)}
.legend-name{display:flex;align-items:center;gap:8px}.legend-dot{height:10px;width:10px;border-radius:3px;flex:none}.gender-item strong{font-size:14px;font-variant-numeric:tabular-nums}.legend-percent{display:inline-block;min-width:65px;text-align:right;margin-left:12px;font-weight:700;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums}
.gender-item{height:auto;min-height:40px;letter-spacing:0;text-transform:none}.gender-item :deep(.v-btn__content){width:100%;justify-content:space-between}.gender-item-active{background:rgba(var(--v-theme-primary),.08)}
.breakdown-compact .breakdown-heading{min-height:100px;display:flex;flex-direction:column;justify-content:center;padding:16px 12px 10px}.breakdown-compact .breakdown-heading h3{font-size:15px}
.position-breakdown .breakdown-heading{background:linear-gradient(110deg,rgba(var(--v-theme-primary),.065),rgba(var(--v-theme-primary),.015));border-bottom:1px solid rgba(var(--v-border-color),.1)}.position-breakdown .breakdown-heading h3{display:flex;align-items:center;justify-content:center;line-height:1.5}.position-total{font-size:14px;font-weight:800;color:rgb(var(--v-theme-primary))}
.position-list-wrap{max-height:365px;overflow-y:auto;scrollbar-width:thin}.position-list-head{display:grid;grid-template-columns:minmax(0,1fr) 36px 52px;gap:10px;align-items:center;position:sticky;top:0;z-index:2;padding:9px 12px;background:rgb(var(--v-theme-surface));border-bottom:1px solid rgba(var(--v-border-color),.12);font-size:10px;font-weight:750;color:rgba(var(--v-theme-on-surface),.6)}.position-list-head span:nth-child(2){text-align:center}.position-list-head span:last-child{text-align:right;white-space:nowrap}.position-list{padding:0;background:transparent}.position-list :deep(.v-list-item){padding:9px 12px;min-height:46px;border-bottom:1px solid rgba(var(--v-border-color),.07)}.position-list :deep(.v-list-item:nth-child(even)){background:rgba(var(--v-theme-primary),.025)}.position-list :deep(.v-list-item--active){box-shadow:inset 3px 0 rgb(var(--v-theme-primary))}.position-name{display:block;white-space:normal;font-size:12px;font-weight:600;line-height:1.6;overflow-wrap:anywhere}.position-numbers{display:grid;grid-template-columns:36px 52px;align-items:center;gap:10px;margin-left:10px;font-variant-numeric:tabular-nums}.position-count{justify-content:center;min-width:32px;height:25px;border-radius:5px;font-size:13px;font-weight:800}.position-rate{text-align:right;white-space:nowrap;font-size:11px;font-weight:600;color:rgba(var(--v-theme-on-surface),.65)}
</style>
