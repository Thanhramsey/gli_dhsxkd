import ExcelJS from 'exceljs'
import type { HuuTuyenRow } from '../types/huu-tuyen'
import { huuService } from './huu-tuyen'

export interface HuuTuyenExportSnapshot {
  fromDate: string
  toDate: string
  scope: string
  filters: string[]
  search: string
  rows: HuuTuyenRow[]
}

export function huuTuyenExportRows(snapshot: HuuTuyenExportSnapshot) {
  const query = snapshot.search.toLocaleLowerCase()
  // Match the detail table's seven column values, without applying its pagination.
  return snapshot.rows.filter((row, index) => !query || [index + 1, row.completedDate, row.territoryName,
    row.unitName, row.employeeCode, row.employeeName, row.service]
    .some(value => value != null && String(value).toLocaleLowerCase().includes(query)))
}

export function createHuuTuyenWorkbook(snapshot: HuuTuyenExportSnapshot, exportedAt = new Date()) {
  const rows = huuTuyenExportRows(snapshot)
  const dateLabel = (value: string) => value.split('-').reverse().join('/')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'VNPT Gia Lai'
  workbook.created = exportedAt
  const sheet = workbook.addWorksheet('Chi tiết thuê bao', {
    views: [{ state: 'frozen', ySplit: 7, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:7' },
  })
  sheet.columns = [7, 16, 40, 40, 20, 30, 16].map(width => ({ width }))
  const headings = [
    'VNPT GIA LAI', 'CHI TIẾT THUÊ BAO PHÁT TRIỂN MỚI HỮU TUYẾN',
    `Từ ngày: ${dateLabel(snapshot.fromDate)} · Đến ngày: ${dateLabel(snapshot.toDate)}`,
    `Xem theo: ${snapshot.scope}`,
    `Bộ lọc: ${snapshot.filters.length ? snapshot.filters.join(' · ') : 'Tất cả'}${snapshot.search ? ` · Tìm trong chi tiết: ${snapshot.search}` : ''}`,
    `Tổng số: ${rows.length} thuê bao · Xuất lúc ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(exportedAt)}`,
  ]
  headings.forEach((value, index) => {
    sheet.mergeCells(index + 1, 1, index + 1, 7)
    sheet.getCell(index + 1, 1).value = value
    sheet.getRow(index + 1).height = index === 4 ? 34 : index === 1 ? 28 : 23
  })
  sheet.getRow(7).values = ['STT', 'Ngày PTM', 'Địa bàn thuê bao', 'Đơn vị phát triển', 'Mã nhân viên', 'Nhân viên phát triển', 'Dịch vụ']
  sheet.getRow(7).height = 28
  rows.forEach((row, index) => sheet.addRow([
    index + 1, row.completedDate ? new Date(`${row.completedDate}T00:00:00Z`) : null,
    row.territoryName, row.unitName, row.employeeCode, row.employeeName, huuService(row.service),
  ]))
  sheet.eachRow({ includeEmpty: true }, row => {
    row.eachCell({ includeEmpty: true }, cell => {
      cell.font = { name: 'Arial', size: 10, color: { argb: '243746' } }
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
      if (row.number >= 7) {
        cell.border = { bottom: { style: 'thin', color: { argb: 'D8E2EA' } } }
        if (row.number > 7 && row.number % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F4F8FB' } }
      }
      if (row.number === 7) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '086FB7' } }
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
      }
    })
    if (row.number > 7) {
      row.height = 26
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
      row.getCell(2).numFmt = 'dd/mm/yyyy'
      row.getCell(5).numFmt = '@'
    }
  })
  for (const number of [1, 2]) sheet.getCell(number, 1).font = { name: 'Arial', size: number === 2 ? 14 : 11, bold: true, color: { argb: '086FB7' } }
  sheet.autoFilter = { from: { row: 7, column: 1 }, to: { row: Math.max(7, sheet.rowCount), column: 7 } }
  sheet.pageSetup.printArea = `A1:G${sheet.rowCount}`
  sheet.headerFooter.oddFooter = 'VNPT Gia Lai | Trang &P / &N'
  return workbook
}

export async function downloadHuuTuyenWorkbook(snapshot: HuuTuyenExportSnapshot) {
  const bytes = await createHuuTuyenWorkbook(snapshot).xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `Huu_tuyen_chi_tiet_${snapshot.fromDate}_${snapshot.toDate}.xlsx`
  document.body.appendChild(link)
  try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
