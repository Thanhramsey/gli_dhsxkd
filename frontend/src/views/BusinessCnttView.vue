<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { businessCnttApi } from '../api/business-cntt.api'
import { getApiErrorMessage } from '../api/health.api'
import ReportDatePicker from '../components/ReportDatePicker.vue'
import BusinessCnttCharts from '../components/charts/BusinessCnttCharts.vue'
import BusinessCnttMapDialog from '../components/BusinessCnttMapDialog.vue'
import type { BusinessCnttReport, BusinessCnttRow, CnttDimension, CnttMoneyKey } from '../types/business-cntt'
import { cnttDate, cnttKey, cnttMoney, cnttMoneyKeys, cnttOtherRevenue, cnttRevenueValue, cnttServiceColor, cnttSummaries } from '../utils/business-cntt'
import { huuNumber as fmt, huuRangeError, huuSum } from '../utils/huu-tuyen'

const today = new Date()
const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const fromDate = ref(dateString(new Date(today.getFullYear(), today.getMonth(), 1)))
const toDate = ref(dateString(today))
const report = ref<BusinessCnttReport | null>(null)
const loading = ref(false), exporting = ref(false), error = ref(''), mapOpen = ref(false)
const unit = ref<string | null>(null), team = ref<string | null>(null), employee = ref<string | null>(null), service = ref<string | null>(null)
const tab = ref<'unit' | 'team' | 'employee' | 'details'>('unit')
const search = ref(''), page = ref(1)
let requestVersion = 0
const rangeError = computed(() => huuRangeError(fromDate.value, toDate.value))
const source = computed(() => report.value?.rows ?? [])
const unitOptions = computed(() => cnttSummaries(source.value, 'unit').map(item => ({ title: item.name, value: item.key })))
const unitRows = computed(() => source.value.filter(row => unit.value == null || cnttKey(row, 'unit') === unit.value))
const teamOptions = computed(() => cnttSummaries(unitRows.value, 'team').map(item => ({ title: `${item.name} · ${item.unitName}`, value: item.key })))
const teamRows = computed(() => unitRows.value.filter(row => team.value == null || cnttKey(row, 'team') === team.value))
const employeeOptions = computed(() => cnttSummaries(teamRows.value, 'employee').map(item => ({ title: `${item.name} · ${item.employeeCode || 'Chưa có mã'} · ${item.unitName}`, value: item.key })))
const serviceOptions = computed(() => cnttSummaries(source.value, 'service').map(item => ({ title: item.name, value: item.key })))
const rows = computed(() => teamRows.value.filter(row => (employee.value == null || cnttKey(row, 'employee') === employee.value)
  && (service.value == null || row.service === service.value)))
