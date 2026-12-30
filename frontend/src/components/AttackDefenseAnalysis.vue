<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { adActionPlan, adAnalyze, adServiceFocus, type AdObjective, type AdServiceContext } from '../utils/attack-defense-analysis'
import { adChange, adDifference, adPercent } from '../utils/attack-defense'
import { huuNumber as fmt } from '../utils/huu-tuyen'
import type { AdMetrics, AdService, AdSummary } from '../types/attack-defense'
import AttackDefenseRecentAlerts from './AttackDefenseRecentAlerts.vue'

const props = defineProps<{ modelValue: boolean; areas: AdSummary[]; current: AdMetrics; previous: AdMetrics; baseline: AdMetrics; scope: string; service: string; serviceCode?: AdService; serviceDetails?: AdServiceContext[]; endDate?:string; reportFromDate?:string; recentUnitKey?:string|null; recentAreaKey?:string|null; period: string; duplicate: boolean }>()
const emit = defineEmits<{ select: [key: string]; 'select-service': [key: AdService]; 'update:modelValue': [value: boolean] }>()
const dialogOpen = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const objective = ref<AdObjective>('retain'), expanded = ref(false), search = ref('')
const recentPanel = ref<string|null>(null)
const analysis = computed(() => adAnalyze(props.areas, props.current, props.previous, props.baseline))
const actionPlan = computed(() => adActionPlan(props.areas,props.current,props.previous,props.baseline,props.serviceCode??'all',props.serviceDetails??[]))
const serviceFocus = computed(() => ({retain:adServiceFocus(props.serviceDetails??[],'retain'),grow:adServiceFocus(props.serviceDetails??[],'grow')}))
const assessments = {
  'both-worse': { color: 'error', title: 'Tỷ lệ PTM giảm, tỷ lệ thanh lý hiện hữu tăng' },
  'retention-worse': { color: 'warning', title: 'Tỷ lệ PTM không giảm, nhưng giữ chân đang yếu đi' },
  'growth-worse': { color: 'warning', title: 'Giữ chân không xấu hơn, nhưng tỷ lệ PTM giảm' },
  stable: { color: 'success', title: 'Cả hai tỷ lệ không xấu hơn kỳ trước' },
  unavailable: { color: 'info', title: 'Chưa đủ dữ liệu để kết luận xu hướng hai kỳ' },
}
const focused = computed(() => analysis.value[objective.value])
const filteredEntries = computed(() => {const keyword=search.value.trim().toLocaleLowerCase('vi');return focused.value.entries.filter(entry=>!keyword||`${entry.item.name} ${entry.item.unitName}`.toLocaleLowerCase('vi').includes(keyword))})
const priorityPreviewLimit = 6
const entries = computed(() => expanded.value ? filteredEntries.value : filteredEntries.value.slice(0, priorityPreviewLimit))
const objectives = [
  { value: 'retain' as const, title: 'Giữ chân', icon: 'mdi-shield-account-outline', color: 'warning' },
  { value: 'grow' as const, title: 'Phát triển mới', icon: 'mdi-account-plus-outline', color: 'primary' },
]
const trends = computed(() => [
  { title: 'Phát triển mới', now: props.current.developed, before: props.previous.developed, delta: adDifference(props.current.attack, props.previous.attack), favorable: true },
  { title: 'Thanh lý hiện hữu', now: props.current.existingTerminated, before: props.previous.existingTerminated, delta: adDifference(props.current.churn, props.previous.churn), favorable: false },
])
const drivers = computed(() => [
  { title: 'Khu vực tăng thanh lý hiện hữu nhiều nhất', data: analysis.value.churnIncrease },
  { title: 'Khu vực giảm PTM nhiều nhất', data: analysis.value.developmentDrop },
])
watch(objective, () => { expanded.value = false;search.value='' })
watch(() => props.areas, () => { expanded.value = false;search.value='' })
watch(() => props.modelValue, open => {
  if (!open) return
  recentPanel.value = null
  expanded.value = false
  search.value=''
  objective.value = analysis.value.assessment === 'growth-worse' || (!analysis.value.retain.entries.length && analysis.value.grow.entries.length) ? 'grow' : 'retain'
})
function selectArea(key: string) { dialogOpen.value = false; emit('select', key) }
function actionParts(text: string, key: string) {
  const names = key === 'retain' || key === 'grow' ? [...new Set(analysis.value[key].entries.slice(0,2).map(entry => entry.item.name))].filter(Boolean).sort((a,b) => b.length-a.length) : []
  if (!names.length) return [{ text, emphasis: false }]
  const pattern = new RegExp(`(${names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})`, 'g')
  return text.split(pattern).filter(Boolean).map(part => ({ text: part, emphasis: names.includes(part) }))
}
</script>

