<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { HrColumn, HrKind, HrReport, HrRow, HrValue } from '../../types/hr'
import { hrFormat } from '../../utils/hr'

const props = defineProps<{ report: HrReport | null; loading: boolean; mode: 'training' | HrKind }>()
const page = defineModel<number>('page', { required: true })
const pageSize = defineModel<number>('pageSize', { required: true })
const search = defineModel<string>('search', { required: true })
const selected = ref<HrRow | null>(null)
const selectedColumns = ref<HrColumn[]>([])
const open = computed({ get: () => !!selected.value, set: (value: boolean) => { if (!value) selected.value = null } })
const keys = computed(() => props.mode === 'training' ? ['code', 'name', 'unit', 'position', 'status', 'attempts', 'score']
  : props.mode === 'probation' ? ['code', 'name', 'unit', 'position', 'category', 'contractDate', 'left', 'mentorCost']
  : ['code', 'name', 'unit', 'team', 'position', 'category', props.mode === 'collaborator' ? 'joinedUnit' : 'joinedVnpt'])
const columns = computed(() => keys.value.flatMap(key => props.report?.columns.filter(column => column.key === key) ?? []))
const headers = computed(() => [{ title: 'STT', key: 'index', width: 60, sortable: false }, ...columns.value.map(column => ({ title: column.title, key: column.key,
  align: column.format === 'money' || column.format === 'number' ? 'end' as const : 'start' as const,
  width: column.key === 'name' ? 220 : column.key === 'unit' || column.key === 'position' ? 240 : 150, sortable: false }))])
const basic = computed(() => selectedColumns.value.filter(column => !column.key.startsWith('salary')))
const salaries = computed(() => selectedColumns.value.filter(column => column.key.startsWith('salary')))
const initials = computed(() => {
  const words = String(selected.value?.name || '').trim().split(/\s+/).filter(Boolean)
  return words.length ? `${words[0]?.[0] ?? ''}${words.length > 1 ? words.at(-1)?.[0] ?? '' : ''}`.toLocaleUpperCase('vi') : ''
})
const profileBadge = computed(() => {
  const column = selectedColumns.value.find(column => column.key === 'category') ?? selectedColumns.value.find(column => column.key === 'status')
  const value = column ? selected.value?.[column.key] : null
  return column && value ? { label: hrFormat(value, column), color: value === 'DAT' ? 'success' : value === 'KHONG_DAT' ? 'error'
    : column.key === 'status' && selected.value?.attempts === 0 ? '#B78038' : column.key === 'status' && selected.value?.attempts === 1 ? 'success' : 'primary' } : null
})
const sections = computed(() => {
  const definitions = [
    { title: 'Thông tin cá nhân', icon: 'mdi-account-outline', keys: ['code', 'name', 'birthDate', 'gender', 'account', 'email', 'phone'] },
    { title: 'Trình độ & chuyên môn', icon: 'mdi-school-outline', keys: ['qualification', 'major', 'educationMode'] },
    { title: 'Đơn vị & vị trí công việc', icon: 'mdi-office-building-outline', keys: ['unit', 'team', 'position', 'job', 'jobCode', 'workforce', 'workforceGroup', 'grade', 'additionalPosition', 'collaboratorType', 'laborType', 'currentPosition', 'currentUnit'] },
    { title: 'Tuyển dụng & quá trình công tác', icon: 'mdi-briefcase-clock-outline', keys: ['category', 'joinedUnit', 'joinedVnpt', 'returnDate', 'transferDate', 'transferUnit', 'recordMonth', 'contractDate', 'left', 'reason', 'leftMonth'] },
    { title: 'Thông tin bài thi', icon: 'mdi-clipboard-text-outline', keys: ['exam', 'period', 'group', 'status', 'attempts', 'score'] },
    { title: 'Quá trình học việc', icon: 'mdi-account-school-outline', keys: ['trainingProcess', 'afterTraining', 'mentorCost', 'note'] },
  ]
  const covered = new Set(definitions.flatMap(section => section.keys))
  const groups = definitions.map(section => ({ ...section, columns: section.keys.flatMap(key => basic.value.filter(column => column.key === key)) })).filter(section => section.columns.length)
  const rest = basic.value.filter(column => !covered.has(column.key))
  if (rest.length) groups.push({ title: 'Thông tin khác', icon: 'mdi-information-outline', keys: [], columns: rest })
  return groups
})
function details(item: HrRow) { selectedColumns.value = props.report?.columns ?? []; selected.value = item }
function clickRow(_event: Event, row: { item: HrRow }) { details(row.item) }
watch(() => props.loading, value => { if (value) selected.value = null })
</script>

