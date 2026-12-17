const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

test('user updates send only editable fields from the shared create/edit form', async () => {
  const source = fs.readFileSync(require.resolve('../src/api/admin.api.ts'), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const calls = []
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)(() => ({
    http: { patch: async (url, body) => calls.push([url, JSON.parse(JSON.stringify(body))]) },
  }), module, module.exports)
  const form = { account: 'example', employeeId: '487006', status: 0, groupIds: ['4'] }
  await module.exports.adminApi.updateUser('example', form)
  assert.deepEqual(calls[0], ['/admin/users/example', {
    employeeId: '487006', status: 0, groupIds: ['4'],
  }])
  assert.equal(form.account, 'example')
  await module.exports.adminApi.updateUser('example', { groupIds: [] })
  assert.deepEqual(calls[1], ['/admin/users/example', { groupIds: [] }])
})
