<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { adPercent, adStatuses } from '../utils/attack-defense'
import { huuNumber as fmt } from '../utils/huu-tuyen'
import type { AdMetrics, AdStatus, AdSummary } from '../types/attack-defense'

const props = defineProps<{ items: AdSummary[]; baseline: AdMetrics }>()
const emit = defineEmits<{ select: [key: string] }>()
const statuses = ['good', 'grow', 'retain', 'critical'] as const
const groups = computed(() => statuses.map(status => ({ status, ...adStatuses[status], count: props.items.filter(item => item.status === status).length })))
const unknownCount = computed(() => props.items.filter(item => item.status === 'unknown').length)
const open = ref(false), search = ref(''), selected = ref<AdStatus>('good')
const selectedItems = computed(() => props.items.filter(item => item.status === selected.value).sort((a, b) => a.name.localeCompare(b.name, 'vi')))
const headers = [
  { title: 'Khu vực / đơn vị', key: 'name', width: 260 },
  { title: 'Hiện hữu', key: 'current.existing', align: 'end' as const, width: 110 },
  { title: 'PTM', key: 'current.developed', align: 'end' as const, width: 90 },
  { title: 'Tấn công', key: 'current.attack', align: 'end' as const, width: 110 },
  { title: 'TL hiện hữu', key: 'current.churn', align: 'end' as const, width: 120 },
  { title: 'Giữ chân', key: 'current.retention', align: 'end' as const, width: 110 },
]
function openGroup(status: AdStatus) {
  if (!props.items.some(item => item.status === status)) return
  selected.value = status; search.value = ''; open.value = true
}
function chooseRow(_event: unknown, data: { item: unknown }) {
  emit('select', (data.item as AdSummary).key); open.value = false
}
watch(() => props.items, () => { open.value = false; search.value = '' })
</script>

<template>
  <v-card class="tcpt-panel tcpt-groups-panel" elevation="0">
    <h3>Phân nhóm khu vực</h3><p class="tcpt-groups-caption">{{ fmt(items.length) }} khu vực · So với bình quân tỉnh cùng dịch vụ</p>
    <div class="tcpt-groups-baseline"><span>Tấn công BQ <b>{{ adPercent(baseline.attack) }}</b></span><span>TL hiện hữu BQ <b>{{ adPercent(baseline.churn) }}</b></span></div>
    <v-row dense class="tcpt-group-grid"><v-col v-for="group in groups" :key="group.status" cols="6">
      <v-card variant="flat" class="tcpt-group-tile" :style="{ '--tcpt-group-color': group.color }">
        <div class="tcpt-group-title"><v-icon :icon="group.icon" :color="group.color" size="20" /><strong>{{ group.title }}</strong></div>
        <div class="tcpt-group-count"><b>{{ fmt(group.count) }}</b><span>khu vực</span></div>
        <v-btn variant="text" :color="group.color" size="small" append-icon="mdi-chevron-right" :disabled="!group.count" :aria-label="`Xem ${group.count} khu vực ${group.title.toLowerCase()}`" @click="openGroup(group.status)">Xem danh sách</v-btn>
      </v-card>
    </v-col></v-row>
    <div class="tcpt-groups-footer"><v-btn v-if="unknownCount" size="small" variant="tonal" prepend-icon="mdi-information-outline" @click="openGroup('unknown')">{{ fmt(unknownCount) }} khu vực chưa đánh giá</v-btn><span v-else>Nhấn nhóm để xem danh sách và chọn khu vực.</span></div>
  </v-card>
  <v-dialog v-model="open" max-width="1020" scrollable><v-card class="tcpt-panel tcpt-group-dialog">
    <v-card-title class="tcpt-group-dialog-heading"><v-avatar :color="adStatuses[selected].color" variant="tonal" rounded="sm" size="38"><v-icon :icon="adStatuses[selected].icon" /></v-avatar><div><h3>{{ adStatuses[selected].title }}</h3><p>{{ fmt(selectedItems.length) }} khu vực · Chọn một dòng để xem báo cáo</p></div><v-spacer /><v-btn icon="mdi-close" variant="text" aria-label="Đóng danh sách khu vực" @click="open = false" /></v-card-title>
    <v-card-text><p class="tcpt-group-action">{{ adStatuses[selected].action }}</p><v-text-field v-model="search" label="Tìm khu vực hoặc đơn vị" prepend-inner-icon="mdi-magnify" clearable variant="outlined" density="compact" hide-details class="mb-4" />
      <v-data-table :key="selected" class="tcpt-group-table" :headers="headers" :items="selectedItems" :search="search ?? ''" item-value="key" :items-per-page="10" :items-per-page-options="[10, 20, 50]" hover @click:row="chooseRow">
        <template #item.name="{ item }"><strong>{{ item.name }}</strong><small>{{ item.unitName }}</small></template>
        <template #item.current.existing="{ item }"><strong>{{ fmt(item.current.existing) }}</strong></template>
        <template #item.current.developed="{ item }"><strong>{{ fmt(item.current.developed) }}</strong></template>
        <template v-for="field in ['attack', 'churn', 'retention'] as const" :key="field" #[`item.current.${field}`]="{ item }"><strong>{{ adPercent(item.current[field]) }}</strong></template>
      </v-data-table>
    </v-card-text>
  </v-card></v-dialog>
