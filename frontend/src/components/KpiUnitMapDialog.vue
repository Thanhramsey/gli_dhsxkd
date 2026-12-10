<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { kpiApi } from '../api/kpi.api'
import { getAuthErrorMessage } from '../api/auth.api'
import type { KpiV2Group, KpiV2Row, KpiV2OperatingRow, PtmUnitScope } from '../types/kpi'
import { debtFields, debtPaidKey, debtQuickMetrics, operatingRowsForPeriod, operatingFields, operatingQuickMetrics, operatingMetricKey, operatingMetricRanks, formatOperating, operatingUnitLabel, type OperatingPeriod } from '../utils/kpi-operating'
import type { TerritoryMapArea } from '../types/territory-map'
import TerritoryMapChart from './charts/TerritoryMapChart.vue'
import wardGeoJson from '../assets/gia-lai-wards.json'
import centerAssignments from '../assets/gia-lai-center-assignments.json'
import serviceCentersGeoJson from '../assets/gia-lai-service-centers.json'

type UnitPeriod = 'monthly' | 'cumulative' | 'annual'
type ServiceWard = {
  code: string
  fullName: string
}

const wards = wardGeoJson.features.map(feature => feature.properties as ServiceWard)
const wardCenter = centerAssignments as Record<string, string>
const centerRegions = serviceCentersGeoJson.features.map(feature => feature.properties as { name: string; centerKey: string; displayName: string; wardCount: number; labelPoint: [number, number] })
const rankColors = { top: '#1674c6', achieved: '#20984f', warning: '#d18a22', bottom: '#d5424b', noPlan: '#8193a3' }

const props = defineProps<{
  rows: KpiV2Row[]
  operatingRows?: KpiV2OperatingRow[]
  group: KpiV2Group
  unitScope: PtmUnitScope
  months: string[]
  month: string
  selectedKpi: string
  period: UnitPeriod
  initialUnitCode: string | null
}>()
const dialogOpen = defineModel<boolean>({ default: false })
const selectedCode = ref<string | null>(null)
const hoveredCode = ref<string | null>(null)
const lastHoveredCode = ref<string | null>(null)
let hoverClearTimer: ReturnType<typeof setTimeout> | null = null
let hoverEnterTimer: ReturnType<typeof setTimeout> | null = null
const localMonth = ref('')
const localUnitScope = ref<PtmUnitScope>('area')
const unitScopeLabel = computed(() => props.group !== 'ptm' ? 'TTVT' : localUnitScope.value === 'area' ? 'địa bàn' : localUnitScope.value.toUpperCase())
const localKpi = ref('')
const localPeriod = ref<UnitPeriod>('monthly')
const localRows = ref<KpiV2Row[]>([])
const localOperatingRows = ref<KpiV2OperatingRow[]>([])
const operatingGroup = computed(() => props.group === 'psc' || props.group === 'debt' ? props.group : null)
const metric = ref('')
const operatingPeriod = ref<OperatingPeriod>('monthly')
const displayedOperatingRows = computed(() => operatingRowsForPeriod(localOperatingRows.value, operatingGroup.value ?? 'psc', operatingPeriod.value))
const metricFields = computed(() => operatingGroup.value ? (operatingGroup.value === 'debt' ? debtFields(localKpi.value) : operatingFields.psc).filter(field => field.unit !== 'point') : [])
const quickMetrics = computed(() => operatingGroup.value === 'debt' ? debtQuickMetrics(localKpi.value) : operatingQuickMetrics.psc)
const metricField = computed(() => metricFields.value.find(field => field.key === (operatingGroup.value === 'debt' ? 'TYLE_THANHTOAN' : operatingMetricKey('psc', metric.value, operatingPeriod.value))) ?? metricFields.value[0])
const debtFocusFields = computed(() => [debtPaidKey(localKpi.value), 'CON_PHAITHU', 'TYLE_THANHTOAN', 'TYLE_HOAN_THANH'].flatMap(key => debtFields(localKpi.value).filter(field => field.key === key)))
const focusContextField = computed(() => {
  if (!operatingGroup.value) return undefined
  const key = metricField.value?.unit === 'percent'
    ? operatingGroup.value === 'psc' ? operatingMetricKey('psc', 'PSC_THANG_BC', operatingPeriod.value) : debtPaidKey(localKpi.value)
    : operatingGroup.value === 'psc' ? 'TYLE_NGUNG_PSC_LK' : 'TYLE_THANHTOAN'
  return metricFields.value.find(field => field.key === key)
})
const formatValue = (value: number | null) => metricField.value && operatingGroup.value ? formatOperating(value, metricField.value.unit) : money(value)
const valueUnit = computed(() => metricField.value && operatingGroup.value ? operatingUnitLabel(metricField.value) : 'triệu đồng')
const sourceRows = computed(() => operatingGroup.value ? displayedOperatingRows.value : localRows.value)
const loading = ref(false)
const error = ref('')
let requestVersion = 0
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const money = (value: number | null) => value == null ? '—' : numberFormat.format(value / 1_000_000)
const percent = (value: number | null) => value == null ? '—' : `${numberFormat.format(value)}%`
const normalize = (name: string) => name.replace(/^Trung tâm Viễn thông\s*/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim()
const monthOptions = computed(() => props.months.map(value => ({ title: `Tháng ${Number(value.slice(4))}/${value.slice(0, 4)}`, value: `${value.slice(0, 4)}-${value.slice(4)}` })))
const monthLabel = computed(() => localMonth.value ? `tháng ${Number(localMonth.value.slice(5))}/${localMonth.value.slice(0, 4)}` : '')
const kpiOptions = computed(() => [...new Map(sourceRows.value.map(row => [row.kpi, row.chartName.replace(/^Tổng\s+/i, '').trim() || row.kpi])).entries()]
  .sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }))
  .map(([value, name]) => ({ title: name, value, name })))