<template>
  <v-card class="hr-panel" elevation="0">
    <div class="hr-table-toolbar"><h3>Danh sách {{ mode === 'training' ? 'nhân viên tham gia' : mode === 'probation' ? 'học việc' : mode === 'collaborator' ? 'cộng tác viên' : 'nhân viên chính thức' }}</h3><v-text-field v-model="search" label="Tìm mã, họ tên, chức danh" prepend-inner-icon="mdi-magnify" clearable hide-details variant="outlined" density="compact" @click:clear="search = ''" /></div>
    <v-data-table-server v-model:page="page" v-model:items-per-page="pageSize" class="hr-table hr-employee-table" :headers="headers" :items="report?.rows ?? []" :items-length="report?.total ?? 0" :loading="loading" :items-per-page-options="[20, 50, 100, 200, 500]" items-per-page-text="Số dòng mỗi trang" no-data-text="Chưa có dữ liệu phù hợp bộ lọc" loading-text="Đang lấy dữ liệu…" density="comfortable" fixed-header height="540" item-value="id" @click:row="clickRow">
      <template #item.index="{ index }">{{ ((report?.page ?? page) - 1) * (report?.pageSize ?? pageSize) + index + 1 }}</template>
      <template #item.name="{ item }"><v-btn class="name-button" variant="text" color="primary" size="small" @click.stop="details(item)">{{ item.name || 'Chưa có tên' }}</v-btn></template>
      <template v-for="column in columns.filter(item => item.key !== 'name')" :key="column.key" #[`item.${column.key}`]="{ value }"><v-chip v-if="column.key === 'category' && (value === 'DAT' || value === 'KHONG_DAT')" :color="value === 'DAT' ? 'success' : 'error'" size="small" variant="tonal">{{ hrFormat(value as HrValue, column) }}</v-chip><span v-else>{{ hrFormat(value as HrValue, column) }}</span></template>
    </v-data-table-server>
  </v-card>
  <v-dialog v-model="open" max-width="1100" scrollable aria-labelledby="hr-profile-title">
    <v-card class="hr-panel hr-profile">
      <v-card-title class="profile-header">
        <v-avatar color="primary" variant="tonal" rounded="lg" size="54" class="profile-avatar"><span v-if="initials">{{ initials }}</span><v-icon v-else icon="mdi-account-outline" /></v-avatar>
        <div class="profile-heading"><div class="profile-eyebrow">{{ mode === 'training' ? 'THÔNG TIN ĐÀO TẠO' : mode === 'probation' ? 'HỒ SƠ HỌC VIỆC' : 'HỒ SƠ NHÂN SỰ' }}</div><h2 id="hr-profile-title">{{ selected?.name || 'Thông tin nhân viên' }}</h2><div class="profile-meta"><span v-if="selected?.code" class="profile-code">{{ selected.code }}</span><v-chip v-if="profileBadge" :color="profileBadge.color" variant="tonal" size="small">{{ profileBadge.label }}</v-chip></div></div>
        <v-btn icon="mdi-close" variant="text" size="small" class="profile-close" aria-label="Đóng thông tin nhân viên" @click="open = false" />
      </v-card-title>
      <v-card-text class="profile-body">
        <v-row dense>
          <v-col v-for="section in sections" :key="section.title" cols="12" md="6">
            <v-card class="profile-section" elevation="0">
              <div class="profile-section-title"><v-icon :icon="section.icon" size="19" color="primary" /><h3>{{ section.title }}</h3></div>
              <v-row dense>
                <v-col v-for="column in section.columns" :key="column.key" cols="12" :sm="['trainingProcess', 'afterTraining', 'note', 'reason'].includes(column.key) ? 12 : 6" class="profile-field"><div class="hr-detail-label">{{ column.title }}{{ column.format === 'money' ? ' (đồng)' : '' }}</div><div class="hr-detail-value" :class="{ 'profile-empty': selected?.[column.key] == null || selected?.[column.key] === '' }"><v-chip v-if="column.key === 'category' && profileBadge" :color="profileBadge.color" variant="tonal" size="small">{{ hrFormat(selected?.[column.key], column) }}</v-chip><span v-else>{{ hrFormat(selected?.[column.key], column) }}</span></div></v-col>
              </v-row>
            </v-card>
          </v-col>
        </v-row>
        <v-expansion-panels v-if="salaries.length" class="mt-3 profile-salaries" variant="accordion">
          <v-expansion-panel elevation="0">
            <v-expansion-panel-title class="salary-header"><v-avatar color="primary" variant="tonal" rounded size="30" class="mr-3"><v-icon icon="mdi-cash-multiple" size="18" /></v-avatar><span class="salary-title">Lương theo tháng</span><v-chip color="primary" variant="tonal" size="x-small" class="ml-3">VNĐ</v-chip></v-expansion-panel-title>
            <v-expansion-panel-text class="salary-content">
              <v-row dense class="salary-grid">
                <v-col v-for="column in salaries" :key="column.key" cols="6" sm="4" md="3">
                  <v-sheet class="salary-tile" :class="{ 'salary-tile-filled': typeof selected?.[column.key] === 'number' && Number(selected[column.key]) > 0 }">
                    <div class="salary-month"><v-icon icon="mdi-calendar-blank-outline" size="14" /><span>{{ column.title.replace(/^Lương\s+/i, '') }}</span></div>
                    <div class="salary-amount" :class="{ 'salary-amount-empty': selected?.[column.key] == null || selected?.[column.key] === '' }"><span>{{ hrFormat(selected?.[column.key], column) }}</span><small v-if="selected?.[column.key] != null && selected?.[column.key] !== ''">đ</small></div>
                  </v-sheet>
                </v-col>
              </v-row>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </v-card-text>
      <v-divider /><v-card-actions class="profile-footer"><v-spacer /><v-btn color="primary" variant="tonal" @click="open = false">Đóng</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.name-button{font-size:12px;font-weight:700;justify-content:flex-start;padding:0 4px;white-space:normal;height:auto;min-height:32px;max-width:210px;text-align:left}.name-button :deep(.v-btn__content){white-space:normal;line-height:1.6}.hr-employee-table :deep(table){min-width:1250px}.hr-employee-table :deep(th:nth-child(1)),.hr-employee-table :deep(td:nth-child(1)){text-align:center!important;width:60px}
