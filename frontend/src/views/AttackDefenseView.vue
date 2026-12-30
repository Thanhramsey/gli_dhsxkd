<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ReportDatePicker from '../components/ReportDatePicker.vue'
import AttackDefenseCharts from '../components/charts/AttackDefenseCharts.vue'
import AttackDefenseMapDialog from '../components/AttackDefenseMapDialog.vue'
import AttackDefenseAnalysis from '../components/AttackDefenseAnalysis.vue'
import { attackDefenseApi } from '../api/attack-defense.api'
import { getApiErrorMessage } from '../api/health.api'
import { huuNumber as fmt, huuRangeError } from '../utils/huu-tuyen'
import { adAreaKey, adChange, adClassify, adCountKeys, adDate, adDifference, adIssues, adPercent, adServices, adStatuses, adSummaries, adTotals, adUnitKey } from '../utils/attack-defense'
import type { AdMetrics, AdReport, AdService, AdStatus, AdSummary } from '../types/attack-defense'

const today = new Date()
const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const fromDate = ref(dateString(new Date(today.getFullYear(), today.getMonth(), 1))), toDate = ref(dateString(today))
const report = ref<AdReport | null>(null), loading = ref(false), exporting = ref(false), error = ref('')
const level = ref<'province' | 'unit' | 'area'>('province')
const levels = [{ title: 'Toàn tỉnh', value: 'province' }, { title: 'TTVT / đơn vị', value: 'unit' }, { title: 'Khu vực', value: 'area' }]
const unit = ref<string | null>(null), area = ref<string | null>(null), service = ref<AdService>('all')
const tab = ref<'units' | 'areas' | 'services'>('units'), search = ref(''), page = ref(1), mapOpen = ref(false), helpOpen = ref(false)
const compareColumns = ref(false)
const analysisOpen = ref(false)
const staffItem = ref<AdSummary | null>(null), staffOpen = ref(false)
let requestVersion = 0
const rangeError = computed(() => huuRangeError(fromDate.value, toDate.value))
const source = computed(() => report.value?.rows ?? [])
const baseline = computed(() => adTotals(source.value, service.value))
const provinceUnits = computed(() => adSummaries(source.value, service.value, 'unit', baseline.value))
const unitOptions = computed(() => provinceUnits.value.map(item => ({ title: item.name, value: item.key })))
const areaOptions = computed(() => source.value.filter(row => unit.value == null || adUnitKey(row) === unit.value).map(row => ({ title: `${row.areaName || row.areaCode} · ${row.unitName}`, value: adAreaKey(row) })))
const rows = computed(() => source.value.filter(row => (level.value === 'province' || unit.value == null || adUnitKey(row) === unit.value)
  && (level.value !== 'area' || area.value == null || adAreaKey(row) === area.value)))
