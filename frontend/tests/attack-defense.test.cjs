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
  cache.set(filename, m.exports); return m.exports
}
const utils = loadFile(path.join(__dirname, '../src/utils/attack-defense.ts'))
const analysisUtils = loadFile(path.join(__dirname, '../src/utils/attack-defense-analysis.ts'))
const counts = (existing, developed, terminated, existingTerminated) => ({ existing, developed, terminated, existingTerminated })
function row(id, unitCode, unitName, current, previous = current) {
  return { id, partitionCode: '6', unitCode, unitName, areaCode: `000${id}`, areaName: `Area ${id}`, technicalStaff: 'Tech', businessStaff: 'Sales', amStaff: '',
    services: Object.fromEntries(utils.adServices.map(service => [service.value, { current: { ...current }, previous: { ...previous } }])) }
}
const rows = [row(1, 'a', 'TTVT An Khê', counts(100, 10, 30, 1), counts(100, 5, 20, 2)), row(2, 'b', 'TTVT Quy Nhơn', counts(900, 9, 50, 18), counts(800, 8, 10, 8))]
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)
function component(filename, props, exposed, api = {}, dark = false) {
  const m = { exports: {} }, events = []
  const source = fs.readFileSync(path.join(__dirname, `../src/${filename}.vue`), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
  const value = new Function('require', 'module', 'exports', 'defineProps', 'defineEmits', `${compile(source)}\nreturn {${exposed}}`)(name => {
    if (name === 'vue') return { ...vue, onMounted: () => {}, onBeforeUnmount: () => {} }
    if (name === 'vuetify') return { useTheme: () => ({ global: { current: { value: { dark } } } }) }
    if (name.includes('/utils/')) return loadFile(path.join(__dirname, `../src/utils/${name.split('/').at(-1)}.ts`))
    if (name.endsWith('/api/attack-defense.api')) return { attackDefenseApi: api }
    if (name.endsWith('/api/health.api')) return { getApiErrorMessage: () => 'Failed' }
    if (name.endsWith('.json')) return require(path.join(__dirname, '../src/assets/gia-lai-service-centers.json'))
    return {}
  }, m, m.exports, () => props, () => (...args) => events.push(args))
  return { ...value, events }
}
test('province rates are weighted from source totals; retention uses cohort terminations, never total terminations', () => {
  const result = utils.adTotals(rows, 'all')
  assert.equal(result.existing, 1000); assert.equal(result.developed, 19)
  close(result.attack, 1.9); close(result.churn, 1.9); close(result.retention, 98.1)
  const before = utils.adTotals(rows, 'all', 'previous')
  assert.equal(before.existing, 900); assert.equal(before.existingTerminated, 10)
  close(before.attack, 13 / 900 * 100)
  assert.notEqual(result.attack, (10 + 1) / 2)
})
test('zero/null denominators and impossible cohorts cannot become valid rates or decisions', () => {
  assert.equal(utils.adMetrics(counts(0, 10, 5, 0)).attack, null)
  assert.equal(utils.adMetrics(counts(null, 10, 5, 0)).retention, null)
  assert.equal(utils.adMetrics(counts(100, 10, 200, 101)).retention, null)
  const invalid = row(3, 'a', 'A', counts(10, 1, 20, 11))
  assert.equal(utils.adTotals([...rows, invalid], 'all').retention, null)
  assert.ok(utils.adIssues([invalid]).invalid > 0)
  assert.equal(utils.adClassify(utils.adMetrics(counts(0, 0, 0, 0)), utils.adTotals(rows, 'all')), 'unknown')
})
test('classification uses provincial thresholds and each indicator has its own competition ranking', () => {
  const baseline = utils.adMetrics(counts(100, 5, 3, 2))
  assert.equal(utils.adClassify(utils.adMetrics(counts(100, 5, 99, 2)), baseline), 'good')
  assert.equal(utils.adClassify(utils.adMetrics(counts(100, 1, 99, 1)), baseline), 'grow')
  assert.equal(utils.adClassify(utils.adMetrics(counts(100, 6, 99, 3)), baseline), 'retain')
  assert.equal(utils.adClassify(utils.adMetrics(counts(100, 1, 99, 3)), baseline), 'critical')
  const data = [...rows, row(3, 'c', 'C', counts(100, 10, 30, 5))]
  const groups = utils.adSummaries(data, 'all', 'unit', baseline)
  assert.equal(groups.find(item => item.unitKey === utils.adUnitKey(data[0])).attackRank, 1)
  assert.equal(groups.find(item => item.unitKey === utils.adUnitKey(data[2])).attackRank, 1)
  assert.equal(groups.find(item => item.unitKey === utils.adUnitKey(data[1])).attackRank, 3)
  assert.equal(groups.find(item => item.unitKey === utils.adUnitKey(data[0])).retentionRank, 1)
})
test('partition/area identities remain separate and the all-service total is not summed from service columns', () => {
  const other = { ...rows[0], partitionCode: '19' }
  const groups = utils.adSummaries([rows[0], other], 'all', 'area', utils.adTotals(rows, 'all'))
  assert.equal(groups.length, 2)
  assert.equal(groups[0].attackRank, null)
  assert.equal(utils.adIssues([rows[0], other]).duplicate, 0)
  assert.equal(utils.adIssues([rows[0], rows[0]]).duplicate, 1)
  assert.equal(utils.adTotals([rows[0]], 'all').existing, 100)
  assert.equal(utils.adTotals([rows[0]], 'fiber').existing, 100)
})
test('charts render in both themes, use real prior/current ratios and safe clickable matrix points', () => {
  const current = utils.adTotals(rows, 'all'), previous = utils.adTotals(rows, 'all', 'previous'), items = utils.adSummaries(rows, 'all', 'unit', current)
  for (const dark of [false, true]) {
    const chart = component('components/charts/AttackDefenseCharts', { current, previous, baseline: current, items, rows, fromDate: '2026-12-01', toDate: '2026-12-20', previousFromDate: '2026-11-01', previousToDate: '2026-11-20' }, 'trend:trend.value,matrix:matrix.value,serviceChart:serviceChart.value,choosePoint,chooseService', {}, dark)
    close(chart.trend.series[0].data[0], 13 / 900 * 100)
    close(chart.trend.series[0].data[1], 1.9)
    assert.equal(chart.matrix.series[0].markLine.data[0].xAxis, current.attack)
    assert.equal(chart.serviceChart.yAxis.data.length, 6)
    for (const option of [chart.trend, chart.matrix, chart.serviceChart]) {
      const renderer = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 820, height: 380 })
      try { renderer.setOption({ ...option, animation: false }); assert.ok(renderer.renderToSVGString().includes('<svg')) } finally { renderer.dispose() }
    }
    chart.choosePoint({ componentType: 'series', data: { item: items[0] } }); chart.chooseService({ componentType: 'series', dataIndex: 1 })
    assert.deepEqual(chart.events, [['select', items[0].key], ['service', 'fiber']])
    const unsafe = chart.matrix.tooltip.formatter({ data: { item: { ...items[0], name: '<img src=x onerror=alert(1)>' } } })
    assert.ok(!unsafe.includes('<img')); assert.ok(unsafe.includes('&lt;img'))
  }
})
test('drilldown filters cards/tables together while preserving provincial baseline and ranks', async () => {
  const effect = vue.effectScope(), report = { fromDate: '2026-12-01', toDate: '2026-12-20', previousFromDate: '2026-11-01', previousToDate: '2026-11-20', rows }
  const app = effect.run(() => component('views/AttackDefenseView', {}, 'report,level,unit,area,service,rows,current,baseline,units,areas,drillUnit,chooseMatrix,tab,compareColumns,headers,clearFilters'))
  try {
    app.report.value = report
    close(app.baseline.value.attack, 1.9)
    app.drillUnit(utils.adUnitKey(rows[1])); await vue.nextTick()
    assert.equal(app.tab.value, 'areas')
    assert.equal(app.rows.value.length, 1); close(app.current.value.attack, 1)
    close(app.baseline.value.attack, 1.9)
    assert.equal(app.units.value[0].attackRank, 2)
    app.chooseMatrix(utils.adAreaKey(rows[1])); await vue.nextTick()
    assert.equal(app.level.value, 'area'); assert.equal(app.units.value[0].attackRank, null)
    app.compareColumns.value = true
    assert.ok(app.headers.value.some(header => header.key === 'previous.existing'))
    app.clearFilters(); await vue.nextTick()
    assert.equal(app.rows.value.length, 2); assert.equal(app.service.value, 'all')
  } finally { effect.stop() }
})
test('area groups retain all areas including outliers and unknowns; choosing a row emits its real key', () => {
  const baseline = utils.adMetrics(counts(100, 5, 3, 2))
  const data = [counts(4, 6, 0, 0), counts(100, 1, 1, 1), counts(100, 6, 3, 3), counts(100, 1, 3, 3), counts(0, 1, 0, 0)]
    .map((value, index) => row(index, 'a', 'A', value))
  const items = utils.adSummaries(data, 'all', 'area', baseline)
  const effect = vue.effectScope()
  const app = effect.run(() => component('components/AttackDefenseGroups', { items, baseline }, 'groups,unknownCount,selectedItems,open,openGroup,chooseRow'))
  try {
    assert.equal(app.groups.value.reduce((total, group) => total + group.count, 0) + app.unknownCount.value, items.length)
    for (const status of ['good', 'grow', 'retain', 'critical', 'unknown']) {
      app.openGroup(status)
      assert.equal(app.open.value, true)
      assert.equal(app.selectedItems.value.length, 1)
      assert.equal(app.selectedItems.value[0].status, status)
    }
    app.openGroup('good')
    assert.equal(app.selectedItems.value[0].current.attack, 150)
    const chosen = app.selectedItems.value[0]
    app.chooseRow(null, { item: chosen })
    assert.deepEqual(app.events, [['select', chosen.key]])
    assert.equal(app.open.value, false)
  } finally { effect.stop() }
})

