<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { hrImportApi, importError, type ImportSource, type ImportPreview, type ImportResult, type ImportRow } from '../api/hr-import.api'
import { hrNumber } from '../utils/hr'
import '../styles/hr.css'

const sources = ref<ImportSource[]>([]), loading = ref(false), error = ref(''), downloading = ref('')
const open = ref(false), source = ref<ImportSource | null>(null), file = ref<File | null>(null), checking = ref(false), importing = ref(false), modalError = ref('')
const preview = ref<ImportPreview | null>(null), result = ref<ImportResult | null>(null), mode = ref<'skip' | 'update'>('skip'), consent = ref(false)
const rowFilter = ref('all'), page = ref(1), selectedRow = ref<ImportRow | null>(null)
const busy = computed(() => checking.value || importing.value)
const icons = { training: 'mdi-school-outline', official: 'mdi-account-tie-outline', collaborator: 'mdi-account-group-outline', probation: 'mdi-account-school-outline' }
const descriptions = { training: 'Danh sách nhân viên tham gia, trạng thái và điểm bài thi.', official: 'Hồ sơ nhân viên chính thức, tuyển mới và điều động đến.', collaborator: 'Hồ sơ cộng tác viên, trình độ và vị trí công việc.', probation: 'Kết quả học việc, quá trình công tác và lương theo tháng.' }
const statuses = { valid: { title: 'Thêm mới', color: 'success' }, existing: { title: 'Đã tồn tại', color: 'warning' }, invalid: { title: 'Lỗi dữ liệu', color: 'error' }, inserted: { title: 'Đã thêm', color: 'success' }, updated: { title: 'Đã cập nhật', color: 'primary' }, skipped: { title: 'Đã bỏ qua', color: 'warning' }, error: { title: 'Chưa nhập', color: 'error' } }
const counts = computed(() => result.value ? [
  { label: 'Đã thêm', value: result.value.inserted, color: 'success' }, { label: 'Đã cập nhật', value: result.value.updated, color: 'primary' },
  { label: 'Bỏ qua', value: result.value.skipped, color: 'warning' }, { label: 'Chưa nhập / lỗi', value: result.value.failed, color: 'error' },
] : [
  { label: 'Tổng số dòng', value: preview.value?.total ?? 0, color: 'primary' }, { label: 'Dòng hợp lệ', value: preview.value?.valid ?? 0, color: 'success' },
  { label: 'Đã tồn tại', value: preview.value?.existing ?? 0, color: 'warning' }, { label: 'Dòng lỗi', value: preview.value?.invalid ?? 0, color: 'error' },
])
const planned = computed(() => !preview.value ? 0 : mode.value === 'update' ? preview.value.valid : preview.value.valid - preview.value.existing)
const displayedRows = computed(() => {
  const outcomes = new Map(result.value?.rows.map(row => [row.rowNumber, row]))
  return (preview.value?.rows ?? []).map(row => { const outcome = outcomes.get(row.rowNumber); const state: keyof typeof statuses = outcome?.status ?? (row.errors.length ? 'invalid' : row.exists ? 'existing' : 'valid'); return { ...row, state, message: outcome?.message ?? [...row.errors, ...row.warnings].join('; ') } })
    .filter(row => rowFilter.value === 'all' || rowFilter.value === 'issues' && (row.errors.length || row.state === 'error') || rowFilter.value === 'existing' && (row.exists || row.state === 'skipped' || row.state === 'updated'))
})
const tableHeaders = computed(() => [
  { title: 'Dòng Excel', key: 'rowNumber', width: 95, sortable: false }, { title: 'Kết quả', key: 'state', width: 140, sortable: false },
  ...(['MA_HRM', 'MA_NV', 'TEN_NV', 'TEN_NV_MOI', 'TEN_PHONG', 'TEN_DV', 'BAI_THI', 'THANG_HOCVIEC'].filter(name => preview.value?.columns.some(column => column.name === name))).map(name => ({ title: name, key: `values.${name}`, width: name.startsWith('TEN_') || name === 'BAI_THI' ? 240 : 150, sortable: false })),
  { title: 'Lỗi / Ghi chú', key: 'message', width: 400, sortable: false },
])
async function load() {
  loading.value = true; error.value = ''
  try { sources.value = await hrImportApi.options() } catch (cause) { error.value = importError(cause) } finally { loading.value = false }
}
function begin(item: ImportSource) {
  source.value = item; file.value = null; preview.value = null; result.value = null; mode.value = 'skip'; modalError.value = ''; rowFilter.value = 'all'; page.value = 1; consent.value = false; open.value = true
}
function resetPreview() { preview.value = null; result.value = null; modalError.value = ''; consent.value = false; page.value = 1 }
async function download(item: ImportSource) {
  if (downloading.value) return
  downloading.value = item.kind; error.value = ''
  try { await hrImportApi.template(item.kind) } catch (cause) { error.value = importError(cause) } finally { downloading.value = '' }
}
async function check() {
  if (!file.value || !source.value || busy.value) return
  resetPreview()
  if (file.value.size > 5 * 1024 * 1024 || !/\.xlsx$/i.test(file.value.name)) { modalError.value = 'Chọn file .xlsx tối đa 5 MiB.'; return }
  checking.value = true
  try { preview.value = await hrImportApi.preview(source.value.kind, file.value) } catch (cause) { modalError.value = importError(cause) } finally { checking.value = false }
}
async function commit() {
  if (!preview.value || !consent.value || busy.value || result.value || !preview.value.valid) return
  importing.value = true; modalError.value = ''
  try { result.value = await hrImportApi.commit(preview.value.previewId, mode.value); rowFilter.value = result.value.failed ? 'issues' : 'all'; page.value = 1 }
  catch (cause) { modalError.value = importError(cause) } finally { importing.value = false }
}
function inspect(_event: Event, row: { item: ImportRow }) { selectedRow.value = row.item }
watch(mode, () => { consent.value = false })
onMounted(load)
</script>