const current = computed(() => adTotals(rows.value, service.value))
const previous = computed(() => adTotals(rows.value, service.value, 'previous'))
const units = computed(() => adSummaries(rows.value, service.value, 'unit', baseline.value).map(item => {
  const full = provinceUnits.value.find(unit => unit.key === item.key)
  const partial = level.value === 'area' && area.value != null
  return { ...item, attackRank: partial ? null : full?.attackRank ?? null, retentionRank: partial ? null : full?.retentionRank ?? null }
}))
const areas = computed(() => adSummaries(rows.value, service.value, 'area', baseline.value))
const services = computed<AdSummary[]>(() => adServices.filter(item => item.value !== 'all').map(item => {
  const now = adTotals(rows.value, item.value), before = adTotals(rows.value, item.value, 'previous'), average = adTotals(source.value, item.value)
  return { key: item.value, name: item.title, unitName: '', unitKey: '', areaCode: '', areaCount: rows.value.length,
    technicalStaff: '', businessStaff: '', amStaff: '', current: now, previous: before,
    attackChange: adDifference(now.attack, before.attack), retentionChange: adDifference(now.retention, before.retention),
    attackGap: adDifference(now.attack, average.attack), churnGap: adDifference(now.churn, average.churn),
    status: adClassify(now, average), attackRank: null, retentionRank: null }
}))
const matrixDimension = computed<'unit' | 'area'>(() => level.value === 'area' || (level.value === 'unit' && unit.value != null) ? 'area' : 'unit')
const analysisServices = computed(() => services.value.map(item => ({key:item.key as AdService,name:item.name,current:item.current,previous:item.previous})))
const matrixItems = computed(() => matrixDimension.value === 'area' ? areas.value : units.value)
const showAllRecommendations = ref(false)
const recommendationStatus = ref<'all' | AdStatus>('all')
const recommendationFilters = computed(() => [
  { value: 'all' as const, title: 'Tất cả', color: 'primary', count: matrixItems.value.length },
  ...(['critical', 'retain', 'grow', 'good', 'unknown'] as const).map(value => ({ value, ...adStatuses[value], count: matrixItems.value.filter(item => item.status === value).length })),
].filter(item => item.value !== 'unknown' || item.count > 0))
const orderedRecommendations = computed(() => {
  const order = { critical: 0, retain: 1, grow: 2, unknown: 3, good: 4 }
  return [...matrixItems.value].sort((a, b) => order[a.status] - order[b.status] || (b.churnGap ?? 0) - (a.churnGap ?? 0))
})
const filteredRecommendations = computed(() => orderedRecommendations.value.filter(item => recommendationStatus.value === 'all' || item.status === recommendationStatus.value))
const recommendations = computed(() => showAllRecommendations.value ? filteredRecommendations.value : filteredRecommendations.value.slice(0, 5))
watch(recommendationStatus, () => { showAllRecommendations.value = false })
watch(matrixItems, () => { recommendationStatus.value = 'all'; showAllRecommendations.value = false })
const issues = computed(() => adIssues(rows.value))
const serviceTitle = computed(() => adServices.find(item => item.value === service.value)!.title)
const period = computed(() => report.value ? `${adDate(report.value.fromDate)} → ${adDate(report.value.toDate)}` : '')
const previousPeriod = computed(() => report.value ? `${adDate(report.value.previousFromDate)} → ${adDate(report.value.previousToDate)}` : '')
const scopeTitle = computed(() => level.value === 'province' ? 'Toàn tỉnh' : area.value && level.value === 'area' ? areaOptions.value.find(item => item.value === area.value)?.title ?? 'Khu vực' : unitOptions.value.find(item => item.value === unit.value)?.title ?? 'Tất cả đơn vị')
const hasFilters = computed(() => level.value !== 'province' || service.value !== 'all')
const cards = computed(() => [
  { title: 'Hiện hữu đầu kỳ', key: 'existing', icon: 'mdi-account-group-outline', accent: 'primary', rate: false, direction: 0 },
  { title: 'Phát triển mới', key: 'developed', icon: 'mdi-account-plus-outline', accent: 'success', rate: false, direction: 1 },
  { title: 'Thanh lý tổng', key: 'terminated', icon: 'mdi-account-minus-outline', accent: 'error', rate: false, direction: -1 },
  { title: 'Thanh lý hiện hữu', key: 'existingTerminated', icon: 'mdi-shield-remove-outline', accent: 'error', rate: false, direction: -1 },
  { title: 'Tỷ lệ tấn công', key: 'attack', icon: 'mdi-trending-up', accent: 'primary', rate: true, direction: 1 },
  { title: 'Tỷ lệ TL hiện hữu', key: 'churn', icon: 'mdi-shield-alert-outline', accent: 'error', rate: true, direction: -1 },
  { title: 'Tỷ lệ giữ chân', key: 'retention', icon: 'mdi-shield-check-outline', accent: 'success', rate: true, direction: 1 },
].map(item => {
  const value = current.value[item.key as keyof AdMetrics], before = previous.value[item.key as keyof AdMetrics], delta = adDifference(value, before)
  return { ...item, value: item.rate ? adPercent(value) : fmt(value), before: item.rate ? adPercent(before) : fmt(before),
    delta: adChange(delta, item.rate ? 'điểm %' : 'thuê bao'), deltaValue: delta,
    deltaTone: delta == null || delta === 0 || item.direction === 0 ? undefined : delta * item.direction > 0 ? 'success' : 'error' }
}))
const metricHeaders = [
  { title: 'Hiện hữu đầu kỳ', key: 'existing', align: 'end' as const, width: 135 },
  { title: 'PTM', key: 'developed', align: 'end' as const, width: 95 },
  { title: 'TL tổng', key: 'terminated', align: 'end' as const, width: 100 },
  { title: 'TL hiện hữu', key: 'existingTerminated', align: 'end' as const, width: 120 },
  { title: 'Tấn công', key: 'attack', align: 'end' as const, width: 115 },
  { title: 'Tỷ lệ TL hiện hữu', key: 'churn', align: 'end' as const, width: 140 },
  { title: 'Giữ chân', key: 'retention', align: 'end' as const, width: 115 },
  { title: 'Chênh TC với kỳ trước', key: 'attackChange', align: 'end' as const, width: 165 },
  { title: 'Chênh giữ chân với kỳ trước', key: 'retentionChange', align: 'end' as const, width: 185 },
]
const headers = computed(() => [
  { title: tab.value === 'units' ? 'Đơn vị' : tab.value === 'areas' ? 'Khu vực' : 'Dịch vụ', key: 'name', width: 240 },
  ...(tab.value === 'areas' ? [{ title: 'Mã khu vực', key: 'areaCode', width: 110 }, { title: 'Đơn vị', key: 'unitName', width: 240 }] : []),
  ...metricHeaders,
  ...(compareColumns.value ? metricHeaders.slice(0, 7).map(header => ({ ...header, title: `Kỳ trước: ${header.title}`, key: `previous.${header.key}` })) : []),
  ...(tab.value === 'units' ? [{ title: 'Hạng TC tỉnh', key: 'attackRank', align: 'center' as const, width: 110 }, { title: 'Hạng giữ chân tỉnh', key: 'retentionRank', align: 'center' as const, width: 140 }] : []),
  { title: 'So với BQ tỉnh', key: 'gap', sortable: false, width: 190 }, { title: 'Đánh giá', key: 'status', width: 155 },
  ...(tab.value === 'areas' ? [{ title: 'Nhân sự phụ trách', key: 'staff', sortable: false, width: 155 }] : []),
])
const tableMinWidth = computed(() => headers.value.reduce((width, header) => width + header.width, 0))
const tableItems = computed(() => (tab.value === 'units' ? units.value : tab.value === 'areas' ? areas.value : services.value).map(item => ({ ...item, ...item.current })))
function footerValue(key: string) {
  if (key.startsWith('previous.')) {
    const field = key.slice('previous.'.length) as keyof AdMetrics
    return ['attack', 'churn', 'retention'].includes(field) ? adPercent(previous.value[field]) : fmt(previous.value[field])
  }
  if (adCountKeys.includes(key as typeof adCountKeys[number])) return fmt(current.value[key as keyof AdMetrics])
  if (['attack', 'churn', 'retention'].includes(key)) return adPercent(current.value[key as keyof AdMetrics])
  return ''
}
async function load() {
  const version = ++requestVersion
  report.value = null; error.value = ''; loading.value = false
  if (rangeError.value) return
  loading.value = true
  try {
    const data = await attackDefenseApi.report(fromDate.value, toDate.value)
    if (version !== requestVersion) return
    report.value = data
    if (!unitOptions.value.some(item => item.value === unit.value)) unit.value = null
    if (!areaOptions.value.some(item => item.value === area.value)) area.value = null
  } catch (cause) { if (version === requestVersion) error.value = getApiErrorMessage(cause) }
  finally { if (version === requestVersion) loading.value = false }
}
function clearFilters() { level.value = 'province'; unit.value = null; area.value = null; service.value = 'all'; search.value = '' }
function drillUnit(key: string) { level.value = 'unit'; unit.value = key; area.value = null; tab.value = 'areas'; search.value = '' }
function chooseMatrix(key: string) {
  if (matrixDimension.value === 'unit') drillUnit(key)
  else chooseAnalysisArea(key)
}
function chooseAnalysisArea(key: string) {
  const item = areas.value.find(item => item.key === key)
  if (!item) return
  level.value = 'area'; unit.value = item.unitKey; area.value = key; tab.value = 'areas'; search.value = ''
}
function chooseTable(_event: unknown, data: { item: unknown }) {
  const item = data.item as AdSummary
  if (tab.value === 'units') drillUnit(item.key)
  else if (tab.value === 'services') service.value = item.key as AdService
  else { level.value = 'area'; unit.value = item.unitKey; area.value = item.key }
}
async function exportExcel() {
  if (exporting.value || loading.value || !report.value || !rows.value.length || rangeError.value) return
  const copy = (items: AdSummary[]) => items.map(item => ({ ...item, current: { ...item.current }, previous: { ...item.previous } }))
  const snapshot = { period: period.value, previousPeriod: previousPeriod.value, filters: [scopeTitle.value, serviceTitle.value],
    units: copy(units.value), areas: copy(areas.value), services: copy(services.value) }
  const from = report.value.fromDate, to = report.value.toDate
  exporting.value = true; error.value = ''
  try { const { downloadAttackDefense } = await import('../utils/attack-defense-export'); await downloadAttackDefense(snapshot, from, to) }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Không thể tải Excel. Vui lòng thử lại.' }
  finally { exporting.value = false }
}
watch([fromDate, toDate], load)
watch(unit, () => { if (!areaOptions.value.some(item => item.value === area.value)) area.value = null })
watch(level, value => { tab.value = value === 'area' || (value === 'unit' && unit.value != null) ? 'areas' : 'units'; search.value = '' })
watch([unit, area, service, tab, search], () => { page.value = 1; showAllRecommendations.value = false })
onBeforeUnmount(() => { requestVersion++ })
onMounted(load)
</script>

