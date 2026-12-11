const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vue = require('vue')
function component() {
  const source = fs.readFileSync(require.resolve('../src/views/HrImportView.vue'), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  const calls = [], api = {
    preview: async (kind, file) => { calls.push(['preview', kind, file.name]); return { previewId: 'id', valid: 1, invalid: 1, existing: 0, total: 2, columns: [], rows: [
      { rowNumber: 2, values: {}, errors: [], warnings: [], exists: false }, { rowNumber: 3, values: {}, errors: ['Invalid date'], warnings: [], exists: false },
    ] } },
    commit: async (id, mode) => { calls.push(['commit', id, mode]); return { inserted: 1, updated: 0, skipped: 0, failed: 1, total: 2, rows: [{ rowNumber: 2, status: 'inserted', message: 'Added' }, { rowNumber: 3, status: 'error', message: 'Invalid date' }] } },
  }
  const m = { exports: {} }, scope = vue.effectScope()
  const instance = scope.run(() => new Function('require', 'module', 'exports', `${compiled}\nreturn {begin,file,preview,result,check,commit,consent,mode,rowFilter,displayedRows,counts,modalError}`)(name => name === 'vue' ? { ...vue, onMounted: () => {} }
    : name.endsWith('/api/hr-import.api') ? { hrImportApi: api, importError: () => 'error' } : name.endsWith('/utils/hr') ? { hrNumber: String } : {}, m, m.exports))
  instance.begin({ kind: 'official', title: 'Official', table: 'Table', headers: [] })
  return { ...instance, calls, stop: () => scope.stop() }
}
test('preview does not commit; writing requires consent and shows failed source rows after completion', async () => {
  const app = component()
  try {
    app.file.value = { name: 'data.xlsx', size: 100 }
    await app.check(); await app.commit()
    assert.deepEqual(app.calls, [['preview', 'official', 'data.xlsx']])
    app.consent.value = true; app.mode.value = 'update'; await vue.nextTick()
    assert.equal(app.consent.value, false)
    app.consent.value = true; await app.commit()
    assert.deepEqual(app.calls.at(-1), ['commit', 'id', 'update'])
    assert.equal(app.result.value.failed, 1)
    assert.equal(app.rowFilter.value, 'issues')
    assert.deepEqual(app.displayedRows.value.map(row => row.rowNumber), [3])
    await app.commit(); assert.equal(app.calls.length, 2)
  } finally { app.stop() }
})
test('unsupported and oversized files are rejected locally without a request', async () => {
  const app = component()
  try {
    app.file.value = { name: 'data.csv', size: 100 }; await app.check()
    assert.equal(app.calls.length, 0); assert.ok(app.modalError.value)
    app.file.value = { name: 'data.xlsx', size: 6 * 1024 * 1024 }; await app.check()
    assert.equal(app.calls.length, 0)
  } finally { app.stop() }
})
