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
    <v-alert v-if="error" type="error" variant="tonal" class="mb-3">{{ error }}</v-alert>
    <div class="d-flex align-center justify-space-between mb-3"><strong>Nguồn dữ liệu và bộ lọc</strong><v-btn size="small" variant="tonal" color="primary" @click="model = pttbConfig()">Dùng mẫu PT thuê bao</v-btn></div>
    <v-row dense><v-col cols="12" md="6"><v-text-field :model-value="packageInput" label="Package (schema.package)" placeholder="NBH_CDS_NEW.BAO_CAO_GLI_PT_TB" variant="outlined" density="compact" clearable hide-details @update:model-value="updateSourcePart('package',$event)" @keydown.enter.prevent="inspectSource" /></v-col><v-col cols="12" md="6"><v-text-field :model-value="procedureInput" label="Procedure" placeholder="PTM_THUEBAO_HUUTUYEN" variant="outlined" density="compact" clearable hide-details @update:model-value="updateSourcePart('procedure',$event)" @keydown.enter.prevent="inspectSource" /></v-col></v-row>
    <div class="d-flex flex-wrap ga-2 mt-3 mb-3"><v-btn prepend-icon="mdi-database-check-outline" size="small" variant="tonal" color="primary" :loading="loading" :disabled="!packageInput.trim()||!procedureInput.trim()" @click="inspectSource">Kiểm tra / Lấy tham số</v-btn></div>
    <v-alert v-if="selected" type="success" variant="tonal" density="compact" class="mb-3">Procedure hợp lệ. Đã đồng bộ {{ model.parameters.length }} tham số đầu vào.</v-alert>
    <p class="runtime-note">Báo cáo hiển thị bên trong nhóm đã chọn. Menu và URL được gán tại cấu hình Nhóm báo cáo.</p>
    <p class="runtime-note">Nhập nguồn rồi nhấn Kiểm tra / Lấy tham số. Hệ thống chỉ đọc metadata của procedure đã nhập, không chạy procedure và không tải danh mục DB. Khi kiểm tra lại cùng nguồn, các nhãn và lựa chọn đã cấu hình được giữ nguyên.</p>
    <v-expansion-panels v-model="panels" variant="accordion" multiple>
      <v-expansion-panel title="Bộ lọc và tham số đầu vào"><v-expansion-panel-text>
        <v-card v-for="p in model.parameters" :key="p.name" variant="outlined" class="pa-3 mb-3">
          <div class="d-flex ga-2 align-center mb-3"><v-chip size="small" color="primary">{{ p.name }}</v-chip><small>{{ p.dbType }}</small><v-spacer /><v-checkbox v-model="p.required" label="Bắt buộc" density="compact" hide-details /></div>
          <v-row dense><v-col cols="12" md="4"><v-text-field v-model="p.label" label="Tên bộ lọc" density="compact" variant="outlined" hide-details /></v-col><v-col cols="12" md="4"><v-select :model-value="p.type" :items="p.dbType === 'DATE' ? [{title:'Lịch chọn ngày',value:'date'}] : [...(p.dbType==='VARCHAR2'?[{title:'Lịch chọn ngày',value:'date'}]:[]),{title:'Danh sách chọn',value:'select'}, {title:p.dbType === 'NUMBER' ? 'Nhập số' : 'Nhập chữ',value:p.dbType === 'NUMBER' ? 'number' : 'text'}]" label="Hiển thị" density="compact" variant="outlined" hide-details @update:model-value="changeType(p,$event)" /></v-col><v-col cols="12" md="4"><v-text-field v-model="p.defaultValue" label="Giá trị mặc định" :hint="p.type === 'date' ? '@monthStart hoặc @today hoặc YYYY-MM-DD' : ''" density="compact" variant="outlined" persistent-hint /></v-col>
            <v-col v-if="p.type === 'date'" cols="12" md="6"><v-select v-model="p.role" :items="[{title:'Từ ngày',value:'from'},{title:'Đến ngày',value:'to'}]" label="Vai trò kiểm tra khoảng ngày" clearable density="compact" variant="outlined" /></v-col>
            <v-col v-if="p.type==='date'&&p.dbType==='VARCHAR2'" cols="12" md="6"><v-select :model-value="p.dateFormat??'YYYY-MM-DD'" :items="['YYYY-MM-DD','DD/MM/YYYY','DDMMYYYY','YYYYMMDD']" label="Định dạng ngày truyền vào procedure" variant="outlined" density="compact" @update:model-value="p.dateFormat=$event" /></v-col>
            <v-col v-if="p.type === 'select' && p.dbType === 'VARCHAR2'" cols="12" md="6"><v-select v-model="p.lookup" :items="[{title:'Danh mục đơn vị',value:'units'}]" label="Danh mục động (để trống nếu tự khai báo)" clearable density="compact" variant="outlined" /></v-col>
            <v-col v-if="p.type === 'select' && !p.lookup" cols="12"><v-textarea :model-value="optionsText(p)" label="Lựa chọn: mỗi dòng mã|tên" rows="3" variant="outlined" density="compact" @update:model-value="setOptions(p,$event)" /></v-col>
          </v-row>
        </v-card><p v-if="selected" class="runtime-note">{{ selected.arguments.filter(a=>a.IN_OUT==='OUT').map(a=>`${a.ARGUMENT_NAME}: ${a.DATA_TYPE}`).join(' · ') }}</p><p v-if="!model.source" class="runtime-note">Kiểm tra package và procedure trước khi lưu báo cáo.</p>
      </v-expansion-panel-text></v-expansion-panel>
      <v-expansion-panel title="Tên cột, định dạng và cộng tổng"><v-expansion-panel-text>
        <v-row v-for="(column,index) in model.columns" :key="index" dense class="mb-2"><v-col cols="12" md="3"><v-text-field v-model.trim="column.key" label="Tên cột Oracle" density="compact" variant="outlined" hide-details /></v-col><v-col cols="12" md="3"><v-text-field v-model="column.label" label="Tên hiển thị" density="compact" variant="outlined" hide-details /></v-col><v-col cols="6" md="2"><v-select v-model="column.type" :items="[{title:'Chữ',value:'text'},{title:'Số',value:'number'},{title:'Ngày',value:'date'}]" label="Định dạng" density="compact" variant="outlined" hide-details /></v-col><v-col cols="6" md="2"><v-text-field v-model="column.unit" label="Đơn vị tính" density="compact" variant="outlined" hide-details /></v-col><v-col cols="6" md="1"><v-checkbox v-model="column.sum" label="Tổng" :disabled="column.type !== 'number'" density="compact" hide-details /></v-col><v-col cols="6" md="1"><v-btn icon="mdi-delete-outline" color="error" variant="text" size="small" @click="model.columns.splice(index,1)" /></v-col></v-row>
        <v-btn prepend-icon="mdi-plus" size="small" color="primary" @click="model.columns.push({key:'',label:'',type:'text'})">Thêm cột</v-btn><p class="runtime-note">Cột nguồn chưa cấu hình vẫn được bổ sung vào báo cáo, không tự bỏ dữ liệu.</p>
      </v-expansion-panel-text></v-expansion-panel>
    </v-expansion-panels>
    <div class="d-flex flex-wrap ga-4 mt-3"><v-switch v-model="model.sameMonth" label="Giới hạn cùng tháng" color="primary" density="compact" hide-details /><v-switch v-model="model.excel" label="Cho tải Excel" color="success" density="compact" hide-details /><v-switch v-model="model.pdf" label="Cho tải PDF" color="primary" density="compact" hide-details /></div>
  </div>
</template>
<style scoped>.runtime-note{font-size:11px;opacity:.7;line-height:1.8;margin:8px 0 14px}.runtime-editor .v-card{border-radius:5px}.runtime-editor .v-btn{letter-spacing:0;text-transform:none}</style>