test('advice status filter only changes suggestions, counts all scoped areas and resets expansion', async () => {
  const effect = vue.effectScope()
  const app = effect.run(() => component('views/AttackDefenseView', {}, 'report,unit,level,rows,current,baseline,tableItems,recommendationStatus,recommendationFilters,recommendations,filteredRecommendations,showAllRecommendations'))
  try {
    app.report.value = { rows }
    await vue.nextTick()
    const total = app.current.value.existing, tableCount = app.tableItems.value.length
    const chosen = app.recommendationFilters.value.find(item => item.value !== 'all' && item.count > 0)
    app.showAllRecommendations.value = true
    app.recommendationStatus.value = chosen.value
    await vue.nextTick()
    assert.equal(app.showAllRecommendations.value, false)
    assert.equal(app.filteredRecommendations.value.length, chosen.count)
    assert.ok(app.recommendations.value.every(item => item.status === chosen.value))
    assert.equal(app.rows.value.length, rows.length)
    assert.equal(app.current.value.existing, total)
    assert.equal(app.tableItems.value.length, tableCount)
    assert.equal(app.baseline.value.existing, total)
    app.level.value = 'unit'; app.unit.value = utils.adUnitKey(rows[0])
    await vue.nextTick()
    assert.equal(app.recommendationStatus.value, 'all')
    app.recommendationStatus.value = 'critical'
    await vue.nextTick()
    assert.equal(app.recommendations.value.length, 0)
  } finally { effect.stop() }
})