const selectedKpiTitle = computed(() => kpiOptions.value.find(item => item.value === localKpi.value)?.name ?? localKpi.value)
const periodFields = computed(() => {
  if (localPeriod.value === 'cumulative') return { actual: 'cumulativeRevenue' as const, plan: 'cumulativePlan' as const, label: 'Lũy kế' }
  if (localPeriod.value === 'annual') return { actual: 'cumulativeRevenue' as const, plan: 'annualPlan' as const, label: 'Kế hoạch năm' }
  return { actual: 'monthlyRevenue' as const, plan: 'monthlyPlan' as const, label: 'Trong tháng' }
})
const units = computed(() => {
  if (operatingGroup.value && metricField.value) {
    const source = displayedOperatingRows.value.filter(row => row.kpi === localKpi.value && row.unitCode !== '237' && centerRegions.some(region => region.centerKey === normalize(row.unitName)))
    const metricRanks = operatingMetricRanks(source, metricField.value.key)
    const ranks = [...metricRanks.values()].sort((a, b) => a - b)
    const bottomRank = ranks.length > 3 ? ranks[Math.max(3, ranks.length - 3)]! : Infinity
    return source.flatMap(row => {
    const region = centerRegions.find(item => item.centerKey === normalize(row.unitName))
    if (!region) return []
    return [{ code: row.unitCode, areaId: region.centerKey, name: region.displayName,
      actual: row.metrics[metricField.value!.key] ?? null, plan: null,
      completion: row.metrics[operatingGroup.value === 'psc' ? 'TYLE_NGUNG_PSC_LK' : 'TYLE_THANHTOAN'] ?? null,
      rank: metricRanks.get(row.unitCode) ?? null,
      kpiRank: row.rank != null && row.rank > 0 ? row.rank : null, score: row.metrics.DIEM ?? null,
      color: !metricRanks.has(row.unitCode) ? rankColors.noPlan : metricRanks.get(row.unitCode)! <= 3 ? rankColors.top : metricRanks.get(row.unitCode)! >= bottomRank ? rankColors.bottom : rankColors.achieved,
      monthlyChange: null, monthlyPrevious: null, annualRemaining: null }]
  }).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name, 'vi'))
  }
  return localRows.value.filter(row => row.kpi === localKpi.value && row.unitCode !== '237' && row.isTerritory !== false).map(row => {
  const areaId = normalize(row.unitName)
  const region = centerRegions.find(item => item.centerKey === areaId)
  const actual = row[periodFields.value.actual]
  const plan = row[periodFields.value.plan]
  const completion = actual != null && plan != null && plan > 0 ? actual / plan * 100 : null
  const monthlyPrevious = row.monthlyRevenue != null && row.monthlyChange != null ? row.monthlyRevenue - row.monthlyChange : null
  const annualRemaining = row.annualPlan != null && row.annualPlan > 0
    ? row.remainingAnnual ?? (row.cumulativeRevenue != null ? row.annualPlan - row.cumulativeRevenue : null)
    : null
  const rawRank = localPeriod.value === 'cumulative' ? row.cumulativeRank : localPeriod.value === 'annual' ? row.annualRank : row.rank
  const rank = rawRank != null && rawRank > 0 ? rawRank : null
  return { code: row.unitCode, areaId, name: region?.displayName ?? row.unitName.replace(/^Trung tâm Viễn thông\s*/i, ''), actual, plan, completion, rank, kpiRank: rank, score: null, color: null, monthlyChange: row.monthlyChange, monthlyPrevious, annualRemaining }
}).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || (b.completion ?? -Infinity) - (a.completion ?? -Infinity) || a.name.localeCompare(b.name, 'vi'))
})
const rankedUnitCodes = computed(() => units.value.filter(unit => unit.rank != null)
  .sort((a, b) => a.rank! - b.rank! || a.name.localeCompare(b.name, 'vi'))
  .map(unit => unit.code))
const selectedUnit = computed(() => units.value.find(unit => unit.code === selectedCode.value) ?? null)
const focusedUnit = computed(() => units.value.find(unit => unit.code === hoveredCode.value)
  ?? selectedUnit.value
  ?? units.value.find(unit => unit.code === lastHoveredCode.value)
  ?? null)
