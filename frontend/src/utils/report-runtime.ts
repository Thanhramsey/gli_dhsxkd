import type { ReportColumn, ReportParameter, RuntimeConfig, RuntimeDefinition, RuntimeResult } from '../types/report-runtime'
export function emptyReportConfig():RuntimeConfig {
  return {kind:'procedure-report',version:1,source:'',parameters:[],columns:[],sameMonth:false,excel:true,pdf:true}
}
export function pttbConfig(): RuntimeConfig {
  return { kind: 'procedure-report', version: 1, source: 'NBH_CDS_NEW.BAO_CAO_GLI_PT_TB.PTM_THUEBAO_HUUTUYEN', sameMonth: false, excel: true, pdf: true,
    parameters: [
      { name: 'P_TUNGAY', label: 'Từ ngày', type: 'date', dbType: 'DATE', required: true, defaultValue: '@monthStart', role: 'from' },
      { name: 'P_DENNGAY', label: 'Đến ngày', type: 'date', dbType: 'DATE', required: true, defaultValue: '@today', role: 'to' },
      { name: 'P_LOAI_BC', label: 'Loại báo cáo', type: 'select', dbType: 'NUMBER', required: true, defaultValue: '1', options: [{ title: 'Theo địa bàn thuê bao', value: '1' }, { title: 'Theo nhân viên phát triển', value: '2' }] },
      { name: 'P_DONVI', label: 'Đơn vị', type: 'select', dbType: 'VARCHAR2', required: false, defaultValue: 'ALL', lookup: 'units' },
    ], columns: [
      { key: 'MA_DV', label: 'Mã đơn vị', type: 'text' }, { key: 'TEN_DV', label: 'Đơn vị', type: 'text' },
      { key: 'MA_DV_PT', label: 'Mã đơn vị phát triển', type: 'text' }, { key: 'TEN_DV_PT', label: 'Đơn vị phát triển', type: 'text' },
      { key: 'MA_NV_PT', label: 'Mã nhân viên phát triển', type: 'text' }, { key: 'TEN_NV_PT', label: 'Nhân viên phát triển', type: 'text' },
      { key: 'NGAY_HT', label: 'Ngày hoàn thành', type: 'date' }, { key: 'MA_TB', label: 'Mã thuê bao', type: 'text' },
      { key: 'TEN_TB', label: 'Tên thuê bao', type: 'text' }, { key: 'DIACHI_TB', label: 'Địa chỉ thuê bao', type: 'text' },
      { key: 'LOAI_TB', label: 'Dịch vụ', type: 'text' }, { key: 'CUOC_TB_CHOT', label: 'Cước thuê bao', type: 'number', sum: true },
    ] }
}
export const reportDateString = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
export function reportDefaults(parameters: ReportParameter[], today = new Date()) {
  return Object.fromEntries(parameters.map(p => [p.name, p.defaultValue === '@today' ? reportDateString(today) : p.defaultValue === '@monthStart' ? reportDateString(new Date(today.getFullYear(),today.getMonth(),1)) : p.defaultValue ?? '']))
}
export function reportValue(value: unknown, column: ReportColumn) {
  if (value == null || value === '') return '—'
  if (column.type === 'number' && typeof value === 'number') return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)
  if (column.type === 'date' && /^\d{4}-\d{2}-\d{2}/.test(String(value))) return String(value).slice(0,10).split('-').reverse().join('/') + (String(value).slice(11,19) === '00:00:00' ? '' : ` ${String(value).slice(11,19)}`)
  return String(value)
}
export function reportRows(result: RuntimeResult, search: string) {
  const keyword = search.trim().toLocaleLowerCase('vi')
  return result.rows.map((row,index): Record<string,string|number|null> & { __row:number } => ({ ...row, __row: index+1 })).filter(row => !keyword || result.columns.some(col => reportValue(row[col.key],col).toLocaleLowerCase('vi').includes(keyword)))
}
export function reportTotals(rows: RuntimeResult['rows'], columns: ReportColumn[]) {
  return columns.filter(c => c.sum).map(c => ({ column: c, value: rows.length && rows.every(row => typeof row[c.key] === 'number') ? rows.reduce((sum,row)=>sum+Number(row[c.key]),0) : null }))
}
export function reportFilterLabels(definition: RuntimeDefinition, values: RuntimeResult['values']) {
  return definition.parameters.map(p => `${p.label}: ${p.options?.find(o => o.value === String(values[p.name]))?.title ?? (p.type === 'date' ? String(values[p.name] ?? '').split('-').reverse().join('/') : values[p.name] ?? 'Tất cả')}`)
}