test('analysis targets use current cohort and discrete counts with no rounding drift, clamping or invented plan', () => {
  const metrics = utils.adMetrics(counts(1000, 10, 99, 9))
  const benchmark = utils.adMetrics(counts(10000, 123, 100, 45))
  const retain = analysisUtils.adTarget(metrics, benchmark, 'retain')
  assert.equal(retain.actual, 9); assert.equal(retain.limit, 4); assert.equal(retain.gap, 5)
  close(retain.rate, 0.9); close(retain.reference, 0.45); assert.equal(retain.existing, 1000)
  const grow = analysisUtils.adTarget(metrics, benchmark, 'grow')
  assert.equal(grow.limit, 13); assert.equal(grow.gap, 3)
  const exact = utils.adMetrics(counts(100, 7, 3, 1))
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(1000, 70, 10, 10)), exact, 'grow').gap, 0)
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(1000, 70, 10, 10)), exact, 'retain').gap, 0)
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(4, 6, 0, 0)), utils.adMetrics(counts(4, 8, 0, 0)), 'grow').gap, 2)
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(0, 1, 0, 0)), exact, 'grow'), null)
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(100, 1, 101, 101)), exact, 'retain'), null)
  assert.equal(analysisUtils.adTarget(utils.adMetrics(counts(100, null, 0, 0)), exact, 'grow'), null)
  assert.equal(analysisUtils.adTarget(metrics, { ...exact, attack: Infinity }, 'grow'), null)
  const invalidArea = utils.adSummaries([row(99, 'a', 'A', counts(1, null, 9, 9), counts(1, 0, 0, 0))], 'all', 'area', exact)
  const invalid = analysisUtils.adAnalyze(invalidArea, metrics, metrics, exact)
  assert.equal(invalid.churnIncrease.entries.length, 0)
  assert.equal(invalid.churnIncrease.excluded, 1)
  assert.equal(invalid.grow.excluded, 1)
})