const centerUnit = (key: string) => units.value.find(unit => unit.areaId === key)
const operatingRowFor = (code: string) => displayedOperatingRows.value.find(row => row.kpi === localKpi.value && row.unitCode === code)
const detailsMenuOpen = ref(false)
const metricDetails = ref<{ name: string; rows: Array<{ key: string; title: string; value: string }> }>({ name: '', rows: [] })
watch(detailsMenuOpen, open => {
  if (!open || !focusedUnit.value || !operatingGroup.value) return
  const row = operatingRowFor(focusedUnit.value.code)
  metricDetails.value = {
    name: focusedUnit.value.name,
    rows: (operatingGroup.value === 'debt' ? debtFields(localKpi.value) : operatingFields.psc).map(field => ({ key: field.key, title: field.title,
      value: `${formatOperating(row?.metrics[field.key], field.unit)}${field.unit === 'percent' ? '' : ` ${operatingUnitLabel(field)}`}` })),
  }
})
watch([localMonth, localKpi], () => { detailsMenuOpen.value = false })
const focusedWards = computed(() => focusedUnit.value
  ? wards.filter(ward => wardCenter[ward.code] === focusedUnit.value!.areaId)
  : [])
const wardMenuOpen = ref(false)
const wardDetails = ref<{ name: string; wards: ServiceWard[] }>({ name: '', wards: [] })
watch(wardMenuOpen, open => {
  if (open) wardDetails.value = { name: focusedUnit.value?.name ?? '', wards: [...focusedWards.value] }
})
const maxActual = computed(() => Math.max(0, ...units.value.map(unit => operatingGroup.value ? Math.abs(unit.actual ?? 0) : unit.actual ?? 0)))
const relativeActual = (actual: number | null) => maxActual.value > 0 ? (operatingGroup.value ? Math.abs(actual ?? 0) : Math.max(0, actual ?? 0)) / maxActual.value * 100 : 0

watch(dialogOpen, open => {
  detailsMenuOpen.value = false
  wardMenuOpen.value = false
  requestVersion += 1
  clearHoverTimer()
  if (!open) return
  localRows.value = props.rows
  localOperatingRows.value = props.operatingRows ?? []
  metric.value = operatingGroup.value ? quickMetrics.value[0]!.key : ''
  operatingPeriod.value = 'monthly'
  localMonth.value = props.month
  localUnitScope.value = props.unitScope
  localKpi.value = props.selectedKpi
  localPeriod.value = props.period
  error.value = ''
  loading.value = false
  selectedCode.value = props.initialUnitCode
  hoveredCode.value = null
  lastHoveredCode.value = null
})
watch([localMonth, localUnitScope], async ([value, unitScope]) => {
  if (!dialogOpen.value || !value) return
  const version = ++requestVersion
  if (value === props.month && (props.group !== 'ptm' || unitScope === props.unitScope)) {
    localRows.value = props.rows
    localOperatingRows.value = props.operatingRows ?? []
    loading.value = false
    error.value = ''
    return
  }
  loading.value = true
  error.value = ''
  localRows.value = []
  localOperatingRows.value = []
  selectedCode.value = null
  hoveredCode.value = null
  lastHoveredCode.value = null
  clearHoverTimer()
  try {
    const report = await kpiApi.v2Report(value, props.group, unitScope)
    if (version !== requestVersion) return
    localRows.value = report.rows
    localOperatingRows.value = report.operatingRows ?? []
    if (!sourceRows.value.some(row => row.kpi === localKpi.value)) localKpi.value = kpiOptions.value[0]?.value ?? ''
  } catch (cause) {
    if (version === requestVersion) error.value = getAuthErrorMessage(cause)
  } finally {
    if (version === requestVersion) loading.value = false
  }
})

function unitColor(unit: { code: string; completion: number | null; color?: string | null } | undefined): string {
  if (!unit) return rankColors.noPlan
  if (unit.color) return unit.color
  const position = rankedUnitCodes.value.indexOf(unit.code)
  if (position >= 0 && position < 3) return rankColors.top
  if (rankedUnitCodes.value.length > 3 && position >= rankedUnitCodes.value.length - 3) return rankColors.bottom
  if (unit.completion == null) return rankColors.noPlan
  return unit.completion >= 100 ? rankColors.achieved : rankColors.warning
}

const mapAreas = computed<TerritoryMapArea[]>(() => centerRegions.map(region => {
  const unit = centerUnit(region.centerKey)
  return {
    id: region.centerKey,
    featureName: region.name,
    label: region.displayName,
    labelPoint: region.labelPoint,
    color: unitColor(unit),
    tooltipTitle: `${unitScopeLabel.value} ${region.displayName}`,
    tooltipLines: [
      { label: 'Xã/phường', value: String(region.wardCount) },
      ...(unit && operatingGroup.value ? [
        { label: metricField.value!.title, value: `${formatValue(unit.actual)} ${valueUnit.value === '%' ? '' : valueUnit.value}` },
        ...quickMetrics.value.filter(item => item.key !== metric.value).map(item => {
          const key = operatingMetricKey(operatingGroup.value!, item.key, operatingPeriod.value)
          const field = metricFields.value.find(field => field.key === key)!
          return { label: field.title, value: `${formatOperating(operatingRowFor(unit.code)?.metrics[key], field.unit)}${field.unit === 'percent' ? '' : ` ${operatingUnitLabel(field)}`}` }
        }),
        { label: 'Điểm', value: formatOperating(unit.score, 'point') },
        { label: 'Hạng số liệu đang xem', value: unit.rank == null ? '—' : String(unit.rank) },
        { label: operatingGroup.value === 'debt' && operatingPeriod.value === 'cumulative' ? 'Hạng theo tỷ lệ lũy kế' : 'Hạng KPI', value: unit.kpiRank == null ? '—' : String(unit.kpiRank) },
      ] : unit ? [
        { label: 'Thực hiện', value: `${money(unit.actual)} triệu đồng` },
        { label: 'Kế hoạch', value: `${money(unit.plan)} triệu đồng` },
        { label: 'Hoàn thành', value: percent(unit.completion) },
      ] : [{ label: 'Số liệu KPI', value: 'Chưa có' }]),
    ],
  }
}))
const selectedAreaId = computed(() => selectedUnit.value?.areaId ?? null)
function selectArea(areaId: string) {
  clearHoverTimer()
  const code = centerUnit(areaId)?.code ?? null
  selectedCode.value = code
  hoveredCode.value = null
  lastHoveredCode.value = code
}
function hoverArea(areaId: string | null) {
  if (hoverClearTimer) clearTimeout(hoverClearTimer)
  hoverClearTimer = null
  if (areaId) {
    const code = centerUnit(areaId)?.code
    if (!code) return
    if (code === hoveredCode.value) return
    if (hoverEnterTimer) clearTimeout(hoverEnterTimer)
    hoverEnterTimer = setTimeout(() => {
      hoveredCode.value = code
      lastHoveredCode.value = code
      hoverEnterTimer = null
    }, 90)
    return
  }
  if (hoverEnterTimer) clearTimeout(hoverEnterTimer)
  hoverEnterTimer = null
  hoverClearTimer = setTimeout(() => { hoveredCode.value = null; hoverClearTimer = null }, 160)
}
function clearHoverTimer() {
  if (hoverClearTimer) clearTimeout(hoverClearTimer)
  hoverClearTimer = null
  if (hoverEnterTimer) clearTimeout(hoverEnterTimer)
  hoverEnterTimer = null
}
onBeforeUnmount(clearHoverTimer)
</script>

