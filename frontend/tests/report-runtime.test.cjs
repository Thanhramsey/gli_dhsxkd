const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),ExcelJS=require('exceljs')
const vue=require('vue')
function load(file){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(name=>name.startsWith('.')?load(path.resolve(path.dirname(file),`${name}.ts`)):require(name),m,m.exports);return m.exports}
const u=load(path.join(__dirname,'../src/utils/report-runtime.ts')),exp=load(path.join(__dirname,'../src/utils/report-runtime-export.ts'))
const c=u.pttbConfig(),definition={...c,id:'1',name:'Báo cáo phát triển thuê bao',group:'PT'}
test('deployment seed matches the configuration editor example',()=>{const seed=JSON.parse(fs.readFileSync(path.join(__dirname,'../../backend/sql/pttb-report.config.json'),'utf8'));assert.deepEqual(seed,c)})
const result={id:'1',name:definition.name,path:'/bao-cao/pttb',values:{P_TUNGAY:'2026-12-01',P_DENNGAY:'2026-12-02',P_LOAI_BC:1,P_DONVI:'ALL'},columns:c.columns,rows:Array.from({length:53},(_,i)=>({MA_TB:i?'00001':'=NOT_A_FORMULA()',TEN_TB:'Nguyễn Văn An',DIACHI_TB:'Đường Chư Sê',NGAY_HT:'2026-12-01 00:00:00',LOAI_TB:'Fiber',CUOC_TB_CHOT:i?100:null})),total:53,generatedAt:'2026-12-30',excel:true,pdf:true}
test('date defaults are dynamic and text codes/date formatting preserve source meaning',()=>{const d=u.reportDefaults(c.parameters,new Date(2027,0,3));assert.equal(d.P_TUNGAY,'2027-01-01');assert.equal(d.P_DENNGAY,'2027-01-03');assert.equal(u.reportValue('0001',{type:'text'}),'0001');assert.equal(u.reportValue('2026-12-01 00:00:00',{type:'date'}),'01/12/2026')})
test('search, counts and strict totals retain duplicate rows and never treat missing data as zero',()=>{assert.equal(u.reportRows(result,'Fiber').length,53);assert.equal(u.reportRows(result,'01/12/2026').length,53);assert.equal(u.reportRows(result,'không có').length,0);assert.equal(u.reportTotals(result.rows,c.columns)[0].value,null);assert.equal(u.reportTotals(result.rows.slice(1),c.columns)[0].value,5200)})
test('Excel exports every row with original codes, text-safe formula-looking cells and compact row height',async()=>{const wb=exp.reportWorkbook(definition,result);const restored=new ExcelJS.Workbook();await restored.xlsx.load(await wb.xlsx.writeBuffer());const sheet=restored.worksheets[0];assert.equal(sheet.rowCount,59);const code=c.columns.findIndex(x=>x.key==='MA_TB')+2;assert.equal(sheet.getCell(6,code).value,'=NOT_A_FORMULA()');assert.equal(sheet.getCell(7,code).value,'00001');assert.equal(sheet.getRow(6).height,26);assert.equal(sheet.columnCount,13)})
test('PDF uses embedded fonts and exports all rows with repeatable headers and Vietnamese text',async()=>{const doc=exp.reportPdfDefinition(definition,result),table=doc.content.find(x=>x.table);assert.equal(table.table.headerRows,1);assert.equal(table.table.body.length,55);assert.equal(doc.pageSize,'A3');const pdf=require('pdfmake/build/pdfmake'),fonts=require('pdfmake/build/vfs_fonts');const buffer=await new Promise(resolve=>pdf.createPdf(doc,undefined,undefined,fonts).getBuffer(resolve));assert.ok(buffer.length>10000);assert.equal(buffer.subarray(0,4).toString(),'%PDF')})