const summaries = (dimension: CnttDimension) => computed(() => cnttSummaries(rows.value, dimension))
const units = summaries('unit'), teams = summaries('team'), employees = summaries('employee')
const totals = computed(() => Object.fromEntries(cnttMoneyKeys.map(key => [key, huuSum(rows.value.map(row => cnttRevenueValue(row, key)))])) as Record<CnttMoneyKey, number | null>)
const missing = computed(() => rows.value.some(row => cnttMoneyKeys.some(key => cnttRevenueValue(row, key) == null)))
const period = computed(() => report.value ? `${cnttDate(report.value.fromDate)} → ${cnttDate(report.value.toDate)}` : '')
const hasFilters = computed(() => unit.value != null || team.value != null || employee.value != null || service.value != null)
const moneyHeaders = [
  { title: 'Tổng doanh thu', key: 'revenue', align: 'end' as const, width: 150 },
  { title: 'DT trả trước', key: 'prepaidRevenue', align: 'end' as const, width: 150 },
  { title: 'DT thiết bị', key: 'equipmentRevenue', align: 'end' as const, width: 150 },
  { title: 'DT nhóm A', key: 'groupARevenue', align: 'end' as const, width: 150 },
  { title: 'DT nhóm B', key: 'groupBRevenue', align: 'end' as const, width: 150 },
  { title: 'DT nhóm C', key: 'groupCRevenue', align: 'end' as const, width: 150 },
  { title: 'DT dịch vụ khác', key: 'otherRevenue', align: 'end' as const, width: 160 },
]
const summaryHeaders = computed(() => [
  ...(tab.value === 'employee' ? [{ title: 'Mã nhân viên', key: 'employeeCode', width: 140 }] : []),
  { title: tab.value === 'unit' ? 'Đơn vị phát triển' : tab.value === 'team' ? 'Tổ / đội' : 'Nhân viên phát triển', key: 'name', width: 250 },
  ...(tab.value !== 'unit' ? [{ title: 'Đơn vị phát triển', key: 'unitName', width: 240 }] : []),
  { title: 'Hồ sơ', key: 'count', align: 'end' as const, width: 90 }, ...moneyHeaders,
])
const detailHeaders = [
  { title: 'STT', key: 'ordinal', width: 60, sortable: false }, { title: 'Ngày hoàn thành', key: 'completedDate', width: 145 },
  { title: 'Đơn vị phát triển', key: 'unitName', width: 220 }, { title: 'Tổ / đội', key: 'teamName', width: 220 },
  { title: 'Mã nhân viên', key: 'employeeCode', width: 140 }, { title: 'Nhân viên phát triển', key: 'employeeName', width: 180 },
  { title: 'Mã thuê bao', key: 'subscriberCode', width: 150 }, { title: 'Tên thuê bao', key: 'subscriberName', width: 220 },
  { title: 'Dịch vụ', key: 'service', width: 190 }, ...moneyHeaders,
]
const tableHeaders = computed(() => tab.value === 'details' ? detailHeaders : summaryHeaders.value)
const detailRows = computed(() => rows.value.map((row, index) => ({ ...row, otherRevenue: cnttOtherRevenue(row), ordinal: index + 1 })))
const tableRows = computed(() => tab.value === 'details' ? detailRows.value : tab.value === 'unit' ? units.value : tab.value === 'team' ? teams.value : employees.value)
const activeFilters = computed(() => [
  unitOptions.value.find(item => item.value === unit.value)?.title,
  teamOptions.value.find(item => item.value === team.value)?.title,
  employeeOptions.value.find(item => item.value === employee.value)?.title,
  serviceOptions.value.find(item => item.value === service.value)?.title,
].filter((item): item is string => Boolean(item)))
async function load() {
  const version = ++requestVersion
  loading.value = false; report.value = null; error.value = ''
  if (rangeError.value) return
  loading.value = true
  try {
    const result = await businessCnttApi.report(fromDate.value, toDate.value)
    if (version !== requestVersion) return
    report.value = result
    if (!unitOptions.value.some(item => item.value === unit.value)) unit.value = null
    if (!teamOptions.value.some(item => item.value === team.value)) team.value = null
    if (!employeeOptions.value.some(item => item.value === employee.value)) employee.value = null
    if (!serviceOptions.value.some(item => item.value === service.value)) service.value = null
  } catch (cause) { if (version === requestVersion) error.value = getApiErrorMessage(cause) }
  finally { if (version === requestVersion) loading.value = false }
}
function clearFilters() { unit.value = null; team.value = null; employee.value = null; service.value = null; search.value = '' }
function selectUnit(key: string) { unit.value = unit.value === key ? null : key }
function selectTable(_event: unknown, data: { item: unknown }) {
  if (tab.value === 'details') return
  const key = (data.item as { key: string }).key
  if (tab.value === 'unit') selectUnit(key)
  else if (tab.value === 'team') team.value = team.value === key ? null : key
  else employee.value = employee.value === key ? null : key
}
async function exportDetails() {
  if (exporting.value || loading.value || !report.value || !rows.value.length || rangeError.value) return
  const snapshot = { fromDate: report.value.fromDate, toDate: report.value.toDate,
    rows: rows.value.map(row => ({ ...row })), filters: [...activeFilters.value], search: tab.value === 'details' ? search.value ?? '' : '' }
  exporting.value = true; error.value = ''
  try { const { downloadBusinessCntt } = await import('../utils/business-cntt-export'); await downloadBusinessCntt(snapshot) }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Không thể tải Excel. Vui lòng thử lại.' }
  finally { exporting.value = false }
}
watch([fromDate, toDate], load)
watch(unit, () => { if (!teamOptions.value.some(item => item.value === team.value)) team.value = null; if (!employeeOptions.value.some(item => item.value === employee.value)) employee.value = null })
watch(team, () => { if (!employeeOptions.value.some(item => item.value === employee.value)) employee.value = null })
watch([unit, team, employee, service, search, tab], () => { page.value = 1 })
onMounted(load)
</script>