</template>

<style scoped>
.tcpt-groups-panel{height:100%;padding:20px 16px}.tcpt-groups-panel>h3{text-align:center;font-size:16px;font-weight:750}.tcpt-groups-caption{text-align:center;font-size:12px;opacity:.65;margin:6px 0 12px}.tcpt-groups-baseline{display:flex;justify-content:center;flex-wrap:wrap;gap:8px 20px;font-size:11px;padding:9px 12px;margin-bottom:12px;background:rgba(var(--v-theme-primary),.055);border-radius:5px}.tcpt-groups-baseline b{color:rgb(var(--v-theme-primary));margin-left:4px;font-variant-numeric:tabular-nums}.tcpt-group-tile{height:100%;padding:12px 14px;border:1px solid color-mix(in srgb,var(--tcpt-group-color) 24%,transparent);border-left:3px solid var(--tcpt-group-color);border-radius:5px!important;background:color-mix(in srgb,var(--tcpt-group-color) 4%,rgb(var(--v-theme-surface)))}.tcpt-group-title{display:flex;align-items:center;gap:7px}.tcpt-group-title strong{font-size:12px;font-weight:700}.tcpt-group-count{display:flex;align-items:baseline;gap:7px;margin:7px 0 1px}.tcpt-group-count>b{font-size:28px;line-height:1.2;font-weight:800;font-variant-numeric:tabular-nums}.tcpt-group-count>span{font-size:11px;opacity:.65}.tcpt-group-tile .v-btn{text-transform:none;letter-spacing:0;padding:0;min-width:0;height:27px;font-size:11px}.tcpt-groups-footer{min-height:28px;display:flex;justify-content:center;align-items:center;margin-top:8px;font-size:11px;opacity:.75}.tcpt-group-dialog-heading{display:flex;align-items:center;gap:12px;padding:16px 20px;white-space:normal;background:rgba(var(--v-theme-primary),.08);border-bottom:1px solid rgba(var(--v-border-color),.12)}.tcpt-group-dialog-heading h3{font-size:18px;font-weight:750}.tcpt-group-dialog-heading p{font-size:12px;opacity:.65;margin-top:3px}.tcpt-group-action{font-size:12px;line-height:1.7;margin:0 0 16px;opacity:.8}.tcpt-group-table :deep(table){min-width:800px}.tcpt-group-table :deep(thead th){background:#086fb7!important;color:#fff;font-size:12px;font-weight:700;text-align:center!important}.tcpt-group-table :deep(.v-data-table-header__content){justify-content:center}.tcpt-group-table :deep(tbody td){font-size:12px;font-variant-numeric:tabular-nums}.tcpt-group-table :deep(tbody tr:nth-child(even) td){background:rgba(var(--v-theme-primary),.025)}.tcpt-group-table small{display:block;font-size:11px;opacity:.65;margin-top:4px}@media(max-width:600px){.tcpt-group-tile{padding:10px}.tcpt-group-title{gap:5px}.tcpt-group-title strong{font-size:11px}.tcpt-group-count>b{font-size:25px}}
</style>
