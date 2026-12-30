<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { hrApi } from '../api/hr.api'
import { getAuthErrorMessage } from '../api/auth.api'
import { useHrReport } from '../composables/useHrReport'
import type { HrCourse } from '../types/hr'
import { hrDateKey, hrNumber, hrTotals } from '../utils/hr'
import HrEmployeeTable from '../components/hr/HrEmployeeTable.vue'
import HrSummaryCharts from '../components/charts/HrSummaryCharts.vue'
import '../styles/hr.css'

const courses = ref<HrCourse[]>([]), units = ref<string[]>([]), courseId = ref('')
const period = ref<string | null>(null)
const unit = ref<string | null>(null), status = ref<'all' | 'completed' | 'pending'>('all')
const optionsLoading = ref(true), optionsError = ref('')
const exporting = ref(false), exportError = ref('')
const { report, loading, error, page, pageSize, search, load } = useHrReport(() => [courseId.value, unit.value, status.value],
  () => !!courseId.value && !optionsLoading.value,
  input => hrApi.training({ ...input, courseId: courseId.value, ...(unit.value ? { unit: unit.value } : {}), ...(status.value !== 'all' ? { status: status.value } : {}) }))
const course = computed(() => courses.value.find(item => item.id === courseId.value))
const totals = computed(() => hrTotals(report.value?.summary ?? []))
const periodLabel = (value: string) => { const match = value.match(/^QUY_0?([1-4])(\d{4})$/); return match ? `Quý ${match[1]}/${match[2]}` : value.replaceAll('_', ' ') }
const periodItems = computed(() => [...new Set(courses.value.map(item => item.period))].map(value => ({ value, title: periodLabel(value) || 'Chưa xác định kỳ' })))
const filteredCourses = computed(() => period.value === null ? courses.value : courses.value.filter(item => item.period === period.value))
const courseItems = computed(() => filteredCourses.value.map(item => ({ value: item.id, title: item.title })))
watch(filteredCourses, items => { if (!items.some(item => item.id === courseId.value)) courseId.value = items[0]?.id ?? '' }, { flush: 'sync' })
const metrics = computed(() => [
  { label: 'Nhân viên trong đợt', value: hrNumber(totals.value.total), color: 'primary' },
  { label: 'Đã làm bài', value: hrNumber(totals.value.done), color: 'success' },
  { label: 'Chưa làm bài', value: hrNumber(totals.value.pending), color: 'training-pending' },
  { label: 'Tỷ lệ đã làm bài', value: totals.value.rate == null ? '—' : `${hrNumber(totals.value.rate)}%`, color: 'primary' },
])
async function options() {
  optionsLoading.value = true; optionsError.value = ''
  try { const result = await hrApi.trainingOptions(); courses.value = result.courses; units.value = result.units }
  catch (cause) { optionsError.value = getAuthErrorMessage(cause) }
  finally { optionsLoading.value = false }
}
async function exportData() {
  if (exporting.value || loading.value || !course.value || !report.value?.total) return
  const selectedCourse = { ...course.value }
  const filters = { courseId: courseId.value, ...(unit.value ? { unit: unit.value } : {}), ...(status.value !== 'all' ? { status: status.value } : {}), ...((search.value ?? '').trim() ? { search: search.value.trim() } : {}) }
  exporting.value = true; exportError.value = ''
  try {
    const { collectTrainingExport, downloadTrainingWorkbook } = await import('../utils/hr-training-export')
    const data = await collectTrainingExport(filters, input => hrApi.training(input))
    await downloadTrainingWorkbook({ course: selectedCourse, filters, ...data })
  } catch { exportError.value = 'Không thể tải đầy đủ file Excel. Vui lòng thử lại.' }
  finally { exporting.value = false }
}
onMounted(options)
</script>

