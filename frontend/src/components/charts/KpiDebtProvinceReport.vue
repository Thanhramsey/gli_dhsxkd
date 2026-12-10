<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import VChart from 'vue-echarts'
import type { KpiV2OperatingRow } from '../../types/kpi'
import { debtFields, debtRecoverySlices, debtCollectionGroups, isNonManualDebt, formatOperating as format, type OperatingPeriod } from '../../utils/kpi-operating'
import { adaptChartOptionForTheme } from '../../utils/chart-theme'
import '../../plugins/echarts'

const props = defineProps<{ rows: KpiV2OperatingRow[]; month: string; period: OperatingPeriod }>()
const theme = useTheme()
const monthLabel = computed(() => `${props.month.slice(5)}/${props.month.slice(0, 4)}`)
const periodLabel = computed(() => props.period === 'cumulative' ? 'Lũy kế' : 'Trong tháng')
const completionClass = (value: number | null | undefined) => value == null ? undefined : value >= 100 ? 'text-success' : 'text-warning'
const reports = computed(() => props.rows.filter(row => row.unitCode === '237')
  .slice().sort((a, b) => a.kpi.localeCompare(b.kpi, 'vi', { numeric: true }))
  .map(row => {
    const fields = debtFields(row.kpi).filter(field => field.key !== 'DIEM')
    const slices = debtRecoverySlices(row)
    return { row, fields, nonManual: isNonManualDebt(row.kpi), slices,
      amounts: fields.filter(field => field.unit === 'money'),
      assessments: fields.filter(field => field.unit === 'percent'),
      groups: debtCollectionGroups(row),
      total: slices.reduce((sum, item) => sum + item.value, 0),
      pie: adaptChartOptionForTheme({
        textStyle: { fontFamily: 'Be Vietnam Pro, sans-serif' },
        tooltip: { trigger: 'item', valueFormatter: (value: number) => `${format(value, 'money')} triệu đồng` },
        series: [{ type: 'pie', radius: ['54%', '76%'], center: ['50%', '49%'], label: { show: false },
          itemStyle: { borderWidth: 3, borderColor: theme.global.current.value.dark ? '#1c2c38' : '#fff' },
          data: slices.map(item => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })) }],
      }, theme.global.current.value.dark),
    }
  }))
</script>

<template>
  <div class="province-debt-report">
    <div class="province-cards">
      <template v-for="report in reports" :key="report.row.kpi">
        <v-card class="panel province-card" elevation="0">
          <h3>{{ report.row.chartName }}</h3><p>{{ monthLabel }} · {{ periodLabel }} · Đơn vị: triệu đồng</p>
          <template v-if="!report.nonManual">
            <div v-if="report.slices.length" class="recovery-visual"><VChart :option="report.pie" style="height:250px" autoresize /><div class="recovery-center"><span>Tỷ lệ thanh toán</span><strong>{{ format(report.row.metrics.TYLE_THANHTOAN, 'percent') }}</strong></div></div>
            <v-alert v-else class="ma-4" type="info" variant="tonal" density="compact">Chưa có số liệu cơ cấu phù hợp.</v-alert>
            <div class="composition-legend"><div v-for="item in report.slices" :key="item.name"><i :style="{ background: item.color }" /><span><strong>{{ item.name }}</strong><small>{{ format(item.value, 'money') }}</small></span><b>{{ format(item.value / report.total * 100, 'percent') }}</b></div></div>
            <div class="summary-lines"><div><span>Tổng phát sinh</span><b>{{ format(report.row.metrics.TONG_PHAT_SINH, 'money') }}</b></div><div><span>{{ (report.row.metrics.CON_PHAITHU ?? 0) < 0 ? 'Thu vượt' : 'Còn phải thu' }}</span><b>{{ format(report.row.metrics.CON_PHAITHU == null ? null : Math.abs(report.row.metrics.CON_PHAITHU), 'money') }}</b></div><div><span>Tỷ lệ hoàn thành</span><b :class="completionClass(report.row.metrics.TYLE_HOAN_THANH)">{{ format(report.row.metrics.TYLE_HOAN_THANH, 'percent') }}</b></div></div>
          </template>
          <div v-else>
            <div class="non-manual-summary"><small>Tỷ lệ thu không nhân công</small><strong>{{ format(report.row.metrics.TYLE_THANHTOAN, 'percent') }}</strong>
            <v-progress-linear v-if="report.row.metrics.TYLE_THANHTOAN != null" :model-value="report.row.metrics.TYLE_THANHTOAN" color="primary" height="12" rounded />
            </div>
            <div class="summary-lines"><div v-for="field in report.fields" v-show="field.key !== 'TYLE_THANHTOAN'" :key="field.key"><span>{{ field.title }}</span><b :class="field.key === 'TYLE_HOAN_THANH' ? completionClass(report.row.metrics[field.key]) : undefined">{{ format(report.row.metrics[field.key], field.unit) }}</b></div></div>
          </div>
        </v-card>
        <v-card v-if="!report.nonManual" class="panel province-card" elevation="0">
          <h3>Tỷ lệ thu trả trước / trả sau</h3><p>{{ monthLabel }} · {{ periodLabel }} · Đơn vị: triệu đồng</p>
          <div class="rate-groups"><div v-for="item in report.groups" :key="item.name" class="rate-group"><div class="rate-heading"><strong>{{ item.name }}</strong><b>{{ format(item.rate, 'percent') }}</b></div><div class="rate-amounts"><span>Phát sinh <b>{{ format(item.debt, 'money') }}</b></span><span>Đã thu <b>{{ format(item.paid, 'money') }}</b></span></div><v-progress-linear v-if="item.rate != null" :model-value="item.rate" color="#16a6a0" height="12" class="mt-4" rounded /><p v-else>Chưa có số liệu tỷ lệ phù hợp.</p></div></div>
        </v-card>
      </template>
    </div>
    <section v-for="(report, index) in reports" :key="report.row.kpi" class="report-section">
      <div class="section-heading"><h2>{{ index + 1 }}. {{ report.row.chartName }} toàn tỉnh</h2><small>{{ monthLabel }} · {{ periodLabel }} · triệu đồng</small></div>
      <v-table class="report-table panel" density="compact">
        <colgroup><col style="width:50px" /><col style="width:110px" /><col style="width:280px" /><col v-for="field in report.fields" :key="field.key" style="width:150px" /></colgroup>
        <thead><tr><th rowspan="2">STT</th><th rowspan="2">Mã KPI</th><th rowspan="2">Tên KPI</th><th :colspan="report.amounts.length">{{ periodLabel }} · số tiền</th><th :colspan="report.assessments.length">Đánh giá</th></tr><tr><th v-for="field in report.fields" :key="field.key">{{ field.title }}</th></tr></thead>
        <tbody><tr><td>1</td><td>{{ report.row.kpi }}</td><td>{{ report.row.chartName }}</td><td v-for="field in report.fields" :key="field.key">{{ format(report.row.metrics[field.key], field.unit) }}</td></tr></tbody>
      </v-table>
    </section>
    <v-alert v-if="!reports.length" class="mt-3" type="info" variant="tonal" density="compact">Chưa có số liệu toàn tỉnh trong tháng đang chọn.</v-alert>
  </div>
