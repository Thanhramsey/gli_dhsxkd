<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { huuTuyenApi } from '../api/huu-tuyen.api'
import { getApiErrorMessage } from '../api/health.api'
import HuuTuyenCharts from '../components/charts/HuuTuyenCharts.vue'
import HuuTuyenMapDialog from '../components/HuuTuyenMapDialog.vue'
import ReportDatePicker from '../components/ReportDatePicker.vue'
import type { HuuTuyenReport, HuuTuyenRow } from '../types/huu-tuyen'
import { huuNumber as fmt, huuRangeError, huuRate, huuService, huuSum, huuSummaries } from '../utils/huu-tuyen'
import { kpiServiceColor } from '../utils/kpi-service-color'

const today = new Date()
const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const fromDate = ref(dateString(new Date(today.getFullYear(), today.getMonth(), 1)))
const toDate = ref(dateString(today))
const report = ref<HuuTuyenReport | null>(null)
const loading = ref(false)
const exporting = ref(false)
const error = ref('')
const scope = ref<'territory' | 'unit'>('unit')
const scopeOptions = [{ title: 'Đơn vị phát triển', value: 'unit' }, { title: 'Địa bàn thuê bao', value: 'territory' }]
const territory = ref<string | null>(null)
const unit = ref<string | null>(null)
const employee = ref<string | null>(null)
const service = ref<string | null>(null)
const metric = ref<'count' | 'charge'>('count')
const tab = ref('units')
const search = ref('')
const mapOpen = ref(false)
const detailPage = ref(1)
let requestVersion = 0
const rangeError = computed(() => huuRangeError(fromDate.value, toDate.value))
const source = computed(() => report.value?.rows ?? [])
const employeeKey = (row: HuuTuyenRow) => JSON.stringify([row.unitCode, row.employeeCode, row.employeeCode ? '' : row.employeeName])
const options = (kind: 'unit' | 'territory') => computed(() => huuSummaries(source.value, kind).map(item => ({ title: item.name, value: item.key })))
const unitOptions = options('unit')
const territoryOptions = options('territory')
const serviceOptions = computed(() => [...new Set(source.value.map(row => row.service))].map(value => ({ title: huuService(value), value })))
const employeeOptions = computed(() => {
  const filtered = source.value.filter(row => !unit.value || row.unitCode === unit.value)
  return huuSummaries(filtered, 'employee').map(item => {
    const row = filtered.find(row => employeeKey(row) === item.key)!
    return { value: item.key, title: `${item.name}${row.employeeCode ? ` · ${row.employeeCode}` : ''} · ${row.unitName || 'Chưa xác định đơn vị'}` }
  })
})
const rows = computed(() => source.value.filter(row => (scope.value === 'territory'
  ? territory.value == null || row.territoryCode === territory.value
  : (unit.value == null || row.unitCode === unit.value) && (employee.value == null || employeeKey(row) === employee.value))
  && (service.value == null || row.service === service.value)))
