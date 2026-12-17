const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')
const echarts = require('echarts')
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
function loadUtil(name) {
  const m = { exports: {} }
  new Function('module', 'exports', compile(fs.readFileSync(require.resolve(`../src/utils/${name}.ts`), 'utf8')))(m, m.exports)
  return m.exports
}
const utils = loadUtil('huu-tuyen')
const rows = [
  { id: 0, territoryCode: 'a', territoryName: 'Area', unitCode: 'dev', unitName: 'Unit', employeeCode: '01', employeeName: 'Employee', completedDate: '2026-11-01', service: 'Fiber', charge: 100000, quantityPlan: 10, revenuePlan: 1000000 },
  { id: 1, territoryCode: 'a', territoryName: 'Area', unitCode: 'dev', unitName: 'Unit', employeeCode: '01', employeeName: 'Employee', completedDate: '2026-11-01', service: 'Fiber', charge: 0, quantityPlan: 10, revenuePlan: 1000000 },
]
function component(path, props, additions, api = {}, dark = false) {
  const m = { exports: {} }, events = []
  const source = fs.readFileSync(require.resolve(`../src/${path}.vue`), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const instance = new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn {${additions}}`)(name => name === 'vue' ? { ...vue, onMounted: () => {} }
    : name === 'vuetify' ? { useTheme: () => ({ global: { current: { value: { dark } } } }) }
    : name.endsWith('/utils/huu-tuyen') ? utils : name.endsWith('/utils/kpi-service-color') ? loadUtil('kpi-service-color')
    : name.endsWith('/utils/chart-theme') ? loadUtil('chart-theme')
    : name.endsWith('/utils/huu-tuyen-export') ? { downloadHuuTuyenWorkbook: api.download }
    : name.endsWith('/api/huu-tuyen.api') ? { huuTuyenApi: api } : {}, m, m.exports, () => props, () => (...args) => events.push(args))
  return { ...instance, events }
}
test('charts render with both metrics/themes, inclusive daily buckets, non-repeated plan and filter clicks', () => {
  for (const metric of ['count', 'charge']) for (const dark of [false, true]) {
    const chart = component('components/charts/HuuTuyenCharts', { rows, units: utils.huuSummaries(rows, 'unit'), fromDate: '2026-11-01', toDate: '2026-11-02', metric, comparePlan: true }, 'pie:pie.value,timeline:timeline.value,comparison:comparison.value,chooseUnit,chooseService', {}, dark)
    assert.deepEqual(chart.timeline.series[0].data, [2, 0])
    assert.deepEqual(chart.timeline.series[1].data, [.1, 0])
    assert.equal(chart.comparison.series[1].data[0], metric === 'count' ? 10 : 1)
    assert.equal(chart.timeline.series[1].lineStyle.type, 'solid')
    assert.equal(chart.comparison.series[1].connectNulls, true)
    assert.equal(chart.comparison.series[1].lineStyle.type, 'solid')
    assert.notEqual(chart.comparison.series[0].itemStyle.color, chart.comparison.series[1].itemStyle.color)
    for (const option of [chart.pie, chart.timeline, chart.comparison]) {
      const renderer = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 900, height: 380 })
      try { renderer.setOption({ ...option, animation: false }); assert.ok(renderer.renderToSVGString().includes('<svg')) } finally { renderer.dispose() }
    }
    chart.chooseUnit({ componentType: 'series', dataIndex: 0 }); chart.chooseService({ name: 'Fiber' })
    assert.deepEqual(chart.events, [['unit', 'dev'], ['service', 'Fiber']])
  }
})
test('filtered territory/employee views never display development-unit plans', () => {
  const chart = component('components/charts/HuuTuyenCharts', { rows, units: utils.huuSummaries(rows, 'unit', false), fromDate: '2026-11-01', toDate: '2026-11-01', metric: 'count', comparePlan: false }, 'comparison:comparison.value')
  assert.equal(chart.comparison.series.length, 1)
})

test('joining known plan points keeps unknown plans null instead of assigning zero or interpolated values', () => {
  const summary = [
    { key: 'a', name: 'A', count: 10, quantityPlan: 5, revenuePlan: 500 },
    { key: 'b', name: 'B', count: 8, quantityPlan: null, revenuePlan: null },
    { key: 'c', name: 'C', count: 6, quantityPlan: 4, revenuePlan: 400 },
  ]
  const chart = component('components/charts/HuuTuyenCharts', { rows, units: summary, fromDate: '2026-11-01', toDate: '2026-11-01', metric: 'count', comparePlan: true }, 'comparison:comparison.value')
  assert.deepEqual(chart.comparison.series[1].data, [5, null, 4])
  assert.equal(chart.comparison.series[1].connectNulls, true)
})
test('a stale report cannot overwrite the latest response; invalid ranges never call the API', async () => {
  const pending = [], scope = vue.effectScope()
  const app = scope.run(() => component('views/HuuTuyenView', {}, 'load,report,fromDate,toDate,rows,unit,territory,employee,comparePlan', {
    report: () => new Promise(resolve => pending.push(resolve)),
  }))
  try {
    const first = app.load(), second = app.load()
    const newer = { fromDate: '2026-11-01', toDate: '2026-11-02', rows }
    pending[1](newer); await second
    pending[0]({ fromDate: '2026-10-01', toDate: '2026-10-02', rows: [] }); await first
    assert.equal(app.report.value.rows.length, 2)
    app.unit.value = 'dev'; app.territory.value = 'a'; await vue.nextTick()
    assert.equal(app.rows.value.length, 2); assert.equal(app.comparePlan.value, true)
    app.fromDate.value = '2026-11-01'; app.toDate.value = '2026-12-01'; await vue.nextTick()
    await app.load()
    assert.equal(pending.length, 2); assert.equal(app.report.value, null)
  } finally { scope.stop() }
})

test('view selector defaults to developing units, regroups the same data and ignores inactive-view filters', async () => {
  const effect = vue.effectScope()
  const app = effect.run(() => component('views/HuuTuyenView', {}, 'report,scope,summary,rows,unit,territory,employee,comparePlan,selectUnit,tab'))
  try {
    app.report.value = { fromDate: '2026-11-01', toDate: '2026-11-02', rows: [
      rows[0], { ...rows[1], unitCode: 'dev2', unitName: 'Other developing unit' },
      { ...rows[0], id: 2, territoryCode: 'b', territoryName: 'Other territory' },
    ] }
    assert.equal(app.scope.value, 'unit')
    assert.deepEqual(app.summary.value.map(item => [item.key, item.count]), [['dev', 2], ['dev2', 1]])
    assert.equal(app.comparePlan.value, true)
    app.scope.value = 'territory'; await vue.nextTick()
    assert.deepEqual(app.summary.value.map(item => [item.key, item.count]), [['a', 2], ['b', 1]])
    assert.ok(app.summary.value.every(item => item.quantityPlan === null))
    app.selectUnit('a'); await vue.nextTick()
    assert.equal(app.rows.value.length, 2)
    app.scope.value = 'unit'; await vue.nextTick()
    assert.equal(app.rows.value.length, 3)
    assert.deepEqual(app.summary.value.map(item => [item.key, item.count]), [['dev', 2], ['dev2', 1]])
    assert.equal(app.comparePlan.value, true)
    assert.equal(app.summary.value[0].quantityPlan, 10)
    app.selectUnit('dev2'); await vue.nextTick()
    assert.equal(app.rows.value.length, 1)
    app.scope.value = 'territory'; await vue.nextTick()
    assert.equal(app.territory.value, 'a'); assert.equal(app.rows.value.length, 2)
    app.scope.value = 'unit'; await vue.nextTick()
    assert.equal(app.unit.value, 'dev2'); assert.equal(app.rows.value.length, 1)
  } finally { effect.stop() }
})

test('Excel action snapshots the full filtered detail source before lazy loading and prevents duplicate downloads', async () => {
  const effect = vue.effectScope(), downloads = []
  let release
  const wait = new Promise(resolve => { release = resolve })
  const app = effect.run(() => component('views/HuuTuyenView', {}, 'report,tab,search,exportDetails,exporting', {
    download: async snapshot => { downloads.push(snapshot); await wait },
  }))
  try {
    app.report.value = { fromDate: '2026-11-01', toDate: '2026-11-02', rows }
    app.tab.value = 'details'; app.search.value = 'Employee'
    const job = app.exportDetails()
    await app.exportDetails()
    app.report.value = { fromDate: '2026-12-01', toDate: '2026-12-02', rows: [] }
    app.search.value = 'Other'
    for (let index = 0; index < 5 && !downloads.length; index++) await Promise.resolve()
    assert.equal(downloads.length, 1)
    assert.equal(downloads[0].rows.length, 2)
    assert.equal(downloads[0].fromDate, '2026-11-01')
    assert.equal(downloads[0].search, 'Employee')
    release(); await job
    assert.equal(app.exporting.value, false)
  } finally { release(); effect.stop() }
})