<template>
  <v-container fluid class="hr-page"><v-card class="hr-panel" elevation="0">
    <div class="hr-heading"><v-icon icon="mdi-file-upload-outline" size="25" /><h1>NHẬP DỮ LIỆU ĐÀO TẠO & TUYỂN DỤNG</h1></div>
    <div class="hr-content py-5">
      <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}<v-btn size="small" variant="text" @click="load">Thử lại</v-btn></v-alert>
      <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-4" />
      <p class="upload-intro">Chọn loại dữ liệu, tải mẫu và điền thông tin. File sẽ được kiểm tra trước khi bạn xác nhận nhập vào hệ thống.</p>
      <v-row><v-col v-for="item in sources" :key="item.kind" cols="12" md="6"><v-card class="hr-panel upload-source" elevation="0">
        <div class="d-flex align-center ga-3"><v-avatar color="primary" variant="tonal" rounded size="46"><v-icon :icon="icons[item.kind]" size="25" /></v-avatar><div><h2>{{ item.title }}</h2><p>{{ item.headers.length }} cột dữ liệu</p></div></div>
        <p class="source-description">{{ descriptions[item.kind] }}</p><div class="source-table">{{ item.table }}</div>
        <div class="d-flex flex-wrap ga-2 mt-4"><v-btn color="primary" prepend-icon="mdi-upload" @click="begin(item)">Nhập Excel</v-btn><v-btn color="success" variant="tonal" prepend-icon="mdi-microsoft-excel" :loading="downloading === item.kind" :disabled="!!downloading && downloading !== item.kind" @click="download(item)">Tải file mẫu</v-btn></div>
      </v-card></v-col></v-row>
      <v-alert type="info" variant="tonal" density="compact" class="mt-5">File mẫu không có dữ liệu nhân viên. Chỉ nhập file .xlsx, tối đa 5 MiB và 10.000 dòng. Hệ thống không tự xóa các hồ sơ khác trong bảng.</v-alert>
    </div>
  </v-card></v-container>

  <v-dialog v-model="open" max-width="1480" scrollable :persistent="busy">
    <v-card class="hr-panel import-dialog">
      <v-card-title class="import-dialog-header"><v-avatar color="primary" variant="tonal" rounded size="40"><v-icon icon="mdi-file-excel-outline" /></v-avatar><div><h2>Nhập Excel · {{ source?.title }}</h2><p>{{ source?.table }}</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" size="small" :disabled="busy" aria-label="Đóng nhập Excel" @click="open = false" /></v-card-title>
      <v-card-text class="import-dialog-body">
        <div class="d-flex flex-wrap align-center ga-3 mb-4"><v-file-input v-model="file" label="Chọn file Excel" accept=".xlsx" prepend-icon="" prepend-inner-icon="mdi-paperclip" show-size variant="outlined" density="compact" hide-details :disabled="busy || !!result" class="import-file" @update:model-value="resetPreview" /><v-btn color="primary" prepend-icon="mdi-file-check-outline" :loading="checking" :disabled="!file || busy || !!result" @click="check">Kiểm tra dữ liệu</v-btn></div>
        <v-alert v-if="modalError" type="error" variant="tonal" class="mb-4">{{ modalError }}</v-alert>
        <v-alert v-if="!preview && !checking" type="info" variant="tonal" density="compact">Bước 1: Chọn file → Bước 2: Kiểm tra và xem trước → Bước 3: Xác nhận import.</v-alert>
        <v-progress-linear v-if="checking || importing" indeterminate color="primary" class="mb-4" />
        <template v-if="preview">
          <v-row class="mb-3"><v-col v-for="item in counts" :key="item.label" cols="6" md="3"><v-card class="hr-panel hr-metric import-metric" elevation="0"><small>{{ item.label }}</small><strong :class="`text-${item.color}`">{{ hrNumber(item.value) }}</strong></v-card></v-col></v-row>
          <v-alert v-if="result" :type="result.failed ? 'warning' : 'success'" variant="tonal" class="mb-3">Đã xử lý {{ hrNumber(result.total) }} dòng: thêm {{ hrNumber(result.inserted) }}, cập nhật {{ hrNumber(result.updated) }}, bỏ qua {{ hrNumber(result.skipped) }}, chưa nhập {{ hrNumber(result.failed) }}. Có thể chọn từng dòng để xem chi tiết.</v-alert>
          <template v-else>
            <div class="d-flex align-center flex-wrap ga-3 mb-3"><span class="text-body-2 font-weight-bold">Hồ sơ đã tồn tại:</span><v-btn-toggle v-model="mode" mandatory divided color="primary" variant="outlined" density="compact" :disabled="busy"><v-btn value="skip">Bỏ qua</v-btn><v-btn value="update">Cập nhật</v-btn></v-btn-toggle><span class="text-caption">Dự kiến ghi {{ hrNumber(planned) }} dòng · Kiểm tra lại khóa khi import</span></div>
            <v-alert v-if="mode === 'update'" type="warning" variant="tonal" density="compact" class="mb-3">Cập nhật toàn bộ cột của hồ sơ trùng theo file; ô trống sẽ ghi NULL. Không xóa các hồ sơ khác.</v-alert>
            <v-alert v-if="preview.invalid" type="warning" variant="tonal" density="compact" class="mb-3">{{ hrNumber(preview.invalid) }} dòng lỗi sẽ không được nhập. Bạn có thể nhập các dòng hợp lệ hoặc sửa file rồi kiểm tra lại.</v-alert>
          </template>
          <div class="d-flex align-center flex-wrap ga-3 mb-2"><h3 class="text-subtitle-1 font-weight-bold">{{ result ? 'Kết quả theo dòng Excel' : 'Xem trước dữ liệu' }}</h3><v-spacer /><v-select v-model="rowFilter" :items="[{ title: 'Tất cả dòng', value: 'all' }, { title: 'Dòng lỗi', value: 'issues' }, { title: 'Đã tồn tại', value: 'existing' }]" label="Hiển thị" density="compact" variant="outlined" hide-details style="max-width:220px" @update:model-value="page = 1" /></div>
          <v-data-table v-model:page="page" class="hr-table import-preview-table" :headers="tableHeaders" :items="displayedRows" :items-per-page="20" :items-per-page-options="[20, 50, 100]" fixed-header height="330" density="compact" item-value="rowNumber" no-data-text="Không có dòng phù hợp" items-per-page-text="Số dòng mỗi trang" @click:row="inspect">
            <template #item.state="{ item }"><v-chip :color="statuses[item.state].color" variant="tonal" size="small">{{ statuses[item.state].title }}</v-chip></template>
            <template #item.message="{ item }"><span :class="{ 'text-error': item.errors.length || item.state === 'error' }">{{ item.message || '—' }}</span></template>
          </v-data-table>
          <v-checkbox v-if="!result" v-model="consent" :disabled="busy" density="compact" color="primary" hide-details :label="`Tôi đã xem dữ liệu và đồng ý ${mode === 'update' ? 'thêm/cập nhật' : 'thêm mới, bỏ qua hồ sơ trùng'}. Chỉ nhập các dòng hợp lệ.`" class="mt-3" />
        </template>
      </v-card-text>
      <v-divider /><v-card-actions class="px-5 py-3"><span v-if="preview && !result" class="text-caption">Bản kiểm tra có hiệu lực 15 phút.</span><v-spacer /><v-btn variant="text" :disabled="busy" @click="open = false">Đóng</v-btn><v-btn v-if="preview && !result" color="success" variant="flat" prepend-icon="mdi-database-import-outline" :loading="importing" :disabled="busy || !consent || !preview.valid" @click="commit">Import dữ liệu hợp lệ</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
  <v-dialog :model-value="!!selectedRow" max-width="1000" scrollable @update:model-value="!$event && (selectedRow = null)"><v-card class="hr-panel"><v-card-title class="d-flex align-center ga-2"><v-icon icon="mdi-table-eye" color="primary" />Dòng Excel {{ selectedRow?.rowNumber }}<v-spacer /><v-btn icon="mdi-close" size="small" variant="text" @click="selectedRow = null" /></v-card-title><v-divider /><v-card-text><v-alert v-if="selectedRow?.errors.length" type="error" variant="tonal" class="mb-4">{{ selectedRow.errors.join('; ') }}</v-alert><v-alert v-if="selectedRow?.warnings.length" type="warning" variant="tonal" class="mb-4">{{ selectedRow.warnings.join('; ') }}</v-alert><v-row><v-col v-for="column in preview?.columns ?? []" :key="column.name" cols="12" sm="6" md="4"><div class="hr-detail-label">{{ column.name }}</div><div class="hr-detail-value">{{ selectedRow?.values[column.name] ?? '—' }}</div></v-col></v-row></v-card-text></v-card></v-dialog>
