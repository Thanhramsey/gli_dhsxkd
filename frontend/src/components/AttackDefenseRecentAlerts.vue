<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { attackDefenseApi } from '../api/attack-defense.api'
import { getApiErrorMessage } from '../api/health.api'
import { adRecentAreas } from '../utils/attack-defense-recent'
import { adDate, adPercent } from '../utils/attack-defense'
import { huuNumber as fmt } from '../utils/huu-tuyen'
import type { AdRecentReport, AdService, AdSummary } from '../types/attack-defense'
const props=defineProps<{endDate:string;reportFromDate:string;areas:AdSummary[];service:AdService;unitKey:string|null;areaKey:string|null}>()
const emit=defineEmits<{select:[key:string]}>()
const days=ref<3|5|7>(7),data=ref<AdRecentReport|null>(null),loading=ref(false),error=ref(''),search=ref(''),expanded=ref(false)
const cache=new Map<string,AdRecentReport>();let version=0
async function load(){
  const current=++version,toDate=props.endDate,window=days.value,key=`${toDate}/${window}`
  data.value=null;error.value='';loading.value=false
  if(!toDate)return
  const saved=cache.get(key);if(saved){data.value=saved;return}
  loading.value=true
  try{const response=await attackDefenseApi.recentTerminations(toDate,window);if(current!==version)return;cache.set(key,response);data.value=response}catch(e){if(current===version)error.value=getApiErrorMessage(e)}finally{if(current===version)loading.value=false}
}
const scoped=computed(()=>data.value?adRecentAreas(data.value,props.areas,props.service,props.unitKey,props.areaKey):[])
const active=computed(()=>scoped.value.filter(row=>(row.current??0)>0))
const total=computed(()=>scoped.value.some(row=>row.current==null)?null:scoped.value.reduce((sum,row)=>sum+row.current!,0))
const increased=computed(()=>active.value.filter(row=>(row.delta??0)>0).length)
const increasingFocus=computed(()=>active.value.filter(row=>(row.delta??0)>0).sort((a,b)=>b.delta!-a.delta!).slice(0,2))
const filtered=computed(()=>{const text=(search.value??'').trim().toLocaleLowerCase('vi');return active.value.filter(row=>!text||`${row.name} ${row.unitName}`.toLocaleLowerCase('vi').includes(text))})
const entries=computed(()=>expanded.value?filtered.value:filtered.value.slice(0,6))
watch(()=>[props.endDate,days.value],()=>{expanded.value=false;search.value='';void load()},{immediate:true})
watch(()=>[props.service,props.unitKey,props.areaKey],()=>{expanded.value=false;search.value=''})
onBeforeUnmount(()=>{version++})
</script>
<template>
  <section class="tcpt-recent">
    <div class="tcpt-recent-heading"><div><h4><v-icon icon="mdi-bell-alert-outline" size="20" color="error" />Cảnh báo thanh lý gần đây</h4><p>Theo ngày đến báo cáo · so với khoảng liền trước cùng độ dài</p></div><v-btn-toggle v-model="days" mandatory color="primary" variant="outlined" density="compact" divided aria-label="Khoảng ngày cảnh báo"><v-btn v-for="value in [3,5,7]" :key="value" :value="value" size="small">{{ value }} ngày</v-btn></v-btn-toggle></div>
    <v-progress-linear v-if="loading" indeterminate color="primary" class="mt-3" />
    <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">{{ error }}<v-btn size="small" variant="text" @click="load">Thử lại</v-btn></v-alert>
    <template v-if="data&&!loading&&!error">
      <div class="tcpt-recent-period"><span>Đang xem <b>{{ adDate(data.fromDate) }} → {{ adDate(data.toDate) }}</b></span><span>So với {{ adDate(data.previousFromDate) }} → {{ adDate(data.previousToDate) }}</span></div>
      <div class="tcpt-recent-summary"><div><strong>{{ fmt(total) }}</strong><span>thuê bao thanh lý</span></div><div><strong>{{ fmt(active.length) }}</strong><span>khu vực có phát sinh</span></div><div><strong class="text-error">{{ fmt(increased) }}</strong><span>khu vực tăng / phát sinh mới</span></div><v-text-field v-model="search" label="Tìm khu vực / đơn vị" prepend-inner-icon="mdi-magnify" clearable density="compact" variant="outlined" hide-details /></div>
      <p v-if="increasingFocus.length" class="tcpt-recent-focus"><v-icon icon="mdi-magnify-scan" size="17" color="error" /><span>Ưu tiên rà <template v-for="(item,index) in increasingFocus" :key="item.key"><template v-if="index">, </template><strong>{{ item.name }}</strong> (+{{ fmt(item.delta) }} thuê bao)</template>: đối chiếu lý do thanh lý và các vấn đề chất lượng/cước được xác nhận; kiểm tra tập thuê bao còn hoạt động có rủi ro tương tự.</span></p>
      <div v-if="entries.length" class="tcpt-recent-grid" :class="{'tcpt-recent-expanded':expanded}">
        <article v-for="(item,index) in entries" :key="item.key" class="tcpt-recent-card">
          <div class="tcpt-recent-area"><v-chip label size="x-small" color="primary">{{ index+1 }}</v-chip><v-btn v-if="item.canSelect" color="primary" variant="text" size="small" @click="emit('select',item.key)">{{ item.name }}</v-btn><strong v-else>{{ item.name }}</strong></div>
          <p class="tcpt-recent-unit">{{ item.unitName }}</p>
          <div class="tcpt-recent-count"><strong>{{ fmt(item.current) }}</strong><span>thuê bao</span><v-chip v-if="item.delta!=null" :color="item.delta>0?'error':item.delta<0?'success':'info'" size="x-small" label>{{ item.delta>0?(item.previous===0?'Phát sinh mới':`Tăng ${fmt(item.delta)}`):item.delta<0?`Giảm ${fmt(-item.delta)}`:'Không tăng' }}</v-chip></div>
          <p>Kỳ liền trước: <b>{{ fmt(item.previous) }}</b><span v-if="item.changeRate!=null"> · {{ item.changeRate>0?'+':'' }}{{ adPercent(item.changeRate) }}</span></p>
          <p>TL / hiện hữu đầu kỳ báo cáo: <b>{{ adPercent(item.ratio) }}</b><span v-if="item.existing!=null"> / {{ fmt(item.existing) }} thuê bao</span><span v-else> · Chưa có mẫu số</span></p>
          <p v-if="!item.canSelect" class="tcpt-recent-note">Chưa có khu vực này trong tập hiện hữu của báo cáo chính.</p>
        </article>
      </div>
      <p v-else class="tcpt-recent-empty">{{ active.length?'Không có khu vực khớp tìm kiếm.':'Không có thanh lý phát sinh trong khoảng ngày và phạm vi đang chọn.' }}</p>
      <div v-if="filtered.length>6" class="text-center mt-2"><v-btn color="primary" variant="text" size="small" @click="expanded=!expanded">{{ expanded?'Thu gọn':`Xem tất cả (${fmt(filtered.length)})` }}</v-btn></div>
      <p class="tcpt-recent-note">Xếp theo số thanh lý cao nhất; nhãn tăng chỉ phản ánh so sánh số lượng, chưa kết luận bất thường hay nguyên nhân. Tỷ lệ dùng thanh lý tổng / hiện hữu đầu kỳ báo cáo, không phải tỷ lệ thanh lý hiện hữu hay giữ chân.</p>
      <p v-if="data.previousFromDate<reportFromDate" class="tcpt-recent-note">Khoảng cảnh báo được tính đủ {{ days }} ngày và có thể lùi ra ngoài kỳ báo cáo đang chọn. Nguồn chưa tách riêng hủy.</p>
    </template>
  </section>