<template>
  <v-container fluid class="cntt-page"><v-card class="cntt-panel cntt-shell" elevation="0">
    <v-card-title class="cntt-heading"><v-icon icon="mdi-monitor-dashboard" /><h1>DỊCH VỤ CNTT</h1></v-card-title>
    <v-card-text class="cntt-content">
      <div class="cntt-filters">
        <ReportDatePicker v-model="fromDate" label="Từ ngày" /><ReportDatePicker v-model="toDate" label="Đến ngày" />
        <v-autocomplete v-model="unit" :items="unitOptions" label="Đơn vị phát triển" :disabled="loading || !report" clearable variant="outlined" density="compact" hide-details />
        <v-autocomplete v-model="team" :items="teamOptions" label="Tổ / đội" :disabled="loading || !report" clearable variant="outlined" density="compact" hide-details />
        <v-autocomplete v-model="employee" :items="employeeOptions" label="Nhân viên phát triển" :disabled="loading || !report" clearable variant="outlined" density="compact" hide-details />
        <v-autocomplete v-model="service" :items="serviceOptions" label="Dịch vụ" :disabled="loading || !report" clearable variant="outlined" density="compact" hide-details />
        <v-btn color="primary" icon="mdi-database-search" size="small" :loading="loading" :disabled="!!rangeError" aria-label="Lấy số liệu" @click="load"><v-icon icon="mdi-database-search" /><v-tooltip activator="parent" location="bottom">Lấy số liệu</v-tooltip></v-btn>
        <v-btn color="success" icon="mdi-file-excel-outline" size="small" :loading="exporting" :disabled="loading || !rows.length || !!rangeError" aria-label="Tải Excel chi tiết" @click="exportDetails"><v-icon icon="mdi-file-excel-outline" /><v-tooltip activator="parent" location="bottom">Tải Excel chi tiết</v-tooltip></v-btn>
        <v-btn color="primary" variant="tonal" icon="mdi-map-marker-radius-outline" size="small" :disabled="loading || !rows.length" aria-label="Bản đồ đơn vị phát triển" @click="mapOpen = true"><v-icon icon="mdi-map-marker-radius-outline" /><v-tooltip activator="parent" location="bottom">Bản đồ đơn vị phát triển</v-tooltip></v-btn>
        <v-btn v-if="hasFilters" color="primary" variant="tonal" icon="mdi-filter-remove-outline" size="small" aria-label="Bỏ lọc" @click="clearFilters"><v-icon icon="mdi-filter-remove-outline" /><v-tooltip activator="parent" location="bottom">Bỏ lọc</v-tooltip></v-btn>
      </div>
      <v-alert v-if="rangeError" type="warning" variant="tonal" class="mb-4">{{ rangeError }}</v-alert>
      <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
      <v-progress-linear v-if="loading" color="primary" indeterminate class="mb-4" />
      <template v-if="report">
        <p class="cntt-scope">{{ period }} · {{ activeFilters.length ? activeFilters.join(' · ') : 'Tất cả đơn vị và dịch vụ' }}</p>
        <v-row class="mb-2"><v-col v-for="item in [
          { label: 'Tổng doanh thu', value: cnttMoney(totals.revenue).amount, suffix: cnttMoney(totals.revenue).unit },
          { label: 'Doanh thu trả trước', value: cnttMoney(totals.prepaidRevenue).amount, suffix: cnttMoney(totals.prepaidRevenue).unit },
          { label: 'Doanh thu thiết bị', value: cnttMoney(totals.equipmentRevenue).amount, suffix: cnttMoney(totals.equipmentRevenue).unit },
          { label: 'Hồ sơ phát sinh', value: fmt(rows.length), suffix: 'hồ sơ' },
        ]" :key="item.label" cols="12" sm="6" lg="3"><v-card class="cntt-panel cntt-metric" elevation="0"><small>{{ item.label }}</small><strong>{{ item.value }} <span>{{ item.suffix }}</span></strong></v-card></v-col></v-row>
        <!-- <p class="cntt-scope">{{ units.length }} đơn vị · {{ teams.length }} tổ/đội · {{ employees.length }} nhân viên theo bộ lọc.</p> -->
        <v-alert v-if="missing" type="warning" variant="tonal" class="mb-4">Có cột doanh thu chưa có dữ liệu. Tổng tương ứng hiển thị “—” để tránh cộng thiếu.</v-alert>
        <v-alert v-if="!source.length" type="info" variant="tonal" class="my-4">Chưa có dữ liệu trong khoảng ngày đã chọn.</v-alert>
        <v-alert v-else-if="!rows.length" type="info" variant="tonal" class="my-4">Không có dữ liệu phù hợp bộ lọc. <v-btn variant="text" size="small" @click="clearFilters">Bỏ lọc</v-btn></v-alert>
        <template v-else>
          <div class="cntt-section"><h2>TỔNG QUAN DOANH THU CNTT</h2><small>{{ period }}</small></div>
          <BusinessCnttCharts :rows="rows" :units="units" :from-date="report.fromDate" :to-date="report.toDate" @unit="selectUnit" @service="service = service === $event ? null : $event" />
          <div class="cntt-section"><h2>BÁO CÁO THEO ĐƠN VỊ PHÁT TRIỂN</h2><small>Đơn vị tiền trong bảng: đồng</small></div>
          <v-card class="cntt-panel cntt-table-panel" elevation="0">
            <v-tabs v-model="tab" color="primary" class="cntt-tabs"><v-tab value="unit">Tổng hợp đơn vị</v-tab><v-tab value="team">Tổ / đội</v-tab><v-tab value="employee">Nhân viên phát triển</v-tab><v-tab value="details">Chi tiết thuê bao</v-tab></v-tabs>
            <div class="cntt-table-toolbar"><div><h3>{{ tab === 'details' ? 'Danh sách thuê bao dịch vụ CNTT' : tab === 'employee' ? 'Kết quả theo nhân viên' : tab === 'team' ? 'Kết quả theo tổ / đội' : 'Kết quả theo đơn vị' }}</h3><small>{{ tableHeaders.length }} cột · Cột cuối: {{ tableHeaders.at(-1)?.title }} · Cuộn ngang để xem thêm</small></div><v-text-field v-model="search" label="Tìm trong bảng" prepend-inner-icon="mdi-magnify" clearable variant="outlined" density="compact" hide-details /></div>
            <div class="cntt-table-inset"><v-data-table :key="tab" v-model:page="page" class="cntt-table" :class="{ 'cntt-details': tab === 'details' }" :headers="tableHeaders" :items="tableRows" :item-value="tab === 'details' ? 'id' : 'key'" :search="search ?? ''" :items-per-page="20" :items-per-page-options="[20, 50, 100]" hover @click:row="selectTable">
              <template v-for="field in cnttMoneyKeys" :key="field" #[`item.${field}`]="{ item }"><strong>{{ fmt((item as unknown as BusinessCnttRow)[field]) }}</strong></template>
              <template #item.count="{ item }"><strong>{{ fmt((item as { count: number }).count) }}</strong></template>
              <template #item.completedDate="{ item }">{{ cnttDate((item as BusinessCnttRow).completedDate) }}</template>
              <template #item.service="{ item }"><span class="cntt-dot" :style="{ background: cnttServiceColor((item as BusinessCnttRow).service) }" />{{ (item as BusinessCnttRow).service }}</template>
              <template #body.append><tr class="cntt-total-row"><td :colspan="tableHeaders.length - moneyHeaders.length">Tổng theo bộ lọc</td><td v-for="field in cnttMoneyKeys" :key="field" class="text-right"><strong>{{ fmt(totals[field]) }}</strong></td></tr></template>
            </v-data-table></div>
          </v-card>
        </template>
      </template>
    </v-card-text>
  </v-card><BusinessCnttMapDialog v-model="mapOpen" :rows="rows" :period="period" @select="unit = $event; tab = 'details'" /></v-container>
