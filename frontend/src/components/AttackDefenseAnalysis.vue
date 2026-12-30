<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { adAnalyze, type AdObjective } from '../utils/attack-defense-analysis'
import { adChange, adDifference, adPercent } from '../utils/attack-defense'
import { huuNumber as fmt } from '../utils/huu-tuyen'
import type { AdMetrics, AdSummary } from '../types/attack-defense'

const props = defineProps<{ modelValue: boolean; areas: AdSummary[]; current: AdMetrics; previous: AdMetrics; baseline: AdMetrics; scope: string; service: string; period: string; duplicate: boolean }>()
const emit = defineEmits<{ select: [key: string]; 'update:modelValue': [value: boolean] }>()
const dialogOpen = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const objective = ref<AdObjective>('retain'), expanded = ref(false)
const analysis = computed(() => adAnalyze(props.areas, props.current, props.previous, props.baseline))
const assessments = {
  'both-worse': { color: 'error', title: 'Tỷ lệ PTM giảm, tỷ lệ thanh lý hiện hữu tăng' },
  'retention-worse': { color: 'warning', title: 'Tỷ lệ PTM không giảm, nhưng giữ chân đang yếu đi' },
  'growth-worse': { color: 'warning', title: 'Giữ chân không xấu hơn, nhưng tỷ lệ PTM giảm' },
  stable: { color: 'success', title: 'Cả hai tỷ lệ không xấu hơn kỳ trước' },
  unavailable: { color: 'info', title: 'Chưa đủ dữ liệu để kết luận xu hướng hai kỳ' },
}
const focused = computed(() => analysis.value[objective.value])
const entries = computed(() => expanded.value ? focused.value.entries : focused.value.entries.slice(0, 3))
const objectives = [
  { value: 'retain' as const, title: 'Giữ chân', icon: 'mdi-shield-account-outline', color: 'warning' },
  { value: 'grow' as const, title: 'Phát triển mới', icon: 'mdi-account-plus-outline', color: 'primary' },
]
const trends = computed(() => [
  { title: 'Phát triển mới', now: props.current.developed, before: props.previous.developed, delta: adDifference(props.current.attack, props.previous.attack), favorable: true },
  { title: 'Thanh lý hiện hữu', now: props.current.existingTerminated, before: props.previous.existingTerminated, delta: adDifference(props.current.churn, props.previous.churn), favorable: false },
])
const steps = computed(() => objective.value === 'retain' ? [
  'Rà soát các trường hợp thanh lý tại khu vực ưu tiên; xác minh lý do rời mạng.',
  'Đối chiếu phản ánh chất lượng và lịch sử chăm sóc; phối hợp KT/KD/AM xử lý vấn đề được xác nhận.',
  'Theo dõi tập hiện hữu có rủi ro để phòng ngừa rời mạng trong kỳ tiếp theo.',
] : [
  'Rà soát nguồn khách hàng và những hồ sơ còn chưa hoàn tất tại khu vực ưu tiên.',
  'Kiểm tra nhu cầu, điều kiện hạ tầng và tiến độ tiếp cận để xác định việc có thể thúc đẩy.',
  'Đối chiếu khoảng thiếu PTM bên trên để đề xuất mục tiêu và theo dõi kết quả.',
])
const drivers = computed(() => [
  { title: 'Khu vực tăng thanh lý hiện hữu nhiều nhất', data: analysis.value.churnIncrease },
  { title: 'Khu vực giảm PTM nhiều nhất', data: analysis.value.developmentDrop },
])
watch(objective, () => { expanded.value = false })
watch(() => props.areas, () => { expanded.value = false })
watch(() => props.modelValue, open => {
  if (!open) return
  expanded.value = false
  objective.value = analysis.value.assessment === 'growth-worse' || (!analysis.value.retain.entries.length && analysis.value.grow.entries.length) ? 'grow' : 'retain'
})
function selectArea(key: string) { dialogOpen.value = false; emit('select', key) }
</script>