const comparePlan = computed(() => scope.value === 'unit' && employee.value == null)
const units = computed(() => huuSummaries(rows.value, 'unit', comparePlan.value))
const territories = computed(() => huuSummaries(rows.value, 'territory'))
const summary = computed(() => scope.value === 'territory' ? territories.value : units.value)
const scopeTitle = computed(() => scope.value === 'territory' ? 'địa bàn thuê bao' : 'đơn vị phát triển')
const staff = computed(() => huuSummaries(rows.value, 'employee').map(item => {
  const row = rows.value.find(row => employeeKey(row) === item.key)!
  return { ...item, employeeCode: row.employeeCode, unitName: row.unitName }
}))
const charge = computed(() => huuSum(rows.value.map(row => row.charge)))
const missingCharge = computed(() => rows.value.filter(row => row.charge == null).length)
const conflict = computed(() => units.value.some(row => row.planConflict))
const displayDate = (value: string | null) => value ? value.split('-').reverse().join('/') : '—'
const period = computed(() => report.value ? `${displayDate(report.value.fromDate)} → ${displayDate(report.value.toDate)}` : '')
const rateText = (actual: number | null, plan: number | null) => { const value = huuRate(actual, plan); return value == null ? '—' : `${fmt(value)}%` }
const unitHeaders = [
  { title: 'Đơn vị phát triển', key: 'name', width: 250 },
  { title: 'Sản lượng PTM', key: 'count', align: 'end' as const },
  { title: 'KH sản lượng tháng', key: 'quantityPlan', align: 'end' as const },
  { title: '% KH sản lượng', key: 'quantityRate', align: 'end' as const, sortable: false },
  { title: 'Cước (đồng)', key: 'charge', align: 'end' as const },
  { title: 'KH doanh thu tháng (đồng)', key: 'revenuePlan', align: 'end' as const },
  { title: '% KH doanh thu', key: 'revenueRate', align: 'end' as const, sortable: false },
]
const territoryHeaders = [
  { title: 'Địa bàn thuê bao', key: 'name', width: 250 },
  { title: 'Sản lượng PTM', key: 'count', align: 'end' as const },
  { title: 'Cước (đồng)', key: 'charge', align: 'end' as const },
]
const staffHeaders = [
  { title: 'Mã nhân viên', key: 'employeeCode' }, { title: 'Nhân viên phát triển', key: 'name' },
  { title: 'Đơn vị phát triển', key: 'unitName' }, { title: 'Sản lượng PTM', key: 'count', align: 'end' as const },
  { title: 'Cước (đồng)', key: 'charge', align: 'end' as const },
]
const detailHeaders = [
  { title: 'STT', key: 'ordinal', sortable: false }, { title: 'Ngày PTM', key: 'completedDate' },
  { title: 'Địa bàn thuê bao', key: 'territoryName', width: 220 },
  { title: 'Đơn vị phát triển', key: 'unitName', width: 220 },
  { title: 'Mã nhân viên', key: 'employeeCode' }, { title: 'Nhân viên phát triển', key: 'employeeName', width: 190 },
  { title: 'Dịch vụ', key: 'service' },
]
const tableColumns = computed(() => tab.value === 'details' ? detailHeaders : tab.value === 'employees' ? staffHeaders : scope.value === 'unit' ? unitHeaders : territoryHeaders)
const detailRows = computed(() => rows.value.map((row, index) => ({ ...row, ordinal: index + 1 })))
async function load() {
  const version = ++requestVersion
  report.value = null; error.value = ''; loading.value = false
  if (rangeError.value) return
  const from = fromDate.value, to = toDate.value
  loading.value = true
  try {
    const data = await huuTuyenApi.report(from, to)
    if (version === requestVersion) report.value = data
  } catch (cause) { if (version === requestVersion) error.value = getApiErrorMessage(cause) }
  finally { if (version === requestVersion) loading.value = false }
}
function clearFilters() {
  if (scope.value === 'territory') territory.value = null
  else { unit.value = null; employee.value = null }
  service.value = null
}
function selectUnit(code: string) {
  if (scope.value === 'territory') territory.value = territory.value === code ? null : code
  else unit.value = unit.value === code ? null : code
}
function selectMapTerritory(code: string) { scope.value = 'territory'; territory.value = code; tab.value = 'details' }
async function exportDetails() {
  if (exporting.value || loading.value || !report.value || !rows.value.length || rangeError.value) return
  const snapshot = {
    fromDate: report.value.fromDate, toDate: report.value.toDate, scope: scopeTitle.value,
    filters: [
      scope.value === 'territory' && territory.value != null ? territoryOptions.value.find(item => item.value === territory.value)?.title : null,
      scope.value === 'unit' && unit.value != null ? unitOptions.value.find(item => item.value === unit.value)?.title : null,
      scope.value === 'unit' && employee.value != null ? employeeOptions.value.find(item => item.value === employee.value)?.title : null,
      service.value != null ? huuService(service.value) : null,
    ].filter((value): value is string => Boolean(value)),
    search: tab.value === 'details' ? search.value ?? '' : '',
    rows: rows.value.map(row => ({ ...row })),
  }
  exporting.value = true; error.value = ''
  try {
    const { downloadHuuTuyenWorkbook } = await import('../utils/huu-tuyen-export')
    await downloadHuuTuyenWorkbook(snapshot)
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Không thể tải dữ liệu Excel. Vui lòng thử lại.' }
  finally { exporting.value = false }
}
watch([fromDate, toDate], load)
watch(unit, () => { if (employee.value != null && !employeeOptions.value.some(item => item.value === employee.value)) employee.value = null })
watch(scope, () => { tab.value = 'units'; search.value = ''; detailPage.value = 1 })
watch([territory, unit, employee, service, search], () => { detailPage.value = 1 })
onMounted(load)
</script>

<template>
  <v-container fluid class="huu-page"><v-card class="huu-panel report-shell" elevation="0">
    <v-card-title class="huu-heading"><v-icon icon="mdi-lan-connect" /><h1>DỊCH VỤ HỮU TUYẾN</h1></v-card-title>
    <div class="huu-content">
      <div class="huu-filters">
        <ReportDatePicker v-model="fromDate" label="Từ ngày" />
        <ReportDatePicker v-model="toDate" label="Đến ngày" />
        <v-select v-model="scope" :items="scopeOptions" label="Xem theo" variant="outlined" density="compact" hide-details />
        <v-autocomplete v-if="scope === 'territory'" v-model="territory" :items="territoryOptions" :disabled="!report || loading" label="Địa bàn thuê bao" clearable variant="outlined" density="compact" hide-details />
        <template v-else><v-autocomplete v-model="unit" :items="unitOptions" :disabled="!report || loading" label="Đơn vị phát triển" clearable variant="outlined" density="compact" hide-details />
        <v-autocomplete v-model="employee" :items="employeeOptions" :disabled="!report || loading" label="Nhân viên phát triển" clearable variant="outlined" density="compact" hide-details /></template>
        <v-select v-model="service" :items="serviceOptions" :disabled="!report || loading" label="Dịch vụ" clearable variant="outlined" density="compact" hide-details />
        <v-btn color="primary" icon="mdi-database-search" size="small" :loading="loading" :disabled="!!rangeError" aria-label="Lấy số liệu" @click="load"><v-icon icon="mdi-database-search" /><v-tooltip activator="parent" location="bottom">Lấy số liệu</v-tooltip></v-btn>
        <v-btn color="success" icon="mdi-file-excel-outline" size="small" :loading="exporting" :disabled="loading || !rows.length || !!rangeError" aria-label="Tải Excel chi tiết" @click="exportDetails"><v-icon icon="mdi-file-excel-outline" /><v-tooltip activator="parent" location="bottom">Tải Excel chi tiết</v-tooltip></v-btn>
        <v-btn v-if="scope === 'territory'" color="primary" variant="tonal" icon="mdi-map-marker-radius-outline" size="small" :disabled="!rows.length || loading" aria-label="Bản đồ địa bàn" @click="mapOpen = true"><v-icon icon="mdi-map-marker-radius-outline" /><v-tooltip activator="parent" location="bottom">Bản đồ địa bàn</v-tooltip></v-btn>
        <v-btn v-if="(scope === 'territory' ? territory != null : unit != null || employee != null) || service != null" variant="tonal" color="primary" icon="mdi-filter-remove-outline" size="small" aria-label="Bỏ lọc" @click="clearFilters"><v-icon icon="mdi-filter-remove-outline" /><v-tooltip activator="parent" location="bottom">Bỏ lọc</v-tooltip></v-btn>
      </div>
      <v-alert v-if="rangeError" type="warning" variant="tonal" class="mb-4">{{ rangeError }}</v-alert>
      <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
      <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-4" />
      <template v-if="report">
        <p class="scope-note">{{ period }} · {{ rows.length === source.length ? 'Toàn bộ số liệu' : `${fmt(rows.length)} / ${fmt(source.length)} thuê bao theo bộ lọc` }}</p>
        <v-row class="mb-2"><v-col v-for="item in [
          { label: 'Sản lượng phát triển mới', value: fmt(rows.length), suffix: 'thuê bao' },
          { label: 'Tổng cước', value: fmt(charge), suffix: 'đồng' },
          { label: 'Đơn vị phát triển', value: fmt(units.length), suffix: 'đơn vị' },
          { label: 'Địa bàn thuê bao', value: fmt(territories.length), suffix: 'địa bàn' },
        ]" :key="item.label" cols="12" sm="6" lg="3"><v-card class="huu-panel huu-metric" elevation="0"><small>{{ item.label }}</small><strong>{{ item.value }} <span>{{ item.suffix }}</span></strong></v-card></v-col></v-row>
        <v-alert v-if="missingCharge" type="info" variant="tonal" class="mb-4">Có {{ fmt(missingCharge) }} thuê bao chưa có cước; tổng cước hiển thị “—” để tránh cộng thiếu.</v-alert>
        <v-alert v-if="!source.length" type="info" variant="tonal" class="my-4">Chưa có dữ liệu trong khoảng ngày đã chọn.</v-alert>
        <template v-else>
          <div class="section-heading"><h2>TỔNG QUAN PHÁT TRIỂN MỚI</h2><v-btn-toggle v-model="metric" mandatory divided variant="outlined" color="primary" density="compact"><v-btn value="count">Sản lượng</v-btn><v-btn value="charge">Cước</v-btn></v-btn-toggle></div>
          <v-alert v-if="!rows.length" type="info" variant="tonal" class="mb-4">Không có dữ liệu phù hợp bộ lọc.</v-alert>
          <HuuTuyenCharts v-else :rows="rows" :units="summary" :dimension="scope" :from-date="report.fromDate" :to-date="report.toDate" :metric="metric" :compare-plan="comparePlan" @service="service = service === $event ? null : $event" @unit="selectUnit" />
          <p v-if="scope === 'unit'" class="scope-note plan-note">Kế hoạch cả tháng của đơn vị phát triển, chỉ gồm các dịch vụ/đơn vị có dữ liệu proc trả về; không chia theo khoảng ngày. {{ !comparePlan ? 'Đang lọc nhân viên nên không so với kế hoạch toàn đơn vị.' : 'Chọn dịch vụ để xem kế hoạch riêng của dịch vụ đó.' }}</p>
          <v-alert v-if="scope === 'unit' && conflict" type="warning" variant="tonal" class="mb-4">Có kế hoạch khác nhau cho cùng đơn vị và dịch vụ. Phần kế hoạch chưa xác định hiển thị “—”, cần đối chiếu nguồn dữ liệu.</v-alert>
          <div class="section-heading"><h2>BÁO CÁO THEO {{ scopeTitle.toUpperCase() }}</h2><small>{{ period }} · Cước: đồng</small></div>
          <v-card class="huu-panel table-panel" elevation="0">
            <v-tabs v-model="tab" color="primary" class="huu-tabs"><v-tab value="units">{{ scope === 'territory' ? 'Tổng hợp địa bàn' : 'Tổng hợp đơn vị' }}</v-tab><v-tab v-if="scope === 'unit'" value="employees">Nhân viên phát triển</v-tab><v-tab value="details">Chi tiết thuê bao</v-tab></v-tabs>
            <div class="table-toolbar"><div><h3>{{ tab === 'units' ? `Kết quả theo ${scopeTitle}` : tab === 'employees' ? 'Kết quả theo nhân viên' : 'Danh sách thuê bao phát triển mới' }}</h3><small>{{ tableColumns.length }} cột · Cột cuối: {{ tableColumns.at(-1)?.title }}</small></div><v-text-field v-model="search" label="Tìm trong bảng" prepend-inner-icon="mdi-magnify" clearable variant="outlined" density="compact" hide-details /></div>
            <div class="huu-table-inset">
            <v-data-table v-if="tab === 'units'" :key="scope" class="huu-table" :class="{ 'huu-table-territory': scope === 'territory' }" :headers="scope === 'territory' ? territoryHeaders : unitHeaders" :items="summary" item-value="key" :search="search ?? ''" :items-per-page="20" hover @click:row="(_event: unknown, data: { item: { key: string } }) => selectUnit(data.item.key)">
              <template #item.count="{ item }"><strong>{{ fmt(item.count) }}</strong></template>
              <template #item.quantityPlan="{ item }">{{ fmt(item.quantityPlan) }}</template>
              <template #item.quantityRate="{ item }"><strong :class="{ 'text-success': (huuRate(item.count, item.quantityPlan) ?? 0) >= 100 }">{{ rateText(item.count, item.quantityPlan) }}</strong></template>
              <template #item.charge="{ item }"><strong>{{ fmt(item.charge) }}</strong></template>
              <template #item.revenuePlan="{ item }">{{ fmt(item.revenuePlan) }}</template>
              <template #item.revenueRate="{ item }"><strong :class="{ 'text-success': (huuRate(item.charge, item.revenuePlan) ?? 0) >= 100 }">{{ rateText(item.charge, item.revenuePlan) }}</strong></template>
            </v-data-table>
            <v-data-table v-else-if="tab === 'employees'" class="huu-table huu-table-staff" :headers="staffHeaders" :items="staff" item-value="key" :search="search ?? ''" :items-per-page="20" hover @click:row="(_event: unknown, data: { item: { key: string } }) => { employee = employee === data.item.key ? null : data.item.key; tab = 'details' }">
              <template #item.count="{ item }"><strong>{{ fmt(item.count) }}</strong></template><template #item.charge="{ item }"><strong>{{ fmt(item.charge) }}</strong></template>
            </v-data-table>
            <v-data-table v-else v-model:page="detailPage" class="huu-table huu-table-details" :headers="detailHeaders" :items="detailRows" item-value="id" :search="search ?? ''" :items-per-page="20" :items-per-page-options="[20, 50, 100]">
              <template #item.completedDate="{ item }">{{ displayDate(item.completedDate) }}</template>
              <template #item.service="{ item }"><span class="service-dot" :style="{ background: kpiServiceColor(item.service) }" />{{ huuService(item.service) }}</template>
            </v-data-table>
            </div>
          </v-card>
        </template>
      </template>
    </div>
  </v-card><HuuTuyenMapDialog v-model="mapOpen" :rows="rows" :period="period" @select="selectMapTerritory" /></v-container>