test('analysis prioritizes absolute impact over extreme small-cohort rates and explains concentration independently of net change', () => {
  const baseline = utils.adMetrics(counts(1000, 20, 10, 5))
  const data = [
    row(1, 'a', 'A', counts(10, 0, 1, 1), counts(10, 4, 0, 0)),
    row(2, 'a', 'A', counts(10000, 10, 100, 100), counts(9000, 40, 60, 60)),
    row(3, 'a', 'A', counts(1000, 30, 1, 1), counts(1000, 10, 50, 50)),
    row(4, 'a', 'A', counts(0, 1, 0, 0), counts(0, 0, 0, 0)),
  ]
  const current = utils.adTotals(data, 'all'), previous = utils.adTotals(data, 'all', 'previous')
  const areas = utils.adSummaries(data, 'all', 'area', baseline)
  const result = analysisUtils.adAnalyze(areas, current, previous, baseline)
  assert.equal(result.retain.entries[0].item.key, utils.adAreaKey(data[1]))
  assert.equal(result.retain.entries[0].gap, 50)
  assert.equal(result.retain.total, 51)
  assert.equal(result.retain.excluded, 1)
  close(result.retain.topShare, 100)
  assert.equal(result.grow.entries[0].gap, 190)
  assert.equal(result.churnIncrease.total, 41)
  assert.equal(current.existingTerminated - previous.existingTerminated, -8)
  close(result.churnIncrease.entries[0].share, 40 / 41 * 100)
  assert.equal(result.developmentDrop.total, 34)
  const recovery = analysisUtils.adTarget(current, previous, 'grow')
  assert.equal(result.previousTargets.grow.gap, recovery.gap)
  assert.equal(result.previousTargets.grow.existing, current.existing)
  assert.equal(result.previousTargets.grow.reference, previous.attack)
})