</template>

<style>
.cntt-page{max-width:1840px;margin:auto;padding:18px 22px 48px;color:rgb(var(--v-theme-on-surface))}.cntt-panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:var(--app-panel-radius,5px)!important;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}.cntt-shell{overflow:hidden}.cntt-heading{display:flex;align-items:center;gap:10px;padding:18px 20px;border-bottom:1px solid rgba(var(--v-border-color),.12);color:rgb(var(--v-theme-primary))}.cntt-heading h1{font-size:22px;font-weight:800;letter-spacing:.03em}.cntt-content{padding:0 20px 22px!important}.cntt-filters{display:flex;align-items:center;flex-wrap:nowrap;gap:8px;padding:20px 0 14px}.cntt-filters>.v-input{flex:1 1 0;min-width:135px}.cntt-filters>.v-input:nth-child(-n+2){min-width:145px}.cntt-filters>.v-btn{flex:0 0 36px;border-radius:5px}.cntt-filters .v-field__input{font-size:13px}.cntt-page .v-btn,.cntt-map-dialog .v-btn{text-transform:none;letter-spacing:0}.cntt-scope{font-size:12px;opacity:.7;margin:4px 0 16px;line-height:1.7}.cntt-metric{height:100%;padding:16px 18px;border-top:3px solid rgb(var(--v-theme-primary))}.cntt-metric small{font-size:12px;font-weight:650;opacity:.7}.cntt-metric strong{display:block;font-size:26px;font-weight:800;color:rgb(var(--v-theme-primary));margin-top:8px;font-variant-numeric:tabular-nums}.cntt-metric strong span{font-size:12px;font-weight:500;opacity:.7}.cntt-section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:22px 0 14px}.cntt-section h2{font-size:19px;font-weight:800;color:#d52d31}.cntt-section small{font-size:12px;opacity:.7}.cntt-tabs{border-bottom:1px solid rgba(var(--v-border-color),.12);background:rgba(var(--v-theme-primary),.02)}.cntt-tabs .v-tab{font-weight:700;letter-spacing:0;text-transform:none}.cntt-tabs .v-tab--selected{background:rgba(var(--v-theme-primary),.08)}.cntt-table-panel{padding-bottom:16px}.cntt-table-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px}.cntt-table-toolbar h3{font-size:16px}.cntt-table-toolbar small{display:block;margin-top:5px;font-size:12px;opacity:.65}.cntt-table-toolbar>.v-input{max-width:320px}.cntt-table-inset{padding:0 16px;min-width:0}.cntt-table{width:100%;max-width:100%;min-width:0}.cntt-table .v-table__wrapper{max-width:100%;overflow:auto;scrollbar-width:auto;scrollbar-color:#8da8bc rgba(var(--v-theme-primary),.06)}.cntt-table .v-table__wrapper::-webkit-scrollbar{height:10px;width:10px}.cntt-table .v-table__wrapper::-webkit-scrollbar-thumb{background:#8da8bc;border-radius:5px}.cntt-table .v-table__wrapper>table{min-width:1360px}.cntt-table.cntt-details .v-table__wrapper>table{min-width:2450px}.cntt-table .v-table__wrapper>table>thead>tr>th{background:#086fb7!important;color:#fff!important;font-size:12px;font-weight:750;text-align:center!important;white-space:nowrap;border-right:1px solid #ffffff3d}.cntt-table .v-table__wrapper>table>tbody>tr>td{font-size:12px;font-variant-numeric:tabular-nums;border-bottom:1px solid rgba(var(--v-border-color),.12)!important}.cntt-table .v-table__wrapper>table>tbody>tr:nth-child(even)>td{background:rgba(var(--v-theme-primary),.025)}.cntt-table .v-table__wrapper>table>tbody>tr:hover>td{background:rgba(var(--v-theme-primary),.065)}.cntt-table .v-table__wrapper>table>tbody>.cntt-total-row>td{background:rgba(var(--v-theme-primary),.1);font-weight:750}.cntt-dot{display:inline-block;width:10px;height:10px;margin-right:7px;border-radius:2px}@media(max-width:1100px){.cntt-filters{flex-wrap:wrap}.cntt-filters>.v-input{flex:1 1 180px}}@media(max-width:700px){.cntt-page{padding:12px}.cntt-content{padding:0 12px 16px!important}.cntt-heading h1{font-size:19px}.cntt-filters>.v-input{flex-basis:calc(50% - 8px);min-width:0}.cntt-filters>.v-input:nth-child(-n+2){min-width:0}.cntt-table-toolbar{flex-wrap:wrap}.cntt-table-toolbar>.v-input{max-width:none;width:100%}.cntt-table-inset{padding:0 10px}}
</style>