</template>

<style scoped>
.panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px!important;background:rgb(var(--v-theme-surface));box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important}
.province-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:stretch;margin-bottom:22px}.province-card h3{text-align:center;font-size:16px;font-weight:750;padding:22px 16px 0}.province-card>p{text-align:center;font-size:12px;opacity:.65;margin:7px 16px 0}
.recovery-visual{position:relative}.recovery-center{position:absolute;top:49%;left:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none}.recovery-center span{display:block;font-size:11px;opacity:.7}.recovery-center strong{display:block;font-size:26px;font-weight:800;color:rgb(var(--v-theme-primary));margin-top:6px}
.composition-legend{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 16px 12px}.composition-legend>div{display:flex;gap:7px;align-items:center;border-bottom:1px solid rgba(var(--v-border-color),.12);padding-bottom:10px}.composition-legend i{height:10px;width:10px;flex-shrink:0;border-radius:3px}.composition-legend span{flex:1;min-width:0}.composition-legend strong,.composition-legend small{display:block;font-size:11px}.composition-legend small{font-size:10px;opacity:.7;margin-top:3px}.composition-legend b{font-size:12px}
.summary-lines{margin:0 18px 16px}.summary-lines>div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:12px 0;border-top:1px solid rgba(var(--v-border-color),.12);font-size:12px}.summary-lines span{opacity:.75}.summary-lines b{font-variant-numeric:tabular-nums;text-align:right}
.non-manual-summary{height:250px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:24px 18px}.non-manual-summary>small,.non-manual-summary>strong{display:block;text-align:center}.non-manual-summary>small{font-size:12px;opacity:.7}.non-manual-summary>strong{font-size:38px;color:rgb(var(--v-theme-primary));font-weight:800;font-variant-numeric:tabular-nums}.non-manual-summary>.v-progress-linear{flex:none;margin-top:8px}
.rate-groups{display:flex;flex-direction:column;justify-content:center;gap:24px;padding:28px 22px;min-height:300px}.rate-group+.rate-group{border-top:1px solid rgba(var(--v-border-color),.12);padding-top:24px}.rate-heading{display:flex;align-items:baseline;justify-content:space-between;gap:12px}.rate-heading strong{font-size:15px}.rate-heading>b{font-size:24px;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums}.rate-amounts{display:flex;gap:8px 16px;flex-wrap:wrap;font-size:12px;margin-top:12px}.rate-amounts b{margin-left:4px}.rate-amounts small{opacity:.6}
.report-section{margin-top:24px}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.section-heading h2{font-size:19px;font-weight:800;color:#d52d31;text-transform:uppercase}.section-heading small{font-size:12px;opacity:.65}
.report-table :deep(table){width:100%;min-width:1050px;table-layout:fixed;border-collapse:separate;border-spacing:0}.report-table :deep(th){text-align:center!important;background:#086fb7!important;color:#fff!important;padding:12px 10px!important;font-size:12px;font-weight:750;white-space:normal;border-right:1px solid #ffffff3d}.report-table :deep(td){text-align:right;padding:12px 10px!important;font-size:12px;font-variant-numeric:tabular-nums;border-bottom:1px solid rgba(var(--v-border-color),.12)}.report-table :deep(td:nth-child(-n+3)){text-align:left}.report-table :deep(td:nth-child(3)){font-weight:650}.report-table :deep(tbody tr:hover td){background:rgba(var(--v-theme-primary),.05)}
@media(max-width:700px){.province-cards{grid-template-columns:minmax(0,1fr)}}
</style>