</template>

<style>
.huu-page{max-width:1840px;margin:auto;padding:18px 22px 48px;color:rgb(var(--v-theme-on-surface))}.huu-panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:var(--app-panel-radius,5px)!important;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}.huu-page .report-shell{overflow:hidden}.huu-heading{display:flex;align-items:center;gap:10px;padding:18px 20px;border-bottom:1px solid rgba(var(--v-border-color),.12);color:rgb(var(--v-theme-primary))}.huu-heading h1{font-size:22px;font-weight:800;letter-spacing:.03em}.huu-content{padding:0 20px 22px}.huu-filters{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:20px 0 12px}.huu-filters>.v-input{flex:1 1 210px;max-width:320px}.huu-filters.local-filters{padding-top:4px}.huu-page .v-btn,.huu-map-dialog .v-btn{text-transform:none;letter-spacing:0}.huu-page .scope-note{font-size:12px;opacity:.7;margin:4px 0 16px}.huu-page .plan-note{margin:14px 0 18px;line-height:1.7}.huu-metric{height:100%;padding:16px 18px;border-top:3px solid rgb(var(--v-theme-primary))}.huu-metric small{font-size:12px;font-weight:650;opacity:.7}.huu-metric strong{display:block;font-size:26px;font-weight:800;color:rgb(var(--v-theme-primary));margin-top:8px;font-variant-numeric:tabular-nums}.huu-metric strong span{font-size:12px;font-weight:500;opacity:.7}.huu-page .section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:22px 0 14px}.huu-page .section-heading h2{font-size:19px;font-weight:800;color:#d52d31}.huu-page .section-heading small{font-size:12px;opacity:.7}.huu-tabs{border-bottom:1px solid rgba(var(--v-border-color),.12);background:rgba(var(--v-theme-primary),.02)}.huu-tabs .v-tab{font-weight:700;letter-spacing:0;text-transform:none}.huu-tabs .v-tab--selected{background:rgba(var(--v-theme-primary),.08)}.huu-page .table-panel{padding-bottom:16px}.huu-page .table-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px}.huu-page .table-toolbar h3{font-size:16px}.huu-page .table-toolbar>.v-input{max-width:320px}.huu-table{margin:0 16px}.huu-table .v-table__wrapper>table{min-width:1000px}.huu-table .v-table__wrapper>table>thead>tr>th{background:#086fb7!important;color:#fff!important;font-size:12px;font-weight:750;text-align:center!important;white-space:nowrap;border-right:1px solid #ffffff3d}.huu-table .v-table__wrapper>table>tbody>tr>td{font-size:12px;font-variant-numeric:tabular-nums;border-bottom:1px solid rgba(var(--v-border-color),.12)!important}.huu-table .v-table__wrapper>table>tbody>tr:nth-child(even)>td{background:rgba(var(--v-theme-primary),.025)}.huu-table .v-table__wrapper>table>tbody>tr:hover>td{background:rgba(var(--v-theme-primary),.065)}.huu-page .service-dot{display:inline-block;width:10px;height:10px;margin-right:7px;border-radius:2px}@media(max-width:700px){.huu-page{padding:12px}.huu-content{padding:0 12px 16px}.huu-heading h1{font-size:19px}.huu-filters>.v-input{max-width:none;flex-basis:100%}.huu-page .table-toolbar{flex-wrap:wrap}.huu-page .table-toolbar>.v-input{max-width:none;width:100%}.huu-table{margin:0 10px}}
.huu-page .huu-filters{flex-wrap:nowrap;gap:8px;padding:20px 0 14px}
.huu-page .huu-filters>.v-input{flex:1 1 0;min-width:135px;max-width:none}
.huu-page .huu-filters>.v-input:nth-child(-n+2){min-width:145px}
.huu-page .huu-filters>.v-btn{flex:0 0 36px;border-radius:5px}
.huu-page .huu-filters .v-field__input{font-size:13px}
.huu-page .table-toolbar small{display:block;margin-top:5px;font-size:12px;opacity:.65}
.huu-table-inset{padding:0 16px;min-width:0}
.huu-page .huu-table{width:100%;max-width:100%;min-width:0;margin:0}
.huu-page .huu-table .v-table__wrapper{max-width:100%;overflow-x:scroll;scrollbar-width:auto;scrollbar-color:#8da8bc rgba(var(--v-theme-primary),.06)}
.huu-page .huu-table .v-table__wrapper::-webkit-scrollbar{height:10px;width:10px}
.huu-page .huu-table .v-table__wrapper::-webkit-scrollbar-thumb{background:#8da8bc;border-radius:5px}
.huu-page .huu-table .v-table__wrapper>table{min-width:1180px}
.huu-page .huu-table-details .v-table__wrapper>table{min-width:1100px}
.huu-page .huu-table-territory .v-table__wrapper>table{min-width:650px}
.huu-page .huu-table-staff .v-table__wrapper>table{min-width:850px}
@media(max-width:1100px){.huu-page .huu-filters{flex-wrap:wrap}.huu-page .huu-filters>.v-input{flex:1 1 180px}}
@media(max-width:700px){.huu-page .huu-filters>.v-input{flex-basis:calc(50% - 8px);min-width:0}.huu-page .huu-filters>.v-input:nth-child(-n+2){min-width:0}.huu-table-inset{padding:0 10px}}
</style>
