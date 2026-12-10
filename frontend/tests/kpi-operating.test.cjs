const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

function load(file) {
  const source = fs.readFileSync(require.resolve(file), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)(require, module, module.exports)
  return module.exports
}
const utils = load('../src/utils/kpi-operating.ts')
const { normalizeRevenueTerritories } = load('../src/utils/kpi-v2-territory.ts')
const row = (kpi, code, metrics, month = '2026-11') => ({ kpi, unitCode: code, unitName: 'An Khe', metrics, month, rank: 5 })

test('L2 uses its populated paid field and omits absent total/prepaid/balance fields', () => {
  assert.equal(utils.debtPaidKey('L2_C3'), 'TRA_PS')
  assert.equal(utils.debtPaidKey('I2_C3'), 'TONG_TRA')
  assert.deepEqual(utils.debtFields('L2_C3').map(field => field.key), ['PHAT_SINH_TS', 'TRA_PS', 'TYLE_THANHTOAN', 'TYLE_HOAN_THANH', 'DIEM'])
  assert.ok(utils.debtFields('I2_C3').some(field => field.key === 'CON_PHAITHU'))
  assert.equal(utils.debtQuickMetrics('L2_C3')[1].key, 'TRA_PS')
  const l2 = row('L2_C3', '237.701', { PHAT_SINH_TS: 100, TRA_PS: 72, TONG_TRA: null })
  assert.equal(utils.debtCollectionGroups(l2).length, 1)
  assert.equal(utils.debtCollectionGroups(l2)[0].paid, 72)
  // This KPI does not describe outstanding debt, so it must not get an I2 recovery pie.
  assert.deepEqual(utils.debtRecoverySlices(l2), [])
})

test('monthly and cumulative L2 amounts stay distinct; absent scores and totals remain null', () => {
  const source = row('L2_C3', '237.701', { TRA_PS: 100, PHAT_SINH_TS: 200, DIEM: 5,
    LK_TRA_PS: 800, LK_PHAT_SINH_TS: 1000, LK_TYLE_THANHTOAN: 80, LK_DIEM: null })
  const before = JSON.stringify(source)
  const cumulative = utils.operatingRowsForPeriod([source], 'debt', 'cumulative')[0]
  assert.equal(cumulative.metrics.TRA_PS, 800)
  assert.equal(cumulative.metrics.PHAT_SINH_TS, 1000)
  assert.equal(cumulative.metrics.TONG_TRA, null)
  assert.equal(cumulative.metrics.DIEM, null)
  assert.equal(cumulative.metrics.CON_PHAITHU, null)
  assert.equal(JSON.stringify(source), before)
  assert.equal(utils.operatingMonthlyChange(source, row('L2_C3', '237.701', { TRA_PS: 70 }, '2026-10'), 'debt'), 30)
  assert.equal(utils.operatingMonthlyChange(source, row('I2_C3', '237.701', { TONG_TRA: 70 }, '2026-10'), 'debt'), null)
  assert.equal(utils.operatingMonthlyChange(source, row('L2_C3', '237.701', { TRA_PS: 70 }, '2026-09'), 'debt'), null)
})

test('I2 debt totals, outstanding balance and monthly comparisons retain their behavior', () => {
  const current = row('I2_C3', '237.301', { TONG_PHAT_SINH: 100, TONG_TRA: 90 })
  assert.equal(utils.operatingRowsForPeriod([current], 'debt', 'monthly')[0].metrics.CON_PHAITHU, 10)
  assert.equal(utils.operatingMonthlyChange(current, row('I2_C3', '237.301', { TONG_TRA: 80 }, '2026-10'), 'debt'), 10)
  assert.equal(utils.debtRecoverySlices(current).reduce((total, item) => total + item.value, 0), 100)
})

test('same named area shares one display identity across I2/L2 while keeping raw history IDs', () => {
  const source = [row('I2_C3', '237.301', { TONG_TRA: 90 }), row('L2_C3', '237.701', { TRA_PS: 72 })]
  const normalized = normalizeRevenueTerritories(source)
  assert.equal(new Set(normalized.map(item => item.unitCode)).size, 1)
  assert.deepEqual(normalized.map(item => item.sourceUnitCode), ['237.301', '237.701'])
  assert.equal(source[0].unitCode, '237.301')
  assert.equal(normalizeRevenueTerritories([row('I2_C3', '237', {})])[0].unitCode, '237')
})

test('province report shows both KPIs, omits area rows and retains each KPI field set across periods', () => {
  const vue = require('vue')
  const sfc = require('@vue/compiler-sfc')
  const source = fs.readFileSync(require.resolve('../src/components/charts/KpiDebtProvinceReport.vue'), 'utf8')
  const script = sfc.compileScript(sfc.parse(source).descriptor, { id: 'debt-province-check' }).content
  const compiled = ts.transpileModule(script, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  const module = { exports: {} }
  const loader = name => {
    if (name === 'vue') return vue
    if (name === 'vuetify') return { useTheme: () => ({ global: { current: { value: { dark: false } } } }) }
    if (name.includes('kpi-operating')) return utils
    if (name.includes('chart-theme')) return { adaptChartOptionForTheme: value => value }
    return {}
  }
  new Function('require', 'module', 'exports', compiled)(loader, module, module.exports)
  const rows = [
    row('I2_C3', '237', { TONG_PHAT_SINH: 100, TONG_TRA: 90, LK_TONG_PHAT_SINH: 1000, LK_TONG_TRA: 900 }),
    row('L2_C3', '237', { PHAT_SINH_TS: 80, TRA_PS: 50, LK_PHAT_SINH_TS: 800, LK_TRA_PS: 500, LK_TYLE_THANHTOAN: 62.5 }),
    row('I2_C3', '237.301', { TONG_TRA: 20 }),
  ]
  const props = vue.reactive({ rows: utils.operatingRowsForPeriod(rows, 'debt', 'monthly'), month: '2026-11', period: 'monthly' })
  const vm = module.exports.default.setup(props, { expose() {} })
  assert.deepEqual(vm.reports.value.map(report => report.row.kpi), ['I2_C3', 'L2_C3'])
  const [i2, l2] = vm.reports.value
  assert.equal(i2.slices[0].value, 90)
  assert.equal(i2.fields.length, 9)
  assert.equal(l2.fields.length, 4)
  assert.equal(l2.slices.length, 0)
  assert.equal(l2.nonManual, true)
  assert.equal(l2.row.metrics.TRA_PS, 50)
  props.rows = utils.operatingRowsForPeriod(rows, 'debt', 'cumulative')
  props.period = 'cumulative'
  assert.equal(vm.reports.value[0].slices[0].value, 900)
  assert.equal(vm.reports.value[1].row.metrics.TRA_PS, 500)
  assert.equal(vm.reports.value[1].row.metrics.TYLE_THANHTOAN, 62.5)
  props.rows = []
  assert.equal(vm.reports.value.length, 0)
})
