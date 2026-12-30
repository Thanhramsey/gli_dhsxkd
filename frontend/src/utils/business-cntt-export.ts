import ExcelJS from 'exceljs'
import type { BusinessCnttRow } from '../types/business-cntt'
import { cnttDate, cnttOtherRevenue } from './business-cntt'

export interface BusinessCnttExportSnapshot { fromDate: string; toDate: string; filters: string[]; search: string; rows: BusinessCnttRow[] }
const fields: Array<{ key: keyof BusinessCnttRow; title: string; width: number }> = [
  { key: 'completedDate', title: 'Ngày hoàn thành', width: 18 },
  { key: 'unitName', title: 'Đơn vị phát triển', width: 32 }, { key: 'teamName', title: 'Tổ / đội', width: 32 },
  { key: 'employeeCode', title: 'Mã nhân viên', width: 18 }, { key: 'employeeName', title: 'Nhân viên phát triển', width: 26 },
  { key: 'subscriberCode', title: 'Mã thuê bao', width: 23 }, { key: 'subscriberName', title: 'Tên thuê bao', width: 38 },
  { key: 'service', title: 'Dịch vụ', width: 28 }, { key: 'revenue', title: 'Tổng doanh thu', width: 20 },
  { key: 'prepaidRevenue', title: 'DT trả trước', width: 20 }, { key: 'equipmentRevenue', title: 'DT thiết bị', width: 20 },
  { key: 'groupARevenue', title: 'DT nhóm A', width: 20 }, { key: 'groupBRevenue', title: 'DT nhóm B', width: 20 },
  { key: 'groupCRevenue', title: 'DT nhóm C', width: 20 },
  { key: 'otherRevenue', title: 'DT dịch vụ khác', width: 20 },
]
export function cnttExportRows(snapshot: BusinessCnttExportSnapshot) {
  const search = snapshot.search.trim().toLocaleLowerCase('vi')
  return snapshot.rows.map((row, index) => ({ ...row, otherRevenue: cnttOtherRevenue(row), ordinal: index + 1 })).filter(row => !search || [row.ordinal, ...fields.map(field => row[field.key])]
    .some(value => value != null && String(value).toLocaleLowerCase('vi').includes(search)))
}
export function createBusinessCnttWorkbook(snapshot: BusinessCnttExportSnapshot) {
  const rows = cnttExportRows(snapshot), workbook = new ExcelJS.Workbook()
  workbook.creator = 'VNPT Gia Lai'
  const sheet = workbook.addWorksheet('Chi tiết CNTT', { views: [{ state: 'frozen', ySplit: 6 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  sheet.columns = [{ width: 8 }, ...fields.map(field => ({ width: field.width }))]
  for (const [index, value] of [
    'VNPT GIA LAI', 'CHI TIẾT DỊCH VỤ CNTT',
    `${cnttDate(snapshot.fromDate)} → ${cnttDate(snapshot.toDate)} · Đơn vị tiền: đồng`,
    snapshot.filters.join(' · ') || 'Tất cả đơn vị và dịch vụ',
    `${rows.length} hồ sơ${snapshot.search ? ` · Tìm kiếm: ${snapshot.search}` : ''}`,
  ].entries()) { sheet.mergeCells(index + 1, 1, index + 1, fields.length + 1); sheet.getCell(index + 1, 1).value = value; sheet.getRow(index + 1).height = 25 }
  sheet.getRow(6).values = ['STT', ...fields.map(field => field.title)]
  for (const row of rows) sheet.addRow([row.ordinal, ...fields.map(field => {
    const value = row[field.key]
    return field.key === 'completedDate' && typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : value ?? '—'
  })])
  sheet.eachRow((row, index) => {
    row.height = index > 6 ? 26 : index === 2 ? 30 : 25
    row.eachCell(cell => {
      cell.font = { name: 'Arial', size: index === 2 ? 14 : 10, bold: index <= 2 || index === 6, color: { argb: index === 6 ? 'FFFFFFFF' : index <= 2 ? 'FF006FB9' : 'FF20394B' } }
      cell.alignment = { vertical: 'middle', horizontal: index === 6 ? 'center' : 'left' }
      if (index === 6 || (index > 6 && index % 2 === 0)) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index === 6 ? 'FF086FB7' : 'FFF4F9FC' } }
      if (index >= 6) cell.border = { bottom: { style: 'hair', color: { argb: 'FFD5E0E7' } } }
    })
    if (index > 6) {
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
      row.getCell(2).numFmt = 'dd/mm/yyyy'
      for (const col of [5, 7]) row.getCell(col).numFmt = '@'
      for (let col = 10; col <= fields.length + 1; col++) { row.getCell(col).numFmt = '#,##0.##'; row.getCell(col).alignment = { vertical: 'middle', horizontal: 'right' } }
    }
  })
  sheet.autoFilter = { from: { row: 6, column: 1 }, to: { row: Math.max(6, sheet.rowCount), column: fields.length + 1 } }
  sheet.pageSetup.printTitlesRow = '1:6'
  return workbook
}
export async function downloadBusinessCntt(snapshot: BusinessCnttExportSnapshot) {
  const workbook = createBusinessCnttWorkbook(snapshot)
  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `CNTT_chi_tiet_${snapshot.fromDate}_${snapshot.toDate}.xlsx`
  document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