<template>
  <v-dialog v-model="dialogOpen" max-width="1080" scrollable>
    <v-card class="tcpt-panel tcpt-analysis" elevation="0">
      <v-card-title class="tcpt-analysis-heading">
        <v-avatar color="primary" variant="tonal" rounded="sm" size="36"><v-icon icon="mdi-chart-box-outline" /></v-avatar>
        <div><h3>Phân tích điều hành</h3><p>{{ scope }} · {{ service }}</p><p>{{ period }} · {{ fmt(areas.length) }} khu vực</p></div>
        <v-spacer /><v-btn icon="mdi-close" size="small" variant="text" aria-label="Đóng phân tích điều hành" @click="dialogOpen = false" />
      </v-card-title>
      <v-card-text class="tcpt-analysis-content">
        <v-alert v-if="duplicate" type="warning" variant="tonal">Nguồn có khóa khu vực trùng. Cần đối chiếu trước khi phân tích định lượng.</v-alert>
        <template v-else>
          <section class="tcpt-analysis-section">
            <h4><span>1</span>Điểm cần chú ý</h4>
            <div class="tcpt-analysis-conclusion"><v-icon icon="mdi-lightbulb-on-outline" :color="assessments[analysis.assessment].color" size="20" /><strong>{{ assessments[analysis.assessment].title }}</strong></div>
            <v-row dense><v-col v-for="trend in trends" :key="trend.title" cols="12" sm="6">
              <div class="tcpt-analysis-trend"><span>{{ trend.title }} · Kỳ trước → kỳ này</span><div><strong>{{ fmt(trend.before) }}</strong><v-icon icon="mdi-arrow-right" size="16" /><strong>{{ fmt(trend.now) }}</strong><small>thuê bao</small></div><p :class="trend.delta == null || trend.delta === 0 ? '' : (trend.delta > 0) === trend.favorable ? 'text-success' : 'text-error'">Tỷ lệ {{ adChange(trend.delta) }} so với kỳ trước</p></div>
            </v-col></v-row>
          </section>
          <section class="tcpt-analysis-section">
            <h4><span>2</span>Mức cải thiện để trở lại tỷ lệ kỳ trước</h4>
            <v-row dense>
              <v-col cols="12" sm="6"><div class="tcpt-analysis-target"><span>Phát triển mới</span><template v-if="analysis.previousTargets.grow"><strong>{{ analysis.previousTargets.grow.gap ? `Thêm ${fmt(analysis.previousTargets.grow.gap)} thuê bao` : 'Đã đạt mức kỳ trước' }}</strong><small v-if="analysis.previousTargets.grow.gap">Mốc PTM tối thiểu {{ fmt(analysis.previousTargets.grow.limit) }} trên quy mô hiện hữu kỳ này.</small></template><strong v-else>Chưa đủ dữ liệu</strong></div></v-col>
              <v-col cols="12" sm="6"><div class="tcpt-analysis-target"><span>Giữ chân</span><template v-if="analysis.previousTargets.retain"><strong>{{ analysis.previousTargets.retain.gap ? `TL cao hơn mốc ${fmt(analysis.previousTargets.retain.gap)} thuê bao` : 'Đã đạt mức kỳ trước' }}</strong><small v-if="analysis.previousTargets.retain.gap">Mốc TL hiện hữu tối đa {{ fmt(analysis.previousTargets.retain.limit) }} trên quy mô hiện hữu kỳ này.</small></template><strong v-else>Chưa đủ dữ liệu</strong></div></v-col>
            </v-row>
            <p class="tcpt-analysis-note">Đây là kịch bản tham chiếu, không phải kế hoạch giao. Thanh lý đã phát sinh không được coi là có thể thu hồi.</p>
          </section>
          <section class="tcpt-analysis-section">
            <div class="tcpt-analysis-priority-heading"><h4><span>3</span>Việc nên làm trước</h4><div class="tcpt-analysis-objectives" role="group" aria-label="Trọng tâm phân tích"><v-btn v-for="choice in objectives" :key="choice.value" :variant="objective === choice.value ? 'tonal' : 'text'" :color="choice.color" :prepend-icon="choice.icon" size="small" :aria-pressed="objective === choice.value" @click="objective = choice.value">{{ choice.title }} ({{ fmt(analysis[choice.value].entries.length) }})</v-btn></div></div>
            <p v-if="focused.entries.length && areas.length > 1" class="tcpt-analysis-note">Ưu tiên theo số thuê bao {{ objective === 'retain' ? 'TL vượt mốc' : 'PTM còn thiếu' }} so với BQ tỉnh cùng dịch vụ.</p>
            <v-list v-if="entries.length" bg-color="transparent" class="tcpt-analysis-priorities" :class="{ 'tcpt-analysis-priorities-expanded': expanded }">
              <v-list-item v-for="(entry, index) in entries" :key="entry.item.key">
                <div class="tcpt-analysis-priority-row"><v-chip v-if="areas.length > 1" label size="x-small" color="primary">{{ index + 1 }}</v-chip><v-btn variant="text" color="primary" size="small" class="tcpt-analysis-area-link" @click="selectArea(entry.item.key)">{{ entry.item.name }}</v-btn><v-spacer /><b :class="objective === 'retain' ? 'text-warning' : 'text-primary'">{{ objective === 'retain' ? 'TL vượt mốc' : 'PTM còn thiếu' }} {{ fmt(entry.gap) }} thuê bao</b></div>
                <p v-if="areas.length > 1" class="tcpt-analysis-note">{{ entry.item.unitName }}</p>
                <p class="tcpt-analysis-evidence">{{ objective === 'retain' ? 'TL hiện hữu' : 'PTM' }} {{ fmt(entry.actual) }} / {{ fmt(entry.existing) }} thuê bao · {{ adPercent(entry.rate) }} so với BQ tỉnh {{ adPercent(entry.reference) }} · Mốc {{ objective === 'retain' ? 'tối đa' : 'tối thiểu' }} {{ fmt(entry.limit) }} thuê bao</p>
              </v-list-item>
            </v-list>
            <p v-else class="tcpt-analysis-note">{{ focused.assessed ? 'Chưa có khu vực yếu hơn BQ tỉnh ở chỉ số này. Tiếp tục theo dõi diễn biến so với kỳ trước.' : 'Chưa đủ dữ liệu hợp lệ để xác định khu vực ưu tiên.' }}</p>
            <p v-if="focused.excluded" class="tcpt-analysis-note">{{ fmt(focused.excluded) }} khu vực chưa đủ điều kiện đánh giá.</p>
            <div v-if="focused.entries.length > 3" class="text-center"><v-btn variant="text" color="primary" size="small" @click="expanded = !expanded">{{ expanded ? 'Thu gọn' : `Xem tất cả (${fmt(focused.entries.length)})` }}</v-btn></div>
            <div v-if="focused.entries.length" class="tcpt-analysis-actions"><strong>Hướng kiểm tra và xử lý</strong><p v-for="(step, index) in steps" :key="step"><v-icon :icon="`mdi-numeric-${index + 1}-circle-outline`" color="primary" size="18" /><span>{{ step }}</span></p></div>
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
</style>
