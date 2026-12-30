<script setup lang="ts">
import { ref, watch } from 'vue'
import { reportRuntimeApi } from '../../api/report-runtime.api'
import { getApiErrorMessage } from '../../api/health.api'
import { pttbConfig } from '../../utils/report-runtime'
import type { ReportParameter, RuntimeConfig, RuntimeSource } from '../../types/report-runtime'
const model = defineModel<RuntimeConfig>({ required: true })
const selected = ref<RuntimeSource|null>(null), error = ref(''), loading = ref(false)
const panels = ref([0])
const packageOf = (source:string) => source.split('.').length===3 ? source.split('.').slice(0,2).join('.') : ''
const packageInput=ref(packageOf(model.value.source)),procedureInput=ref(model.value.source.split('.').at(2)??'')
let appliedSource=model.value.source,requestVersion=0
watch(()=>model.value,()=>{requestVersion++;loading.value=false;selected.value=null;error.value='';appliedSource=model.value.source;packageInput.value=packageOf(model.value.source);procedureInput.value=model.value.source.split('.').at(2)??''},{flush:'sync'})
function updateSourcePart(part:'package'|'procedure',value:string|null){
  if(part==='package')packageInput.value=value??'';else procedureInput.value=value??''
  requestVersion++;loading.value=false;selected.value=null;error.value='';model.value.source=''
}
function syncParameters(preserve:boolean){
  const metadata=selected.value;if(!metadata?.supported)return
  const previous=model.value.parameters
  model.value.parameters=metadata.arguments.filter(a=>a.IN_OUT==='IN').map(a=>{
    const existing=preserve?previous.find(p=>p.name===a.ARGUMENT_NAME&&p.dbType===a.DATA_TYPE):undefined
    return existing?{...existing}:{name:a.ARGUMENT_NAME,label:a.ARGUMENT_NAME,dbType:a.DATA_TYPE as ReportParameter['dbType'],type:a.DATA_TYPE==='DATE'?'date' as const:a.DATA_TYPE==='NUMBER'?'number' as const:'text' as const,required:a.DEFAULTED!=='Y'}
  })
  panels.value=[0]
}
async function inspectSource(){
  const source=`${packageInput.value.trim()}.${procedureInput.value.trim()}`.toUpperCase(),current=++requestVersion
  error.value='';selected.value=null;loading.value=true;model.value.source=''
  try{
    const metadata=await reportRuntimeApi.inspectSource(source)
    if(current!==requestVersion)return
    const preserve=source===appliedSource
    selected.value=metadata;model.value.source=metadata.source
    packageInput.value=packageOf(metadata.source);procedureInput.value=metadata.source.split('.')[2]!
    syncParameters(preserve);if(!preserve)model.value.columns=[]
    appliedSource=metadata.source
  }catch(e){if(current===requestVersion)error.value=getApiErrorMessage(e)}finally{if(current===requestVersion)loading.value=false}
}
function optionsText(p: ReportParameter) { return (p.options ?? []).map(o => `${o.value}|${o.title}`).join('\n') }
function setOptions(p: ReportParameter, text: string) { p.options = text.split('\n').filter(line => line.trim()).map(line => { const [value,...label] = line.split('|'); return { value: value!.trim(), title: label.join('|').trim() || value!.trim() } }) }
function changeType(p: ReportParameter, type: ReportParameter['type']) { p.type = type; if (type !== 'select') { delete p.lookup; delete p.options } if(type!=='date'){delete p.role;delete p.dateFormat} }
</script>
<template>
  <div class="runtime-editor">
    <section class="runtime-source">
      <div class="runtime-section-head">
        <div class="runtime-section-label"><v-icon icon="mdi-database-outline" size="19" /><strong>Nguồn dữ liệu</strong></div>
        <v-btn size="small" variant="text" color="primary" @click="model = pttbConfig()">Dùng mẫu PT thuê bao</v-btn>
      </div>
      <div class="runtime-source-fields">
        <v-text-field :model-value="packageInput" label="Package (schema.package)" placeholder="NBH_CDS_NEW.BAO_CAO_GLI_PT_TB" variant="outlined" density="compact" clearable hide-details @update:model-value="updateSourcePart('package',$event)" @keydown.enter.prevent="inspectSource" />
        <v-text-field :model-value="procedureInput" label="Procedure" placeholder="PTM_THUEBAO_HUUTUYEN" variant="outlined" density="compact" clearable hide-details @update:model-value="updateSourcePart('procedure',$event)" @keydown.enter.prevent="inspectSource" />
        <v-btn prepend-icon="mdi-database-check-outline" variant="tonal" color="primary" :loading="loading" :disabled="!packageInput.trim()||!procedureInput.trim()" @click="inspectSource">Lấy tham số</v-btn>
      </div>
      <div class="runtime-source-caption"><span v-if="selected" class="text-success"><v-icon icon="mdi-check-circle-outline" size="15" class="mr-1" />Đã kiểm tra · {{ model.parameters.length }} tham số đầu vào</span><span v-else>Nhập package và procedure, sau đó nhấn Lấy tham số.</span><v-tooltip text="Chỉ đọc metadata, không chạy procedure. Kiểm tra lại cùng nguồn giữ các nhãn và lựa chọn đã cấu hình." max-width="330"><template #activator="{props}"><v-btn v-bind="props" icon="mdi-information-outline" size="x-small" variant="text" aria-label="Thông tin kiểm tra nguồn" /></template></v-tooltip></div>
      <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-2">{{ error }}</v-alert>
    </section>

    <v-expansion-panels v-model="panels" variant="accordion" multiple class="runtime-sections">
      <v-expansion-panel>
        <v-expansion-panel-title><div class="runtime-section-label"><v-icon icon="mdi-tune-variant" size="19" /><strong>Bộ lọc và tham số</strong><v-chip size="x-small" label color="primary">{{ model.parameters.length }}</v-chip></div></v-expansion-panel-title>
        <v-expansion-panel-text>
          <div v-if="model.parameters.length" class="runtime-parameter-grid">
            <section v-for="p in model.parameters" :key="p.name" class="runtime-parameter">
              <div class="runtime-parameter-head"><div class="runtime-parameter-name"><code>{{ p.name }}</code><span>{{ p.dbType }}</span></div><v-checkbox v-model="p.required" label="Bắt buộc" color="primary" density="compact" hide-details /></div>
              <div class="runtime-parameter-fields">
                <v-text-field v-model="p.label" label="Tên bộ lọc" density="compact" variant="outlined" hide-details />
                <v-select :model-value="p.type" :items="p.dbType === 'DATE' ? [{title:'Lịch chọn ngày',value:'date'}] : [...(p.dbType==='VARCHAR2'?[{title:'Lịch chọn ngày',value:'date'}]:[]),{title:'Danh sách chọn',value:'select'}, {title:p.dbType === 'NUMBER' ? 'Nhập số' : 'Nhập chữ',value:p.dbType === 'NUMBER' ? 'number' : 'text'}]" label="Hiển thị" density="compact" variant="outlined" hide-details @update:model-value="changeType(p,$event)" />
                <v-text-field v-model="p.defaultValue" label="Giá trị mặc định" density="compact" variant="outlined" hide-details>
                  <template v-if="p.type==='date'" #append-inner><v-tooltip text="@monthStart: đầu tháng · @today: hôm nay · Hoặc nhập YYYY-MM-DD" max-width="290"><template #activator="{props}"><v-icon v-bind="props" icon="mdi-information-outline" size="17" tabindex="0" aria-label="Hướng dẫn giá trị ngày mặc định" /></template></v-tooltip></template>
                </v-text-field>
                <v-select v-if="p.type === 'date'" v-model="p.role" :items="[{title:'Từ ngày',value:'from'},{title:'Đến ngày',value:'to'}]" label="Vai trò ngày" clearable density="compact" variant="outlined" hide-details />
                <v-select v-if="p.type==='date'&&p.dbType==='VARCHAR2'" :model-value="p.dateFormat??'YYYY-MM-DD'" :items="['YYYY-MM-DD','DD/MM/YYYY','DDMMYYYY','YYYYMMDD']" label="Định dạng truyền vào proc" class="runtime-full-width" variant="outlined" density="compact" hide-details @update:model-value="p.dateFormat=$event" />
                <v-select v-if="p.type === 'select' && p.dbType === 'VARCHAR2'" v-model="p.lookup" :items="[{title:'Danh mục đơn vị',value:'units'}]" label="Danh mục động" clearable density="compact" variant="outlined" hide-details />
                <v-textarea v-if="p.type === 'select' && !p.lookup" :model-value="optionsText(p)" label="Lựa chọn (mỗi dòng: mã|tên)" class="runtime-full-width" rows="2" auto-grow variant="outlined" density="compact" hide-details @update:model-value="setOptions(p,$event)" />
              </div>
            </section>
          </div>
          <p v-else class="runtime-empty">Chưa có tham số đầu vào. Nhập nguồn và nhấn Lấy tham số để kiểm tra.</p>
          <p v-if="selected" class="runtime-note">Đầu ra: {{ selected.arguments.filter(a=>a.IN_OUT==='OUT').map(a=>`${a.ARGUMENT_NAME} (${a.DATA_TYPE})`).join(' · ') }}</p>
        </v-expansion-panel-text>
      </v-expansion-panel>
      <v-expansion-panel>
        <v-expansion-panel-title><div class="runtime-section-label"><v-icon icon="mdi-table-cog" size="19" /><strong>Cột hiển thị và cộng tổng</strong><v-chip size="x-small" label color="primary">{{ model.columns.length }}</v-chip></div></v-expansion-panel-title>
        <v-expansion-panel-text>
          <div v-if="model.columns.length" class="runtime-columns-scroll"><div class="runtime-columns">
            <div class="runtime-column-head"><span>Tên cột Oracle</span><span>Tên hiển thị</span><span>Định dạng</span><span>Đơn vị tính</span><span class="text-center">Tổng</span><span /></div>
            <div v-for="(column,index) in model.columns" :key="index" class="runtime-column-row">
              <v-text-field v-model.trim="column.key" aria-label="Tên cột Oracle" density="compact" variant="outlined" hide-details />
              <v-text-field v-model="column.label" aria-label="Tên hiển thị" density="compact" variant="outlined" hide-details />
              <v-select v-model="column.type" :items="[{title:'Chữ',value:'text'},{title:'Số',value:'number'},{title:'Ngày',value:'date'}]" aria-label="Định dạng cột" density="compact" variant="outlined" hide-details />
              <v-text-field v-model="column.unit" aria-label="Đơn vị tính" density="compact" variant="outlined" hide-details />
              <v-checkbox v-model="column.sum" aria-label="Cộng tổng cột" color="primary" :disabled="column.type !== 'number'" density="compact" hide-details />
              <v-btn icon="mdi-delete-outline" aria-label="Xóa cấu hình cột" color="error" variant="text" size="small" @click="model.columns.splice(index,1)" />
            </div>
          </div></div>
          <div class="runtime-column-footer"><v-btn prepend-icon="mdi-plus" size="small" variant="tonal" color="primary" @click="model.columns.push({key:'',label:'',type:'text'})">Thêm cột</v-btn><span>Cột chưa cấu hình vẫn hiển thị theo nguồn.</span></div>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
    <div class="runtime-output"><div class="runtime-section-label"><v-icon icon="mdi-cog-outline" size="18" /><strong>Tùy chọn báo cáo</strong></div><div class="runtime-output-controls"><v-switch v-model="model.sameMonth" label="Cùng tháng" color="primary" density="compact" hide-details /><v-switch v-model="model.excel" label="Tải Excel" color="success" density="compact" hide-details /><v-switch v-model="model.pdf" label="Tải PDF" color="primary" density="compact" hide-details /></div></div>
  </div>