<template>
  <v-dialog v-model="dialogOpen" width="96vw" max-width="1600" scrollable>
    <v-card class="unit-map-dialog">
      <v-card-title class="map-title">
        <span class="map-title-icon"><v-icon icon="mdi-map-marker-radius-outline" size="25" /></span>
        <div class="map-title-copy"><span class="map-eyebrow">GIAO BAN · ĐỊA BÀN CẤP 2</span><h2>Bản đồ chỉ tiêu theo {{ unitScopeLabel }}</h2><p>{{ monthLabel }} · {{ operatingGroup ? (operatingPeriod === 'cumulative' ? 'Lũy kế · ' : 'Trong tháng · ') + metricField?.title : periodFields.label }} · {{ selectedKpiTitle }}</p></div>
        <v-btn class="map-close" icon="mdi-close" variant="text" size="small" aria-label="Đóng bản đồ" @click="dialogOpen = false" />
      </v-card-title>
      <v-card-text class="map-content">
        <div class="map-filters">
          <v-select v-model="localMonth" :items="monthOptions" label="Tháng báo cáo" variant="outlined" density="comfortable" hide-details />
          <v-select v-if="!operatingGroup" v-model="localPeriod" :items="[{ title: 'Trong tháng', value: 'monthly' }, { title: 'Lũy kế', value: 'cumulative' }, { title: 'Kế hoạch năm', value: 'annual' }]" label="Kỳ so sánh" variant="outlined" density="comfortable" hide-details />
          <v-autocomplete v-model="localKpi" :items="kpiOptions" label="Chỉ tiêu KPI" variant="outlined" density="comfortable" hide-details :disabled="loading || !kpiOptions.length" />
          <v-select v-if="group === 'ptm'" v-model="localUnitScope" :items="[{ title: 'Cả địa bàn (TTVT + VNPT)', value: 'area' }, { title: 'Chỉ TTVT', value: 'ttvt' }, { title: 'Chỉ VNPT', value: 'vnpt' }]" label="Phạm vi đơn vị" variant="outlined" density="comfortable" hide-details />
        </div>
        <div v-if="operatingGroup" class="map-quick-metrics">
          <v-btn-toggle v-model="operatingPeriod" mandatory color="primary" variant="tonal" density="comfortable" class="map-metric-toggle"><v-btn value="monthly">Trong tháng</v-btn><v-btn value="cumulative">Lũy kế</v-btn></v-btn-toggle>
          <span v-if="operatingGroup === 'psc'">Số liệu trên bản đồ</span>
          <v-btn-toggle v-if="operatingGroup === 'psc'" v-model="metric" mandatory color="primary" variant="outlined" density="comfortable" class="map-metric-toggle">
            <v-btn v-for="item in quickMetrics" :key="item.key" :value="item.key" :prepend-icon="item.icon" :disabled="loading">{{ item.title }}</v-btn>
          </v-btn-toggle>
        </div>
        <v-progress-linear v-if="loading" class="mb-3" indeterminate color="primary" />
        <v-alert v-if="operatingGroup === 'debt'" class="mb-3" type="info" variant="tonal" density="compact">Số liệu thu nợ của tháng T−1 so với tháng báo cáo.</v-alert>
        <v-alert v-if="error" class="mb-3" type="error" variant="tonal" density="compact">{{ error }}</v-alert>
        <v-alert v-else-if="!loading && !units.length" class="mb-3" type="info" variant="tonal" density="compact">Chưa có số liệu địa bàn cho {{ selectedKpiTitle }} · {{ monthLabel }}.</v-alert>
        <div class="map-layout">
          <div class="map-panel">
            <TerritoryMapChart class="map-chart" map-name="gia-lai-centers" :geo-json="serviceCentersGeoJson" :areas="mapAreas" :selected-area-id="selectedAreaId" @select="selectArea" @hover="hoverArea" />
            <div class="map-service-legend">
              <strong>{{ operatingGroup ? `Xếp hạng theo ${metricField?.title.toLowerCase()}` : 'Xếp hạng và mức hoàn thành KPI' }} của {{ unitScopeLabel }}</strong>
              <div class="map-service-items">
                <span><i :style="{ background: rankColors.top }" />Top 3</span>
                <span><i :style="{ background: rankColors.achieved }" />{{ operatingGroup ? 'Các hạng khác' : 'Đạt kế hoạch' }}</span>
                <span v-if="!operatingGroup"><i :style="{ background: rankColors.warning }" />Chưa đạt kế hoạch</span>
                <span><i :style="{ background: rankColors.bottom }" />3 hạng cuối</span>
                <span><i :style="{ background: rankColors.noPlan }" />{{ operatingGroup ? 'Chưa có số liệu' : 'Chưa có kế hoạch' }}</span>
              </div>
            </div>
          </div>
          <aside class="map-side">
            <div class="map-side-heading"><strong>Xếp hạng {{ units.length }} địa bàn</strong><small>{{ operatingGroup ? `${metricField?.title} · ${metricField?.key === 'TYLE_NGUNG_PSC_LK' ? 'thấp → cao' : 'cao → thấp'}` : 'Thanh: quy mô thực hiện' }}</small></div>
            <div class="map-focus" :class="{ 'map-focus-empty': !focusedUnit }" aria-live="polite">
                <div v-if="focusedUnit" class="map-focus-content">
                  <div class="map-focus-top"><strong>{{ focusedUnit.name }}</strong><span>{{ focusedUnit.rank == null ? 'Chưa xếp hạng' : `${operatingGroup ? 'Hạng số liệu' : 'Hạng'} ${focusedUnit.rank}` }}</span></div>
                  <div v-if="operatingGroup === 'debt'" class="map-focus-metrics map-debt-metrics">
                    <div v-for="field in debtFocusFields" :key="field.key"><small>{{ field.title }}{{ field.unit === 'money' ? ' (triệu đồng)' : '' }}</small><strong>{{ formatOperating(operatingRowFor(focusedUnit.code)?.metrics[field.key], field.unit) }}</strong></div>
                  </div>
                  <div v-else-if="operatingGroup" class="map-focus-metrics">
                    <div><small>{{ metricField?.title }}</small><strong>{{ formatValue(focusedUnit.actual) }}</strong></div>
                    <div><small>Điểm KPI{{ focusedUnit.kpiRank ? ` · hạng ${focusedUnit.kpiRank}` : '' }}</small><strong>{{ formatOperating(focusedUnit.score, 'point') }}</strong></div>
                    <div v-if="focusContextField"><small>{{ focusContextField.title }}{{ focusContextField.unit === 'percent' ? '' : ` (${operatingUnitLabel(focusContextField)})` }}</small><strong>{{ formatOperating(operatingRowFor(focusedUnit.code)?.metrics[focusContextField.key], focusContextField.unit) }}</strong></div>
                  </div>
                  <div v-else class="map-focus-metrics">
                    <div><small>{{ localPeriod === 'monthly' ? 'Thực hiện tháng' : 'Thực hiện lũy kế' }}</small><strong>{{ money(focusedUnit.actual) }}</strong></div>
                    <div><small>{{ localPeriod === 'annual' ? 'Kế hoạch năm' : localPeriod === 'cumulative' ? 'Kế hoạch lũy kế' : 'Kế hoạch tháng' }}</small><strong>{{ money(focusedUnit.plan) }}</strong></div>
                    <div><small>Hoàn thành{{ localPeriod === 'annual' ? ' KH năm' : '' }}</small><strong :style="{ color: unitColor(focusedUnit) }">{{ percent(focusedUnit.completion) }}</strong></div>
                  </div>
                  <div v-if="!operatingGroup && localPeriod === 'monthly'" class="map-focus-insight" :class="{ 'is-up': (focusedUnit.monthlyChange ?? 0) > 0, 'is-down': (focusedUnit.monthlyChange ?? 0) < 0 }">
                    <span>So với tháng trước<small v-if="focusedUnit.monthlyPrevious != null">Tháng trước: {{ money(focusedUnit.monthlyPrevious) }} triệu đồng</small></span>
                    <strong v-if="focusedUnit.monthlyChange != null"><v-icon :icon="focusedUnit.monthlyChange > 0 ? 'mdi-trending-up' : focusedUnit.monthlyChange < 0 ? 'mdi-trending-down' : 'mdi-minus'" size="17" />{{ focusedUnit.monthlyChange > 0 ? '+' : '' }}{{ money(focusedUnit.monthlyChange) }} <small>triệu đồng</small></strong>
                    <strong v-else>Chưa có dữ liệu</strong>
                  </div>
                  <div v-else-if="!operatingGroup && localPeriod === 'annual'" class="map-focus-insight" :class="{ 'is-up': focusedUnit.annualRemaining != null && focusedUnit.annualRemaining <= 0 }">
                    <span>{{ focusedUnit.annualRemaining == null ? 'Còn thiếu để đạt KH năm' : focusedUnit.annualRemaining < 0 ? 'Vượt kế hoạch năm' : focusedUnit.annualRemaining === 0 ? 'Đã đạt kế hoạch năm' : 'Còn thiếu để đạt KH năm' }}</span>
                    <strong>{{ focusedUnit.annualRemaining == null ? 'Chưa có dữ liệu' : `${money(Math.abs(focusedUnit.annualRemaining))} triệu đồng` }}</strong>
                  </div>
                  <div v-if="operatingGroup === 'debt'" class="map-debt-assessment">Điểm KPI <strong>{{ formatOperating(focusedUnit.score, 'point') }}</strong> · {{ operatingPeriod === 'cumulative' ? 'Hạng theo tỷ lệ' : 'Hạng KPI' }} <strong>{{ focusedUnit.kpiRank ?? '—' }}</strong></div>
                  <small class="map-focus-unit">{{ operatingGroup === 'debt' ? 'Tiền: triệu đồng · tỷ lệ: %' : `Đơn vị: ${valueUnit}` }}</small>
                  <div class="map-focus-wards">
                    <v-menu v-model="wardMenuOpen" :close-on-content-click="false" location="bottom end" max-width="380">
                      <template #activator="{ props: menuProps }"><v-btn v-bind="menuProps" size="small" variant="text" color="primary" prepend-icon="mdi-map-marker-multiple-outline" :append-icon="wardMenuOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'" :disabled="!focusedWards.length">Xem {{ focusedWards.length }} xã/phường</v-btn></template>
                      <v-card class="ward-details" min-width="260" max-width="380">
                        <v-card-title class="ward-details-title"><div><strong>{{ wardDetails.name }}</strong><small>{{ wardDetails.wards.length }} xã/phường phụ trách</small></div><v-btn icon="mdi-close" size="x-small" variant="text" aria-label="Đóng danh sách xã phường" @click="wardMenuOpen = false" /></v-card-title>
                        <v-list class="ward-details-list" density="compact"><v-list-item v-for="ward in wardDetails.wards" :key="ward.code" :title="ward.fullName" /></v-list>
                      </v-card>
                    </v-menu>
                     <v-menu v-if="operatingGroup" v-model="detailsMenuOpen" :close-on-content-click="false" location="bottom end" max-width="420">
                      <template #activator="{ props: menuProps }"><v-btn v-bind="menuProps" size="small" variant="text" color="primary" prepend-icon="mdi-table-search">Số liệu chi tiết</v-btn></template>
                      <v-card class="metric-details" min-width="280" max-width="420">
                        <v-card-title class="ward-details-title"><div><strong>{{ metricDetails.name }}</strong><small>{{ monthLabel }} · {{ selectedKpiTitle }}</small></div><v-btn icon="mdi-close" size="x-small" variant="text" aria-label="Đóng số liệu chi tiết" @click="detailsMenuOpen = false" /></v-card-title>
                        <v-table class="metric-details-table" density="compact"><tbody><tr v-for="item in metricDetails.rows" :key="item.key"><td>{{ item.title }}</td><td>{{ item.value }}</td></tr></tbody></v-table>
                      </v-card>
                    </v-menu>
                  </div>
                </div>
                <span v-else key="hint" class="map-focus-hint">Chọn một địa bàn trong danh sách để xem số liệu.</span>
            </div>
            <v-list class="map-unit-list" density="compact" nav>
              <v-list-item v-for="unit in units" :key="unit.code" :active="focusedUnit?.code === unit.code" rounded="lg" @click="selectArea(unit.areaId)">
                <template #prepend><span class="map-rank">{{ unit.rank == null ? '—' : `#${unit.rank}` }}</span><span class="map-dot" :style="{ background: unitColor(unit) }" /></template>
                <div class="map-unit-main">
                  <div class="map-unit-identity"><strong>{{ unit.name }}</strong><small v-if="operatingGroup">Điểm KPI {{ formatOperating(unit.score, 'point') }} · {{ operatingGroup === 'debt' && operatingPeriod === 'cumulative' ? 'hạng theo tỷ lệ' : 'hạng' }} {{ unit.kpiRank ?? '—' }}</small><small v-else>{{ formatValue(unit.actual) }} / {{ money(unit.plan) }}</small></div>
                  <v-progress-linear class="map-volume" :model-value="relativeActual(unit.actual)" :color="unitColor(unit)" bg-opacity="0.16" height="8" rounded />
                  <strong class="map-rate" :style="{ color: unitColor(unit) }">{{ operatingGroup ? formatValue(unit.actual) : percent(unit.completion) }}</strong>
                </div>
              </v-list-item>
            </v-list>
          </aside>
        </div>
        <p class="map-note">{{ operatingGroup ? 'Màu và thứ tự theo số liệu đang chọn; điểm và hạng KPI giữ riêng. Thanh thể hiện độ lớn số liệu; dấu âm thể hiện giá trị giảm.' : 'Mỗi vùng là một địa bàn phục vụ. Màu dùng cùng quy tắc với biểu đồ xếp hạng.' }} Nguồn ranh giới xã/phường: GeoVN.</p>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.map-focus-metrics.map-debt-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
