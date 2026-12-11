const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')
const compile = text => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const utils = { exports: {} }
new Function('require', 'module', 'exports', compile(fs.readFileSync(require.resolve('../src/utils/hr.ts'), 'utf8')))(require, utils, utils.exports)

function charts(breakdowns, dark = false, selectedFilters = {}, onSelect = () => {}) {
  const source = fs.readFileSync(require.resolve('../src/components/charts/HrRecruitmentBreakdowns.vue'), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const m = { exports: {} }
  const instance = new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn { charts: charts.value, select }`)(name => name === 'vue' ? vue
    : name === 'vuetify' ? { useTheme: () => ({ global: { current: { value: { dark } } } }) }
    : name.endsWith('/utils/hr') ? utils.exports
    : name.endsWith('/utils/chart-theme') ? { adaptChartOptionForTheme: value => value } : {}, m, m.exports, () => ({ breakdowns, selectedFilters }), () => onSelect)
  return Object.assign(instance.charts, { select: instance.select })
}

test('composition percentages include missing records instead of overstating the known categories', () => {
  const chart = charts([{ key: 'qualification', title: 'Trình độ', items: [{ name: 'Đại học', total: 59 }, { name: 'Chưa cập nhật', total: 13 }] }])[0]
  assert.equal(chart.total, 72)
  assert.equal(chart.items[0].rate, 59 / 72 * 100)
  assert.equal(chart.items[1].color, '#8193a3')
  assert.equal(chart.option.series[0].data[1].value, 13 / 72 * 100)
  assert.match(chart.option.series[0].label.formatter({ dataIndex: 1 }), /13/)
})
test('gender donut and legend use the same full-population counts and escape source labels in tooltips', () => {
  const chart = charts([{ key: 'gender', title: 'Giới tính', items: [{ name: 'Nam', total: 50 }, { name: 'Nữ', total: 22 }, { name: '<script>', total: 1 }] }])[0]
  assert.equal(chart.total, 73)
  assert.equal(chart.option.series[0].data.reduce((sum, item) => sum + item.value, 0), 73)
  assert.equal(chart.items[1].rate, 22 / 73 * 100)
  assert.ok(chart.option.tooltip.formatter({ dataIndex: 2 }).includes('&lt;script&gt;'))
})
test('empty scopes never produce NaN percentages or an invented count', () => {
  const chart = charts([{ key: 'job', title: 'Vị trí học việc', items: [] }], true)[0]
  assert.equal(chart.total, 0)
  assert.deepEqual(chart.option.series[0].data, [])
})
test('click filters preserve raw null values and selected groups remain highlighted', () => {
  const events = []
  const result = charts([{ key: 'qualification', title: 'Trình độ', items: [{ name: 'Đại học', value: 'Đại học', total: 59 }, { name: 'Chưa cập nhật', value: null, total: 13 }] }], false, { qualification: null }, (...args) => events.push(args))
  result.select('qualification', { componentType: 'series', dataIndex: 1 })
  result.select('qualification', { componentType: 'series', dataIndex: 0 })
  assert.deepEqual(events, [['selectFilter', 'qualification', null], ['selectFilter', 'qualification', 'Đại học']])
  assert.equal(result[0].items[1].active, true)
  assert.equal(result[0].items[0].opacity, .35)
  assert.equal(result[0].total, 72)
})
