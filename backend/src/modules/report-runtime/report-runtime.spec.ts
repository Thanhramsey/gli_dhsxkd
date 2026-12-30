import { describe, expect, it, vi } from 'vitest';
import oracledb from 'oracledb';
import { ReportRuntimeService, procedureIssue } from './report-runtime.service.js';
import { validateRuntimeConfig, type RuntimeConfig } from './report-runtime.config.js';
import type { OracleService } from '../../database/oracle.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

const config = (): RuntimeConfig => ({ kind: 'procedure-report', version: 1, path: '/bao-cao/pttb', source: 'NBH_CDS_NEW.BAO_CAO_GLI_PT_TB.PTM_THUEBAO_HUUTUYEN', sameMonth: false, excel: true, pdf: true, parameters: [
  {name:'P_TUNGAY',label:'From',type:'date',dbType:'DATE',required:true,role:'from'},
  {name:'P_DENNGAY',label:'To',type:'date',dbType:'DATE',required:true,role:'to'},
  {name:'P_LOAI_BC',label:'Mode',type:'select',dbType:'NUMBER',required:true,options:[{title:'Area',value:'1'},{title:'Staff',value:'2'}]},
  {name:'P_DONVI',label:'Unit',type:'select',dbType:'VARCHAR2',required:false,lookup:'units'},
],columns:[{key:'MA_TB',label:'Code',type:'text'}]});
const args = ['P_TUNGAY','P_DENNGAY','P_LOAI_BC','P_DONVI','P_RESULT'].map((name,index)=>({ARGUMENT_NAME:name,DATA_TYPE:['DATE','DATE','NUMBER','VARCHAR2','REF CURSOR'][index],IN_OUT:index===4?'OUT':'IN',DEFAULTED:index===3?'Y':'N',OVERLOAD:null}));
const user = { menuCodes:['402'] } as AuthenticatedUser;
function fixture(c=config()) {
  const executeQuery=vi.fn(async (sql:string,binds:Record<string,unknown>={})=>sql.includes('FROM ALL_ARGUMENTS')?(binds.owner?(binds.owner==='NBH_CDS_NEW'?args:[]):args.map(a=>({...a,OWNER:'NBH_CDS_NEW',PACKAGE_NAME:'BAO_CAO_GLI_PT_TB',OBJECT_NAME:'PTM_THUEBAO_HUUTUYEN'}))):sql.includes('FROM ONEBSS_NHOMBC_GLI g JOIN GLI_MENU')?[{MENU_ID:402,NHOMBC_ID:2,NHOM_BC:'PT'}]:sql.includes('FROM V_DONVI_DIABAN')?[{CODE:'237.301',NAME:'An Khê'}]:[{BAOCAO_ID:1,TEN_BC:'PTM',STRING_SQL:JSON.stringify(c),NHOMBC_ID:2,NHOM_BC:'PT'}]);
  const executeProcedure=vi.fn().mockResolvedValue({outBinds:{P_RESULT:[{MA_TB:'0001',NGAY_HT:new Date(2026,11,1),CUOC_TB_CHOT:100},{MA_TB:'0001',NGAY_HT:new Date(2026,11,1),CUOC_TB_CHOT:100}]}});
  return {executeQuery,executeProcedure,service:new ReportRuntimeService({executeQuery,executeProcedure} as unknown as OracleService)};
}
const input = {P_TUNGAY:'2026-12-01',P_DENNGAY:'2026-12-02',P_LOAI_BC:'1',P_DONVI:'ALL'};
describe('Configured procedure reports',()=>{
  it('requires the exact menu on definition and run, not merely a valid login',async()=>{
    const f=fixture();await expect(f.service.run('/bao-cao/pttb','1',input,{menuCodes:['999']} as AuthenticatedUser)).rejects.toThrow('quyền');
    await expect(f.service.definition('/bao-cao/pttb','1')).rejects.toThrow('quyền');expect(f.executeProcedure).not.toHaveBeenCalled();
  });
  it('binds typed dates/numbers/strings and keeps every source row, including duplicates and unknown columns',async()=>{
    const f=fixture(),r=await f.service.run('/bao-cao/pttb','1',input,user);
    expect(r.total).toBe(2);expect(r.rows[0]?.MA_TB).toBe('0001');expect(r.rows[0]?.NGAY_HT).toBe('2026-12-01 00:00:00');
    expect(r.columns.map(c=>c.key)).toEqual(['MA_TB','NGAY_HT','CUOC_TB_CHOT']);
    const [pkg,proc,binds]=f.executeProcedure.mock.calls[0]!;expect(pkg).toBe('NBH_CDS_NEW.BAO_CAO_GLI_PT_TB');expect(proc).toBe('PTM_THUEBAO_HUUTUYEN');
    expect(binds.P_TUNGAY.type).toBe(oracledb.DATE);expect(binds.P_TUNGAY.val).toEqual(new Date(2026,11,1));expect(binds.P_DENNGAY.val).toEqual(new Date(2026,11,2));
    expect(binds.P_LOAI_BC.val).toBe(1);expect(binds.P_DONVI.val).toBe('ALL');expect(binds.P_RESULT.type).toBe(oracledb.CURSOR);
  });
  it('rejects injection in selectors, unknown binds, bad real dates and invalid ranges before calling the proc',async()=>{
    const f=fixture();for(const values of [{...input,P_DONVI:"ALL' OR '1'='1"},{...input,P_LOAI_BC:'3'},{...input,P_TUNGAY:'2026-02-30'},{...input,P_DENNGAY:'2026-11-30'},{...input,SQL:'DROP TABLE X'}])await expect(f.service.run('/bao-cao/pttb','1',values,user)).rejects.toThrow();expect(f.executeProcedure).not.toHaveBeenCalled();
  });
  it('enforces configured month limits without adding a day to the inclusive procedure end date',async()=>{
    const c=config();c.sameMonth=true;const f=fixture(c);await expect(f.service.run('/bao-cao/pttb','1',{...input,P_DENNGAY:'2027-01-01'},user)).rejects.toThrow();expect(f.executeProcedure).not.toHaveBeenCalled();
  });
  it('never accepts arbitrary packages or SQL through stored configuration',()=>{
    expect(()=>validateRuntimeConfig({...config(),source:'NBH_CDS_NEW.PKG.PROC;DELETE'})).toThrow();
    expect(()=>validateRuntimeConfig({...config(),path:'https://outside.example/'})).toThrow();
    const c=config();c.parameters[1]!.name='P_TUNGAY';expect(()=>validateRuntimeConfig(c)).toThrow('trùng');
  });
  it('rejects sources outside the application schema using bound metadata before execution',async()=>{
    const c=config();c.source='SYS.DBMS_SCHEDULER.CREATE_JOB';const f=fixture(c);
    await expect(f.service.run('/bao-cao/pttb','1',input,user)).rejects.toThrow();expect(f.executeProcedure).not.toHaveBeenCalled();
    const call=f.executeQuery.mock.calls.find(([sql])=>sql.includes('FROM ALL_ARGUMENTS'))!;
    expect(call[0]).toContain("SYS_CONTEXT('USERENV','CURRENT_SCHEMA')");expect(call[1]).toMatchObject({owner:'SYS',packageName:'DBMS_SCHEDULER'});
  });
  it('inspects only the manually entered source with bound metadata and never executes it',async()=>{
    const f=fixture(),source='NBH_CDS_NEW.SECOND.REPORT_B';
    expect(await f.service.inspectSource(source)).toEqual({source,arguments:args,supported:true,reason:null});
    expect(f.executeQuery).toHaveBeenCalledTimes(1);expect(f.executeQuery.mock.calls[0]![1]).toEqual({owner:'NBH_CDS_NEW',packageName:'SECOND',procedureName:'REPORT_B'});expect(f.executeProcedure).not.toHaveBeenCalled();
    await expect(f.service.inspectSource('NBH_CDS_NEW.PKG.PROC;DELETE')).rejects.toThrow();expect(f.executeQuery).toHaveBeenCalledTimes(1);
    expect(procedureIssue([{...args[0]!,POSITION:0}])).toContain('function');expect(procedureIssue([{...args[0]!,OVERLOAD:'1'}])).toContain('overload');
  });
  it('formats VARCHAR2 dates explicitly and omits blank optional inputs with Oracle defaults',async()=>{
    const c=config();c.parameters[0]!.dbType='VARCHAR2';c.parameters[0]!.dateFormat='DDMMYYYY';const f=fixture(c),original=f.executeQuery.getMockImplementation()!;
    f.executeQuery.mockImplementation(async(sql,binds)=>sql.includes('FROM ALL_ARGUMENTS')?args.map((a,i)=>i===0?{...a,DATA_TYPE:'VARCHAR2'}:a):original(sql,binds));
    const r=await f.service.run('/bao-cao/pttb','1',{...input,P_DONVI:''},user);
    const [, ,binds,options]=f.executeProcedure.mock.calls[0]!;expect(binds.P_TUNGAY.val).toBe('01122026');expect(binds.P_TUNGAY.type).toBe(oracledb.STRING);expect(binds.P_DONVI).toBeUndefined();expect(options).toEqual({readOnly:true});expect(r.values.P_TUNGAY).toBe('2026-12-01');
  });
  it('allows reports to share a group menu while validating the Oracle signature',async()=>{
    const f=fixture();await expect(f.service.validate(config())).resolves.toEqual(config());
    await expect(f.service.validate({...config(),parameters:config().parameters.slice(0,3)},'1')).rejects.toThrow('metadata');
    await expect(f.service.validate(config(),'1')).resolves.toEqual(config());
  });
  it('keeps an empty valid cursor empty and fails closed if no cursor is returned',async()=>{
    const f=fixture();f.executeProcedure.mockResolvedValueOnce({outBinds:{P_RESULT:[]}});expect((await f.service.run('/bao-cao/pttb','1',input,user)).total).toBe(0);
    f.executeProcedure.mockResolvedValueOnce({outBinds:{}});await expect(f.service.run('/bao-cao/pttb','1',input,user)).rejects.toThrow('kết quả');
  });
  it('lists multiple child reports and denies report IDs from a different group even when the menu is allowed',async()=>{
    const f=fixture(),original=f.executeQuery.getMockImplementation()!;
    const another=config();another.parameters[2]!.defaultValue='2';
    f.executeQuery.mockImplementation(async(sql:string,binds)=>sql.includes('FROM ONEBSS_BAOCAO_GLI b')?[
      {BAOCAO_ID:1,NHOMBC_ID:2,TEN_BC:'Area report',STRING_SQL:JSON.stringify(config()),NHOM_BC:'PT'},
      {BAOCAO_ID:2,NHOMBC_ID:2,TEN_BC:'Staff report',STRING_SQL:JSON.stringify(another),NHOM_BC:'PT'},
      {BAOCAO_ID:9,NHOMBC_ID:3,TEN_BC:'Other group',STRING_SQL:JSON.stringify(config()),NHOM_BC:'Other'},
    ]:original(sql,binds));
    const group=await f.service.catalog('/bao-cao/pttb',user);
    expect(group.id).toBe('2');expect(group.reports.map(r=>r.id)).toEqual(['1','2']);
    expect((await f.service.definition('/bao-cao/pttb','2',user)).parameters[2]?.defaultValue).toBe('2');
    await expect(f.service.definition('/bao-cao/pttb','9',user)).rejects.toThrow('không thuộc nhóm');
    await expect(f.service.run('/bao-cao/pttb','9',input,user)).rejects.toThrow('không thuộc nhóm');
    expect(f.executeProcedure).not.toHaveBeenCalled();
  });
});