<template>
  <v-dialog v-model="dialogOpen" max-width="1180" scrollable>
    <v-card class="tcpt-panel tcpt-analysis" elevation="0">
      <v-card-title class="tcpt-analysis-heading">
        <v-avatar color="primary" variant="tonal" rounded="sm" size="36"><v-icon icon="mdi-chart-box-outline" /></v-avatar>
        <div><h3>Phân tích điều hành</h3><p>{{ scope }} · {{ service }}</p><p>{{ period }} · {{ fmt(areas.length) }} khu vực</p></div>
        <v-spacer /><v-btn v-if="serviceCode && serviceCode !== 'all'" prepend-icon="mdi-arrow-left" size="small" color="primary" variant="tonal" @click="emit('select-service','all')">Tất cả dịch vụ</v-btn><v-btn icon="mdi-close" size="small" variant="text" aria-label="Đóng phân tích điều hành" @click="dialogOpen = false" />
      </v-card-title>
      <v-card-text class="tcpt-analysis-content">
        <v-alert v-if="duplicate" type="warning" variant="tonal">Nguồn có khóa khu vực trùng. Cần đối chiếu trước khi phân tích định lượng.</v-alert>
        <template v-else>
          <v-expansion-panels v-if="endDate" v-model="recentPanel" class="tcpt-recent-collapse" variant="accordion">
            <v-expansion-panel value="recent" elevation="0">
              <v-expansion-panel-title><v-icon icon="mdi-bell-alert-outline" size="20" color="error" class="mr-2" /><strong>Cảnh báo thanh lý gần đây</strong></v-expansion-panel-title>
              <v-expansion-panel-text><AttackDefenseRecentAlerts v-if="dialogOpen&&recentPanel==='recent'" :end-date="endDate" :report-from-date="reportFromDate??''" :areas="areas" :service="serviceCode??'all'" :unit-key="recentUnitKey??null" :area-key="recentAreaKey??null" @select="selectArea" /></v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <section class="tcpt-analysis-section tcpt-analysis-overview">
            <v-alert :color="assessments[analysis.assessment].color" variant="tonal" icon="mdi-lightbulb-on-outline" class="tcpt-analysis-conclusion"><strong>{{ assessments[analysis.assessment].title }}</strong>
              <!-- <p>Đọc diễn biến → chọn hướng xử lý → tập trung khu vực có tác động lớn.</p> -->
            </v-alert>
            <v-row dense><v-col v-for="trend in trends" :key="trend.title" cols="12" sm="6">
              <div class="tcpt-analysis-trend"><span>{{ trend.title }} · Kỳ trước → kỳ này</span><div><strong>{{ fmt(trend.before) }}</strong><v-icon icon="mdi-arrow-right" size="16" /><strong>{{ fmt(trend.now) }}</strong><small>thuê bao</small></div><p :class="trend.delta == null || trend.delta === 0 ? '' : (trend.delta > 0) === trend.favorable ? 'text-success' : 'text-error'">Tỷ lệ {{ adChange(trend.delta) }} so với kỳ trước</p></div>
            </v-col></v-row>
          </section>
          <section class="tcpt-analysis-section">
            <h4><span>1</span>Hướng cải thiện chỉ số</h4>
            <div class="tcpt-advice-grid">
              <article v-for="advice in actionPlan" :key="advice.key" class="tcpt-advice-card" :style="{'--tcpt-advice-tone':`var(--v-theme-${advice.tone})`}">
                <div class="tcpt-advice-heading"><v-avatar :color="advice.tone" variant="tonal" rounded="sm" size="34"><v-icon :icon="advice.icon" size="21" /></v-avatar><h5>{{ advice.title }}</h5></div>
                <p class="tcpt-advice-evidence">{{ advice.evidence }}</p>
                <ol class="tcpt-advice-steps"><li v-for="action in advice.actions" :key="action"><span><template v-for="(part,index) in actionParts(action,advice.key)" :key="index"><strong v-if="part.emphasis" class="tcpt-advice-focus-name">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template></span></li></ol>
                <div v-if="(serviceCode??'all')==='all'&&(advice.key==='retain'||advice.key==='grow')&&serviceFocus[advice.key].length" class="tcpt-advice-services">
                  <strong>Dịch vụ cần xem trước</strong>
                  <div v-for="item in serviceFocus[advice.key].slice(0,2)" :key="item.key"><span><b>{{ item.name }}</b><small>{{ advice.key==='retain'?'TL vượt mốc':'PTM thiếu' }} {{ fmt(item.target.gap) }} thuê bao so với tỷ lệ kỳ trước</small></span><v-btn :color="advice.tone" variant="text" size="small" append-icon="mdi-arrow-right" @click="emit('select-service',item.key)">Xem</v-btn></div>
                  <small>Mỗi dịch vụ dùng tỷ lệ kỳ trước riêng; không cộng khoảng cách này thành mục tiêu chung.</small>
                </div>
                <div class="tcpt-advice-tracking"><v-icon icon="mdi-clipboard-check-outline" size="18" color="primary" /><p>{{ advice.tracking }}</p></div>
              </article>
            </div>
            <p class="tcpt-analysis-note">Gợi ý tự động theo chỉ tiêu đang lọc, xử lý trong hệ thống. Nguyên nhân và nguồn cơ hội cần kiểm chứng thực tế; chưa có dữ liệu hồ sơ bán hàng, sự cố hay lịch sử chăm sóc để kết luận.</p>
          </section>
          <section class="tcpt-analysis-section">
            <div class="tcpt-analysis-priority-heading"><h4><span>2</span>Khu vực ưu tiên triển khai</h4><div class="tcpt-analysis-objectives" role="group" aria-label="Trọng tâm phân tích"><v-btn v-for="choice in objectives" :key="choice.value" :variant="objective === choice.value ? 'tonal' : 'text'" :color="choice.color" :prepend-icon="choice.icon" size="small" :aria-pressed="objective === choice.value" @click="objective = choice.value">{{ choice.title }} ({{ fmt(analysis[choice.value].entries.length) }})</v-btn></div></div>
            <div v-if="focused.entries.length" class="tcpt-priority-summary"><p><strong>{{ fmt(focused.entries.length) }}</strong> khu vực · {{ Math.min(3,focused.entries.length) }} khu vực đầu chiếm <strong>{{ adPercent(focused.topShare) }}</strong> tổng khoảng cách so với BQ tỉnh.</p><v-text-field v-model="search" label="Tìm khu vực / đơn vị" prepend-inner-icon="mdi-magnify" clearable density="compact" variant="outlined" hide-details @update:model-value="search=$event??'';expanded=false" /></div>
            <p v-if="focused.entries.length && areas.length > 1" class="tcpt-analysis-note">Ưu tiên theo số thuê bao {{ objective === 'retain' ? 'TL vượt mốc' : 'PTM còn thiếu' }} so với BQ tỉnh cùng dịch vụ.</p>
            <v-list v-if="entries.length" bg-color="transparent" class="tcpt-analysis-priorities" :class="{ 'tcpt-analysis-priorities-expanded': expanded }">
              <v-list-item v-for="(entry, index) in entries" :key="entry.item.key">
                <div class="tcpt-analysis-priority-row"><v-chip v-if="areas.length > 1" label size="x-small" color="primary">{{ index + 1 }}</v-chip><v-btn variant="text" color="primary" size="small" class="tcpt-analysis-area-link" @click="selectArea(entry.item.key)">{{ entry.item.name }}</v-btn><v-spacer /><b :class="objective === 'retain' ? 'text-warning' : 'text-primary'">{{ objective === 'retain' ? 'TL vượt mốc' : 'PTM còn thiếu' }} {{ fmt(entry.gap) }} thuê bao</b></div>
                <p v-if="areas.length > 1" class="tcpt-analysis-note">{{ entry.item.unitName }}</p>
                <p class="tcpt-analysis-evidence">{{ objective === 'retain' ? 'TL hiện hữu' : 'PTM' }} {{ fmt(entry.actual) }} / {{ fmt(entry.existing) }} thuê bao · {{ adPercent(entry.rate) }} so với BQ tỉnh {{ adPercent(entry.reference) }} · Mốc {{ objective === 'retain' ? 'tối đa' : 'tối thiểu' }} {{ fmt(entry.limit) }} thuê bao</p>
              </v-list-item>
            </v-list>
            <p v-else class="tcpt-analysis-note">{{ focused.entries.length ? 'Không có khu vực khớp tìm kiếm.' : focused.assessed ? 'Chưa có khu vực yếu hơn BQ tỉnh ở chỉ số này. Tiếp tục theo dõi diễn biến so với kỳ trước.' : 'Chưa đủ dữ liệu hợp lệ để xác định khu vực ưu tiên.' }}</p>
            <p v-if="focused.excluded" class="tcpt-analysis-note">{{ fmt(focused.excluded) }} khu vực chưa đủ điều kiện đánh giá.</p>
            <div v-if="filteredEntries.length > priorityPreviewLimit" class="text-center"><v-btn variant="text" color="primary" size="small" @click="expanded = !expanded">{{ expanded ? 'Thu gọn' : `Xem tất cả (${fmt(filteredEntries.length)})` }}</v-btn></div>
          </section>
          <v-expansion-panels variant="accordion" class="tcpt-analysis-details">
            <v-expansion-panel elevation="0" title="Xem đối chiếu chi tiết và cách tính">
              <v-expansion-panel-text>
                <template v-if="areas.length > 1"><div v-for="driver in drivers" :key="driver.title" class="tcpt-analysis-driver"><h5>{{ driver.title }}</h5><template v-if="driver.data.entries.length"><p v-for="entry in driver.data.entries.slice(0, 3)" :key="entry.item.key"><v-btn variant="text" color="primary" size="small" @click="selectArea(entry.item.key)">{{ entry.item.name }}</v-btn><span>{{ entry.item.unitName }}</span><b>{{ fmt(entry.change) }} thuê bao · {{ adPercent(entry.share) }}</b></p><small>Tổng biến động bất lợi {{ fmt(driver.data.total) }} thuê bao tại {{ fmt(driver.data.entries.length) }} khu vực. % tính trên tổng này, không phải biến động ròng.</small></template><p v-else>Không có biến động bất lợi trong các khu vực đủ dữ liệu hai kỳ.</p><small v-if="driver.data.excluded">{{ fmt(driver.data.excluded) }} khu vực chưa đủ dữ liệu so sánh.</small></div></template>
                <p>Giữ chân: số TL hiện hữu vượt mức tối đa theo BQ tỉnh. PTM: số còn thiếu để đạt mức tối thiểu theo BQ tỉnh. Tính trên hiện hữu kỳ này, làm tròn tối đa xuống và tối thiểu lên; ưu tiên khoảng cách lớn về số thuê bao.</p>
                <p v-if="focused.total">Khoảng cách cộng từng khu vực: {{ fmt(focused.total) }} thuê bao; {{ Math.min(3, focused.entries.length) }} khu vực đầu chiếm {{ adPercent(focused.topShare) }}. Tổng này không phải khoảng thiếu của tổng địa bàn/tỉnh.</p>
                <p>BQ tỉnh cùng dịch vụ giữ cố định khi lọc địa bàn. Kịch bản kỳ trước giữ quy mô hiện hữu kỳ này, không dự báo đến cuối tháng. Khi xem tất cả dịch vụ, cần đối chiếu từng dịch vụ vì cơ cấu thuê bao có thể ảnh hưởng tỷ lệ tổng.</p><p>Gợi ý dựa trên số liệu, chưa khẳng định nguyên nhân. Cần kiểm tra thực tế trước khi triển khai.</p>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
        </template>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.tcpt-analysis{overflow:hidden}.tcpt-analysis-heading{display:flex;align-items:center;gap:12px;padding:16px 20px;background:rgba(var(--v-theme-primary),.055);border-bottom:1px solid rgba(var(--v-border-color),.1);white-space:normal;flex-shrink:0}.tcpt-analysis-heading>div:not(.v-avatar):not(.v-spacer){min-width:0}.tcpt-analysis-heading h3{font-size:17px;font-weight:750}.tcpt-analysis-heading p{font-size:11px;opacity:.65;line-height:1.6;margin-top:3px}.tcpt-analysis-content{padding:0 20px 20px!important}.tcpt-analysis-section{padding:20px 0;border-bottom:1px solid rgba(var(--v-border-color),.1)}.tcpt-analysis-section h4{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:750;margin-bottom:14px}.tcpt-analysis-section h4>span{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:5px;font-size:12px;color:rgb(var(--v-theme-primary));background:rgba(var(--v-theme-primary),.08);flex-shrink:0}.tcpt-analysis-conclusion{display:flex;align-items:center;gap:8px;margin-bottom:16px;font-size:15px}.tcpt-analysis-trend{height:100%;padding:12px 14px;background:rgba(var(--v-theme-on-surface),.025);border-radius:5px}.tcpt-analysis-trend>span,.tcpt-analysis-target>span{display:block;font-size:12px;opacity:.7;margin-bottom:6px}.tcpt-analysis-trend>div{display:flex;align-items:center;gap:10px;font-variant-numeric:tabular-nums}.tcpt-analysis-trend strong{font-size:21px;font-weight:750}.tcpt-analysis-trend small{font-size:11px;opacity:.65}.tcpt-analysis-trend p{font-size:11px;margin-top:6px;line-height:1.6}.tcpt-analysis-target{height:100%;padding:12px 14px;background:rgba(var(--v-theme-primary),.045);border-radius:5px;display:flex;flex-direction:column;gap:4px}.tcpt-analysis-target strong{font-size:16px;color:rgb(var(--v-theme-primary));font-weight:750}.tcpt-analysis-target small{font-size:11px;line-height:1.7;opacity:.7}.tcpt-analysis-note{font-size:11px;opacity:.65;line-height:1.7;margin:8px 0 0}.tcpt-analysis-priority-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px}.tcpt-analysis-priority-heading h4{margin-bottom:0}.tcpt-analysis-objectives{display:flex;gap:4px;flex-wrap:wrap}.tcpt-analysis .v-btn{text-transform:none;letter-spacing:0}.tcpt-analysis-priorities{padding:0;margin-top:10px}.tcpt-analysis-priorities-expanded{max-height:360px;overflow:auto}.tcpt-analysis-priorities .v-list-item{padding:12px 0;border-bottom:1px solid rgba(var(--v-border-color),.08)}.tcpt-analysis-priority-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;font-variant-numeric:tabular-nums}.tcpt-analysis-area-link{height:auto;padding:0;min-width:0;white-space:normal;justify-content:flex-start;text-align:left;font-weight:700}.tcpt-analysis-evidence{font-size:11px;line-height:1.8;margin-top:6px;opacity:.75}.tcpt-analysis-actions{margin-top:16px;padding:14px 16px;background:rgba(var(--v-theme-primary),.035);border-radius:5px}.tcpt-analysis-actions>strong{font-size:12px;font-weight:750}.tcpt-analysis-actions p{display:flex;align-items:flex-start;gap:8px;font-size:12px;line-height:1.8;margin-top:9px}.tcpt-analysis-actions .v-icon{margin-top:2px;flex-shrink:0}.tcpt-analysis-details{margin-top:16px}.tcpt-analysis-details :deep(.v-expansion-panel){background:rgba(var(--v-theme-on-surface),.025);border:1px solid rgba(var(--v-border-color),.1);border-radius:5px!important}.tcpt-analysis-details :deep(.v-expansion-panel-title){font-size:12px;min-height:44px}.tcpt-analysis-details :deep(.v-expansion-panel-text__wrapper){font-size:11px;line-height:1.8}.tcpt-analysis-details :deep(.v-expansion-panel-text__wrapper)>p{margin-top:10px}.tcpt-analysis-driver{margin-bottom:16px}.tcpt-analysis-driver h5{font-size:12px;margin-bottom:8px}.tcpt-analysis-driver p{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-bottom:6px}.tcpt-analysis-driver .v-btn{padding:0;height:auto;min-width:0;white-space:normal;text-align:left}.tcpt-analysis-driver p>span{font-size:10px;opacity:.65}.tcpt-analysis-driver b{margin-left:auto}.tcpt-analysis-driver small{font-size:10px;opacity:.65;display:block}@media(max-width:600px){.tcpt-analysis-heading{padding:12px}.tcpt-analysis-heading h3{font-size:15px}.tcpt-analysis-content{padding:0 12px 12px!important}.tcpt-analysis-section{padding:16px 0}.tcpt-analysis-priority-row>.v-spacer{display:none}.tcpt-analysis-priority-row>b{width:100%}}
