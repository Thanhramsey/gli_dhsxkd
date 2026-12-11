import ExcelJS from 'exceljs'
import type { HrColumn, HrCourse, HrReport, HrRow } from '../types/hr'
import { hrDateKey } from './hr'

export interface TrainingExportFilters { courseId: string; unit?: string; status?: 'completed' | 'pending'; search?: string }
export interface TrainingExportSnapshot { course: HrCourse; filters: TrainingExportFilters; columns: HrColumn[]; rows: HrRow[] }
const statusLabels = { completed: 'Đã làm bài', pending: 'Chưa làm bài', all: 'Tất cả trạng thái' }

export async function collectTrainingExport(filters: TrainingExportFilters, fetchPage: (input: TrainingExportFilters & { page: number; pageSize: number }) => Promise<HrReport>) {
  const snapshot = { ...filters }
  const first = await fetchPage({ ...snapshot, page: 1, pageSize: 500 })
  const rows = [...first.rows]
  for (let page = 2; rows.length < first.total; page++) {
    const next = await fetchPage({ ...snapshot, page, pageSize: 500 })
    if (next.total !== first.total || next.page !== page || next.rows.length === 0) throw new Error('Dữ liệu đã thay đổi trong lúc xuất. Vui lòng tải lại file.')
    rows.push(...next.rows)
  }
  if (rows.length !== first.total) throw new Error('Danh sách xuất chưa đầy đủ. Vui lòng thử lại.')
  return { columns: first.columns, rows }
}

export function createTrainingWorkbook(snapshot: TrainingExportSnapshot, exportedAt = new Date()) {
  const { course, filters, rows } = snapshot
  const widths: Record<string, number> = { code: 18, name: 27, unit: 36, team: 28, position: 36, status: 23, attempts: 12, score: 12, email: 34, phone: 18 }
  const columns = Object.keys(widths).flatMap(key => snapshot.columns.filter(column => column.key === key))
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'VNPT Gia Lai'
  workbook.created = exportedAt
  const sheet = workbook.addWorksheet('Danh sách nhân viên', {
    views: [{ state: 'frozen', ySplit: 8, xSplit: 3, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:8' },
  })
  sheet.columns = [{ width: 7 }, ...columns.map(column => ({ width: widths[column.key] }))]
  const lastColumn = columns.length + 1
  const heading = (row: number, value: string, height: number) => {
    sheet.mergeCells(row, 1, row, lastColumn)
    sheet.getCell(row, 1).value = value
    sheet.getRow(row).height = height
  }
  heading(1, 'VNPT GIA LAI', 21)
  heading(2, filters.status === 'pending' ? 'DANH SÁCH NHÂN VIÊN CHƯA LÀM BÀI' : filters.status === 'completed' ? 'DANH SÁCH NHÂN VIÊN ĐÃ LÀM BÀI' : 'DANH SÁCH NHÂN VIÊN THAM GIA ĐÀO TẠO', 27)
  heading(3, `Bài thi: ${course.title}`, 27)
  heading(4, `Nhóm: ${course.group || '—'} · Kỳ: ${course.period} · Thời gian: ${hrDateKey(course.start) ?? course.start ?? '—'} → ${hrDateKey(course.end) ?? course.end ?? '—'}`, 24)
  heading(5, `Đơn vị: ${filters.unit || 'Tất cả đơn vị'} · Trạng thái: ${statusLabels[filters.status ?? 'all']}${filters.search ? ` · Tìm kiếm: ${filters.search}` : ''}`, 27)
  heading(6, `Tổng số: ${rows.length} hồ sơ · Xuất lúc ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(exportedAt)}`, 22)
  heading(7, 'Nguồn: VIEW_GLI_DAOTAO_HRM_CT · Danh sách đầy đủ theo bộ lọc đã chọn', 20)
  sheet.getRow(8).values = ['STT', ...columns.map(column => column.title)]
  sheet.getRow(8).height = 27
  rows.forEach((item, index) => sheet.addRow([index + 1, ...columns.map(column => item[column.key] ?? null)]))
  sheet.eachRow({ includeEmpty: true }, row => {
    for (let column = 1; column <= lastColumn; column++) {
      const cell = row.getCell(column)
      cell.font = { name: 'Arial', size: 10, color: { argb: '243746' } }
      cell.alignment = { vertical: 'middle', horizontal: typeof cell.value === 'number' ? 'right' : 'left', wrapText: true }
      if (row.number >= 8) {
        cell.border = { bottom: { style: 'thin', color: { argb: 'D8E2EA' } }, right: { style: 'thin', color: { argb: 'D8E2EA' } } }
        if (row.number > 8 && row.number % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F4F8FB' } }
        if (row.number === 8) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '086FB7' } }
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        }
      }
    }
    if (row.number > 8) {
      row.height = 26
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
      columns.forEach((column, index) => { row.getCell(index + 2).numFmt = column.format === 'number' ? '#,##0.##' : '@' })
    }
  })
  for (const row of [1, 2]) sheet.getCell(row, 1).font = { name: 'Arial', size: row === 2 ? 14 : 11, bold: true, color: { argb: '086FB7' } }
  sheet.autoFilter = { from: { row: 8, column: 1 }, to: { row: Math.max(8, sheet.rowCount), column: lastColumn } }
  sheet.headerFooter.oddFooter = 'VNPT Gia Lai | Trang &P / &N'
  sheet.pageSetup.printArea = `A1:${sheet.getColumn(lastColumn).letter}${sheet.rowCount}`
  return workbook
}

export async function downloadTrainingWorkbook(snapshot: TrainingExportSnapshot) {
  const workbook = createTrainingWorkbook(snapshot)
  const bytes = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  const courseName = `${snapshot.course.code}_${snapshot.course.group}_${snapshot.course.period}`.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, '_').slice(0, 90)
  const statusName = { pending: 'chua_lam', completed: 'da_lam', all: 'tat_ca' }[snapshot.filters.status ?? 'all']
  link.download = `Dao_tao_${courseName}_${statusName}.xlsx`
  document.body.appendChild(link)
  try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
