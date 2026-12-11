const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const ExcelJS = require('exceljs')
const compile = file => ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText
const utils = { exports: {} }
new Function('require', 'module', 'exports', compile('../src/utils/hr.ts'))(require, utils, utils.exports)
const m = { exports: {} }
new Function('require', 'module', 'exports', compile('../src/utils/hr-training-export.ts'))(name => name === './hr' ? utils.exports : require(name), m, m.exports)
const { collectTrainingExport, createTrainingWorkbook } = m.exports
const columns = [
  { key: 'code', title: 'Mã HRM', format: 'text' }, { key: 'name', title: 'Họ và tên', format: 'text' },
  { key: 'unit', title: 'Đơn vị', format: 'text' }, { key: 'status', title: 'Trạng thái', format: 'text' },
  { key: 'attempts', title: 'Số bài thi', format: 'number' }, { key: 'score', title: 'Điểm', format: 'number' },
  { key: 'phone', title: 'Số điện thoại', format: 'text' },
]

test('export fetches every page using a snapshot of the selected filters rather than only the visible page', async () => {
  const filters = { courseId: 'course', status: 'pending', unit: 'Unit', search: 'name' }
  const rows = Array.from({ length: 1003 }, (_, index) => ({ id: String(index + 1), code: String(index + 1) }))
  const requests = []
  const result = await collectTrainingExport(filters, async input => {
    requests.push(input)
    if (input.page === 1) filters.status = 'completed'
    return { columns, rows: rows.slice((input.page - 1) * input.pageSize, input.page * input.pageSize), total: rows.length, page: input.page, pageSize: input.pageSize }
  })
  assert.equal(result.rows.length, 1003)
  assert.equal(result.rows.at(-1).id, '1003')
  assert.deepEqual(requests.map(input => input.page), [1, 2, 3])
  assert.ok(requests.every(input => input.pageSize === 500 && input.status === 'pending' && input.unit === 'Unit' && input.search === 'name'))
})
test('a changed count or missing page fails instead of silently downloading a partial list', async () => {
  await assert.rejects(collectTrainingExport({ courseId: 'course' }, async input => ({ columns, rows: [{ id: '1' }], total: input.page === 1 ? 501 : 502, page: input.page })))
  await assert.rejects(collectTrainingExport({ courseId: 'course' }, async input => ({ columns, rows: input.page === 1 ? [{ id: '1' }] : [], total: 501, page: input.page })))
})
test('saved workbook contains course/filters, source text identifiers, zero scores, filters and compact rows', async () => {
  const snapshot = {
    course: { id: 'course', title: 'Đánh giá nhận thức ATTT', code: 'ATTT', group: 'NLD_ALL', period: 'QUY_042026', start: 20260101, end: 20261231 },
    filters: { courseId: 'course', status: 'pending', unit: 'TTVT A', search: 'name' }, columns,
    rows: [{ code: '001234', name: '=NOT_A_FORMULA()', unit: 'TTVT A', status: 'Chưa làm bài thi', attempts: 0, score: 0, phone: '0900123456' },
      { code: '001235', name: 'Người thứ hai', unit: 'TTVT A', status: 'Chưa làm bài thi', attempts: 0, score: null, phone: null }],
  }
  const before = JSON.stringify(snapshot)
  const workbook = createTrainingWorkbook(snapshot, new Date('2026-12-10T09:00:00Z'))
  const bytes = await workbook.xlsx.writeBuffer()
  const saved = new ExcelJS.Workbook()
  await saved.xlsx.load(bytes)
  assert.equal(saved.worksheets.length, 1)
  const sheet = saved.worksheets[0]
  assert.equal(sheet.rowCount, 10)
  assert.match(sheet.getCell('A2').value, /CHƯA LÀM BÀI/)
  assert.match(sheet.getCell('A3').value, /ATTT/)
  assert.match(sheet.getCell('A5').value, /TTVT A.*Chưa làm bài.*name/)
  assert.match(sheet.getCell('A6').value, /Tổng số: 2/)
  assert.equal(sheet.getCell('B9').value, '001234')
  assert.equal(sheet.getCell('C9').value, '=NOT_A_FORMULA()')
  assert.equal(sheet.getCell('C9').type, ExcelJS.ValueType.String)
  assert.equal(sheet.getCell('F9').value, 0)
  assert.equal(sheet.getCell('G9').value, 0)
  assert.equal(sheet.getCell('G10').value, null)
  assert.equal(sheet.getCell('H9').value, '0900123456')
  assert.equal(sheet.views[0].ySplit, 8)
  assert.ok(sheet.autoFilter)
  assert.equal(sheet.getRow(9).height, 26)
  assert.equal(JSON.stringify(snapshot), before)
})