<template>
  <v-container fluid class="tcpt-page"><v-card class="tcpt-panel tcpt-shell" elevation="0">
    <v-card-title class="tcpt-heading"><v-icon icon="mdi-shield-half-full" /><h1>TẤN CÔNG – PHÒNG THỦ THUÊ BAO</h1></v-card-title>
    <v-card-text class="tcpt-content">
      <div class="tcpt-filters"><ReportDatePicker v-model="fromDate" label="Từ ngày" /><ReportDatePicker v-model="toDate" label="Đến ngày" />
        <v-select v-model="level" :items="levels" label="Cấp báo cáo" variant="outlined" density="compact" hide-details />
        <v-autocomplete v-if="level !== 'province'" v-model="unit" :items="unitOptions" label="TTVT / đơn vị" clearable :disabled="loading || !report" variant="outlined" density="compact" hide-details />
        <v-autocomplete v-if="level === 'area'" v-model="area" :items="areaOptions" label="Khu vực" clearable :disabled="loading || !report" variant="outlined" density="compact" hide-details />
        <v-select v-model="service" :items="adServices" label="Dịch vụ" item-title="title" item-value="value" variant="outlined" density="compact" hide-details />
        <v-btn color="primary" icon="mdi-database-search" size="small" :loading="loading" :disabled="!!rangeError" aria-label="Lấy số liệu" @click="load"><v-icon icon="mdi-database-search" /><v-tooltip activator="parent">Lấy số liệu</v-tooltip></v-btn>
        <v-btn color="success" icon="mdi-file-excel-outline" size="small" :loading="exporting" :disabled="loading || !rows.length || !!rangeError" aria-label="Tải Excel" @click="exportExcel"><v-icon icon="mdi-file-excel-outline" /><v-tooltip activator="parent">Tải Excel theo bộ lọc</v-tooltip></v-btn>
        <v-btn color="primary" variant="tonal" icon="mdi-map-marker-radius-outline" size="small" :disabled="loading || !rows.length" aria-label="Bản đồ địa bàn" @click="mapOpen = true"><v-icon icon="mdi-map-marker-radius-outline" /><v-tooltip activator="parent">Bản đồ địa bàn</v-tooltip></v-btn>
        <v-btn color="primary" variant="tonal" icon="mdi-chart-box-outline" size="small" :disabled="loading || !rows.length || !!rangeError" aria-label="Phân tích điều hành" @click="analysisOpen = true"><v-icon icon="mdi-chart-box-outline" /><v-tooltip activator="parent">Phân tích điều hành theo bộ lọc</v-tooltip></v-btn>
        <!-- <v-btn variant="tonal" color="primary" icon="mdi-information-outline" size="small" aria-label="Cách tính chỉ tiêu" @click="helpOpen = !helpOpen"><v-icon icon="mdi-information-outline" /><v-tooltip activator="parent">Cách tính chỉ tiêu</v-tooltip></v-btn> -->
        <v-btn v-if="hasFilters" variant="tonal" color="primary" icon="mdi-filter-remove-outline" size="small" aria-label="Bỏ lọc" @click="clearFilters"><v-icon icon="mdi-filter-remove-outline" /><v-tooltip activator="parent">Về toàn tỉnh</v-tooltip></v-btn>
      </div>
      <v-alert v-if="rangeError" type="warning" variant="tonal" class="mb-4">{{ rangeError }}</v-alert><v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert><v-progress-linear v-if="loading" indeterminate color="primary" class="mb-4" />
      <v-expand-transition><v-alert v-if="helpOpen" type="info" variant="tonal" class="mb-4"><p>Tấn công = PTM / hiện hữu đầu kỳ. TL hiện hữu = thanh lý thuộc tập đầu kỳ / hiện hữu đầu kỳ. Giữ chân = (hiện hữu đầu kỳ − thanh lý hiện hữu) / hiện hữu đầu kỳ.</p><p>Bình quân tỉnh tính từ tổng số lượng, không lấy trung bình các tỷ lệ. Mẫu số 0 hiển thị “—”. Chênh tỷ lệ tính bằng điểm %. Tấn công có thể trên 100% nếu số PTM lớn hơn tập hiện hữu đầu kỳ.</p><p>Kỳ trước lùi một tháng; nếu chọn ngày cuối tháng thì kỳ trước cũng dùng ngày cuối tháng tương ứng.</p><p>Đánh giá so với bình quân tỉnh cùng dịch vụ, cùng kỳ: tấn công ≥ BQ và thanh lý hiện hữu ≤ BQ là tốt cả hai. Gợi ý dựa trên so sánh số liệu, cần kết hợp kiểm tra thực tế khi triển khai.</p></v-alert></v-expand-transition>
      <template v-if="report"><p class="tcpt-scope">{{ period }} · {{ scopeTitle }} · {{ serviceTitle }}</p>
        <!-- <p class="tcpt-scope">Kỳ trước: {{ previousPeriod }} · {{ rows.length }} khu vực trong dữ liệu nguồn</p> -->
        <v-alert v-if="issues.missing || issues.invalid || issues.duplicate" type="warning" variant="tonal" class="mb-4">Cần đối chiếu nguồn: {{ issues.missing }} bộ số thiếu, {{ issues.invalid }} bộ số không hợp lệ, {{ issues.duplicate }} khóa khu vực trùng. Tỷ lệ không đủ điều kiện hiển thị “—”.</v-alert>
        <v-row class="mb-2 tcpt-metrics"><v-col v-for="card in cards" :key="card.key" cols="12" sm="6" :lg="card.rate ? 4 : 3">
          <v-card class="tcpt-panel tcpt-metric" elevation="0">
            <div class="tcpt-metric-heading"><span>{{ card.title }}</span><v-avatar :color="card.accent" variant="tonal" rounded="sm" size="34"><v-icon :icon="card.icon" size="20" /></v-avatar></div>
            <div class="tcpt-metric-value"><strong>{{ card.value }}</strong><span v-if="!card.rate">thuê bao</span></div>
            <div class="tcpt-metric-footer"><div class="tcpt-metric-previous"><span>Kỳ trước</span><b>{{ card.before }}<small v-if="!card.rate"> thuê bao</small></b></div>
              <v-chip label size="small" variant="tonal" :color="card.deltaTone" class="tcpt-metric-change" :aria-label="`Biến động so với kỳ trước: ${card.delta}`"><v-icon v-if="card.deltaValue != null && card.deltaValue !== 0" :icon="card.deltaValue > 0 ? 'mdi-trending-up' : 'mdi-trending-down'" size="14" start />{{ card.delta }}<v-tooltip activator="parent" location="bottom">Biến động so với kỳ trước: {{ card.delta }}</v-tooltip></v-chip>
            </div>
          </v-card>
        </v-col></v-row>
        <v-alert v-if="!source.length" type="info" variant="tonal" class="my-4">Chưa có dữ liệu trong khoảng ngày đã chọn.</v-alert><v-alert v-else-if="!rows.length" type="info" variant="tonal" class="my-4">Không có dữ liệu phù hợp bộ lọc.</v-alert>
        <template v-else>
          <div class="tcpt-section"><h2>TỔNG QUAN TẤN CÔNG – PHÒNG THỦ</h2><b><small>BQ tỉnh: tấn công {{ adPercent(baseline.attack) }} · TL hiện hữu {{ adPercent(baseline.churn) }} · Giữ chân {{ adPercent(baseline.retention) }}</small></b></div>
          <AttackDefenseCharts :current="current" :previous="previous" :baseline="baseline" :items="matrixItems" :rows="rows" :dimension="matrixDimension" :from-date="report.fromDate" :to-date="report.toDate" :previous-from-date="report.previousFromDate" :previous-to-date="report.previousToDate" @select="chooseMatrix" @service="service = $event">
            <template #recommendations>
              <v-card class="tcpt-panel tcpt-advice-panel" elevation="0">
                <h3>Cảnh báo và gợi ý điều hành</h3><p class="tcpt-advice-note">So với bình quân tỉnh, ưu tiên nhóm cần can thiệp</p>
                <div class="tcpt-advice-filters" role="group" aria-label="Lọc trạng thái gợi ý điều hành">
                  <v-btn v-for="filter in recommendationFilters" :key="filter.value" size="x-small" :variant="recommendationStatus === filter.value ? 'tonal' : 'text'" :color="filter.color" :aria-pressed="recommendationStatus === filter.value" @click="recommendationStatus = filter.value">{{ filter.title }} <b class="ml-1">({{ fmt(filter.count) }})</b></v-btn>
                </div>
                <v-list bg-color="transparent" class="tcpt-advice-list"><v-list-item v-for="item in recommendations" :key="item.key"><template #prepend><v-icon :icon="adStatuses[item.status].icon" :color="adStatuses[item.status].color" size="22" /></template><div class="tcpt-advice-title"><strong>{{ item.name }}</strong><v-chip label size="x-small" :color="adStatuses[item.status].color">{{ adStatuses[item.status].title }}</v-chip></div><p>TC {{ adPercent(item.current.attack) }}; TL hiện hữu {{ adPercent(item.current.churn) }}.</p><p>{{ adStatuses[item.status].action }}</p></v-list-item></v-list>
                <p v-if="!filteredRecommendations.length" class="tcpt-advice-empty" role="status">Không có đơn vị / khu vực thuộc trạng thái này.</p>
                <div v-if="filteredRecommendations.length > 5" class="text-center"><v-btn size="small" variant="text" color="primary" @click="showAllRecommendations = !showAllRecommendations">{{ showAllRecommendations ? 'Thu gọn' : `Xem tất cả (${filteredRecommendations.length})` }}</v-btn></div>
              </v-card>
            </template>
          </AttackDefenseCharts>
          <AttackDefenseAnalysis v-model="analysisOpen" :areas="areas" :current="current" :previous="previous" :baseline="baseline" :scope="scopeTitle" :service="serviceTitle" :service-code="service" :service-details="analysisServices" :end-date="report?.toDate" :report-from-date="report?.fromDate" :recent-unit-key="level==='province'?null:unit" :recent-area-key="level==='area'?area:null" :period="period" :duplicate="issues.duplicate > 0" @select="chooseAnalysisArea" @select-service="service = $event" />
          <div class="tcpt-section"><h2>BÁO CÁO CHI TIẾT</h2><small>Số lượng: thuê bao · Tỷ lệ: % · Chênh tỷ lệ: điểm %</small></div>
          <v-card class="tcpt-panel tcpt-table-panel" elevation="0"><v-tabs v-model="tab" color="primary" class="tcpt-tabs"><v-tab value="units">Đánh giá TTVT / đơn vị</v-tab><v-tab value="areas">Chi tiết khu vực</v-tab><v-tab value="services">Theo dịch vụ</v-tab></v-tabs><div class="tcpt-table-toolbar"><div><h3>{{ tab === 'units' ? 'Đánh giá đơn vị so với bình quân tỉnh' : tab === 'areas' ? 'Kết quả và nhân sự phụ trách khu vực' : 'Hiệu quả theo từng dịch vụ' }}</h3><small>{{ headers.length }} cột · Cột cuối: {{ headers.at(-1)?.title }} · Cuộn ngang để xem thêm</small></div><div class="tcpt-table-actions"><div class="tcpt-compare-control"><v-switch v-model="compareColumns" label="Hiện số kỳ trước" color="primary" density="compact" hide-details flat class="tcpt-compare-switch" /></div><v-text-field v-model="search" label="Tìm trong bảng" prepend-inner-icon="mdi-magnify" clearable variant="outlined" density="compact" hide-details class="tcpt-table-search" /></div></div>
            <div class="tcpt-table-inset"><v-data-table :key="tab" v-model:page="page" :headers="headers" :items="tableItems" item-value="key" :search="search ?? ''" :items-per-page="20" :items-per-page-options="[20, 50, 100]" class="tcpt-table" :style="{ '--tcpt-table-width': `${tableMinWidth}px` }" hover @click:row="chooseTable">
              <template v-for="field in adCountKeys" :key="field" #[`item.${field}`]="{ item }"><strong>{{ fmt(item[field]) }}</strong></template>
              <template v-for="field in ['attack', 'churn', 'retention'] as const" :key="field" #[`item.${field}`]="{ item }"><strong>{{ adPercent(item[field]) }}</strong></template>
              <template v-for="field in adCountKeys" :key="`previous.${field}`" #[`item.previous.${field}`]="{ item }"><strong>{{ fmt(item.previous[field]) }}</strong></template>
              <template v-for="field in ['attack', 'churn', 'retention'] as const" :key="`previous.${field}`" #[`item.previous.${field}`]="{ item }"><strong>{{ adPercent(item.previous[field]) }}</strong></template>
              <template #item.attackChange="{ item }"><strong :class="item.attackChange == null || item.attackChange === 0 ? '' : item.attackChange > 0 ? 'text-success' : 'text-error'">{{ adChange(item.attackChange) }}</strong></template>
              <template #item.retentionChange="{ item }"><strong :class="item.retentionChange == null || item.retentionChange === 0 ? '' : item.retentionChange > 0 ? 'text-success' : 'text-error'">{{ adChange(item.retentionChange) }}</strong></template>
              <template #item.attackRank="{ item }"><v-chip v-if="item.attackRank != null" label size="small" color="primary">#{{ item.attackRank }}</v-chip><span v-else>—</span></template>
              <template #item.retentionRank="{ item }"><v-chip v-if="item.retentionRank != null" label size="small" color="success">#{{ item.retentionRank }}</v-chip><span v-else>—</span></template>
              <template #item.gap="{ item }"><div class="tcpt-gap"><span>TC {{ adChange(item.attackGap) }}</span><span>TLHH {{ adChange(item.churnGap) }}</span></div></template>
              <template #item.status="{ item }"><v-chip label size="small" :color="adStatuses[item.status].color">{{ adStatuses[item.status].title }}</v-chip></template>
              <template #item.staff="{ item }"><v-btn variant="tonal" size="small" color="primary" prepend-icon="mdi-account-details-outline" @click.stop="staffItem = item; staffOpen = true">KT / KD / AM</v-btn></template>
              <template v-if="tab !== 'services'" #body.append><tr class="tcpt-total"><td v-for="header in headers" :key="header.key" :class="header.key === 'name' ? '' : 'text-right'"><strong>{{ header.key === 'name' ? 'Tổng' : footerValue(header.key) }}</strong></td></tr></template>
            </v-data-table></div>
          </v-card>
          <p class="tcpt-scope mt-3">Phạm vi báo cáo gồm các khu vực có thuê bao hiện hữu ở kỳ này hoặc kỳ trước; số liệu toàn tỉnh được tổng hợp trên phạm vi đó.</p>
        </template>
      </template>
    </v-card-text>
  </v-card><AttackDefenseMapDialog v-model="mapOpen" :items="units" :baseline="baseline" :period="period" :service-title="serviceTitle" @select="drillUnit" />
  <v-dialog v-model="staffOpen" max-width="720"><v-card class="tcpt-panel"><v-card-title class="tcpt-staff-heading"><v-icon icon="mdi-account-details-outline" color="primary" /><div><h3>{{ staffItem?.name }}</h3><small>{{ staffItem?.unitName }}</small></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng nhân sự" @click="staffOpen = false" /></v-card-title><v-card-text><v-list bg-color="transparent"><v-list-item v-for="item in [{ title: 'Nhân viên kỹ thuật', value: staffItem?.technicalStaff }, { title: 'Nhân viên kinh doanh', value: staffItem?.businessStaff }, { title: 'Nhân viên AM', value: staffItem?.amStaff }]" :key="item.title"><v-list-item-subtitle>{{ item.title }}</v-list-item-subtitle><div class="tcpt-staff-names">{{ item.value || 'Chưa có thông tin' }}</div></v-list-item></v-list></v-card-text></v-card></v-dialog>
  </v-container>