/* Column cells stay below every fixed header when scrolling vertically. */
.hr-employee-table :deep(tbody td:nth-child(2)){position:sticky;left:0;z-index:1;background:rgb(var(--v-theme-surface))!important}
.hr-employee-table :deep(thead th){position:sticky;top:0;z-index:3}
.hr-employee-table :deep(thead th:nth-child(2)){left:0;z-index:4}
.hr-profile .v-btn{text-transform:none;letter-spacing:0}
.profile-header{display:flex;align-items:center;gap:16px;padding:20px 22px!important;white-space:normal;background:linear-gradient(110deg,rgba(var(--v-theme-primary),.12),rgba(var(--v-theme-primary),.035));border-bottom:1px solid rgba(var(--v-theme-primary),.14)}
.profile-avatar{flex:none;font-size:20px;font-weight:800;border-radius:5px!important}.profile-heading{flex:1;min-width:0}.profile-eyebrow{font-size:10px;font-weight:800;letter-spacing:.1em;color:rgb(var(--v-theme-primary));margin-bottom:4px}.profile-heading h2{font-size:22px;line-height:1.4;font-weight:800;overflow-wrap:anywhere}.profile-meta{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:7px}.profile-code{font-size:12px;font-weight:700;color:rgba(var(--v-theme-on-surface),.65);font-variant-numeric:tabular-nums}.profile-meta :deep(.v-chip){font-size:11px;font-weight:700}.profile-close{align-self:flex-start;flex:none}
.profile-body{padding:16px!important;background:rgba(var(--v-theme-primary),.025)}.profile-section{height:100%;padding:14px 16px;border:1px solid rgba(var(--v-border-color),.12);border-radius:5px!important;box-shadow:0 2px 8px rgba(18,48,70,.055)!important}.profile-section-title{display:flex;align-items:center;gap:8px;padding-bottom:12px;margin-bottom:4px;border-bottom:1px solid rgba(var(--v-border-color),.1)}.profile-section-title h3{font-size:13px;font-weight:750;color:rgb(var(--v-theme-primary))}.profile-field{padding:10px 6px!important}.hr-profile .hr-detail-label{font-size:11px;font-weight:500;opacity:.65;margin-bottom:5px}.hr-profile .hr-detail-value{font-size:13px;font-weight:650;line-height:1.7;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.hr-profile .profile-empty{opacity:.4;font-weight:400}.profile-salaries{border:1px solid rgba(var(--v-border-color),.12);border-radius:5px!important;box-shadow:0 2px 8px rgba(18,48,70,.055)}.profile-footer{padding:10px 20px!important}
.salary-header{background:rgba(var(--v-theme-primary),.045);min-height:58px!important;padding:12px 16px!important}.salary-title{font-size:14px;font-weight:750;color:rgb(var(--v-theme-primary))}.salary-content :deep(.v-expansion-panel-text__wrapper){padding:12px 16px 16px}.salary-tile{height:100%;padding:10px 12px;border:1px solid rgba(var(--v-border-color),.1);border-radius:5px;background:rgba(var(--v-theme-primary),.025);box-shadow:0 2px 5px rgba(18,48,70,.035)}.salary-month{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:650;color:rgba(var(--v-theme-on-surface),.65);text-transform:capitalize}.salary-month .v-icon{opacity:.7}.salary-amount{display:flex;align-items:baseline;flex-wrap:wrap;gap:5px;margin-top:7px;font-size:19px;line-height:1.4;font-weight:750;font-variant-numeric:tabular-nums;color:rgba(var(--v-theme-on-surface),.72);overflow-wrap:anywhere}.salary-amount small{font-size:11px;font-weight:500;opacity:.6}.salary-tile-filled{border-color:rgba(var(--v-theme-primary),.22);background:rgba(var(--v-theme-primary),.065)}.salary-tile-filled .salary-amount{color:rgb(var(--v-theme-primary))}.salary-amount-empty{font-weight:500;opacity:.4}
@media(max-width:600px){.profile-header{padding:16px!important;gap:10px}.profile-heading h2{font-size:19px}.profile-avatar{width:44px!important;height:44px!important;font-size:17px}.profile-body{padding:10px!important}.profile-section{padding:12px}.profile-field{padding:7px 6px!important}}
</style>