test('analysis UI follows filters and area selection from province opens the actual area with its parent unit', async () => {
  const effect = vue.effectScope()
  const app = effect.run(() => component('views/AttackDefenseView', {}, 'report,areas,current,previous,baseline,chooseAnalysisArea,unit,area,level,rows'))
  try {
    app.report.value = { rows }; await vue.nextTick()
    const current = app.current.value, previous = app.previous.value, baseline = app.baseline.value
    const panelProps = vue.reactive({ modelValue: false, areas: app.areas.value, current, previous, baseline, duplicate: false })
    const panel = effect.run(() => component('components/AttackDefenseAnalysis', panelProps, 'analysis,objective,entries,expanded,dialogOpen,selectArea'))
    assert.equal(panel.dialogOpen.value, false)
    panel.expanded.value = true; panel.objective.value = 'grow'; await vue.nextTick()
    assert.equal(panel.expanded.value, false)
    panelProps.modelValue = true
    await vue.nextTick()
    assert.equal(panel.dialogOpen.value, true)
    panel.selectArea(utils.adAreaKey(rows[1]))
    assert.deepEqual(panel.events, [['update:modelValue', false], ['select', utils.adAreaKey(rows[1])]])
    panelProps.modelValue = false
    app.chooseAnalysisArea(panel.events[1][1]); await vue.nextTick()
    assert.equal(panel.dialogOpen.value, false)
    assert.equal(app.level.value, 'area'); assert.equal(app.unit.value, utils.adUnitKey(rows[1]))
    assert.equal(app.area.value, utils.adAreaKey(rows[1])); assert.equal(app.rows.value.length, 1)
    assert.equal(app.baseline.value.existing, baseline.existing)
  } finally { effect.stop() }
})

test('analysis separates rate trends from raw volume and scenarios preserve current cohort', () => {
  const before = utils.adMetrics(counts(1000, 20, 10, 5))
  const run = now => analysisUtils.adAnalyze([], utils.adMetrics(now), before, before)
  assert.equal(run(counts(2000, 30, 20, 15)).assessment, 'both-worse')
  assert.equal(run(counts(1000, 25, 20, 15)).assessment, 'retention-worse')
  assert.equal(run(counts(1000, 10, 1, 1)).assessment, 'growth-worse')
  assert.equal(run(counts(1000, 20, 5, 5)).assessment, 'stable')
  assert.equal(run(counts(0, 10, 0, 0)).assessment, 'unavailable')
  const real = analysisUtils.adAnalyze([], utils.adMetrics(counts(369675, 5139, 1719, 1659)), utils.adMetrics(counts(364358, 6967, 668, 661)), before)
  assert.equal(real.previousTargets.grow.limit, 7069)
  assert.equal(real.previousTargets.grow.gap, 1930)
  assert.equal(real.previousTargets.retain.limit, 670)
  assert.equal(real.previousTargets.retain.gap, 989)
})

test('action plans respond to actual gaps, name priority areas and adapt steps to the selected service', () => {
  const before=utils.adMetrics(counts(1000,20,10,5)),now=utils.adMetrics(counts(1000,10,20,15));
  const areas=utils.adSummaries([row(1,'a','Priority area',counts(1000,10,20,15),counts(1000,20,10,5))],'all','area',before);
  const plan=analysisUtils.adActionPlan(areas,now,before,before,'mesh');
  assert.deepEqual(plan.map(x=>x.key),['retain','grow','balance']);
  assert.ok(plan[0].actions[0].includes(areas[0].name));
  assert.ok(plan[1].evidence.includes('10'));assert.ok(plan[1].actions.some(x=>x.includes('Wi-Fi')));
  assert.ok(plan[2].tracking.includes('cuối kỳ'));
  const better=utils.adMetrics(counts(1000,30,2,2));
  assert.deepEqual(analysisUtils.adActionPlan([],better,before,before).map(x=>x.key),['maintain']);
  const invalid=utils.adMetrics(counts(0,null,null,null));
  const unknown=analysisUtils.adActionPlan([],invalid,invalid,invalid);
  assert.deepEqual(unknown.map(x=>x.key),['verify']);assert.ok(!JSON.stringify(unknown).includes('NaN'));
});