function reportScreen(api){
 const route=vue.reactive({path:'/bao-cao/pttb'}),scope=vue.effectScope(),m={exports:{}}
 const source=fs.readFileSync(path.join(__dirname,'../src/views/ConfiguredReportView.vue'),'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const app=scope.run(()=>new Function('require','module','exports',js+'\nreturn {catalog,selectedReport,definition,values,result,run,selectReport,loading,running}')((name)=>name==='vue'?{...vue,onBeforeUnmount:()=>{}}:name==='vue-router'?{useRoute:()=>route}:name.includes('report-runtime.api')?{reportRuntimeApi:api}:name.includes('health.api')?{getApiErrorMessage:e=>e.message}:name.includes('/utils/report-runtime')?u:{},m,m.exports))
 return {...app,scope}
}
const flush=async()=>{await vue.nextTick();await new Promise(resolve=>setImmediate(resolve))}
test('group entry loads only the catalog; choosing a report loads its own fields and queries only on explicit run',async()=>{
 let calls=0
 const first={...definition,id:'1',path:'/bao-cao/pttb'},second={...definition,id:'2',path:'/bao-cao/pttb',parameters:[{name:'P_KY',label:'Kỳ',type:'text',dbType:'VARCHAR2',required:true,defaultValue:'202611'}]}
 const app=reportScreen({catalog:async()=>({id:'2',name:'PT',path:'/bao-cao/pttb',reports:[{id:'1',name:'First'},{id:'2',name:'Second'}]}),definition:async(_path,id)=>id==='1'?first:second,run:async(_path,id,values)=>{calls++;return {...result,id,values}}})
 try{await flush();assert.equal(calls,0);assert.equal(app.selectedReport.value,null);assert.equal(app.definition.value,null)
 await app.selectReport('1');assert.equal(calls,0);assert.ok(app.values.value.P_TUNGAY)
 await app.run();assert.equal(calls,1);assert.equal(app.result.value.id,'1')
 await app.selectReport('2');assert.equal(calls,1);assert.equal(app.result.value,null);assert.deepEqual(Object.keys(app.values.value),['P_KY']);assert.equal(app.values.value.P_KY,'202611')
 await app.selectReport(null);assert.equal(app.definition.value,null);assert.deepEqual(app.values.value,{})
 }finally{app.scope.stop()}
})
test('changing child reports rejects stale parameter definitions and stale query responses',async()=>{
 let firstDefinition,firstRun
 const app=reportScreen({catalog:async()=>({id:'2',name:'PT',reports:[{id:'1',name:'First'},{id:'2',name:'Second'}]}),definition:async(_path,id)=>id==='1'?new Promise(resolve=>firstDefinition=resolve):{...definition,path:'/bao-cao/pttb',id:'2'},run:async()=>new Promise(resolve=>firstRun=resolve)})
 try{await flush();const pending=app.selectReport('1');await app.selectReport('2');firstDefinition({...definition,id:'1'});await pending;assert.equal(app.definition.value.id,'2')
 const query=app.run();await app.selectReport(null);firstRun({...result,id:'2'});await query;assert.equal(app.result.value,null);assert.equal(app.running.value,false)
 }finally{app.scope.stop()}
})
function editor(api,initial=u.emptyReportConfig()){
 const model=vue.ref(structuredClone(initial)),scope=vue.effectScope(),m={exports:{}}
 const source=fs.readFileSync(path.join(__dirname,'../src/components/admin/ReportRuntimeEditor.vue'),'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const app=scope.run(()=>new Function('require','module','exports','defineModel',js+'\nreturn {model,packageInput,procedureInput,updateSourcePart,inspectSource,selected,error,loading}')((name)=>name==='vue'?{...vue,onMounted:()=>{}}:name.includes('report-runtime.api')?{reportRuntimeApi:api}:name.includes('health.api')?{getApiErrorMessage:e=>e.message}:name.includes('/utils/report-runtime')?u:{},m,m.exports,()=>model))
 return {...app,scope}
}
const sourceList=[
 {source:'NBH_CDS_NEW.FIRST.REPORT_A',supported:true,reason:null,arguments:[{ARGUMENT_NAME:'P_DAY',DATA_TYPE:'DATE',IN_OUT:'IN',DEFAULTED:'N'},{ARGUMENT_NAME:'P_RESULT',DATA_TYPE:'REF CURSOR',IN_OUT:'OUT',DEFAULTED:'N'}]},
 {source:'NBH_CDS_NEW.SECOND.REPORT_B',supported:true,reason:null,arguments:[{ARGUMENT_NAME:'P_MODE',DATA_TYPE:'NUMBER',IN_OUT:'IN',DEFAULTED:'Y'},{ARGUMENT_NAME:'P_RESULT',DATA_TYPE:'REF CURSOR',IN_OUT:'OUT',DEFAULTED:'N'}]},
 {source:'NBH_CDS_NEW.SECOND.UNSUPPORTED',supported:false,reason:'Requires REF CURSOR',arguments:[]},
]
test('manual source inspection never fetches a catalog and replaces fields only after successful checking',async()=>{
 let calls=0;const app=editor({inspectSource:async source=>{calls++;return sourceList.find(s=>s.source===source)}})
 try{assert.equal(calls,0);assert.equal(app.model.value.source,'');app.updateSourcePart('package','nbh_cds_new.first');app.updateSourcePart('procedure','report_a');await app.inspectSource();assert.equal(calls,1);assert.equal(app.model.value.parameters[0].name,'P_DAY');app.model.value.columns=[{key:'OLD',label:'Old',type:'text'}]
 app.updateSourcePart('package','NBH_CDS_NEW.SECOND');app.updateSourcePart('procedure','REPORT_B');assert.equal(app.model.value.source,'');await app.inspectSource();assert.equal(app.model.value.parameters[0].name,'P_MODE');assert.equal(app.model.value.columns.length,0)
 }finally{app.scope.stop()}
})
test('editing and checking the same procedure preserve custom labels, selects and defaults',async()=>{
 const initial={...u.emptyReportConfig(),source:sourceList[1].source,parameters:[{name:'P_MODE',label:'Custom mode',type:'select',dbType:'NUMBER',required:true,defaultValue:'1',options:[{value:'1',title:'Area'}]}]}
 let calls=0;const app=editor({inspectSource:async()=>{calls++;return sourceList[1]}},initial)
 try{assert.equal(calls,0);assert.equal(app.packageInput.value,'NBH_CDS_NEW.SECOND');assert.deepEqual(JSON.parse(JSON.stringify(app.model.value)),initial);await app.inspectSource();assert.deepEqual(JSON.parse(JSON.stringify(app.model.value.parameters)),initial.parameters)}finally{app.scope.stop()}
})
test('failed checks and stale metadata cannot make a different unverified source saveable',async()=>{
 let resolve;const app=editor({inspectSource:async()=>new Promise(r=>resolve=r)})
 try{app.updateSourcePart('package','NBH_CDS_NEW.FIRST');app.updateSourcePart('procedure','REPORT_A');const pending=app.inspectSource();app.updateSourcePart('procedure','REPORT_B');resolve(sourceList[0]);await pending;assert.equal(app.model.value.source,'');assert.equal(app.selected.value,null);assert.equal(app.loading.value,false)}finally{app.scope.stop()}
 const failed=editor({inspectSource:async()=>{throw new Error('Not found')}})
 try{failed.updateSourcePart('package','NBH_CDS_NEW.PKG');failed.updateSourcePart('procedure','MISSING');await failed.inspectSource();assert.equal(failed.model.value.source,'');assert.equal(failed.error.value,'Not found')}finally{failed.scope.stop()}
})
