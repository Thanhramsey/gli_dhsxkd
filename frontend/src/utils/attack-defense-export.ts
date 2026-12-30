import ExcelJS from 'exceljs'
import type { AdSummary } from '../types/attack-defense'
import { adStatuses } from './attack-defense'

export interface AdExportSnapshot { period: string; previousPeriod: string; filters: string[]; units: AdSummary[]; areas: AdSummary[]; services: AdSummary[] }
export function createAttackDefenseWorkbook(snapshot: AdExportSnapshot) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'VNPT Gia Lai'
  const headers = ['STT', 'Đơn vị / khu vực / dịch vụ', 'Đơn vị quản lý', 'Mã khu vực',
    'Hiện hữu', 'PTM', 'Thanh lý tổng', 'Thanh lý hiện hữu', 'Tấn công (%)', 'TL hiện hữu (%)', 'Giữ chân (%)',
    'Hiện hữu kỳ trước', 'PTM kỳ trước', 'TL tổng kỳ trước', 'TL hiện hữu kỳ trước', 'TC kỳ trước (%)', 'TLHH kỳ trước (%)', 'Giữ chân kỳ trước (%)',
    'Chênh TC (điểm %)', 'Chênh giữ chân (điểm %)', 'TC so BQ tỉnh (điểm %)', 'TLHH so BQ tỉnh (điểm %)',
    'Hạng tấn công tỉnh', 'Hạng giữ chân tỉnh', 'Đánh giá', 'Nhân viên kỹ thuật', 'Nhân viên kinh doanh', 'Nhân viên AM']
  for (const [name, items] of [['Tổng hợp đơn vị', snapshot.units], ['Chi tiết khu vực', snapshot.areas], ['Theo dịch vụ', snapshot.services]] as const) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 6, xSplit: 2 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    sheet.columns = headers.map((_, index) => ({ width: index === 0 ? 8 : [1, 2, 25, 26, 27].includes(index) ? 35 : 20 }))
    for (const [index, text] of ['VNPT GIA LAI — TẤN CÔNG – PHÒNG THỦ', name.toLocaleUpperCase('vi'), `Kỳ này: ${snapshot.period}`, `Kỳ trước: ${snapshot.previousPeriod}`, snapshot.filters.join(' · ') || 'Tất cả đơn vị, tất cả dịch vụ'].entries()) {
      sheet.mergeCells(index + 1, 1, index + 1, headers.length); sheet.getCell(index + 1, 1).value = text
    }
    sheet.getRow(6).values = headers
    for (const [index, item] of items.entries()) {
      const now = item.current, before = item.previous
      sheet.addRow([index + 1, item.name, item.unitName, item.areaCode,
        now.existing, now.developed, now.terminated, now.existingTerminated, now.attack, now.churn, now.retention,
        before.existing, before.developed, before.terminated, before.existingTerminated, before.attack, before.churn, before.retention,
        item.attackChange, item.retentionChange, item.attackGap, item.churnGap,
        item.attackRank, item.retentionRank, adStatuses[item.status].title, item.technicalStaff, item.businessStaff, item.amStaff])
    }
    sheet.eachRow((row, index) => {
      row.height = index === 2 ? 30 : 26
      row.eachCell({ includeEmpty: index > 6 }, (cell, col) => {
        if (index > 6 && cell.value == null) cell.value = '—'
        cell.font = { name: 'Arial', size: index === 2 ? 14 : 10, bold: index <= 2 || index === 6, color: { argb: index === 6 ? 'FFFFFFFF' : index <= 2 ? 'FF006FB9' : 'FF20394B' } }
        cell.alignment = { vertical: 'middle', horizontal: index === 6 ? 'center' : index > 6 && col >= 5 && col <= 24 ? 'right' : 'left' }
        if (index === 6 || (index > 6 && index % 2 === 0)) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index === 6 ? 'FF086FB7' : 'FFF4F9FC' } }
        if (index >= 6) cell.border = { bottom: { style: 'hair', color: { argb: 'FFD5E0E7' } } }
        if (index > 6 && col >= 5 && col <= 24) cell.numFmt = '#,##0.##'
        if (index > 6 && col === 4) cell.numFmt = '@'
      })
    })
    sheet.autoFilter = { from: { row: 6, column: 1 }, to: { row: Math.max(6, sheet.rowCount), column: headers.length } }
    sheet.pageSetup.printTitlesRow = '1:6'
  }
  return workbook
}
export async function downloadAttackDefense(snapshot: AdExportSnapshot, fromDate: string, toDate: string) {
  const buffer = await createAttackDefenseWorkbook(snapshot).xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `Tan_cong_phong_thu_${fromDate}_${toDate}.xlsx`
  document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
