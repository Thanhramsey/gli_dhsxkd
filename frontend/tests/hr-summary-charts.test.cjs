const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')
const echarts = require('echarts')
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const utils = { exports: {} }
new Function('require', 'module', 'exports', compile(fs.readFileSync(require.resolve('../src/utils/hr.ts'), 'utf8')))(require, utils, utils.exports)
function option(rows, training = false) {
  const source = fs.readFileSync(require.resolve('../src/components/charts/HrSummaryCharts.vue'), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const m = { exports: {} }
  return new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn bar.value`)(name => name === 'vue' ? vue
    : name === 'vuetify' ? { useTheme: () => ({ global: { current: { value: { dark: false } } } }) }
    : name.endsWith('/utils/hr') ? utils.exports
    : name.endsWith('/utils/chart-theme') ? { adaptChartOptionForTheme: value => value } : {}, m, m.exports,
  () => ({ rows, training, selectedUnit: null }), () => () => {})
}
test('recruitment compares unit counts across stacked categories without a redundant percentage line', () => {
  const chart = option([{ unit: 'A', category: 'New', total: 3 }, { unit: 'B', category: 'New', total: 5 }, { unit: 'A', category: 'Transfer', total: 2 }])
  assert.equal(chart.xAxis[0].type, 'category')
  assert.equal(chart.yAxis.length, 1)
  assert.equal(chart.series.some(series => series.type === 'line'), false)
  assert.deepEqual(chart.series.map(series => series.data.map(item => item.value)), [[3, 5], [2, 0]])
  assert.ok(!chart.tooltip.formatter([{ dataIndex: 0 }]).includes('%'))
  const instance = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 1200, height: 400 })
  try {
    instance.setOption({ ...chart, animation: false })
    assert.ok(instance.renderToSVGString().includes('<svg'))
  } finally { instance.dispose() }
})
test('empty scopes preserve zero counts', () => {
  const chart = option([{ unit: 'A', category: 'New', total: 0 }])
  assert.deepEqual(chart.series[0].data.map(item => item.value), [0])
})
test('training keeps its original stacked progress and source ranking, without a recruitment share line', () => {
  const chart = option([{ unit: 'A', total: 10, done: 8, pending: 2, rate: 80, rank: 3 }], true)
  assert.equal(chart.series.some(series => series.type === 'line'), false)
  assert.equal(chart.xAxis.length, 1)
  assert.ok(chart.series[1].label.formatter({ value: 2, dataIndex: 0 }).includes('Hạng 3'))
})