</template>

<style>
.tcpt-page{max-width:1840px;margin:auto;padding:18px 22px 48px;color:rgb(var(--v-theme-on-surface))}.tcpt-panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:var(--app-panel-radius,5px)!important;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}.tcpt-shell{overflow:hidden}.tcpt-heading{display:flex;align-items:center;gap:10px;padding:18px 20px;border-bottom:1px solid rgba(var(--v-border-color),.12);color:rgb(var(--v-theme-primary));white-space:normal}.tcpt-heading h1{font-size:22px;font-weight:800;letter-spacing:.02em}.tcpt-content{padding:0 20px 22px!important}.tcpt-filters{display:flex;align-items:center;flex-wrap:nowrap;gap:8px;padding:20px 0 14px}.tcpt-filters>.v-input{flex:1 1 0;min-width:135px}.tcpt-filters>.v-input:nth-child(-n+2){min-width:145px}.tcpt-filters>.v-btn{flex:0 0 36px;border-radius:5px}.tcpt-filters .v-field__input{font-size:13px}.tcpt-page .v-btn,.tcpt-map-dialog .v-btn{text-transform:none;letter-spacing:0}.tcpt-scope{font-size:12px;opacity:.7;margin:4px 0 12px;line-height:1.7}
.tcpt-metric{height:100%;padding:15px 17px 13px;display:flex;flex-direction:column;gap:7px}
.tcpt-advice-filters{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}.tcpt-advice-filters .v-btn{text-transform:none;letter-spacing:0;font-size:11px;border-radius:5px}.tcpt-advice-empty{text-align:center;font-size:12px;opacity:.65;padding:24px 8px}
.tcpt-metric-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}
.tcpt-metric-heading>span{font-size:13px;font-weight:650;color:rgba(var(--v-theme-on-surface),.7);line-height:1.5}
.tcpt-metric-heading .v-avatar{border-radius:5px!important;flex-shrink:0}
.tcpt-metric-value{display:flex;align-items:baseline;gap:8px;padding:0 0 4px;font-variant-numeric:tabular-nums}
.tcpt-metric-value>strong{font-size:32px;line-height:1.25;font-weight:800;letter-spacing:-.025em;color:rgb(var(--v-theme-primary))}
.tcpt-metric-value>span{font-size:11px;opacity:.6}
.tcpt-metric-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid rgba(var(--v-border-color),.1);padding-top:10px;margin-top:auto}
.tcpt-metric-previous{display:flex;flex-direction:column;gap:3px}
.tcpt-metric-previous>span{font-size:10px;color:rgba(var(--v-theme-on-surface),.6)}
.tcpt-metric-previous>b{font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
.tcpt-metric-previous small{font-size:10px;font-weight:400;opacity:.6}
.tcpt-metric-change{font-size:11px!important;font-weight:650;letter-spacing:0;font-variant-numeric:tabular-nums;border-radius:5px!important}
@media(max-width:700px){.tcpt-metric{padding:13px 14px}.tcpt-metric-value>strong{font-size:29px}}
.tcpt-section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:22px 0 14px}.tcpt-section h2{font-size:19px;font-weight:800;color:#d52d31}.tcpt-section small{font-size:12px;opacity:.7}.tcpt-recommendation{height:100%;padding:16px;border-top:3px solid}.tcpt-recommendation strong{font-size:13px}.tcpt-recommendation p{font-size:12px;line-height:1.7;opacity:.8}.tcpt-recommendation .tcpt-action{margin-top:7px;opacity:1}.tcpt-tabs{border-bottom:1px solid rgba(var(--v-border-color),.12);background:rgba(var(--v-theme-primary),.02)}.tcpt-tabs .v-tab{font-weight:700;letter-spacing:0;text-transform:none}.tcpt-tabs .v-tab--selected{background:rgba(var(--v-theme-primary),.08)}.tcpt-table-panel{padding-bottom:16px}.tcpt-table-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px}.tcpt-table-toolbar h3{font-size:16px}.tcpt-table-toolbar small{display:block;margin-top:5px;font-size:12px;opacity:.65}.tcpt-table-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-left:auto;flex-shrink:0}.tcpt-compare-control{display:flex;align-items:center;min-height:40px;padding:0 10px;background:rgba(var(--v-theme-primary),.045);border-radius:5px}.tcpt-compare-switch .v-label{font-size:11px;padding-inline-start:6px;white-space:nowrap}.tcpt-compare-switch .v-selection-control{min-height:36px}.tcpt-table-search{width:280px;flex:0 0 280px}.tcpt-table-inset{padding:0 16px;min-width:0}.tcpt-table{width:100%;max-width:100%;min-width:0}.tcpt-table .v-table__wrapper{max-width:100%;overflow:auto;scrollbar-width:auto;scrollbar-color:#8da8bc rgba(var(--v-theme-primary),.06)}.tcpt-table .v-table__wrapper::-webkit-scrollbar{height:10px;width:10px}.tcpt-table .v-table__wrapper::-webkit-scrollbar-thumb{background:#8da8bc;border-radius:5px}.tcpt-table .v-table__wrapper>table{min-width:var(--tcpt-table-width,1900px);table-layout:fixed}.tcpt-table .v-table__wrapper>table>thead>tr>th:first-child,.tcpt-table .v-table__wrapper>table>tbody>tr>td:first-child{min-width:240px;width:240px;white-space:normal;overflow-wrap:break-word}.tcpt-table .v-table__wrapper>table>tbody>tr>td:first-child{font-weight:650;line-height:1.7}.tcpt-table .v-table__wrapper>table>thead>tr>th{background:#086fb7!important;color:#fff!important;font-size:12px;font-weight:750;text-align:center!important;white-space:nowrap;border-right:1px solid #ffffff3d}.tcpt-table .v-table__wrapper>table>tbody>tr>td{font-size:12px;font-variant-numeric:tabular-nums;border-bottom:1px solid rgba(var(--v-border-color),.12)!important}.tcpt-table .v-table__wrapper>table>tbody>tr:nth-child(even)>td{background:rgba(var(--v-theme-primary),.025)}.tcpt-table .v-table__wrapper>table>tbody>tr:hover>td{background:rgba(var(--v-theme-primary),.065)}.tcpt-table .v-table__wrapper>table>tbody>.tcpt-total>td{background:rgba(var(--v-theme-primary),.1)}.tcpt-table .v-data-table-header__content{justify-content:center;white-space:normal;line-height:1.5;text-align:center}.tcpt-table .v-table__wrapper>table>thead>tr>th{white-space:normal!important;height:64px!important}.tcpt-table .v-table__wrapper>table>thead>tr>th:first-child{position:sticky;left:0;z-index:3}.tcpt-table .v-table__wrapper>table>tbody>tr>td:first-child{position:sticky;left:0;z-index:1;background:rgb(var(--v-theme-surface));box-shadow:3px 0 6px rgba(18,48,70,.06)}.tcpt-table .v-table__wrapper>table>tbody>tr:nth-child(even)>td:first-child{background:color-mix(in srgb,rgb(var(--v-theme-primary)) 2.5%,rgb(var(--v-theme-surface)))}.tcpt-table .v-table__wrapper>table>tbody>tr:hover>td:first-child{background:color-mix(in srgb,rgb(var(--v-theme-primary)) 6.5%,rgb(var(--v-theme-surface)))}.tcpt-table .v-table__wrapper>table>tbody>.tcpt-total>td:first-child{background:color-mix(in srgb,rgb(var(--v-theme-primary)) 10%,rgb(var(--v-theme-surface)))}.tcpt-gap{display:flex;flex-direction:column;gap:4px;font-size:11px;white-space:nowrap}.tcpt-staff-heading{display:flex;align-items:center;gap:12px;background:rgba(var(--v-theme-primary),.1);padding:16px;white-space:normal}.tcpt-staff-heading h3{font-size:17px}.tcpt-staff-heading small{font-size:12px;opacity:.7}.tcpt-advice-panel{height:100%;padding:20px 16px}.tcpt-advice-panel>h3{text-align:center;font-size:16px;font-weight:750}.tcpt-advice-note{text-align:center;font-size:12px;opacity:.65;margin:6px 0 14px}.tcpt-advice-list{max-height:310px;overflow:auto;padding:0}.tcpt-advice-list .v-list-item{padding:10px 4px;border-bottom:1px solid rgba(var(--v-border-color),.1)}.tcpt-advice-list .v-list-item__prepend{padding-right:12px}.tcpt-advice-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px}.tcpt-advice-list p{font-size:11px;line-height:1.7;margin-top:4px;opacity:.8}.tcpt-staff-names{font-weight:650;margin:5px 0 12px;line-height:1.8;font-size:13px}@media(max-width:1100px){.tcpt-filters{flex-wrap:wrap}.tcpt-filters>.v-input{flex:1 1 180px}}@media(max-width:700px){.tcpt-page{padding:12px}.tcpt-content{padding:0 12px 16px!important}.tcpt-heading h1{font-size:18px}.tcpt-filters>.v-input{flex-basis:calc(50% - 8px);min-width:0}.tcpt-filters>.v-input:nth-child(-n+2){min-width:0}.tcpt-table-toolbar{flex-wrap:wrap}.tcpt-table-actions{width:100%;margin-left:0;flex-wrap:wrap;justify-content:flex-start;gap:8px}.tcpt-table-search{width:auto;min-width:160px;flex:1 1 180px}.tcpt-table-inset{padding:0 10px}}
</style>