test('service focus compares each service with its own previous rate and keeps discrete target gaps separate', () => {
  const items=[
    {key:'fiber',name:'Fiber',current:utils.adMetrics(counts(1000,20,15,15)),previous:utils.adMetrics(counts(1000,40,5,5))},
    {key:'camera',name:'Camera',current:utils.adMetrics(counts(10,0,1,1)),previous:utils.adMetrics(counts(10,1,0,0))},
    {key:'mesh',name:'Mesh',current:utils.adMetrics(counts(0,0,0,0)),previous:utils.adMetrics(counts(0,0,0,0))},
  ];
  const grow=analysisUtils.adServiceFocus(items,'grow'),retain=analysisUtils.adServiceFocus(items,'retain');
  assert.deepEqual(grow.map(x=>[x.key,x.target.gap]),[['fiber',20],['camera',1]]);
  assert.deepEqual(retain.map(x=>[x.key,x.target.gap]),[['fiber',10],['camera',1]]);
  assert.equal(retain[1].target.reference,0);
  const good=utils.adMetrics(counts(1000,50,0,0));
  const mixed=analysisUtils.adActionPlan([],good,good,good,'all',items);
  assert.deepEqual(mixed.map(x=>x.key),['retain','grow']);assert.ok(mixed[0].evidence.includes('2 dịch vụ'));
});

test('analysis priority search filters names, keeps comparisons intact and can emit service drilldown', async () => {
  const effect=vue.effectScope();
  const now=utils.adMetrics(counts(1000,10,15,15)),before=utils.adMetrics(counts(1000,20,5,5));
  const areas=utils.adSummaries([row(1,'a','A',counts(1000,10,15,15),counts(1000,20,5,5))],'all','area',before);
  const panel=effect.run(()=>component('components/AttackDefenseAnalysis',{modelValue:true,areas,current:now,previous:before,baseline:before,serviceCode:'all',serviceDetails:[{key:'fiber',name:'Fiber',current:now,previous:before}]},'search,entries,actionPlan,serviceFocus,emit'));
  try{assert.equal(panel.entries.value.length,1);panel.search.value='not matching';assert.equal(panel.entries.value.length,0);assert.equal(panel.actionPlan.value[0].key,'retain');assert.equal(panel.serviceFocus.value.retain[0].key,'fiber');panel.emit('select-service','fiber');assert.deepEqual(panel.events,[['select-service','fiber']]);}finally{effect.stop()}
});

test('recent alerts filter identities without losing cancellation-only areas and use a labeled total/stock ratio',()=>{
  const {adRecentAreas}=loadFile(path.join(__dirname,'../src/utils/attack-defense-recent.ts'));
  const areas=utils.adSummaries(rows,'all','area',utils.adTotals(rows,'all'));
  const source={rows:[
    {partitionCode:'6',unitCode:'a',areaCode:'0001',unitName:'A',services:{all:{current:12,previous:0}}},
    {partitionCode:'19',unitCode:'a',areaCode:'0001',unitName:'Other partition',services:{all:{current:20,previous:10}}},
    {partitionCode:'6',unitCode:'a',areaCode:'missing',unitName:'A',services:{all:{current:7,previous:14}}},
  ]};
  const all=adRecentAreas(source,areas,'all');assert.equal(all.length,3);assert.equal(all[0].current,20);assert.equal(all[0].canSelect,false);assert.equal(all[0].ratio,null);
  const own=adRecentAreas(source,areas,'all',JSON.stringify(['6','a']));assert.equal(own.length,2);assert.equal(own[0].changeRate,null);assert.equal(own[0].delta,12);assert.equal(own[0].ratio,12);assert.equal(own[1].changeRate,-50);
  assert.equal(adRecentAreas(source,areas,'all',null,areas[0].key).length,1);
});

test('recent alert window switching ignores old responses, caches a window and reports failures',async()=>{
  const effect=vue.effectScope(),pending=[];
  const props=vue.reactive({endDate:'2026-12-30',reportFromDate:'2026-12-01',areas:[],service:'all',unitKey:null,areaKey:null});
  const app=effect.run(()=>component('components/AttackDefenseRecentAlerts',props,'days,data,loading,error,load',{recentTerminations:(end,days)=>new Promise((resolve,reject)=>pending.push({end,days,resolve,reject}))}));
  try{
    assert.equal(pending[0].days,7);app.days.value=3;await vue.nextTick();assert.equal(pending[1].days,3);
    pending[1].resolve({days:3,rows:[]});await new Promise(r=>setImmediate(r));pending[0].resolve({days:7,rows:[]});await new Promise(r=>setImmediate(r));assert.equal(app.data.value.days,3);
    await app.load();assert.equal(pending.length,2);props.endDate='2027-01-02';await vue.nextTick();assert.equal(pending[2].end,'2027-01-02');pending[2].reject(new Error('failed'));await new Promise(r=>setImmediate(r));assert.equal(app.loading.value,false);assert.equal(app.data.value,null);assert.ok(app.error.value);
  }finally{effect.stop()}
});