</template>
<style scoped>
.runtime-editor{display:flex;flex-direction:column;gap:14px}
.runtime-source{padding:14px;border:1px solid rgba(var(--v-theme-primary),.16);border-radius:5px;background:rgba(var(--v-theme-primary),.025)}
.runtime-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.runtime-section-label{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px;color:rgb(var(--v-theme-primary))}
.runtime-source-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:center;gap:10px}
.runtime-source-caption{display:flex;align-items:center;gap:5px;margin-top:5px;font-size:11px;color:rgba(var(--v-theme-on-surface),.65)}
.runtime-editor .v-btn{letter-spacing:0;text-transform:none;border-radius:5px}
.runtime-sections{border:1px solid rgba(var(--v-border-color),.16);border-radius:5px;overflow:hidden}
.runtime-sections :deep(.v-expansion-panel){box-shadow:none;border-radius:0!important}
.runtime-sections :deep(.v-expansion-panel-title){padding:12px 14px;min-height:48px;background:rgba(var(--v-theme-primary),.025)}
.runtime-sections :deep(.v-expansion-panel-text__wrapper){padding:14px}
.runtime-parameter-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:12px}
.runtime-parameter{border:1px solid rgba(var(--v-border-color),.16);border-radius:5px;overflow:hidden}
.runtime-parameter-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 10px;background:rgba(var(--v-theme-primary),.045);border-bottom:1px solid rgba(var(--v-border-color),.1)}
.runtime-parameter-name{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}.runtime-parameter-name code{font-size:12px;font-weight:700;color:rgb(var(--v-theme-primary));overflow-wrap:anywhere}.runtime-parameter-name>span{font-size:10px;color:rgba(var(--v-theme-on-surface),.55)}
.runtime-parameter-head :deep(.v-label){font-size:11px;white-space:nowrap}.runtime-parameter-head :deep(.v-selection-control){min-height:34px}.runtime-parameter-head>.v-input{flex:0 0 auto}
.runtime-parameter-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 10px;padding:14px 10px 12px}.runtime-full-width{grid-column:1/-1}
.runtime-editor :deep(.v-field__input){font-size:12px}.runtime-editor :deep(.v-label){font-size:12px}
.runtime-note{font-size:11px;line-height:1.6;color:rgba(var(--v-theme-on-surface),.58);margin:10px 0 0}.runtime-empty{font-size:12px;color:rgba(var(--v-theme-on-surface),.6);padding:10px 0}
.runtime-columns-scroll{overflow-x:auto}.runtime-columns{min-width:740px}.runtime-column-head,.runtime-column-row{display:grid;grid-template-columns:minmax(160px,1.2fr) minmax(160px,1.4fr) 120px minmax(100px,.8fr) 44px 32px;align-items:center;gap:8px}
.runtime-column-head{padding:8px 0;font-size:11px;font-weight:700;color:rgba(var(--v-theme-on-surface),.65)}.runtime-column-row{padding:6px 0;border-bottom:1px solid rgba(var(--v-border-color),.1)}.runtime-column-row :deep(.v-selection-control){justify-content:center}
.runtime-column-footer{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin-top:12px}.runtime-column-footer>span{font-size:11px;color:rgba(var(--v-theme-on-surface),.6)}
.runtime-output{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 20px;padding:8px 14px;border:1px solid rgba(var(--v-border-color),.14);border-radius:5px}.runtime-output-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px 20px}.runtime-output-controls :deep(.v-label){font-size:12px}.runtime-output-controls :deep(.v-selection-control){min-height:34px}
@media(max-width:850px){.runtime-source-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.runtime-source-fields>.v-btn{grid-column:1/-1;justify-self:start}.runtime-parameter-grid{grid-template-columns:1fr}}
@media(max-width:500px){.runtime-source-fields,.runtime-parameter-fields{grid-template-columns:1fr}.runtime-section-head{align-items:flex-start;flex-wrap:wrap}}
</style>
