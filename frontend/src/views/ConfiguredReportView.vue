<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ReportDatePicker from '../components/ReportDatePicker.vue'
import { reportRuntimeApi } from '../api/report-runtime.api'
import { getApiErrorMessage } from '../api/health.api'
import { reportDefaults, reportFilterLabels, reportRows, reportTotals, reportValue } from '../utils/report-runtime'
import type { RuntimeCatalog, RuntimeDefinition, RuntimeResult } from '../types/report-runtime'
const route=useRoute(), definition=ref<RuntimeDefinition|null>(null), result=ref<RuntimeResult|null>(null), values=ref<Record<string,string>>({}), error=ref(''),loading=ref(false),running=ref(false),exporting=ref(''),search=ref('')
const catalog=ref<RuntimeCatalog|null>(null), selectedReport=ref<string|null>(null)
let version=0, definitionVersion=0, catalogVersion=0
const rows=computed(()=>result.value?reportRows(result.value,search.value??''):[])
const totals=computed(()=>reportTotals(rows.value,result.value?.columns??[]))
const headers=computed(()=>[{title:'STT',key:'__row',width:70,align:'center' as const},...(result.value?.columns??[]).map(c=>({title:c.label+(c.unit?` (${c.unit})`:''),key:c.key,width:c.key.includes('DIACHI')?300:180,align:c.type==='number'?'end' as const:'start' as const}))])
const minWidth=computed(()=>headers.value.reduce((sum,h)=>sum+h.width,0))
function invalidate(){version++;result.value=null;search.value='';running.value=false}
async function loadCatalog(){const current=++catalogVersion;definitionVersion++;invalidate();catalog.value=null;selectedReport.value=null;definition.value=null;values.value={};error.value='';loading.value=true;try{const data=await reportRuntimeApi.catalog(route.path);if(current===catalogVersion)catalog.value=data}catch(e){if(current===catalogVersion)error.value=getApiErrorMessage(e)}finally{if(current===catalogVersion)loading.value=false}}
async function selectReport(id:string|null){const current=++definitionVersion;invalidate();selectedReport.value=id;definition.value=null;values.value={};error.value='';loading.value=!!id;if(!id)return;try{const data=await reportRuntimeApi.definition(route.path,id);if(current!==definitionVersion)return;definition.value=data;values.value=reportDefaults(data.parameters)}catch(e){if(current===definitionVersion)error.value=getApiErrorMessage(e)}finally{if(current===definitionVersion)loading.value=false}}
async function run(){if(!definition.value||!selectedReport.value)return;const current=++version;running.value=true;result.value=null;error.value='';search.value='';try{const data=await reportRuntimeApi.run(definition.value.path,definition.value.id,{...values.value});if(current===version)result.value=data}catch(e){if(current===version)error.value=getApiErrorMessage(e)}finally{if(current===version)running.value=false}}
async function exportData(kind:'excel'|'pdf'){if(!definition.value||!result.value||exporting.value)return;exporting.value=kind;error.value='';const d=JSON.parse(JSON.stringify(definition.value)) as RuntimeDefinition,snapshot={...result.value,columns:result.value.columns.map(c=>({...c})),values:{...result.value.values},rows:rows.value.map(({__row,...row})=>row)},keyword=search.value;try{const helper=await import('../utils/report-runtime-export');await(kind==='excel'?helper.downloadReportExcel(d,snapshot,keyword):helper.downloadReportPdf(d,snapshot,keyword))}catch(e){error.value=getApiErrorMessage(e)}finally{exporting.value=''}}
watch(()=>route.path,loadCatalog,{immediate:true})
onBeforeUnmount(()=>{version++;definitionVersion++;catalogVersion++})
</script>
<template>
  <v-container fluid class="configured-report"><v-card class="configured-panel" elevation="0">
    <v-card-title class="configured-heading"><v-icon icon="mdi-folder-table-outline" color="primary" /><h1>{{ catalog?.name ?? 'Nhóm báo cáo' }}</h1></v-card-title>
    <v-card-text>
      <v-progress-linear v-if="loading||running" indeterminate color="primary" class="mb-4" />
      <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
      <div v-if="catalog" class="configured-report-picker"><v-autocomplete :model-value="selectedReport" :items="catalog.reports" item-title="name" item-value="id" label="Chọn báo cáo" placeholder="Tìm và chọn báo cáo cần xem" prepend-inner-icon="mdi-file-chart-outline" variant="outlined" density="compact" hide-details clearable @update:model-value="selectReport" /><small>{{ catalog.reports.length }} báo cáo trong nhóm</small></div>
      <v-alert v-if="catalog&&!catalog.reports.length&&!loading&&!error" type="info" variant="tonal">Nhóm chưa có báo cáo được cấu hình sẵn sàng.</v-alert>
      <v-alert v-else-if="catalog&&!selectedReport&&!loading&&!error" type="info" variant="tonal">Chọn báo cáo để hiển thị các tham số tương ứng.</v-alert>
      <h2 v-if="definition" class="configured-report-title">{{ definition.name }}</h2>
      <div v-if="definition" class="configured-filters">
        <template v-for="p in definition.parameters" :key="p.name">
          <ReportDatePicker v-if="p.type==='date'" :model-value="values[p.name]??''" :label="p.label" :disabled="loading" @update:model-value="invalidate();values[p.name]=$event" />
          <v-autocomplete v-else-if="p.type==='select'" :model-value="values[p.name]" :items="p.options??[]" :label="p.label" :clearable="!p.required" variant="outlined" density="compact" hide-details @update:model-value="invalidate();values[p.name]=$event??''" />
          <v-text-field v-else :model-value="values[p.name]" :label="p.label" :type="p.type==='number'?'number':'text'" variant="outlined" density="compact" hide-details @update:model-value="invalidate();values[p.name]=$event" />
        </template>
        <v-btn color="primary" prepend-icon="mdi-database-search" :loading="running" :disabled="loading" @click="run">Lấy số liệu</v-btn>
        <v-menu v-if="definition.excel||definition.pdf" location="bottom end">
          <template #activator="{props}"><v-btn v-bind="props" color="success" prepend-icon="mdi-download" append-icon="mdi-chevron-down" :loading="!!exporting" :disabled="!result||!!exporting">Tải xuống</v-btn></template>
          <v-list density="compact" aria-label="Chọn định dạng tải xuống">
            <v-list-item v-if="definition.excel" title="Excel (.xlsx)" :disabled="!result||!!exporting" @click="exportData('excel')"><template #prepend><v-icon icon="mdi-file-excel-outline" color="success" /></template></v-list-item>
            <v-list-item v-if="definition.pdf" title="PDF (.pdf)" :disabled="!result||!!exporting" @click="exportData('pdf')"><template #prepend><v-icon icon="mdi-file-pdf-box" color="error" /></template></v-list-item>
          </v-list>
        </v-menu>
      </div>
      <template v-if="result&&definition">
        <p class="configured-caption">{{ reportFilterLabels(definition,result.values).join(' · ') }}</p>
        <div v-if="totals.length" class="configured-summary"><span v-for="total in totals" :key="total.column.key">Tổng {{ total.column.label }}: <b>{{ reportValue(total.value,total.column) }} {{ total.column.unit??'' }}</b></span></div>
        <v-card class="configured-panel configured-table-panel" elevation="0"><div class="configured-toolbar"><h2>KẾT QUẢ BÁO CÁO</h2><v-text-field v-model="search" label="Tìm trong bảng" prepend-inner-icon="mdi-magnify" clearable variant="outlined" density="compact" hide-details /></div>
          <v-data-table class="configured-table" :headers="headers" :items="rows" item-value="__row" :items-per-page="20" :items-per-page-options="[20,50,100,200,500]" fixed-header height="600" :style="{'--configured-width':`${minWidth}px`}">
            <template v-for="column in result.columns" :key="column.key" #[`item.${column.key}`]="{item}"><strong v-if="column.type==='number'">{{ reportValue(item[column.key],column) }}</strong><span v-else>{{ reportValue(item[column.key],column) }}</span></template>
            <template v-if="totals.length" #body.append><tr class="configured-total"><td v-for="h in headers" :key="h.key" :class="h.key==='__row'?'':'text-right'"><strong>{{ h.key==='__row'?'Tổng':totals.some(t=>t.column.key===h.key)?reportValue(totals.find(t=>t.column.key===h.key)?.value,totals.find(t=>t.column.key===h.key)!.column):'' }}</strong></td></tr></template>
          </v-data-table>
        </v-card><p class="configured-caption">{{ result.columns.length }} cột · Cuộn ngang để xem đầy đủ · Excel/PDF xuất toàn bộ kết quả theo tìm kiếm, không giới hạn trang.</p>
      </template>
      <v-alert v-else-if="definition&&!running&&!loading&&!error" type="info" variant="tonal">Nhấn Lấy số liệu để xem báo cáo theo bộ lọc đã chọn.</v-alert>
    </v-card-text>
  </v-card></v-container>