</template>

<style scoped>
.upload-intro{font-size:13px;line-height:1.8;margin-bottom:20px;opacity:.75}.upload-source{height:100%;padding:20px;border-top:3px solid rgb(var(--v-theme-primary))}.upload-source h2{font-size:17px;font-weight:750}.upload-source p{font-size:12px;opacity:.65;margin-top:4px}.source-description{margin:18px 0 10px!important;line-height:1.7}.source-table{font-size:11px;font-weight:650;color:rgb(var(--v-theme-primary));overflow-wrap:anywhere}.import-dialog .v-btn{text-transform:none;letter-spacing:0}.import-dialog-header{display:flex;align-items:center;gap:12px;padding:18px 20px!important;background:rgba(var(--v-theme-primary),.08);white-space:normal}.import-dialog-header h2{font-size:19px;font-weight:750}.import-dialog-header p{font-size:11px;color:rgba(var(--v-theme-on-surface),.6);margin-top:5px}.import-dialog-body{padding:20px!important}.import-file{min-width:220px;flex:1}.import-metric{padding:12px 16px}.import-metric strong{font-size:23px}.import-preview-table :deep(table){min-width:1200px}.import-preview-table :deep(tbody tr){cursor:pointer}.import-preview-table :deep(td){white-space:normal;overflow-wrap:anywhere}.import-preview-table :deep(thead th){z-index:2}.import-dialog :deep(.v-btn-toggle){border-radius:5px;height:36px}.hr-detail-value{white-space:pre-wrap}
</style>
