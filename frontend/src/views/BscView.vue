<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { bscApi } from '../api/bsc.api'
import { getAuthErrorMessage } from '../api/auth.api'
import type { BscReport, BscUnit, BscDirectoryUnit } from '../types/bsc'
import { bscNumber as fmt, bscGroupLabel, bscRankColor } from '../utils/bsc'
import BscMapDialog from '../components/BscMapDialog.vue'
import BscRankingChart from '../components/charts/BscRankingChart.vue'
import ReportMonthPicker from '../components/ReportMonthPicker.vue'

const directory = ref<BscDirectoryUnit[]>([])
const activeTab = ref('collective')
const directoryError = ref('')
const today = new Date()
const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1)
const month = ref(`${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, '0')}`)
const report = ref<BscReport>({ month: '', rows: [], units: [], updatedAt: null })
const group = ref<string | null>(null)
const unitCode = ref<string | null>(null)
const search = ref('')
const perspective = ref<string | null>(null)
const kpi = ref<string | null>(null)
const loading = ref(false)
const error = ref('')
const mapOpen = ref(false)
const exporting = ref(false)
const exportError = ref('')
const detailElement = ref<HTMLElement | null>(null)
let version = 0
const monthLabel = computed(() => month.value ? `${month.value.slice(5)}/${month.value.slice(0,4)}` : '')
const catalogUnits = computed(() => [...new Map([...directory.value, ...report.value.units].map(unit => [unit.code, unit])).values()])
const groupOptions = computed(() => ['TTVT', 'VNPT', 'OTHER'].filter(value => catalogUnits.value.some(unit => unit.group === value)).map(value => ({ value, title: bscGroupLabel(value) })))
const matchesUnitFilter = (unit: BscDirectoryUnit) => (!group.value || unit.group === group.value) && (!unitCode.value || unit.code === unitCode.value) && (!search.value || `${unit.name} ${unit.code}`.toLocaleLowerCase('vi').includes(search.value.trim().toLocaleLowerCase('vi')))
const units = computed(() => report.value.units.filter(matchesUnitFilter))
const displayUnits = computed<BscUnit[]>(() => {
  const reportedCodes = new Set(report.value.units.map(unit => unit.code))
  const missing = catalogUnits.value.filter(unit => !reportedCodes.has(unit.code) && matchesUnitFilter(unit))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    .map(unit => ({ ...unit, score: null, count: 0, weight: null, rank: null, updatedAt: null }))
  return [...units.value, ...missing]
})
const totalUnitCount = computed(() => catalogUnits.value.filter(matchesUnitFilter).length)
const unitOptions = computed(() => catalogUnits.value.filter(unit => !group.value || unit.group === group.value).map(unit => ({ title: unit.name, value: unit.code })).sort((a, b) => a.title.localeCompare(b.title, 'vi')))
const selectedDirectoryUnit = computed(() => catalogUnits.value.find(unit => unit.code === unitCode.value))
const selected = computed(() => report.value.units.find(unit => unit.code === unitCode.value))
const detailSource = computed(() => report.value.rows.filter(row => row.unitCode === unitCode.value))
const perspectives = computed(() => [...new Set(detailSource.value.map(row => row.perspective))].filter(Boolean))
const kpiOptions = computed(() => [...new Map(detailSource.value.filter(row => !perspective.value || row.perspective === perspective.value).map(row => [row.kpi, { title: row.title, value: row.kpi }])).values()])
const detailRows = computed(() => detailSource.value.filter(row => (!perspective.value || row.perspective === perspective.value) && (!kpi.value || row.kpi === kpi.value)))
const detailGroups = computed(() => [...new Set(detailRows.value.map(row => row.perspective))].map(name => ({ name, rows: detailRows.value.filter(row => row.perspective === name) })))
const updated = computed(() => report.value.updatedAt ? new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(report.value.updatedAt)) : '—')
const percent = (value: number | null) => value == null ? '—' : `${fmt(value * 100)}%`
async function choose(unit: BscUnit) { unitCode.value = unit.code; await nextTick(); detailElement.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
function chartClick(code: string) { const unit = displayUnits.value.find(unit => unit.code === code); if (unit) choose(unit) }
watch(group, () => { if (selectedDirectoryUnit.value && selectedDirectoryUnit.value.group !== group.value && group.value) unitCode.value = null })
watch(unitCode, () => { perspective.value = null; kpi.value = null })
watch(perspective, () => { kpi.value = null })
async function load(value = month.value) {
  if (!value) return
  const request = ++version
  if (value !== report.value.month) { perspective.value = null; kpi.value = null }
  month.value = value; loading.value = true; error.value = ''; report.value = { month: value, rows: [], units: [], updatedAt: null }
  try {
    const data = await bscApi.report(value)
    if (request !== version) return
    report.value = data
    if (group.value && !catalogUnits.value.some(unit => unit.group === group.value)) group.value = null
    if (unitCode.value && !catalogUnits.value.some(unit => unit.code === unitCode.value)) unitCode.value = null
  } catch (cause) { if (request === version) error.value = getAuthErrorMessage(cause) }
  finally { if (request === version) loading.value = false }
}
async function selectFromMap(code: string, value: string) {
  if (value !== report.value.month) await load(value)
  if (error.value) return
  group.value = null; search.value = ''; unitCode.value = code
  await nextTick()
  detailElement.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
async function exportData() {
  if (exporting.value || loading.value || !report.value.units.length) return
  exporting.value = true
  exportError.value = ''
  const snapshot = report.value
  const unitDirectory = directory.value
  try {
    const { downloadBscWorkbook } = await import('../utils/bsc-export')
    await downloadBscWorkbook(snapshot, unitDirectory)
  } catch {
    exportError.value = 'Không thể tải file Excel. Vui lòng thử lại.'
  } finally { exporting.value = false }
}
onMounted(async () => {
  await Promise.all([
    load(),
    bscApi.units().then(units => { directory.value = units }).catch(cause => { directoryError.value = getAuthErrorMessage(cause) }),
  ])
})
</script>

<template>
  <v-container fluid class="bsc-page">
    <v-card class="report-shell panel" elevation="0">
      <div class="report-heading"><v-icon icon="mdi-chart-box-outline" size="25" /><h1>BSC</h1></div>
      <v-tabs v-model="activeTab" class="bsc-tabs" color="primary" aria-label="Loại báo cáo BSC">
        <v-tab value="collective">BSC tập thể</v-tab>
      </v-tabs>
      <v-window v-model="activeTab">
        <v-window-item value="collective">
      <div class="filters">
        <ReportMonthPicker v-model="month" :disabled="loading" @update:model-value="load" />
        <v-select v-model="group" :items="groupOptions" label="Khối đơn vị" placeholder="Tất cả đơn vị" clearable variant="outlined" density="compact" hide-details />
        <v-autocomplete v-model="unitCode" :items="unitOptions" label="Đơn vị" placeholder="Tất cả đơn vị" clearable variant="outlined" density="compact" hide-details />
        <v-btn color="primary" prepend-icon="mdi-database-search-outline" :loading="loading" :disabled="!month" @click="load()">Lấy số liệu</v-btn>
        <v-btn color="primary" variant="tonal" prepend-icon="mdi-map-marker-radius-outline" :disabled="loading || !report.units.length" @click="mapOpen = true">Bản đồ địa bàn</v-btn>
        <v-btn color="success" prepend-icon="mdi-microsoft-excel" :loading="exporting" :disabled="loading || !report.units.length || !!directoryError" @click="exportData">Tải xuống dữ liệu</v-btn>
      </div>
      <v-progress-linear v-if="loading" indeterminate color="primary" />
      <v-alert v-if="exportError" class="mx-5 mb-4" type="error" variant="tonal" closable @click:close="exportError = ''">{{ exportError }}</v-alert>
      <v-alert v-if="directoryError" class="mx-5 mb-4" type="warning" variant="tonal">Chưa lấy được đầy đủ danh mục đơn vị: {{ directoryError }}</v-alert>
      <v-alert v-if="!loading && !error && unitCode && !selected" class="mx-5 mb-4" type="info" variant="tonal">Chưa có dữ liệu BSC của {{ selectedDirectoryUnit?.name ?? unitCode }} cho tháng {{ monthLabel }}.<v-btn class="ml-2" size="small" variant="text" @click="unitCode = null">Tất cả đơn vị</v-btn></v-alert>
      <v-alert v-if="error" class="mx-5 mb-4" type="error" variant="tonal">{{ error }}</v-alert>
      <v-alert v-else-if="!loading && !report.units.length" class="mx-5 mb-4" type="info" variant="tonal">Chưa có kết quả BSC cho tháng đang chọn.</v-alert>
      <template v-if="catalogUnits.length">
        <v-row class="summary mx-2 mb-3">
          <v-col cols="12" :sm="unitCode ? 4 : 6"><v-card class="metric panel" elevation="0"><small>Đơn vị có dữ liệu</small><strong>{{ units.length }} <span>/ {{ totalUnitCount }}</span></strong></v-card></v-col>
          <v-col v-if="unitCode" cols="12" sm="4"><v-card class="metric panel" elevation="0"><small>Tổng điểm BSC đơn vị</small><strong>{{ fmt(selected?.score) }}</strong></v-card></v-col>
          <v-col cols="12" :sm="unitCode ? 4 : 6"><v-card class="metric panel" elevation="0"><small>Cập nhật dữ liệu</small><strong class="updated">{{ updated }}</strong></v-card></v-col>
        </v-row>
        <section v-if="!unitCode" class="report-section">
          <div class="section-heading"><h2>XẾP HẠNG BSC TẬP THỂ</h2><small>Tháng {{ monthLabel }} · Hạng chung toàn bộ đơn vị</small></div>
          <v-row><v-col v-if="displayUnits.length" cols="12" lg="5"><v-card class="panel chart-panel" elevation="0"><h3>Điểm BSC theo đơn vị</h3><p>Tháng {{ monthLabel }} · nhấn thanh để xem chi tiết</p><div class="rank-legend"><span><i style="background:#1674c6" />Top 3</span><span><i style="background:#20984f" />Các hạng khác</span><span><i style="background:#d5424b" />3 hạng cuối</span></div><div class="chart-scroll"><BscRankingChart :units="displayUnits" :all-units="report.units" @select-unit="chartClick" /></div></v-card></v-col>
            <v-col cols="12" :lg="displayUnits.length ? 7 : 12"><v-card class="panel ranking-table-panel" :class="{ 'is-empty': !displayUnits.length }" elevation="0"><div class="table-toolbar"><h3>Bảng công bố BSC</h3><v-text-field v-model="search" label="Tìm đơn vị" prepend-inner-icon="mdi-magnify" variant="outlined" density="compact" hide-details clearable @click:clear="search = ''" /></div>
              <v-table class="report-table summary-table" density="compact" fixed-header><thead><tr><th>Xếp hạng</th><th>Mã đơn vị</th><th>Đơn vị</th><th>Khối</th><th>Số KPI</th><th>Trọng số</th><th>Tổng điểm BSC</th></tr></thead><tbody><tr v-for="unit in displayUnits" :key="unit.code" tabindex="0" :class="{ selected: unit.code === unitCode }" @click="choose(unit)" @keydown.enter.prevent="choose(unit)" @keydown.space.prevent="choose(unit)"><td :style="{ color: bscRankColor(unit, report.units) }"><strong>{{ fmt(unit.rank) }}</strong></td><td>{{ unit.code }}</td><td>{{ unit.name }}</td><td>{{ bscGroupLabel(unit.group) }}</td><td>{{ unit.count }}</td><td>{{ percent(unit.weight) }}</td><td :style="{ color: bscRankColor(unit, report.units) }"><strong>{{ unit.count ? fmt(unit.score) : 'Chưa có dữ liệu' }}</strong></td></tr></tbody></v-table>
              <v-alert v-if="!displayUnits.length" class="ma-3" type="info" variant="tonal">Chưa có dữ liệu BSC phù hợp bộ lọc trong tháng {{ monthLabel }}.</v-alert>
            </v-card></v-col>
          </v-row>
        </section>
        <section v-if="selected" ref="detailElement" class="report-section detail-section">
          <div class="section-heading"><h2>CHI TIẾT BSC · {{ selected.name }}</h2><v-btn color="primary" variant="tonal" size="small" prepend-icon="mdi-arrow-left" @click="unitCode = null">Tất cả đơn vị</v-btn></div>
          <div class="detail-context"><span>Tổng điểm BSC <strong>{{ fmt(selected.score) }}</strong></span><span>Hạng chung <strong>{{ fmt(selected.rank) }}</strong></span><span>{{ selected.count }} KPI</span></div>
          <div class="detail-filters"><v-select v-model="perspective" :items="perspectives" label="Viễn cảnh" clearable variant="outlined" density="compact" hide-details /><v-autocomplete v-model="kpi" :items="kpiOptions" label="Chỉ tiêu KPI" clearable variant="outlined" density="compact" hide-details /></div>
          <v-table class="report-table detail-table panel" density="compact"><colgroup><col style="width:50px" /><col style="width:110px" /><col style="width:320px" /><col v-for="n in 7" :key="n" style="width:140px" /></colgroup><thead><tr><th>STT</th><th>Mã KPI</th><th>Tên KPI</th><th>ĐVT</th><th>Trọng số</th><th>Chỉ tiêu giao</th><th>Thực hiện</th><th>Tỷ lệ thực hiện</th><th>Điểm đạt được</th><th>Điểm BSC</th></tr></thead><tbody><template v-for="section in detailGroups" :key="section.name"><tr class="perspective-row"><td colspan="10">{{ section.name || 'Chưa phân viễn cảnh' }}</td></tr><tr v-for="(row, index) in section.rows" :key="`${row.kpi}|${row.category}`"><td>{{ row.order ?? index + 1 }}</td><td>{{ row.kpi }}</td><td>{{ row.title }}</td><td>{{ row.unit }}</td><td>{{ percent(row.weight) }}</td><td>{{ fmt(row.target) }}</td><td>{{ fmt(row.actual) }}</td><td>{{ row.rate == null ? '—' : `${fmt(row.rate)}%` }}</td><td>{{ fmt(row.score) }}</td><td><strong>{{ fmt(row.bscScore) }}</strong></td></tr></template><tr class="total-row"><td colspan="9">Tổng điểm đơn vị (tất cả KPI)</td><td>{{ fmt(selected.score) }}</td></tr></tbody></v-table>
        </section>
      </template>
        </v-window-item>
      </v-window>
    </v-card>
    <BscMapDialog v-model="mapOpen" :report="report" @select-unit="selectFromMap" />
  </v-container>
</template>

<style scoped>
.bsc-tabs{padding:0 20px;border-bottom:1px solid rgba(var(--v-border-color),.12);background:color-mix(in srgb,rgb(var(--v-theme-primary)) 2%,rgb(var(--v-theme-surface)))}
.bsc-tabs :deep(.v-tab){font-weight:700;padding:0 22px;min-height:48px}
.bsc-tabs :deep(.v-tab--selected){background:rgba(var(--v-theme-primary),.08)}
.ranking-table-panel.is-empty{height:auto;min-height:180px}
.chart-panel,.ranking-table-panel{height:680px;display:flex;flex-direction:column}.chart-panel .chart-scroll{max-height:none;flex:1;min-height:0}.ranking-table-panel .summary-table{flex:1;min-height:0;margin:0 16px 16px;border-radius:5px}.summary-table :deep(.v-table__wrapper){overflow:auto}.table-toolbar{flex-shrink:0}
.bsc-page{max-width:1840px;margin:auto;padding:18px 22px 48px;color:rgb(var(--v-theme-on-surface))}.panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px!important;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}.report-shell{overflow:hidden}.report-heading{display:flex;align-items:center;gap:8px;padding:18px 20px 14px;border-bottom:1px solid rgba(var(--v-border-color),.18);color:rgb(var(--v-theme-primary))}.report-heading h1{font-size:22px;font-weight:800;letter-spacing:.05em}.filters,.detail-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:18px 20px}.filters :deep(.v-input){flex:1 1 210px;max-width:290px}.bsc-page :deep(.v-btn){text-transform:none;letter-spacing:0}.metric{padding:15px 18px;border-top:3px solid rgb(var(--v-theme-primary));height:100%}.metric small{font-weight:650;opacity:.7;font-size:12px}.metric strong{display:block;font-size:24px;font-weight:800;color:rgb(var(--v-theme-primary));margin-top:8px;font-variant-numeric:tabular-nums}.metric strong span{font-size:15px;opacity:.6}.metric .updated{font-size:18px}.report-section{padding:0 20px 22px}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:8px 0 12px}.section-heading h2{font-size:19px;font-weight:800;color:#d52d31}.section-heading small{font-size:12px;opacity:.7}.chart-panel h3{font-size:16px;text-align:center;padding:18px 16px 0}.chart-panel p{font-size:12px;text-align:center;opacity:.7;margin-top:6px}.chart-scroll{max-height:620px;overflow-y:auto}.rank-legend{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;padding:14px;font-size:12px}.rank-legend span{display:flex;gap:6px;align-items:center}.rank-legend i{width:12px;height:10px;border-radius:2px}.table-toolbar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:16px}.table-toolbar h3{font-size:16px}.table-toolbar :deep(.v-input){max-width:260px}.report-table :deep(table){width:100%;border-collapse:separate;border-spacing:0;min-width:850px}.report-table :deep(th){text-align:center!important;background:#086fb7!important;color:#fff!important;padding:12px 10px!important;font-size:12px!important;font-weight:700!important;white-space:nowrap;border-right:1px solid #ffffff3d}.report-table :deep(td){text-align:right;white-space:nowrap;padding:10px!important;font-size:12px;font-variant-numeric:tabular-nums;border-bottom:1px solid rgba(var(--v-border-color),.14);background:rgb(var(--v-theme-surface))}.report-table :deep(td:nth-child(-n+3)){text-align:left}.report-table :deep(td:nth-child(3)){font-weight:600}.summary-table :deep(tbody tr){cursor:pointer}.summary-table :deep(td:nth-child(4)){text-align:left}.report-table :deep(tbody tr:nth-child(even) td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 3.5%,rgb(var(--v-theme-surface)))}.summary-table :deep(tbody tr:not(.selected):hover td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 7%,rgb(var(--v-theme-surface)))}.summary-table :deep(tr.selected td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 17%,rgb(var(--v-theme-surface)));font-weight:700}.summary-table :deep(tr:focus-visible){outline:2px solid rgb(var(--v-theme-primary));outline-offset:-2px}.detail-section{scroll-margin-top:80px}.detail-context{display:flex;align-items:center;gap:24px;flex-wrap:wrap;font-size:13px}.detail-context strong{color:rgb(var(--v-theme-primary));font-size:19px;margin-left:6px}.detail-filters{padding:16px 0}.detail-filters :deep(.v-input){flex:1 1 260px;max-width:520px}.detail-table :deep(table){min-width:1460px;table-layout:fixed}.detail-table :deep(thead th:nth-child(-n+3)),.detail-table :deep(tbody tr:not(.perspective-row):not(.total-row) td:nth-child(-n+3)){position:sticky;z-index:2}.detail-table :deep(th:nth-child(1)),.detail-table :deep(tr:not(.perspective-row):not(.total-row) td:nth-child(1)){left:0}.detail-table :deep(th:nth-child(2)),.detail-table :deep(tr:not(.perspective-row):not(.total-row) td:nth-child(2)){left:50px}.detail-table :deep(th:nth-child(3)),.detail-table :deep(tr:not(.perspective-row):not(.total-row) td:nth-child(3)){left:160px;box-shadow:3px 0 6px rgba(25,50,70,.12)}.detail-table :deep(tbody td:nth-child(3)){white-space:normal;overflow-wrap:break-word}.detail-table :deep(tr.perspective-row td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 10%,rgb(var(--v-theme-surface)))!important;text-align:left;font-weight:750;color:rgb(var(--v-theme-primary));position:sticky;left:0}.detail-table :deep(tr.total-row td){background:color-mix(in srgb,rgb(var(--v-theme-primary)) 11%,rgb(var(--v-theme-surface)))!important;font-weight:800}.detail-table :deep(tr.total-row td:first-child){position:sticky;left:0;text-align:left}.detail-table :deep(thead th){z-index:4}@media(max-width:700px){.bsc-page{padding:12px}.report-section{padding:0 12px 16px}.table-toolbar{flex-wrap:wrap}.table-toolbar :deep(.v-input){max-width:none;width:100%}}
.summary-table :deep(tbody td:first-child){text-align:center}
</style>