.map-debt-assessment{margin-top:7px;font-size:11px;color:rgba(var(--v-theme-on-surface),.72)}.map-debt-assessment strong{font-weight:750;color:rgb(var(--v-theme-primary))}
.map-quick-metrics{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 16px}.map-quick-metrics>span{font-size:12px;font-weight:650;color:rgba(var(--v-theme-on-surface),.7)}.map-metric-toggle{height:auto!important;flex-wrap:wrap;gap:6px;overflow:visible}.map-metric-toggle :deep(.v-btn){border:1px solid rgba(var(--v-border-color),.18)!important;border-radius:5px!important;min-height:36px;height:36px!important;padding:0 14px;text-transform:none;letter-spacing:0;font-size:12px;font-weight:650}.map-metric-toggle :deep(.v-btn--active){border-color:rgb(var(--v-theme-primary))!important;background:rgba(var(--v-theme-primary),.09)}.map-focus-wards{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px}.metric-details-table{max-height:350px;overflow-y:auto}.metric-details-table :deep(td){font-size:12px}.metric-details-table :deep(td:last-child){text-align:right;white-space:nowrap;font-weight:700;font-variant-numeric:tabular-nums}.metric-details .ward-details-title small{white-space:normal;line-height:1.4}
.unit-map-dialog{background:rgb(var(--v-theme-surface))}.map-title{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px}.map-title>div{min-width:0}.map-title strong{font-size:18px}.map-title small{display:block;margin:5px 0 0 34px;color:rgba(var(--v-theme-on-surface),.62);font-size:12px;font-weight:400;white-space:normal}.map-content{padding:16px 20px 18px!important}.map-layout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(280px,1fr);gap:16px}.map-panel{min-height:530px;border:1px solid rgba(var(--v-border-color),.17);border-radius:10px;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 3%,rgb(var(--v-theme-surface)));overflow:hidden}.map-chart{width:100%;height:485px}.map-legend{display:flex;justify-content:center;gap:12px;flex-wrap:wrap;padding:0 12px 12px;font-size:11px;color:rgba(var(--v-theme-on-surface),.75)}.map-legend span{display:flex;align-items:center;gap:5px}.map-legend i,.map-dot{display:inline-block;flex:none;width:10px;height:10px;border-radius:50%}.map-side{display:flex;flex-direction:column;min-height:0;border:1px solid rgba(var(--v-border-color),.17);border-radius:10px;padding:12px}.map-side-heading{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:2px 4px 10px}.map-side-heading small{font-size:11px;opacity:.65}.map-unit-list{flex:1;max-height:455px;overflow-y:auto}.map-unit-list :deep(.v-list-item){margin-bottom:3px}.map-unit-list :deep(.v-list-item__prepend){margin-right:10px}.map-unit-list :deep(.v-list-item-title){font-size:13px;font-weight:650}.map-unit-list :deep(.v-list-item-subtitle){font-size:11px}.map-rate{font-size:12px;white-space:nowrap}.map-note{margin:12px 2px 0;color:rgba(var(--v-theme-on-surface),.63);font-size:11px;line-height:1.5}@media(max-width:800px){.map-layout{grid-template-columns:1fr}.map-panel{min-height:400px}.map-chart{height:355px}.map-unit-list{max-height:280px}.map-content{padding:12px!important}}
.unit-map-dialog{max-height:92vh}
.map-content{padding:18px 22px 20px!important}
.map-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:16px}
.map-layout{grid-template-columns:minmax(0,2fr) minmax(300px,1fr);gap:18px}
.map-panel{min-height:600px;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 6%,rgb(var(--v-theme-surface)))}
.map-side{background:rgb(var(--v-theme-surface))}
.map-panel,.map-side{border-color:rgba(var(--v-border-color),.12);box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.10)}
.map-unit-list{background:transparent}
.map-chart{height:clamp(490px,64vh,650px)}
.map-unit-list{max-height:clamp(425px,59vh,600px)}
.map-title{align-items:center;gap:14px;padding:18px 22px;border-bottom:1px solid rgba(var(--v-theme-primary),.18);background:color-mix(in srgb,rgb(var(--v-theme-primary)) 14%,rgb(var(--v-theme-surface)));white-space:normal}
.map-title-icon{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:11px;background:rgba(var(--v-theme-primary),.12);color:rgb(var(--v-theme-primary))}
.map-title-copy{flex:1;min-width:0}.map-eyebrow{display:block;margin-bottom:3px;color:rgb(var(--v-theme-primary));font-size:10px;font-weight:800;letter-spacing:.11em}.map-title-copy h2{margin:0;font-size:19px;font-weight:750;line-height:1.35}.map-title-copy p{margin:4px 0 0;color:rgba(var(--v-theme-on-surface),.64);font-size:12px;font-weight:400;line-height:1.5}.map-close{align-self:flex-start}
.map-focus{min-height:116px;margin:0 2px 8px;padding:12px 14px;border:1px solid rgba(var(--v-theme-primary),.16);border-radius:9px;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 5%,rgb(var(--v-theme-surface)))}.map-focus-empty{display:flex;align-items:center;color:rgba(var(--v-theme-on-surface),.62);font-size:12px;line-height:1.5}.map-focus-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.map-focus-top strong{font-size:14px}.map-focus-top span{color:rgb(var(--v-theme-primary));font-size:12px;font-weight:700;white-space:nowrap}.map-focus-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}.map-focus-metrics div{min-width:0}.map-focus-metrics small{display:block;color:rgba(var(--v-theme-on-surface),.62);font-size:10px}.map-focus-metrics strong{display:block;margin-top:2px;font-size:14px;white-space:nowrap}.map-focus-unit{display:block;margin-top:6px;color:rgba(var(--v-theme-on-surface),.54);font-size:10px}
.map-rank{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;height:28px;margin-right:8px;border-radius:7px;background:rgba(var(--v-theme-primary),.08);color:rgb(var(--v-theme-primary));font-size:11px;font-weight:800}.map-unit-list :deep(.v-list-item__prepend){margin-right:10px}
.map-unit-list :deep(.v-list-item__content){min-width:0;width:100%}.map-unit-main{display:grid;grid-template-columns:minmax(84px,1fr) minmax(65px,.9fr) minmax(72px,auto);align-items:center;gap:10px;width:100%}.map-unit-identity{min-width:0}.map-unit-identity strong,.map-unit-identity small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.map-unit-identity strong{font-size:12px;font-weight:700}.map-unit-identity small{color:rgba(var(--v-theme-on-surface),.58);font-size:10px}.map-volume{min-width:0}.map-rate{text-align:right;font-size:12px;font-weight:750}
.map-service-legend{margin:0 14px 8px;padding:12px 14px;border-radius:9px;background:rgba(var(--v-theme-surface),.94);box-shadow:0 2px 12px rgba(20,55,80,.08)}
.map-service-legend>strong{display:block;margin-bottom:9px;font-size:12px;color:rgba(var(--v-theme-on-surface),.85)}
.map-service-items{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px 12px}
.map-service-items span{display:flex;align-items:center;min-width:0;gap:5px;font-size:11px;line-height:1.35}
.map-service-items i{flex:none;width:11px;height:11px;border-radius:3px;border:1px solid rgba(0,0,0,.12)}
.map-service-items small{color:rgba(var(--v-theme-on-surface),.55)}
.map-focus-wards{margin-top:10px;padding-top:8px;border-top:1px solid rgba(var(--v-border-color),.2)}
.map-focus-wards :deep(.v-btn){padding:0 4px;min-height:25px;height:25px;font-size:11px;text-transform:none;letter-spacing:0}
.ward-details-title{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:rgba(var(--v-theme-primary),.08)}.ward-details-title strong{display:block;font-size:14px}.ward-details-title small{display:block;font-size:11px;opacity:.65;margin-top:3px}.ward-details-list{max-height: min(320px,55vh);overflow-y:auto}.ward-details-list :deep(.v-list-item-title){font-size:12px;white-space:normal}
.map-focus{position:relative;height:224px;min-height:224px;overflow:hidden;background:color-mix(in srgb,rgb(var(--v-theme-primary)) 11%,rgb(var(--v-theme-surface)))}
.map-focus-empty{display:block}
.map-focus-content{width:100%}
.map-focus-hint{display:flex;align-items:center;height:100%;color:rgba(var(--v-theme-on-surface),.62);font-size:12px;line-height:1.5}
.map-focus-top{align-items:center}.map-focus-top strong{font-size:16px;color:rgb(var(--v-theme-on-surface))}.map-focus-top span{padding:4px 8px;border-radius:6px;background:rgba(var(--v-theme-primary),.1)}
.map-focus-metrics{gap:6px;margin-top:12px}.map-focus-metrics>div{padding:8px 9px;border-radius:7px;background:rgba(var(--v-theme-surface),.9)}.map-focus-metrics small{font-size:10px;line-height:1.35}.map-focus-metrics strong{font-size:16px;line-height:1.35;font-weight:800;font-variant-numeric:tabular-nums}
.map-focus-insight{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:39px;margin-top:9px;padding:7px 10px;border-radius:7px;background:rgba(var(--v-theme-primary),.08);color:rgb(var(--v-theme-primary))}.map-focus-insight>span{font-size:11px;font-weight:650}.map-focus-insight>span small{display:block;margin-top:2px;font-size:10px;font-weight:500;opacity:.8}.map-focus-insight strong{display:inline-flex;align-items:center;gap:4px;font-size:13px;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}.map-focus-insight strong small{font-size:10px;font-weight:500}.map-focus-insight.is-up{background:rgba(32,152,79,.12);color:#177945}.map-focus-insight.is-down{background:rgba(213,66,75,.11);color:#c52f3c}
.map-focus-unit{margin-top:7px}.map-focus-wards{margin-top:7px;padding-top:7px}
.map-unit-list :deep(.v-list-item){transition:background-color .18s ease,box-shadow .18s ease}
@media(prefers-reduced-motion:reduce){.map-unit-list :deep(.v-list-item){transition:none}}
.map-legend{padding:0 14px 13px}.map-legend>small{font-size:11px;font-weight:700}
@media(max-width:1100px){.map-service-items{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.map-filters{grid-template-columns:1fr 1fr}.map-filters :deep(.v-autocomplete){grid-column:1/-1}.map-layout{grid-template-columns:1fr}.map-chart{height:460px}.map-panel{min-height:500px}.map-unit-list{max-height:300px}}
@media(max-width:600px){.map-filters{grid-template-columns:1fr}.map-filters :deep(.v-autocomplete){grid-column:auto}.map-content{padding:12px!important}.map-chart{height:360px}.map-panel{min-height:400px}.map-title{padding:14px}.map-title-icon{width:38px;height:38px}.map-title-copy h2{font-size:16px}.map-focus-metrics strong{font-size:12px}.map-service-items{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