.tcpt-analysis-content{background:rgba(var(--v-theme-on-surface),.035)}
.tcpt-recent-collapse{margin-top:16px}.tcpt-recent-collapse :deep(.v-expansion-panel){border:1px solid rgba(var(--v-theme-error),.15);border-radius:5px!important;background:rgb(var(--v-theme-surface))}.tcpt-recent-collapse :deep(.v-expansion-panel-title){min-height:48px;font-size:14px;background:rgba(var(--v-theme-error),.035)}.tcpt-recent-collapse :deep(.v-expansion-panel-text__wrapper){padding:0 12px 12px}.tcpt-recent-collapse :deep(.tcpt-recent){margin-top:0;border:0;padding:12px 0 0;background:transparent}.tcpt-recent-collapse :deep(.tcpt-recent-heading h4){display:none}
.tcpt-analysis-overview{padding-top:16px}.tcpt-analysis-conclusion{margin-bottom:12px;border-radius:5px;font-size:14px}.tcpt-analysis-conclusion p{font-size:12px;line-height:1.7;margin:5px 0 0;opacity:.8}
.tcpt-analysis-trend{background:rgb(var(--v-theme-surface));border:1px solid rgba(var(--v-border-color),.12);padding:12px 16px}.tcpt-analysis-trend>div{gap:9px}.tcpt-analysis-trend strong{font-size:23px}.tcpt-analysis-trend p{font-size:12px;font-weight:650}
.tcpt-advice-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.tcpt-advice-card{background:linear-gradient(rgba(var(--tcpt-advice-tone),.04),rgba(var(--tcpt-advice-tone),.04)),rgb(var(--v-theme-surface));border:1px solid rgba(var(--tcpt-advice-tone),.18);border-radius:5px;padding:16px;box-shadow:0 2px 6px rgba(18,48,70,.035)}
.tcpt-advice-heading{display:flex;align-items:center;gap:10px;margin-bottom:12px}.tcpt-advice-heading h5{font-size:15px;line-height:1.5;font-weight:750}
.tcpt-advice-evidence{font-size:12px;line-height:1.85;padding:10px 12px;background:rgba(var(--tcpt-advice-tone),.085);border-radius:5px;font-variant-numeric:tabular-nums}
.tcpt-advice-steps{list-style:none;counter-reset:advice-step;display:flex;flex-direction:column;gap:12px;padding:16px 0;margin:0}.tcpt-advice-steps li{counter-increment:advice-step;display:grid;grid-template-columns:22px 1fr;gap:9px;font-size:12px;line-height:1.85}.tcpt-advice-steps li::before{content:counter(advice-step);display:flex;align-items:center;justify-content:center;width:22px;height:22px;margin-top:2px;border-radius:5px;background:rgba(var(--v-theme-primary),.08);color:rgb(var(--v-theme-primary));font-size:11px;font-weight:750}
.tcpt-advice-focus-name{font-weight:800;color:rgb(var(--v-theme-on-surface))}
.tcpt-advice-tracking{display:flex;gap:8px;padding-top:12px;border-top:1px solid rgba(var(--v-border-color),.12)}.tcpt-advice-tracking .v-icon{margin-top:3px;flex-shrink:0}.tcpt-advice-tracking p{font-size:11px;line-height:1.85;color:rgba(var(--v-theme-on-surface),.72)}
.tcpt-advice-services{padding:10px 12px;margin-bottom:12px;background:rgba(var(--v-theme-primary),.025);border:1px solid rgba(var(--v-border-color),.1);border-radius:5px}.tcpt-advice-services>strong{font-size:12px}.tcpt-advice-services>div{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0}.tcpt-advice-services b{font-size:12px;color:rgb(var(--v-theme-primary))}.tcpt-advice-services small{display:block;font-size:11px;line-height:1.7;color:rgba(var(--v-theme-on-surface),.65)}
.tcpt-priority-summary{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:14px}.tcpt-priority-summary p{font-size:12px;line-height:1.7}.tcpt-priority-summary strong{color:rgb(var(--v-theme-primary))}.tcpt-priority-summary>.v-input{max-width:300px;min-width:230px}.tcpt-analysis-priorities{background:rgb(var(--v-theme-surface))!important;border:1px solid rgba(var(--v-border-color),.12);border-radius:5px}.tcpt-analysis-priority-row b{font-size:12px}.tcpt-analysis-evidence{font-size:12px!important;line-height:1.8}.tcpt-analysis-details{margin-top:16px}
@media(max-width:760px){.tcpt-advice-grid{grid-template-columns:1fr}.tcpt-priority-summary>.v-input{max-width:none;flex-basis:100%}.tcpt-analysis-content{padding:0 12px 16px!important}.tcpt-analysis-heading{padding:12px}}
.tcpt-analysis-heading{background:rgba(var(--v-theme-primary),.1)}
.tcpt-analysis-priorities{padding:6px!important}
.tcpt-analysis-priorities .v-list-item{padding:14px 16px;border-radius:4px}
.tcpt-analysis-priorities .v-list-item:last-child{border-bottom:0}
.tcpt-analysis-priorities .v-list-item:nth-child(even){background:rgba(var(--v-theme-primary),.045)}
.tcpt-analysis-priorities .v-list-item:hover{background:rgba(var(--v-theme-primary),.075)}
.tcpt-analysis-priorities .tcpt-analysis-note{opacity:.8;font-size:12px}
.tcpt-analysis-evidence{opacity:.88}
.tcpt-priority-summary{padding:12px 14px;background:rgba(var(--v-theme-primary),.065);border:1px solid rgba(var(--v-theme-primary),.1);border-radius:5px}
.tcpt-priority-summary :deep(.v-field){background:rgb(var(--v-theme-surface))}
.tcpt-advice-tracking{padding:12px;margin:0 -4px -4px;border-top:0;background:rgba(var(--v-theme-primary),.055);border-radius:5px}
.tcpt-advice-tracking p{color:rgba(var(--v-theme-on-surface),.85)}
.tcpt-analysis-details :deep(.v-expansion-panel-title){background:rgba(var(--v-theme-primary),.065)}
@media(max-width:600px){.tcpt-analysis-priorities .v-list-item{padding:12px}.tcpt-priority-summary{padding:10px}}
.tcpt-analysis-priorities{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:0!important;background:transparent!important;border:0;align-items:stretch}
.tcpt-analysis-priorities .v-list-item,.tcpt-analysis-priorities .v-list-item:last-child{display:block;min-width:0;padding:14px;border:1px solid rgba(var(--v-border-color),.14);border-radius:5px;background:rgb(var(--v-theme-surface))}
.tcpt-analysis-priorities .v-list-item:nth-child(even){background:rgb(var(--v-theme-surface))}
.tcpt-analysis-priorities .v-list-item:hover{background:rgba(var(--v-theme-primary),.05);border-color:rgba(var(--v-theme-primary),.25)}
.tcpt-analysis-priorities-expanded{max-height:510px;overflow-y:auto;padding-right:6px!important}
.tcpt-analysis-priority-row{align-items:flex-start;gap:8px}.tcpt-analysis-priority-row>.v-spacer{display:none}
.tcpt-analysis-area-link{flex:1;min-width:0;line-height:1.6}.tcpt-analysis-area-link :deep(.v-btn__content){white-space:normal;overflow-wrap:anywhere}
.tcpt-analysis-priority-row>b{width:100%;padding:6px 8px;margin-top:2px;border-radius:5px;background:rgba(var(--v-theme-primary),.05);font-size:12px}
.tcpt-analysis-priorities .tcpt-analysis-note{min-height:38px;line-height:1.6}.tcpt-analysis-priorities .tcpt-analysis-evidence{padding-top:8px;border-top:1px solid rgba(var(--v-border-color),.1)}
@media(max-width:1050px){.tcpt-analysis-priorities{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.tcpt-analysis-priorities{grid-template-columns:1fr}.tcpt-analysis-priorities .tcpt-analysis-note{min-height:0}}
</style>
