const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')
const echarts = require('echarts')
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const utils = { exports: {} }
new Function('require', 'module', 'exports', compile(fs.readFileSync(require.resolve('../src/utils/hr.ts'), 'utf8')))(require, utils, utils.exports)
function chart(rows, selectedMonth = null, kind = 'collaborator') {
  const source = fs.readFileSync(require.resolve('../src/components/charts/HrRecruitmentTimeline.vue'), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const m = { exports: {} }, events = []
  const instance = new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn {option: option.value, select}`)(name => name === 'vue' ? vue
    : name === 'vuetify' ? { useTheme: () => ({ global: { current: { value: { dark: false } } } }) }
    : name.endsWith('/utils/hr') ? utils.exports
    : name.endsWith('/utils/chart-theme') ? { adaptChartOptionForTheme: value => value } : {}, m, m.exports,
  () => ({ rows, year: 2026, selectedMonth, unit: null, kind }), () => (...args) => events.push(args))
  return { ...instance, events }
}
test('timeline fills all twelve months, separates new hires/transfers, and retains the annual context', () => {
  const { option } = chart([{ month: 1, category: 'Tuyển dụng mới', total: 68 }, { month: 10, category: 'Tuyển dụng mới', total: 1 }, { month: 10, category: 'Điều động đến', total: 2 }], 10)
  assert.equal(option.xAxis.data.length, 12)
  assert.equal(option.series.length, 2)
  assert.deepEqual(option.series[0].data.map(item => item.value), [68, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0])
  assert.equal(option.series[1].data[9].value, 2)
  assert.equal(option.series[0].data[0].itemStyle.opacity, .4)
  assert.equal(option.series[0].data[9].itemStyle.opacity, 1)
  assert.ok(option.tooltip.formatter([{ dataIndex: 9 }]).includes('Tổng: 3 hồ sơ'))
  const renderer = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 1100, height: 320 })
  try { renderer.setOption({ ...option, animation: false }); assert.ok(renderer.renderToSVGString().includes('<svg')) } finally { renderer.dispose() }
})
test('clicking a month selects it; clicking the selected month returns to the full year', () => {
  const selected = chart([], 10)
  selected.select({ componentType: 'series', dataIndex: 9 })
  selected.select({ componentType: 'series', dataIndex: 0 })
  assert.deepEqual(selected.events, [['selectMonth', null], ['selectMonth', 1]])
})
test('probation keeps the source pass/fail categories and empty months stay at zero', () => {
  const { option } = chart([{ month: 11, category: 'KHONG_DAT', total: 4 }], null, 'probation')
  assert.equal(option.series[0].name, 'Đạt')
  assert.equal(option.series[1].name, 'Không đạt')
  assert.equal(option.series[0].itemStyle.color, '#20984f')
  assert.equal(option.series[1].itemStyle.color, '#d5424b')
  assert.equal(option.series[1].itemStyle.color, option.series[1].data[10].itemStyle.color)
  assert.equal(option.series[1].data[10].value, 4)
  assert.equal(option.series[1].data[11].value, 0)
})
test('probation stacks monthly counts and displays actual totals above months with either or both outcomes', () => {
  const { option } = chart([{ month: 1, category: 'DAT', total: 12 }, { month: 2, category: 'DAT', total: 4 }, { month: 2, category: 'KHONG_DAT', total: 1 }, { month: 9, category: 'KHONG_DAT', total: 7 }], null, 'probation')
  assert.ok(option.series.every(series => series.stack === 'month-outcome'))
  assert.deepEqual(option.series[1].markPoint.data.map(point => point.value), [12, 5, 7])
  assert.equal(option.series[0].label.position, 'inside')
  assert.equal(option.series[1].label.formatter({ value: 1 }), '')
  assert.ok(option.tooltip.formatter([{ dataIndex: 1 }]).includes('Tỷ lệ đạt: 80%'))
  assert.ok(option.tooltip.formatter([{ dataIndex: 11 }]).includes('Tỷ lệ đạt: —'))
  const renderer = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 460, height: 340 })
  try { renderer.setOption({ ...option, animation: false }); assert.ok(renderer.renderToSVGString().includes('<svg')) } finally { renderer.dispose() }
})