<template>
  <v-container fluid class="hr-page"><v-card class="hr-panel" elevation="0">
    <div class="hr-heading"><v-icon icon="mdi-school-outline" size="25" /><h1>ĐÀO TẠO</h1></div>
    <div class="hr-content">
      <div class="hr-filters"><v-autocomplete v-model="period" :items="periodItems" label="Quý / kỳ đào tạo" placeholder="Tất cả kỳ" clearable :loading="optionsLoading" :disabled="optionsLoading" variant="outlined" density="compact" hide-details /><v-autocomplete v-model="courseId" :items="courseItems" class="hr-course" label="Đợt đào tạo / bài thi" :loading="optionsLoading" :disabled="optionsLoading" variant="outlined" density="compact" hide-details /><v-autocomplete v-model="unit" :items="units" label="Phòng / trung tâm" placeholder="Tất cả đơn vị" clearable variant="outlined" density="compact" hide-details /><v-btn color="primary" prepend-icon="mdi-database-search-outline" :loading="loading" :disabled="!courseId || optionsLoading" @click="load">Lấy số liệu</v-btn><v-btn v-if="unit" color="primary" variant="tonal" prepend-icon="mdi-arrow-left" @click="unit = null">Tất cả đơn vị</v-btn></div>
      <div v-if="course" class="hr-period">{{ course.group }} · {{ periodLabel(course.period) }} · {{ hrDateKey(course.start) || 'Ngày bắt đầu chưa hợp lệ' }} → {{ hrDateKey(course.end) || 'Ngày kết thúc chưa hợp lệ' }}</div>
      <v-alert v-if="course && ((course.start != null && !hrDateKey(course.start)) || (course.end != null && !hrDateKey(course.end)))" type="warning" variant="tonal" density="compact" class="mb-4">Đợt này có ngày chưa hợp lệ trong nguồn dữ liệu. Số liệu vẫn hiển thị theo đúng đợt đã chọn.</v-alert>
      <v-alert v-if="optionsError" type="error" variant="tonal" class="mb-4">{{ optionsError }}<v-btn class="ml-2" variant="text" size="small" @click="options">Thử lại</v-btn></v-alert>
      <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
      <v-progress-linear v-if="optionsLoading || loading" indeterminate color="primary" class="mb-4" />
      <v-alert v-if="!optionsLoading && !optionsError && !courses.length" type="info" variant="tonal" class="mb-4">Chưa có đợt đào tạo.</v-alert>
      <template v-if="report"><v-row class="mb-2"><v-col v-for="metric in metrics" :key="metric.label" cols="12" sm="6" lg="3"><v-card class="hr-panel hr-metric" elevation="0"><small>{{ metric.label }}</small><strong :class="`text-${metric.color}`">{{ metric.value }}</strong></v-card></v-col></v-row>
        <h2 class="hr-section-title">TIẾN ĐỘ THEO ĐƠN VỊ</h2><HrSummaryCharts :rows="report.summary" training :selected-unit="unit" :title="course?.title || 'Tiến độ làm bài'" @select-unit="unit = $event" />
      </template>
      <h2 class="hr-section-title">CHI TIẾT NHÂN VIÊN</h2>
      <div class="training-status-filter">
        <span id="training-status-label">Trạng thái làm bài</span>
        <v-btn-toggle v-model="status" mandatory divided color="primary" variant="outlined" aria-labelledby="training-status-label">
          <v-btn value="all"><v-icon icon="mdi-format-list-bulleted" size="16" class="mr-1" />Tất cả</v-btn>
          <v-btn value="completed"><v-icon icon="mdi-check-circle-outline" size="16" class="mr-1" />Đã làm bài</v-btn>
          <v-btn value="pending"><v-icon icon="mdi-clock-outline" size="16" class="mr-1" />Chưa làm bài</v-btn>
        </v-btn-toggle>
        <v-btn class="ml-auto" color="success" prepend-icon="mdi-microsoft-excel" :loading="exporting" :disabled="loading || optionsLoading || !report?.total" @click="exportData">Tải Excel</v-btn>
      </div>
      <v-alert v-if="exportError" type="error" variant="tonal" class="mb-3" closable @click:close="exportError = ''">{{ exportError }}</v-alert>
      <HrEmployeeTable v-model:page="page" v-model:page-size="pageSize" v-model:search="search" :report="report" :loading="loading" mode="training" />
    </div>
  </v-card></v-container>
</template>

<style scoped>
.text-training-pending{color:#B78038!important}
.training-status-filter{display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;margin-bottom:16px}
.training-status-filter>span{font-size:12px;font-weight:650;color:rgba(var(--v-theme-on-surface),.7)}
.training-status-filter :deep(.v-btn-toggle){height:36px;border-radius:5px}
.training-status-filter :deep(.v-btn){font-size:12px;font-weight:650;padding:0 12px;min-width:0;border-color:rgba(var(--v-border-color),.2)}
.training-status-filter :deep(.v-btn--active){background:rgba(var(--v-theme-primary),.1);color:rgb(var(--v-theme-primary));font-weight:750}
</style>
