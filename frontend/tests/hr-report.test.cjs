const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')

function setup() {
  const cleanup = [], m = { exports: {} }
  const source = ts.transpileModule(fs.readFileSync(require.resolve('../src/composables/useHrReport.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('require', 'module', 'exports', source)(name => name === 'vue' ? { ...vue, onBeforeUnmount: fn => cleanup.push(fn) }
    : { getAuthErrorMessage: e => e.message }, m, m.exports)
  const scope = vue.effectScope(), filter = vue.ref('A'), detail = vue.ref(''), requests = []
  const state = scope.run(() => m.exports.useHrReport(() => [filter.value], () => true, input => new Promise(resolve => requests.push({ input, resolve })), () => [detail.value]))
  return { state, filter, detail, requests, stop: () => { cleanup.forEach(fn => fn()); scope.stop() } }
}

test('a slow response for an old unit cannot overwrite the newly selected unit', async () => {
  const app = setup()
  try {
    const first = app.state.load()
    app.filter.value = 'B'
    await vue.nextTick()
    const second = app.state.load()
    app.requests[1].resolve({ rows: [{ unit: 'B' }], summary: [], total: 1 })
    await second
    app.requests[0].resolve({ rows: [{ unit: 'A' }], summary: [], total: 1 })
    await first
    assert.equal(app.state.report.value.rows[0].unit, 'B')
  } finally { app.stop() }
})

test('searching and paging keep the overview stable while a new scope clears old data', async () => {
  const app = setup()
  try {
    const first = app.state.load()
    app.requests[0].resolve({ rows: [], summary: [{ unit: 'A', total: 10 }], total: 10 })
    await first
    app.state.page.value = 2
    await vue.nextTick()
    assert.equal(app.state.report.value.summary[0].total, 10)
    app.state.search.value = 'test'
    await vue.nextTick()
    assert.equal(app.state.page.value, 1)
    assert.equal(app.state.report.value.summary[0].total, 10)
    app.filter.value = 'B'
    await vue.nextTick()
    assert.equal(app.state.report.value, null)
    assert.equal(app.state.loading.value, true)
  } finally { app.stop() }
})
test('chart detail filters reset pagination while retaining the overview during reload', async () => {
  const app = setup()
  try {
    const first = app.state.load()
    app.requests[0].resolve({ rows: [], summary: [{ unit: 'A', total: 72 }], total: 72 })
    await first
    app.state.page.value = 3
    await vue.nextTick()
    app.detail.value = 'qualification:degree'
    await vue.nextTick()
    assert.equal(app.state.page.value, 1)
    assert.equal(app.state.loading.value, true)
    assert.equal(app.state.report.value.summary[0].total, 72)
  } finally { app.stop() }
})
