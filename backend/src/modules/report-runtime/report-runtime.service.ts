import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { decodeRuntimeConfig, IDENTIFIER, REPORT_PATH, validateRuntimeConfig } from './report-runtime.config.js';

interface DefinitionRow { BAOCAO_ID: unknown; TEN_BC: string; STRING_SQL: string; NHOMBC_ID: unknown; NHOM_BC: string | null }
export interface Argument { ARGUMENT_NAME: string; DATA_TYPE: string; IN_OUT: string; DEFAULTED: string; OVERLOAD: string | null; POSITION?: number }
export function procedureIssue(args:Argument[]):string|null {
  if (!args.length) return 'Procedure không tồn tại trong schema ứng dụng hoặc chưa có metadata';
  if (args.some(a=>a.OVERLOAD)) return 'Procedure có overload, chưa hỗ trợ chọn chữ ký';
  if (args.some(a=>a.POSITION===0)) return 'Đây là function, cần chọn procedure báo cáo';
  if (args.some(a=>!a.ARGUMENT_NAME || !IDENTIFIER.test(a.ARGUMENT_NAME))) return 'Tên tham số không được hỗ trợ';
  if (args.some(a=>!['IN','OUT'].includes(a.IN_OUT))) return 'Chưa hỗ trợ tham số IN OUT';
  if (args.filter(a=>a.IN_OUT==='OUT').length!==1 || args.some(a=>a.IN_OUT==='OUT'&&a.DATA_TYPE!=='REF CURSOR')) return 'Cần đúng một REF CURSOR OUT';
  if (args.some(a=>a.IN_OUT==='IN'&&!['DATE','NUMBER','VARCHAR2'].includes(a.DATA_TYPE))) return 'Kiểu input chưa hỗ trợ (chỉ DATE, NUMBER, VARCHAR2)';
  if (args.filter(a=>a.IN_OUT==='IN').length>20) return 'Vượt quá 20 tham số đầu vào';
  return null;
}
@Injectable()
export class ReportRuntimeService {
  constructor(private readonly oracle: OracleService) {}
  async inspectSource(source:string) {
    const args=await this.arguments(source);
    return {source,arguments:args,supported:true,reason:null};
  }
  private async arguments(source: string) {
    if (source.split('.').length!==3 || source.split('.').some(p=>!IDENTIFIER.test(p))) throw new BadRequestException('Tên nguồn procedure không hợp lệ');
    const [owner, packageName, procedureName] = source.split('.');
    const args=await this.oracle.executeQuery<Argument>(`SELECT a.ARGUMENT_NAME,a.DATA_TYPE,a.IN_OUT,a.DEFAULTED,a.OVERLOAD,a.POSITION FROM ALL_ARGUMENTS a
      JOIN ALL_OBJECTS o ON o.OWNER=a.OWNER AND o.OBJECT_NAME=a.PACKAGE_NAME AND o.OBJECT_TYPE='PACKAGE' AND o.STATUS='VALID'
      WHERE a.OWNER=:owner AND a.OWNER=SYS_CONTEXT('USERENV','CURRENT_SCHEMA') AND a.PACKAGE_NAME=:packageName AND a.OBJECT_NAME=:procedureName AND a.DATA_LEVEL=0 ORDER BY a.SEQUENCE`, { owner, packageName, procedureName });
    const issue=procedureIssue(args);if(issue)throw new BadRequestException(issue);
    return args;
  }
  private async definitions() {
    const rows = await this.oracle.executeQuery<DefinitionRow>(`SELECT b.BAOCAO_ID,b.TEN_BC,b.STRING_SQL,b.NHOMBC_ID,g.NHOM_BC FROM ONEBSS_BAOCAO_GLI b
      LEFT JOIN ONEBSS_NHOMBC_GLI g ON g.NHOMBC_ID=b.NHOMBC_ID WHERE b.STRING_SQL IS NOT NULL`, {}, { fetchInfo: { STRING_SQL: { type: oracledb.STRING } } });
    return rows.flatMap(row => { const config = decodeRuntimeConfig(row.STRING_SQL); return config ? [{ id: String(row.BAOCAO_ID), name: row.TEN_BC, groupId: String(row.NHOMBC_ID ?? ''), group: row.NHOM_BC, config }] : []; });
  }
  async validate(value: unknown, id?: string) {
    const config = validateRuntimeConfig(value), args = await this.arguments(config.source);
    if (!args.length || args.some(a => a.OVERLOAD || !['IN', 'OUT'].includes(a.IN_OUT)) || args.filter(a => a.DATA_TYPE === 'REF CURSOR' && a.IN_OUT === 'OUT').length !== 1 || args.some(a => a.IN_OUT === 'OUT' && a.DATA_TYPE !== 'REF CURSOR')) throw new BadRequestException('Procedure cần đúng một cursor OUT, không overload/IN OUT');
    const inputs = args.filter(a => a.IN_OUT === 'IN');
    if (config.parameters.length !== inputs.length || inputs.some(a => !config.parameters.some(p => p.name === a.ARGUMENT_NAME && p.dbType === a.DATA_TYPE))) throw new BadRequestException('Tham số cấu hình không khớp metadata Oracle');
    return config;
  }
  private async authorizedGroup(path: string, user?: AuthenticatedUser) {
    if (!REPORT_PATH.test(path) || !user?.menuCodes.length) throw new ForbiddenException('Bạn không có quyền xem báo cáo');
    const groups = await this.oracle.executeQuery<{ NHOMBC_ID: unknown; NHOM_BC: string; MENU_ID: unknown }>(`SELECT g.NHOMBC_ID,g.NHOM_BC,g.MENU_ID FROM ONEBSS_NHOMBC_GLI g JOIN GLI_MENU m ON m.MENU_ID=g.MENU_ID WHERE RTRIM(TRIM(m.MENU_URL),'/') IN (:path,:relative)`, { path, relative:path.slice(1) });
    if (!groups.length) throw new NotFoundException('Menu chưa được gán nhóm báo cáo');
    if (groups.length !== 1) throw new ConflictException('URL có nhiều nhóm báo cáo, cần quản trị kiểm tra');
    const group=groups[0]!;
    if (!user.menuCodes.includes(String(group.MENU_ID).trim())) throw new ForbiddenException('Bạn không có quyền xem nhóm báo cáo');
    return {id:String(group.NHOMBC_ID),name:group.NHOM_BC,path};
  }
  async catalog(path:string,user?:AuthenticatedUser) {
    const group=await this.authorizedGroup(path,user);
    const reports=(await this.definitions()).filter(d=>d.groupId===group.id).map(d=>({id:d.id,name:d.name}));
    return {...group,reports};
  }
  private async authorized(path:string, reportId:string, user?:AuthenticatedUser) {
    const group=await this.authorizedGroup(path,user);
    if(!/^\d+$/.test(reportId))throw new BadRequestException('Mã báo cáo không hợp lệ');
    const report=(await this.definitions()).find(d=>d.id===reportId&&d.groupId===group.id);
    if(!report)throw new NotFoundException('Báo cáo không thuộc nhóm đang xem');
    return report;
  }
  private async unitOptions() {
    const rows = await this.oracle.executeQuery<{ CODE: string; NAME: string }>(`SELECT DISTINCT TRIM(TO_CHAR(MA_DV)) CODE, TRIM(TEN_DV) NAME FROM V_DONVI_DIABAN WHERE MA_DV IS NOT NULL AND TEN_DV IS NOT NULL ORDER BY NAME`);
    return [{ title: 'Tất cả đơn vị', value: 'ALL' }, ...rows.filter(r => r.CODE !== 'ALL').map(row => ({ title: row.NAME, value: row.CODE }))];
  }
  async definition(path: string, reportId:string, user?: AuthenticatedUser) {
    const d = await this.authorized(path, reportId, user);
    await this.arguments(d.config.source);
    return { id: d.id, name: d.name, group: d.group, path, parameters: await Promise.all(d.config.parameters.map(async p => ({ ...p, options: p.lookup === 'units' ? await this.unitOptions() : p.options }))), columns: d.config.columns, sameMonth: d.config.sameMonth, excel: d.config.excel, pdf: d.config.pdf };
  }
  async run(path: string, reportId:string, values: Record<string, unknown>, user?: AuthenticatedUser) {
    const d = await this.authorized(path, reportId, user), config = d.config, args = await this.arguments(config.source);
    const expected = new Set(config.parameters.map(p => p.name));
    if (Object.keys(values).some(key => !expected.has(key))) throw new BadRequestException('Có tham số không được cấu hình');
    const binds: oracledb.BindParameters = {}, normalized: Record<string, string | number | null> = {};
    let from: string | undefined, to: string | undefined;
    for (const p of config.parameters) {
      const raw = values[p.name];
      if (raw != null && !['string', 'number'].includes(typeof raw)) throw new BadRequestException(`Giá trị ${p.label} không hợp lệ`);
      const text = raw == null ? '' : String(raw).trim();
      if (!text && p.required) throw new BadRequestException(`Cần nhập ${p.label}`);
      if (text.length > 500) throw new BadRequestException(`Giá trị ${p.label} quá dài`);
      if (!text && args.some(a=>a.ARGUMENT_NAME===p.name&&a.DEFAULTED==='Y')) { normalized[p.name]=null; continue; }
      if (p.type === 'select' && text) {
        const options = p.lookup === 'units' ? await this.unitOptions() : p.options!;
        if (!options.some(o => o.value === text)) throw new BadRequestException(`Lựa chọn ${p.label} không hợp lệ`);
      }
      let val: string | number | Date | null = text || null;
      if (p.type === 'date' && text) {
        if (!/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(text) || Number.isNaN(Date.parse(text)) || new Date(text).toISOString().slice(0, 10) !== text) throw new BadRequestException(`Ngày ${p.label} không hợp lệ`);
        const [year,month,date] = text.split('-');
        val = p.dbType==='DATE' ? new Date(Number(year),Number(month)-1,Number(date)) : p.dateFormat==='DD/MM/YYYY' ? `${date}/${month}/${year}` : p.dateFormat==='DDMMYYYY' ? `${date}${month}${year}` : p.dateFormat==='YYYYMMDD' ? `${year}${month}${date}` : text;
        if (p.role === 'from') from = text; if (p.role === 'to') to = text;
      }
      if (p.dbType === 'NUMBER' && text) { if (!/^-?\d+(?:\.\d+)?$/.test(text) || !Number.isFinite(Number(text))) throw new BadRequestException(`Số ${p.label} không hợp lệ`); val = Number(text); }
      normalized[p.name] = val instanceof Date || p.type === 'date' ? text || null : val;
      binds[p.name] = { dir: oracledb.BIND_IN, type: p.dbType === 'DATE' ? oracledb.DATE : p.dbType === 'NUMBER' ? oracledb.NUMBER : oracledb.STRING, val };
    }
    if (from && to && (from > to || (config.sameMonth && from.slice(0,7) !== to.slice(0,7)))) throw new BadRequestException('Khoảng ngày không hợp lệ hoặc không cùng tháng theo cấu hình');
    // Verify stored configuration again against live metadata before execution.
    if (args.some(a => a.OVERLOAD) || args.filter(a => a.IN_OUT === 'IN').length !== expected.size || args.some(a => a.IN_OUT === 'IN' && !config.parameters.some(p => p.name === a.ARGUMENT_NAME && p.dbType === a.DATA_TYPE))) throw new BadRequestException('Procedure đã đổi tham số; cần cập nhật cấu hình');
    const outputs = args.filter(a => a.IN_OUT !== 'IN');
    if (outputs.length !== 1 || outputs[0]?.IN_OUT !== 'OUT' || outputs[0]?.DATA_TYPE !== 'REF CURSOR') throw new BadRequestException('Procedure phải trả đúng một cursor OUT');
    const output = outputs[0]!.ARGUMENT_NAME;
    binds[output] = { dir: oracledb.BIND_OUT, type: oracledb.CURSOR };
    const parts = config.source.split('.');
    const result = await this.oracle.executeProcedure(parts.slice(0,2).join('.'), parts[2]!, binds, {readOnly:true});
    const data = result.outBinds?.[output];
    if (!Array.isArray(data)) throw new ServiceUnavailableException('Nguồn báo cáo chưa trả kết quả');
    const rows = data.map(raw => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ServiceUnavailableException('Dữ liệu báo cáo không hợp lệ');
      return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')} ${String(value.getHours()).padStart(2,'0')}:${String(value.getMinutes()).padStart(2,'0')}:${String(value.getSeconds()).padStart(2,'0')}` : value == null || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)) ? value : String(value)]));
    });
    const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
    const columns = [...config.columns.filter(col => !rows.length || keys.includes(col.key)), ...keys.filter(key => !config.columns.some(c => c.key === key)).map(key => ({ key, label: key, type: rows.some(r => typeof r[key] === 'number') ? 'number' as const : 'text' as const }))];
    return { id: d.id, name: d.name, path, values: normalized, columns, rows, total: rows.length, generatedAt: new Date().toISOString(), excel: config.excel, pdf: config.pdf };
  }
}
