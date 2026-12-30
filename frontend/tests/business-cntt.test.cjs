const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vue = require('vue')
const echarts = require('echarts')
const ExcelJS = require('exceljs')
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
const cache = new Map()
function loadFile(filename) {
  filename = path.resolve(filename)
  if (cache.has(filename)) return cache.get(filename)
  const m = { exports: {} }
  new Function('require', 'module', 'exports', compile(fs.readFileSync(filename, 'utf8')))(name => name.startsWith('.') ? loadFile(path.resolve(path.dirname(filename), `${name}.ts`)) : require(name), m, m.exports)
  cache.set(filename, m.exports)
  return m.exports
}
const utils = loadFile(path.join(__dirname, '../src/utils/business-cntt.ts'))
const row = { id: 0, unitCode: '237.701', unitName: 'VNPT An Khê', teamName: 'Team', employeeCode: '0001', employeeName: 'Employee',
  subscriberCode: '000002', subscriberName: '=NOT_A_FORMULA()', completedDate: '2026-11-01', service: 'VNPT CA',
  revenue: 1000000, prepaidRevenue: 800000, equipmentRevenue: 200000, groupARevenue: 1000000, groupBRevenue: 0, groupCRevenue: 0 }
const rows = [row, { ...row, id: 1, unitCode: '237.711', unitName: 'VNPT Quy Nhơn', revenue: 3000000, prepaidRevenue: 3000000, equipmentRevenue: 0, groupARevenue: 0, groupBRevenue: 3000000 }]
test('currency auto-scales VND without changing the source value and keeps missing distinct from zero', () => {
  assert.equal(utils.cnttMoney(3249470000).text, '3,25 tỷ đồng')
  assert.equal(utils.cnttMoney(783530000).text, '783,53 triệu đồng')
  assert.equal(utils.cnttMoney(950000).text, '950.000 đồng')
  assert.equal(utils.cnttMoney(1000000000).text, '1 tỷ đồng')
  assert.equal(utils.cnttMoney(1000000).text, '1 triệu đồng')
  assert.equal(utils.cnttMoney(0).text, '0 đồng')
  assert.equal(utils.cnttMoney(null).text, '—')
  assert.equal(utils.cnttMoney(-2000000000).text, '-2 tỷ đồng')
  assert.equal(utils.cnttMoneyScale([null, 3000000000, 10]).divisor, 1000000000)
  assert.equal(row.revenue, 1000000)
})
function component(filename, props, exposed, api = {}, dark = false) {
  const m = { exports: {} }, events = []
  const source = fs.readFileSync(path.join(__dirname, `../src/${filename}.vue`), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const value = new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn {${exposed}}`)(name => {
    if (name === 'vue') return { ...vue, onMounted: () => {} }
    if (name === 'vuetify') return { useTheme: () => ({ global: { current: { value: { dark } } } }) }
    if (name.includes('/utils/')) return loadFile(path.join(__dirname, `../src/utils/${name.split('/').at(-1)}.ts`))
    if (name.endsWith('/api/business-cntt.api')) return { businessCnttApi: api }
    if (name.endsWith('/api/health.api')) return { getApiErrorMessage: () => 'Failed' }
    if (name.endsWith('.json')) return require(path.join(__dirname, '../src/assets/gia-lai-service-centers.json'))
    return {}
  }, m, m.exports, () => props, () => (...args) => events.push(args))
  return { ...value, events }
}
test('totals use each returned row once, preserve null/zero and never add A/B/C to prepaid/equipment', () => {
  const groups = utils.cnttSummaries([row, row], 'unit')
  assert.equal(groups[0].count, 2)
  assert.equal(groups[0].revenue, 2000000)
  assert.equal(groups[0].groupARevenue, 2000000)
  assert.equal(groups[0].equipmentRevenue, 400000)
  assert.equal(groups[0].groupBRevenue, 0)
  assert.equal(utils.cnttSummaries([row, { ...row, revenue: null }], 'unit')[0].revenue, null)
  assert.equal(utils.cnttSummaries(rows, 'employee').length, 2)
  assert.equal(utils.cnttSummaries(rows, 'team').length, 2)
  assert.equal(utils.cnttSummaries(rows, 'unit')[0].unitName, 'VNPT Quy Nhơn')
})
test('unclassified revenue goes to Other, while null or overallocated groups remain unresolved', () => {
  const unclassified = { ...row, service: '1900', revenue: 5950414, prepaidRevenue: 5950414, equipmentRevenue: 0, groupARevenue: 0, groupBRevenue: 0, groupCRevenue: 0 }
  assert.equal(utils.cnttOtherRevenue(unclassified), 5950414)
  assert.equal(utils.cnttOtherRevenue(row), 0)
  assert.equal(utils.cnttOtherRevenue({ ...row, groupARevenue: null }), null)
  assert.equal(utils.cnttOtherRevenue({ ...row, revenue: null }), null)
  assert.equal(utils.cnttOtherRevenue({ ...row, groupARevenue: 2000000 }), null)
  const source = [row, unclassified]
  assert.equal(utils.cnttSummaries(source, 'unit')[0].otherRevenue, 5950414)
  const chart = component('components/charts/BusinessCnttCharts', { rows: source, units: utils.cnttSummaries(source, 'unit'), fromDate: '2026-11-01', toDate: '2026-11-02' }, 'groups:groups.value,groupsComplete:groupsComplete.value,groupPie:groupPie.value')
  assert.equal(chart.groups.find(group => group.name === 'Dịch vụ khác').value, 5950414)
  assert.equal(chart.groupsComplete, true)
  assert.equal(chart.groupPie.series[0].data.reduce((sum, item) => sum + item.value, 0), 6950414)
  assert.equal(unclassified.otherRevenue, undefined)
})
test('charts render in both themes with correct currency conversion, daily buckets and clickable unit IDs', () => {
  for (const dark of [false, true]) {
    const units = utils.cnttSummaries(rows, 'unit')
    const chart = component('components/charts/BusinessCnttCharts', { rows, units, fromDate: '2026-11-01', toDate: '2026-11-02' }, 'daily:daily.value,unitChart:unitChart.value,groupPie:groupPie.value,selectUnit', {}, dark)
    assert.deepEqual(chart.daily.series[0].data, [4, 0])
    assert.deepEqual(chart.daily.series[1].data, [2, 0])
    assert.deepEqual(chart.unitChart.series[0].data, [3, .8])
    assert.deepEqual(chart.unitChart.series[1].data, [0, .2])
    assert.notEqual(chart.daily.series[0].itemStyle.color, chart.daily.series[1].lineStyle.color)
    for (const option of [chart.daily, chart.unitChart, chart.groupPie]) {
      const renderer = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 900, height: 400 })
      try { renderer.setOption({ ...option, animation: false }); assert.ok(renderer.renderToSVGString().includes('<svg')) } finally { renderer.dispose() }
    }
    chart.selectUnit({ componentType: 'series', dataIndex: 0 })
    assert.deepEqual(chart.events, [['unit', '237.711']])
  }
})
test('billion-scale charts share axis units while tooltips show each original amount in its appropriate unit', () => {
  const data = [{ ...row, revenue: 2000000000, prepaidRevenue: 1800000000, equipmentRevenue: 200000000 }]
  const chart = component('components/charts/BusinessCnttCharts', { rows: data, units: utils.cnttSummaries(data, 'unit'), fromDate: '2026-11-01', toDate: '2026-11-02' }, 'daily:daily.value,unitChart:unitChart.value')
  assert.equal(chart.daily.yAxis[0].name, 'tỷ đồng')
  assert.deepEqual(chart.daily.series[0].data, [2, 0])
  assert.equal(chart.daily.series[0].tooltip.valueFormatter(2), '2 tỷ đồng')
  assert.equal(chart.unitChart.xAxis.name, 'tỷ đồng')
  assert.deepEqual(chart.unitChart.series[1].data, [.2])
  assert.equal(chart.unitChart.series[1].tooltip.valueFormatter(.2), '200.000.000 đồng')
  assert.equal(data[0].equipmentRevenue, 200000000)
})
test('unit chart limits to top eight without dropping report data and clicks follow the displayed order', () => {
  const data = Array.from({ length: 10 }, (_, id) => ({ ...row, id, unitCode: `unit-${id}`, unitName: `Unit ${id}`, revenue: (id + 1) * 1000000, prepaidRevenue: (id + 1) * 1000000, equipmentRevenue: 0 }))
  const units = utils.cnttSummaries(data, 'unit').reverse()
  const props = vue.reactive({ rows: data, units, fromDate: '2026-11-01', toDate: '2026-11-02' })
  const chart = component('components/charts/BusinessCnttCharts', props, 'unitChart,showAllUnits,visibleUnits,selectUnit')
  assert.deepEqual(chart.unitChart.value.yAxis.data, ['Unit 9', 'Unit 8', 'Unit 7', 'Unit 6', 'Unit 5', 'Unit 4', 'Unit 3', 'Unit 2'])
  assert.equal(props.units.length, 10)
  assert.equal(props.rows.length, 10)
  assert.equal(chart.unitChart.value.series[1].label.formatter({ dataIndex: 0 }), '10 triệu')
  chart.selectUnit({ componentType: 'series', dataIndex: 0 })
  assert.deepEqual(chart.events[0], ['unit', 'unit-9'])
  chart.showAllUnits.value = true
  assert.equal(chart.unitChart.value.yAxis.data.length, 10)
  chart.selectUnit({ componentType: 'series', dataIndex: 9 })
  assert.deepEqual(chart.events[1], ['unit', 'unit-0'])
  props.units = [{ ...units[0], revenue: 2000000000, prepaidRevenue: 2000000000 }]
  assert.equal(chart.unitChart.value.xAxis.name, 'tỷ đồng')
  props.units = [units[0]]
  assert.equal(chart.unitChart.value.xAxis.name, 'triệu đồng')
})
test('report ignores stale responses; unit/team filters isolate employees and chart filters affect table data', async () => {
  const effect = vue.effectScope(), pending = []
  const app = effect.run(() => component('views/BusinessCnttView', {}, 'load,report,rows,unit,employee,service,team,units,employeeOptions,clearFilters,fromDate,toDate', { report: () => new Promise(resolve => pending.push(resolve)) }))
  try {
    const first = app.load(), second = app.load()
    pending[1]({ fromDate: '2026-11-01', toDate: '2026-11-02', rows }); await second
    pending[0]({ fromDate: '2026-10-01', toDate: '2026-10-02', rows: [] }); await first
    assert.equal(app.rows.value.length, 2)
    app.unit.value = '237.701'; await vue.nextTick()
    assert.equal(app.rows.value.length, 1)
    assert.equal(app.employeeOptions.value.length, 1)
    app.employee.value = app.employeeOptions.value[0].value
    app.unit.value = '237.711'; await vue.nextTick()
    assert.equal(app.employee.value, null)
    assert.equal(app.rows.value[0].unitCode, '237.711')
    app.service.value = 'missing'; assert.equal(app.rows.value.length, 0)
    app.clearFilters(); assert.equal(app.rows.value.length, 2)
    app.fromDate.value = '2026-11-01'; app.toDate.value = '2026-12-01'; await vue.nextTick(); await app.load()
    assert.equal(pending.length, 2); assert.equal(app.report.value, null)
  } finally { effect.stop() }
})
test('map preserves non-geographic units and declines ambiguous shared-area mappings', () => {
  const chart = component('components/BusinessCnttMapDialog', { modelValue: true, rows: [...rows,
    { ...row, id: 3, unitCode: 'other', unitName: 'Support Centre' },
    { ...row, id: 4, unitCode: 'same-area', unitName: 'TTVT An Khê' },
  ], period: 'Example' }, 'mapped:mapped.value,unmapped:unmapped.value,units:units.value')
  assert.equal(chart.units.length, 4)
  assert.equal(chart.mapped.length, 1)
  assert.equal(chart.mapped[0].key, '237.711')
  assert.equal(chart.unmapped.length, 3)
})
test('Excel serializes every filtered row, dates and leading zeros safely, with compact height and all monetary fields', async () => {
  const { createBusinessCnttWorkbook, cnttExportRows } = loadFile(path.join(__dirname, '../src/utils/business-cntt-export.ts'))
  const snapshot = { fromDate: '2026-11-01', toDate: '2026-11-30', filters: [], search: '', rows: Array.from({ length: 53 }, (_, id) => ({ ...row, id, groupARevenue: id === 0 ? 0 : row.groupARevenue })) }
  const data = await createBusinessCnttWorkbook(snapshot).xlsx.writeBuffer()
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(data)
  const sheet = workbook.worksheets[0]
  assert.equal(sheet.rowCount, 59)
  assert.equal(sheet.columnCount, 16)
  assert.equal(sheet.getCell(7, 2).value.toISOString().slice(0, 10), '2026-11-01')
  assert.equal(sheet.getCell(7, 5).value, '0001')
  assert.equal(sheet.getCell(7, 7).value, '000002')
  assert.equal(sheet.getCell(7, 8).value, '=NOT_A_FORMULA()')
  assert.equal(sheet.getCell(7, 10).value, 1000000)
  assert.equal(sheet.getCell(7, 16).value, 1000000)
  assert.equal(sheet.getCell(8, 16).value, 0)
  assert.equal(sheet.getRow(7).height, 26)
  assert.equal(cnttExportRows({ ...snapshot, search: 'not_a_formula' }).length, 53)
  assert.equal(cnttExportRows({ ...snapshot, search: '237.701' }).length, 0)
  assert.equal(snapshot.rows[0].ordinal, undefined)
})
