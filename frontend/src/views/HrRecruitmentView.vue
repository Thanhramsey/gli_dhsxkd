<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { hrApi } from '../api/hr.api'
import { getAuthErrorMessage } from '../api/auth.api'
import { useHrReport } from '../composables/useHrReport'
import type { HrKind, HrRecruitmentDetailFilters, HrRecruitmentDimension } from '../types/hr'
import { hrNumber, hrTotals } from '../utils/hr'
import HrEmployeeTable from '../components/hr/HrEmployeeTable.vue'
import HrSummaryCharts from '../components/charts/HrSummaryCharts.vue'
import HrRecruitmentBreakdowns from '../components/charts/HrRecruitmentBreakdowns.vue'
import HrRecruitmentTimeline from '../components/charts/HrRecruitmentTimeline.vue'
import ReportMonthPicker from '../components/ReportMonthPicker.vue'
import '../styles/hr.css'

const reportMonth = ref(String(new Date().getFullYear()))
const year = computed(() => Number(reportMonth.value.slice(0, 4)))
const month = computed(() => reportMonth.value.length === 7 ? Number(reportMonth.value.slice(5)) : null)
const kind = ref<HrKind>('official'), unit = ref<string | null>(null)
const detailFilters = ref<HrRecruitmentDetailFilters>({})
const units = ref<string[]>([]), optionsLoading = ref(true), optionsError = ref('')
const titles: Record<HrKind, string> = { official: 'Nhân viên chính thức', collaborator: 'Cộng tác viên', probation: 'Kết quả học việc' }
const { report, loading, error, page, pageSize, search, load } = useHrReport(() => [kind.value, year.value, month.value, unit.value],
  () => !optionsLoading.value && !optionsError.value,
  input => hrApi.recruitment(kind.value, { ...input, year: year.value, ...(month.value != null ? { month: month.value } : {}), ...(unit.value ? { unit: unit.value } : {}), detailFilters: detailFilters.value }),
  () => [JSON.stringify(detailFilters.value)])
const activeFilters = computed(() => Object.entries(detailFilters.value).map(([key, value]) => ({ key: key as HrRecruitmentDimension,
  label: `${report.value?.breakdowns?.find(item => item.key === key)?.title ?? { gender: 'Giới tính', qualification: 'Trình độ', job: 'Vị trí công việc' }[key as HrRecruitmentDimension]}: ${value ?? 'Chưa cập nhật'}` })))
function removeDetailFilter(key: HrRecruitmentDimension) {
  const next = { ...detailFilters.value }; delete next[key]; detailFilters.value = next
}
function selectDetailFilter(key: HrRecruitmentDimension, value: string | null) {
  if (Object.hasOwn(detailFilters.value, key) && detailFilters.value[key] === value) removeDetailFilter(key)
  else detailFilters.value = { ...detailFilters.value, [key]: value }
}
const periodLabel = computed(() => month.value == null ? `Năm ${year.value}` : `${String(month.value).padStart(2, '0')}/${year.value}`)
const totals = computed(() => hrTotals(report.value?.summary ?? []))
const metrics = computed(() => kind.value === 'probation' ? [
  { label: 'Hồ sơ học việc', value: hrNumber(totals.value.total), color: 'primary' },
  { label: 'Đạt học việc', value: hrNumber(totals.value.passed), color: 'success' },
  { label: 'Không đạt học việc', value: hrNumber(totals.value.failed), color: 'error' },
  { label: 'Tỷ lệ đạt', value: totals.value.total ? `${hrNumber(totals.value.passed / totals.value.total * 100)}%` : '—', color: 'primary' },
] : [
  { label: 'Tổng hồ sơ', value: hrNumber(totals.value.total), color: 'primary' },
  { label: 'Tuyển dụng mới', value: hrNumber(totals.value.newHires), color: 'primary' },
  { label: 'Điều động đến', value: hrNumber(totals.value.transfers), color: 'success' },
  { label: 'Phòng / trung tâm', value: hrNumber(totals.value.units), color: 'primary' },
])
let optionVersion = 0
async function options() {
  const current = ++optionVersion
  optionsLoading.value = true; optionsError.value = ''; unit.value = null; search.value = ''; units.value = []; detailFilters.value = {}
  try { const result = await hrApi.recruitmentOptions(kind.value); if (current === optionVersion) units.value = result.units }
  catch (cause) { if (current === optionVersion) optionsError.value = getAuthErrorMessage(cause) }
  finally { if (current === optionVersion) optionsLoading.value = false }
}
watch(kind, options, { immediate: true })
</script>