</template>
<style scoped>
.configured-report-picker{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:4px 0 20px}.configured-report-picker>.v-input{max-width:720px;min-width:240px;flex:1 1 400px}.configured-report-picker>small{font-size:11px;opacity:.65}.configured-report-title{font-size:16px;font-weight:750;margin:0 0 16px;color:rgb(var(--v-theme-primary))}

.configured-report{max-width:1840px;margin:auto;padding:18px 22px 40px}.configured-panel{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px!important;box-shadow:0 2px 5px rgba(18,48,70,.05),0 8px 22px rgba(18,48,70,.1)!important;overflow:hidden}.configured-heading{display:flex;align-items:center;gap:10px;padding:18px 20px;border-bottom:1px solid rgba(var(--v-border-color),.12);white-space:normal}.configured-heading h1{font-size:22px;color:rgb(var(--v-theme-primary));font-weight:800}.configured-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 16px}.configured-filters>.v-input{flex:1 1 180px;min-width:145px}.configured-report .v-btn{text-transform:none;letter-spacing:0;border-radius:5px}.configured-caption{font-size:11px;line-height:1.8;opacity:.65;margin:10px 0}.configured-summary{display:flex;align-items:center;flex-wrap:wrap;gap:12px 20px;margin:16px 0;font-size:13px}.configured-summary b{color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums}.configured-table-panel{padding:0 16px 12px}.configured-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0}.configured-toolbar h2{font-size:17px;color:#d52d31;font-weight:750}.configured-toolbar>.v-input{max-width:320px}.configured-table :deep(table){min-width:var(--configured-width);table-layout:fixed}.configured-table :deep(thead th){background:#086fb7!important;color:white!important;text-align:center!important;font-size:12px;font-weight:750;white-space:normal!important;height:56px!important}.configured-table :deep(.v-data-table-header__content){justify-content:center}.configured-table :deep(tbody td){font-size:12px;line-height:1.7;font-variant-numeric:tabular-nums}.configured-table :deep(tbody tr:nth-child(even) td){background:rgba(var(--v-theme-primary),.025)}.configured-table :deep(tbody tr:hover td){background:rgba(var(--v-theme-primary),.065)}.configured-table :deep(.configured-total td){background:rgba(var(--v-theme-primary),.1)}.configured-table :deep(.v-table__wrapper){scrollbar-width:auto}@media(max-width:650px){.configured-report{padding:12px}.configured-toolbar{flex-wrap:wrap}.configured-toolbar>.v-input{max-width:none;width:100%}.configured-heading h1{font-size:18px}}
</style>
