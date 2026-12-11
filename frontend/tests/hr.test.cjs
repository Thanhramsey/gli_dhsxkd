const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const m = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(require.resolve('../src/utils/hr.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(require, m, m.exports)
const { hrDateKey, hrFormat, hrTotals } = m.exports

test('invalid source dates are not silently corrected, including 20263011', () => {
  assert.equal(hrDateKey(20263011), null)
  assert.equal(hrDateKey(20260229), null)
  assert.equal(hrDateKey(20240229), '29/02/2024')
  assert.equal(hrDateKey(20261201), '01/12/2026')
})
test('calendar dates are formatted without a timezone conversion; missing differs from zero', () => {
  assert.equal(hrFormat('2026-09-01', { key: 'birthDate', format: 'date' }), '01/09/2026')
  assert.equal(hrFormat(0, { key: 'score', format: 'number' }), '0')
  assert.notEqual(hrFormat(null, { key: 'score', format: 'number' }), '0')
  assert.equal(hrFormat(202609, { key: 'recordMonth' }), '09/2026')
})
test('overall training completion is weighted by employees rather than an average of unit percentages', () => {
  const total = hrTotals([{ unit: 'A', total: 100, done: 80, pending: 20, rate: 80 }, { unit: 'B', total: 1, done: 0, pending: 1, rate: 0 }])
  assert.equal(total.total, 101)
  assert.equal(total.rate, 80 / 101 * 100)
  assert.equal(total.units, 2)
})
test('probation totals use the DB categories as returned, with no invented outcome', () => {
  const total = hrTotals([{ unit: 'A', total: 48, category: 'DAT' }, { unit: 'A', total: 20, category: 'KHONG_DAT' }])
  assert.equal(total.passed, 48)
  assert.equal(total.failed, 20)
  assert.equal(total.total, 68)
  assert.equal(hrTotals([]).rate, null)
})
