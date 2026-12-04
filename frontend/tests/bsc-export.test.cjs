const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const ExcelJS = require('exceljs')
const source = fs.readFileSync(require.resolve('../src/utils/bsc-export.ts'), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText
const moduleExports = { exports: {} }
new Function('require', 'module', 'exports', compiled)(require, moduleExports, moduleExports.exports)
const { createBscWorkbook } = moduleExports.exports

function fixture() {
  const row = { order: 1, unitCode: '237.301', unitName: 'TTVT A', perspective: 'Financial',
    kpi: 'F2.1', title: 'Revenue', unit: 'VND', weight: .1, target: 100, actual: 150,
    rate: 150, score: 5, bscScore: .5, category: '', updatedAt: null }
  return {
    report: { month: '2026-10', updatedAt: null,
      rows: [row, { ...row, order: 2, kpi: 'NEW_KPI', weight: .2, target: null, actual: 0, rate: 0, score: 0, bscScore: 0 },
        { ...row, unitCode: '237.701', unitName: 'VNPT A' }],
      units: [{ code: '237.301', name: 'TTVT A', group: 'TTVT', count: 2, score: .5, weight: .3, rank: 1 },
        { code: '237.701', name: 'VNPT A', group: 'VNPT', count: 1, score: .5, weight: .1, rank: 1 }] },
    directory: [{ code: '237.301', name: 'TTVT A', group: 'TTVT' },
      { code: '237.103', name: '=NOT_A_FORMULA()', group: 'OTHER' },
      { code: '237.103', name: '=NOT_A_FORMULA()', group: 'OTHER' }],
  }
}

test('exports two sheets with all units, global ties, source scores and no fake zero', async () => {
  const { report, directory } = fixture()
  const original = JSON.stringify({ report, directory })
  const workbook = createBscWorkbook(report, directory)
  const bytes = await workbook.xlsx.writeBuffer()
  const saved = new ExcelJS.Workbook()
  await saved.xlsx.load(bytes)
  assert.equal(saved.worksheets.length, 2)
  const [summary, detail] = saved.worksheets
  assert.equal(summary.rowCount, 10)
  assert.equal(summary.getCell('C8').value, .5)
  assert.equal(summary.getCell('D8').value, 1)
  assert.equal(summary.getCell('D9').value, 1)
  assert.equal(summary.getCell('C10').value, null)
  assert.equal(summary.getCell('D10').value, null)
  assert.equal(summary.getCell('B10').value, '=NOT_A_FORMULA()')
  assert.equal(summary.getCell('B10').type, ExcelJS.ValueType.String)
  assert.ok(summary.getCell('E10').value)
  assert.equal(detail.getCell('M8').value, .5)
  assert.equal(detail.getCell('H9').value, .1)
  assert.equal(detail.getCell('H9').numFmt, '0.##%')
  assert.equal(detail.getCell('K9').value, 1.5)
  assert.equal(detail.getCell('K10').value, 0)
  assert.equal(detail.getCell('J10').value, 0)
  assert.equal(detail.getCell('I10').value, null)
  assert.equal(detail.getCell('E10').value, 'NEW_KPI')
  assert.equal(detail.getCell('D9').value, detail.getCell('D10').value)
  assert.equal(JSON.stringify({ report, directory }), original)
})

test('an empty month retains the directory with blank scores', async () => {
  const { directory } = fixture()
  const workbook = createBscWorkbook({ month: '2027-01', rows: [], units: [], updatedAt: null }, directory)
  await workbook.xlsx.writeBuffer()
  const summary = workbook.worksheets[0]
  assert.equal(summary.rowCount, 9)
  assert.equal(summary.getCell('C8').value, null)
  assert.equal(summary.getCell('D8').value, null)
  assert.match(summary.getCell('A4').value, /01\/2027/)
})
