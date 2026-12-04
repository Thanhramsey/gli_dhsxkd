import ExcelJS from 'exceljs'
import type { BscDirectoryUnit, BscReport } from '../types/bsc'

const numberFormat = '#,##0.####;[Red](#,##0.####);0'
const percentFormat = '0.##%'
const blue = '086FB7'

export function createBscWorkbook(report: BscReport, directory: BscDirectoryUnit[]) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'VNPT Gia Lai'
  workbook.created = new Date()
  const monthLabel = `${report.month.slice(5)}/${report.month.slice(0, 4)}`
  const knownCodes = new Set(report.units.map(unit => unit.code))
  const missing = [...new Map(directory.map(unit => [unit.code, unit])).values()]
    .filter(unit => !knownCodes.has(unit.code)).sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    .map(unit => ({ ...unit, score: null, rank: null, weight: null, count: 0, updatedAt: null }))
  const units = [...report.units, ...missing]

  function sheet(name: string, title: string, headers: string[], widths: number[]) {
    const page = workbook.addWorksheet(name, {
      views: [{ state: 'frozen', ySplit: 7, xSplit: name === 'Chi tiết đơn vị' ? 2 : 0 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:7' },
    })
    page.columns = widths.map(width => ({ width }))
    page.mergeCells(1, 1, 1, headers.length)
    page.getCell(1, 1).value = 'VNPT GIA LAI'
    page.mergeCells(3, 1, 3, headers.length)
    page.getCell(3, 1).value = title
    page.mergeCells(4, 1, 4, headers.length)
    page.getCell(4, 1).value = `Tháng ${monthLabel}`
    page.mergeCells(5, 1, 5, headers.length)
    page.getCell(5, 1).value = 'Nguồn: TONGHOP_KQ_BSC_DV · Điểm và xếp hạng chung theo dữ liệu công bố'
    page.getRow(7).values = headers
    page.getRow(7).height = 34
    page.getRow(3).height = 28
    return page
  }

  const summary = sheet('Tổng hợp xếp hạng', 'BẢNG CÔNG BỐ BSC TẬP THỂ',
    ['TT', 'Đơn vị', 'Điểm BSC', 'Xếp hạng', 'Ghi chú'], [7, 48, 18, 16, 34])
  const detail = sheet('Chi tiết đơn vị', 'CÔNG BỐ BSC/KPIs TẬP THỂ',
    ['Đơn vị', 'Mã đơn vị', 'TT', 'Viễn cảnh', 'Mã KPI', 'Chỉ tiêu KPIs', 'ĐVT', 'Trọng số',
      'Chỉ tiêu giao', 'Kết quả thực hiện', 'Tỷ lệ thực hiện (%)', 'Điểm đạt được', 'Điểm BSC', 'Ghi chú'],
    [32, 16, 7, 25, 16, 58, 16, 14, 22, 22, 18, 18, 16, 28])
  const unitHeaderRows = new Set<number>()
  const rowsByUnit = new Map<string, BscReport['rows']>()
  for (const row of report.rows) {
    const rows = rowsByUnit.get(row.unitCode) ?? []
    rows.push(row)
    rowsByUnit.set(row.unitCode, rows)
  }
  units.forEach((unit, index) => {
    summary.addRow([index + 1, unit.name, unit.score, unit.rank, unit.count ? '' : 'Chưa có dữ liệu'])
    const heading = detail.addRow([unit.name, unit.code, null, null, null, null, null, unit.weight,
      null, null, null, null, unit.score, unit.count ? '' : 'Chưa có dữ liệu'])
    // Keep the code visible while grouping each unit's KPI rows below its total.
    detail.mergeCells(heading.number, 2, heading.number, 7)
    unitHeaderRows.add(heading.number)
    const members = rowsByUnit.get(unit.code) ?? []
    const perspectives = [...new Set(members.map(row => row.perspective))]
    let order = 0
    for (const perspective of perspectives) {
      const start = detail.rowCount + 1
      for (const row of members.filter(member => member.perspective === perspective)) {
        order++
        detail.addRow([unit.name, unit.code, row.order ?? order, row.perspective || 'Chưa phân viễn cảnh',
          row.kpi, row.title, row.unit, row.weight, row.target, row.actual,
          row.rate == null ? null : row.rate / 100, row.score, row.bscScore, ''])
      }
      if (detail.rowCount > start) detail.mergeCells(start, 4, detail.rowCount, 4)
    }
  })

  for (const page of [summary, detail]) {
    const lastColumn = page.columnCount
    page.eachRow({ includeEmpty: true }, row => {
      for (let column = 1; column <= lastColumn; column++) {
        const cell = row.getCell(column)
        cell.font = { name: 'Arial', size: 11, color: { argb: '243746' } }
        cell.alignment = { vertical: 'middle', horizontal: typeof cell.value === 'number' ? 'right' : 'left', wrapText: true }
        if (row.number >= 7) {
          cell.border = { top: { style: 'thin', color: { argb: 'D8E2EA' } }, bottom: { style: 'thin', color: { argb: 'D8E2EA' } },
            left: { style: 'thin', color: { argb: 'D8E2EA' } }, right: { style: 'thin', color: { argb: 'D8E2EA' } } }
          cell.numFmt = numberFormat
          if (row.number > 7 && row.number % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F4F8FB' } }
        }
        if (row.number === 7) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blue } }
          cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFF' } }
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        }
        if (row.number === 1 || row.number === 3 || row.number === 4) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' }
          cell.font = { name: 'Arial', size: row.number === 3 ? 15 : 11, bold: row.number !== 4, color: { argb: blue } }
        }
      }
      if (row.number > 7) row.height = page === detail ? 30 : 22
    })
    page.headerFooter.oddFooter = 'VNPT Gia Lai | Trang &P / &N'
    page.pageSetup.printArea = `A1:${page.getColumn(lastColumn).letter}${page.rowCount}`
  }
  for (let row = 8; row <= summary.rowCount; row++) {
    summary.getCell(row, 1).alignment = { horizontal: 'center', vertical: 'middle' }
    summary.getCell(row, 4).alignment = { horizontal: 'center', vertical: 'middle' }
    summary.getCell(row, 3).font = { name: 'Arial', size: 11, bold: true, color: { argb: blue } }
  }
  summary.autoFilter = { from: 'A7', to: `E${summary.rowCount}` }
  for (let row = 8; row <= detail.rowCount; row++) {
    detail.getCell(row, 8).numFmt = percentFormat
    detail.getCell(row, 11).numFmt = percentFormat
    if (unitHeaderRows.has(row)) {
      detail.getRow(row).height = 24
      detail.getRow(row).eachCell({ includeEmpty: true }, cell => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E3EFF7' } }
        cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: blue } }
      })
    }
  }
  return workbook
}

export async function downloadBscWorkbook(report: BscReport, directory: BscDirectoryUnit[]) {
  const workbook = createBscWorkbook(report, directory)
  const bytes = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }))
  const link = document.createElement('a')
  link.href = url
  link.download = `BSC_tap_the_${report.month.replace('-', '')}.xlsx`
  document.body.appendChild(link)
  try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
