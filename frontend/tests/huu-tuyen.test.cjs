const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const source = fs.readFileSync(require.resolve('../src/utils/huu-tuyen.ts'), 'utf8')
const moduleUnderTest = { exports: {} }
new Function('module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(moduleUnderTest, moduleUnderTest.exports)
const { huuSummaries, huuRangeError, huuRate, huuMapBands } = moduleUnderTest.exports
const row = (extra = {}) => ({ id: 1, territoryCode: 'host', territoryName: 'Hosting', unitCode: 'dev', unitName: 'Developing', employeeCode: '001', employeeName: 'Employee', completedDate: '2026-11-01', service: 'Fiber', charge: 100000, quantityPlan: 10, revenuePlan: 1000000, ...extra })

test('monthly plans count once per developing unit/service while all subscriber rows count', () => {
  const rows = [row(), row({ id: 2 }), row({ id: 3, service: 'Mesh', quantityPlan: 20, revenuePlan: 2000000 })]
  const [unit] = huuSummaries(rows, 'unit')
  assert.equal(unit.count, 3); assert.equal(unit.charge, 300000)
  assert.equal(unit.quantityPlan, 30); assert.equal(unit.revenuePlan, 3000000)
  assert.equal(huuRate(unit.count, unit.quantityPlan), 10)
  assert.equal(huuSummaries(rows.filter(x => x.service === 'Fiber'), 'unit')[0].quantityPlan, 10)
})
test('hosting territories/employees never inherit development-unit plans; filtered reports disable comparison', () => {
  for (const kind of ['territory', 'employee']) assert.equal(huuSummaries([row(), row()], kind)[0].quantityPlan, null)
  assert.equal(huuSummaries([row()], 'unit', false)[0].revenuePlan, null)
  assert.equal(huuSummaries([row(), row({ unitCode: 'other' })], 'unit').length, 2)
  assert.equal(huuSummaries([row(), row({ unitCode: 'other' })], 'employee').length, 2)
})
test('unknown and conflicting source values stay unknown instead of producing partial totals', () => {
  const [unknown] = huuSummaries([row(), row({ service: 'New', charge: null, quantityPlan: null })], 'unit')
  assert.equal(unknown.charge, null); assert.equal(unknown.quantityPlan, null)
  const [conflict] = huuSummaries([row(), row({ quantityPlan: 11 })], 'unit')
  assert.equal(conflict.quantityPlan, null); assert.equal(conflict.planConflict, true)
  const [zero] = huuSummaries([row({ charge: 0, quantityPlan: 0, revenuePlan: 0 })], 'unit')
  assert.equal(zero.charge, 0); assert.equal(zero.quantityPlan, 0); assert.equal(huuRate(0, 0), null)
})
test('date range accepts one month and valid leap days, rejects impossible dates and cross-month/year', () => {
  assert.equal(huuRangeError('2026-11-01', '2026-11-30'), '')
  assert.equal(huuRangeError('2028-02-29', '2028-02-29'), '')
  for (const dates of [['2026-11-01', '2026-12-01'], ['2026-12-31', '2027-01-01'], ['2026-02-29', '2026-02-29'], ['2026-11-02', '2026-11-01'], ['', '2026-11-01']]) assert.ok(huuRangeError(...dates))
})

test('map colors separate skewed volumes into explicit bands without splitting ties or replacing missing values', () => {
  const values = [0, 10, 12, 15, 20, 25, 30, 35, 40, 42, 50, 1000, null]
  const bands = huuMapBands(values)
  assert.equal(bands.length, 5)
  assert.equal(new Set(bands.map(band => band.color)).size, 5)
  assert.equal(bands[0].color, '#d8524f')
  assert.equal(bands.at(-1).color, '#1674c6')
  for (const value of values.filter(value => value != null)) assert.equal(bands.filter(band => value <= band.max && (band.min == null || value > band.min)).length, 1)
  assert.notEqual(bands.find(band => 0 <= band.max).color, bands.find(band => 1000 <= band.max).color)
  assert.equal(huuMapBands([10, 10, null]).length, 1)
  assert.equal(huuMapBands([10, 10, null])[0].max, 10)
  assert.deepEqual(huuMapBands([null]), [])
})