test('stale responses cannot overwrite the latest report; invalid cross-month date never calls Oracle API', async () => {
  const effect = vue.effectScope(), pending = []
  const app = effect.run(() => component('views/AttackDefenseView', {}, 'report,load,fromDate,toDate', { report: () => new Promise(resolve => pending.push(resolve)) }))
  try {
    const first = app.load(), second = app.load()
    const data = { fromDate: '2026-12-01', toDate: '2026-12-20', previousFromDate: '2026-11-01', previousToDate: '2026-11-20', rows }
    pending[1](data); await second; pending[0]({ ...data, rows: [] }); await first
    assert.equal(app.report.value.rows.length, 2)
    app.fromDate.value = '2026-12-01'; app.toDate.value = '2027-01-01'; await vue.nextTick(); await app.load()
    assert.equal(pending.length, 2); assert.equal(app.report.value, null)
  } finally { effect.stop() }
})
test('map keeps every unit in the sidebar and does not merge ambiguous geographic identities', () => {
  const items = utils.adSummaries(rows, 'all', 'unit', utils.adTotals(rows, 'all'))
  const map = component('components/AttackDefenseMapDialog', { modelValue: true, items: [...items, { ...items[0], key: 'other', name: 'Support Centre' }], baseline: utils.adTotals(rows, 'all'), period: 'Example', serviceTitle: 'All' }, 'mapped:mapped.value,unmapped:unmapped.value,areas:areas.value')
  assert.equal(map.mapped.length, 2); assert.equal(map.unmapped, 1)
  assert.equal(map.areas.find(area => area.id === 'an khe').color, utils.adStatuses[items[0].status].color)
})
test('Excel contains both periods, cohort counts, percentage-point changes and staff with no pagination or formula conversion', async () => {
  const { createAttackDefenseWorkbook } = loadFile(path.join(__dirname, '../src/utils/attack-defense-export.ts'))
  const data = Array.from({ length: 53 }, (_, id) => ({ ...rows[0], id, areaCode: `00${id}`, areaName: id === 0 ? '=NOT_A_FORMULA()' : `Area ${id}` }))
  const baseline = utils.adTotals(data, 'all'), units = utils.adSummaries(data, 'all', 'unit', baseline), areas = utils.adSummaries(data, 'all', 'area', baseline)
  const workbook = createAttackDefenseWorkbook({ period: '01/12/2026 - 20/12/2026', previousPeriod: '01/11/2026 - 20/11/2026', filters: ['All'], units, areas, services: [] })
  const restored = new ExcelJS.Workbook(); await restored.xlsx.load(await workbook.xlsx.writeBuffer())
  assert.equal(restored.worksheets.length, 3)
  const sheet = restored.worksheets[1]
  assert.equal(sheet.rowCount, 59); assert.equal(sheet.columnCount, 28)
  assert.equal(sheet.getCell(7, 2).value, '=NOT_A_FORMULA()')
  assert.equal(sheet.getCell(7, 4).value, '000')
  assert.equal(sheet.getCell(7, 5).value, 100)
  assert.equal(sheet.getCell(7, 8).value, 1)
  assert.equal(sheet.getCell(7, 11).value, 99)
  assert.equal(sheet.getCell(7, 15).value, 2)
  assert.equal(sheet.getCell(7, 20).value, 1)
  assert.equal(sheet.getCell(7, 26).value, 'Tech')
  assert.equal(sheet.getRow(7).height, 26)
})