<template>
  <v-container fluid class="hr-page"><v-card class="hr-panel" elevation="0">
    <div class="hr-heading"><v-icon icon="mdi-account-multiple-plus-outline" size="25" /><h1>TUYỂN DỤNG</h1></div>
    <v-tabs v-model="kind" color="primary" class="hr-tabs"><v-tab value="official">Nhân viên chính thức</v-tab><v-tab value="collaborator">Cộng tác viên</v-tab><v-tab value="probation">Kết quả học việc</v-tab></v-tabs>
    <div class="hr-content"><div class="hr-filters"><ReportMonthPicker v-model="reportMonth" allow-whole-year /><v-autocomplete v-model="unit" :items="units" label="Phòng / trung tâm" placeholder="Tất cả đơn vị" :loading="optionsLoading" clearable variant="outlined" density="compact" hide-details /><v-btn color="primary" prepend-icon="mdi-database-search-outline" :loading="loading" :disabled="optionsLoading || !!optionsError" @click="load">Lấy số liệu</v-btn><v-btn v-if="unit" color="primary" variant="tonal" prepend-icon="mdi-arrow-left" @click="unit = null">Tất cả đơn vị</v-btn></div>
      <div class="hr-period">{{ titles[kind] }} · {{ periodLabel }} · {{ kind === 'official' ? 'Ghi nhận theo ngày vào VNPT' : kind === 'collaborator' ? 'Ghi nhận theo ngày vào đơn vị' : 'Ghi nhận theo tháng học việc; kết quả theo view DB' }}</div>
      <v-alert v-if="optionsError" type="error" variant="tonal" class="mb-4">{{ optionsError }}<v-btn class="ml-2" variant="text" size="small" @click="options">Thử lại</v-btn></v-alert><v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert><v-progress-linear v-if="loading || optionsLoading" indeterminate color="primary" class="mb-4" />
      <template v-if="report"><v-row class="mb-2"><v-col v-for="metric in metrics" :key="metric.label" cols="12" sm="6" lg="3"><v-card class="hr-panel hr-metric" elevation="0"><small>{{ metric.label }}</small><strong :class="`text-${metric.color}`">{{ metric.value }}</strong></v-card></v-col></v-row>
        <h2 class="hr-section-title">TỔNG QUAN {{ kind === 'probation' ? 'HỌC VIỆC' : 'TUYỂN DỤNG' }}</h2>
        <HrRecruitmentBreakdowns v-if="kind !== 'probation'" :breakdowns="report.breakdowns ?? []" :selected-filters="detailFilters" @select-filter="selectDetailFilter" />
        <h2 v-if="kind !== 'probation'" class="hr-section-title">PHÂN TÍCH THEO THÁNG VÀ ĐƠN VỊ</h2>
        <v-row class="mb-2">
          <v-col v-if="kind === 'probation'" cols="12" lg="3"><HrRecruitmentBreakdowns compact :breakdowns="report.breakdowns ?? []" :selected-filters="detailFilters" @select-filter="selectDetailFilter" /></v-col>
          <v-col cols="12" :lg="kind === 'probation' ? 4 : 6"><HrRecruitmentTimeline :rows="report.timeline ?? []" :year="year" :selected-month="month" :unit="unit" :kind="kind" @select-month="reportMonth = $event == null ? String(year) : `${year}-${String($event).padStart(2, '0')}`" /></v-col>
          <v-col cols="12" :lg="kind === 'probation' ? 5 : 6"><HrSummaryCharts compact :rows="report.summary" :selected-unit="unit" :title="`${kind === 'probation' ? 'Kết quả học việc' : 'Tuyển dụng'} theo đơn vị · ${periodLabel}`" @select-unit="unit = $event" /></v-col>
        </v-row>
      </template>
      <h2 class="hr-section-title">CHI TIẾT {{ kind === 'probation' ? 'HỌC VIỆC' : 'TUYỂN DỤNG' }}</h2>
      <div v-if="activeFilters.length" class="d-flex align-center flex-wrap ga-2 mb-3"><span class="text-caption font-weight-bold">Đang lọc:</span><v-chip v-for="filter in activeFilters" :key="filter.key" closable color="primary" size="small" variant="tonal" @click:close="removeDetailFilter(filter.key)">{{ filter.label }}</v-chip><v-btn size="small" variant="text" color="primary" @click="detailFilters = {}">Bỏ tất cả bộ lọc nhóm</v-btn></div>
      <HrEmployeeTable v-model:page="page" v-model:page-size="pageSize" v-model:search="search" :mode="kind" :report="report" :loading="loading" />
    </div>
  </v-card></v-container>
</template>
