const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const ExcelJS = require('exceljs')
const compile = file => ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
const utils = { exports: {} }
new Function('module', 'exports', compile('../src/utils/huu-tuyen.ts'))(utils, utils.exports)
const m = { exports: {} }
new Function('require', 'module', 'exports', compile('../src/utils/huu-tuyen-export.ts'))(name => name === './huu-tuyen' ? utils.exports : require(name), m, m.exports)
const { createHuuTuyenWorkbook, huuTuyenExportRows } = m.exports
const row = { id: 0, completedDate: '2026-11-01', territoryCode: 'host', territoryName: 'Territory', unitCode: 'dev', unitName: 'Developing unit', employeeCode: '000123', employeeName: '=NOT_A_FORMULA()', service: 'Cam', charge: 12345, quantityPlan: 100, revenuePlan: 1000000 }
const snapshot = { fromDate: '2026-11-01', toDate: '2026-11-30', scope: 'Unit', filters: ['Developing unit'], search: '', rows: [row] }

test('saved Excel contains every detail row and only the seven visible columns, with dates/text preserved', async () => {
  const input = { ...snapshot, rows: Array.from({ length: 53 }, (_, index) => ({ ...row, id: index })) }
  const before = JSON.stringify(input)
  const bytes = await createHuuTuyenWorkbook(input, new Date('2026-12-17T08:00:00Z')).xlsx.writeBuffer()
  const saved = new ExcelJS.Workbook()
  await saved.xlsx.load(bytes)
  assert.equal(saved.worksheets.length, 1)
  const sheet = saved.worksheets[0]
  assert.equal(sheet.rowCount, 60)
  assert.equal(sheet.columnCount, 7)
  assert.match(sheet.getCell('A3').value, /01\/11\/2026.*30\/11\/2026/)
  assert.match(sheet.getCell('A5').value, /Developing unit/)
  assert.match(sheet.getCell('A6').value, /53/)
  assert.equal(sheet.getCell('E8').value, '000123')
  assert.equal(sheet.getCell('F8').value, '=NOT_A_FORMULA()')
  assert.equal(sheet.getCell('F8').type, ExcelJS.ValueType.String)
  assert.equal(sheet.getCell('G8').value, 'Camera')
  assert.equal(sheet.getCell('B8').value.toISOString(), '2026-11-01T00:00:00.000Z')
  assert.equal(sheet.getCell('B8').numFmt, 'dd/mm/yyyy')
  assert.equal(sheet.getCell('A60').value, 53)
  assert.equal(sheet.getRow(8).height, 26)
  assert.equal(sheet.views[0].ySplit, 7)
  assert.ok(sheet.autoFilter)
  assert.equal(JSON.stringify(input), before)
})

test('detail search matches visible raw table fields and exports all matches regardless of page', async () => {
  const input = { ...snapshot, search: 'target', rows: Array.from({ length: 61 }, (_, index) => ({ ...row, id: index, employeeName: index % 2 ? 'Other' : 'Target employee' })) }
  assert.equal(huuTuyenExportRows(input).length, 31)
  const saved = new ExcelJS.Workbook()
  await saved.xlsx.load(await createHuuTuyenWorkbook(input).xlsx.writeBuffer())
  assert.equal(saved.worksheets[0].rowCount, 38)
  assert.ok(huuTuyenExportRows(input).every(row => row.employeeName === 'Target employee'))
  assert.equal(huuTuyenExportRows({ ...snapshot, search: 'host' }).length, 0)
})