</template>
<style scoped>
.tcpt-recent{padding:16px;margin-top:16px;background:rgba(var(--v-theme-error),.025);border:1px solid rgba(var(--v-theme-error),.15);border-radius:5px}
.tcpt-recent-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.tcpt-recent-heading h4{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:750}.tcpt-recent-heading p{margin:5px 0 0;font-size:11px;opacity:.7}.tcpt-recent .v-btn{text-transform:none;letter-spacing:0}.tcpt-recent :deep(.v-btn-toggle){height:32px;border-radius:5px}
.tcpt-recent-period{display:flex;flex-wrap:wrap;gap:4px 20px;margin:12px 0;font-size:12px;line-height:1.7}.tcpt-recent-summary{display:flex;align-items:center;flex-wrap:wrap;gap:16px;padding:12px;background:rgba(var(--v-theme-primary),.05);border-radius:5px;margin-bottom:12px}.tcpt-recent-summary>div:not(.v-input){display:flex;flex-direction:column;gap:3px;flex:1}.tcpt-recent-summary strong{font-size:21px;color:rgb(var(--v-theme-primary));font-variant-numeric:tabular-nums}.tcpt-recent-summary span{font-size:11px}.tcpt-recent-summary>.v-input{max-width:270px;flex:1 1 230px}
.tcpt-recent-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.tcpt-recent-expanded{max-height:510px;overflow:auto;padding-right:6px}.tcpt-recent-card{padding:14px;background:rgb(var(--v-theme-surface));border:1px solid rgba(var(--v-border-color),.14);border-radius:5px;min-width:0}.tcpt-recent-area{display:flex;align-items:flex-start;gap:7px}.tcpt-recent-area>.v-btn{padding:0;height:auto;min-width:0;white-space:normal;text-align:left;justify-content:flex-start;flex:1;font-weight:750}.tcpt-recent-area :deep(.v-btn__content){white-space:normal}.tcpt-recent-area>strong{font-size:12px}.tcpt-recent-unit{opacity:.7;min-height:36px}.tcpt-recent-card p{font-size:11px;line-height:1.8;margin-top:6px}.tcpt-recent-count{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px}.tcpt-recent-count>strong{font-size:24px;color:rgb(var(--v-theme-error));font-weight:800}.tcpt-recent-count>span{font-size:11px}.tcpt-recent-count>.v-chip{margin-left:auto}.tcpt-recent-note{font-size:11px;line-height:1.8;opacity:.75;margin:10px 0 0}.tcpt-recent-empty{font-size:12px;padding:12px 0}
.tcpt-recent-focus{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;margin-bottom:12px;border-radius:5px;background:rgba(var(--v-theme-error),.06);font-size:12px;line-height:1.85}.tcpt-recent-focus>.v-icon{margin-top:3px;flex-shrink:0}.tcpt-recent-focus strong{font-weight:800}
@media(max-width:1050px){.tcpt-recent-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.tcpt-recent-grid{grid-template-columns:1fr}.tcpt-recent{padding:12px}.tcpt-recent-summary>.v-input{max-width:none;flex-basis:100%}}
</style>
