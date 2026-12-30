import { BadRequestException } from '@nestjs/common';

export interface ReportParameter {
  name: string; label: string; type: 'date' | 'number' | 'text' | 'select'; dbType: 'DATE' | 'NUMBER' | 'VARCHAR2';
  required: boolean; defaultValue?: string; lookup?: 'units'; role?: 'from' | 'to';
  options?: Array<{ title: string; value: string }>;
  dateFormat?: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DDMMYYYY' | 'YYYYMMDD';
}
export interface ReportColumn { key: string; label: string; type: 'text' | 'number' | 'date'; sum?: boolean; unit?: string }
export interface RuntimeConfig {
  kind: 'procedure-report'; version: 1; path?: string; source: string; parameters: ReportParameter[]; columns: ReportColumn[];
  sameMonth: boolean; excel: boolean; pdf: boolean;
}
export const IDENTIFIER = /^[A-Z][A-Z0-9_$#]{0,127}$/;
export const REPORT_PATH = /^\/bao-cao\/[a-z0-9]+(?:[\/_-][a-z0-9]+)*$/;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const fail = (message: string): never => { throw new BadRequestException(message); };
export function validateRuntimeConfig(value: unknown): RuntimeConfig {
  if (!object(value) || value.kind !== 'procedure-report' || value.version !== 1) fail('Cấu hình báo cáo không hợp lệ');
  if (JSON.stringify(value).length > 100_000) fail('Cấu hình báo cáo quá lớn');
  const c = value as unknown as RuntimeConfig;
  if (c.path !== undefined && (typeof c.path !== 'string' || c.path.length > 255 || !REPORT_PATH.test(c.path))) fail('URL cũ của báo cáo không hợp lệ');
  if (typeof c.source !== 'string' || c.source.split('.').length !== 3 || c.source.split('.').some(part => !IDENTIFIER.test(part))) fail('Tên nguồn phải có dạng SCHEMA.PACKAGE.PROCEDURE hợp lệ');
  if (!Array.isArray(c.parameters) || c.parameters.length > 20 || !Array.isArray(c.columns) || c.columns.length > 100) fail('Danh sách tham số/cột không hợp lệ');
  for (const flag of ['sameMonth', 'excel', 'pdf'] as const) if (typeof c[flag] !== 'boolean') fail('Cấu hình xuất báo cáo không hợp lệ');
  const names = new Set<string>(), roles = new Set<string>();
  for (const p of c.parameters) {
    if (!object(p) || typeof p.name !== 'string' || !IDENTIFIER.test(p.name) || names.has(p.name)) fail('Tên tham số bị trùng hoặc không hợp lệ');
    names.add(p.name);
    if (typeof p.label !== 'string' || !p.label.trim() || p.label.length > 150 || typeof p.required !== 'boolean') fail('Nhãn tham số không hợp lệ');
    if (!['date', 'number', 'text', 'select'].includes(p.type) || !['DATE', 'NUMBER', 'VARCHAR2'].includes(p.dbType)) fail('Kiểu tham số không hỗ trợ');
    if ((p.dbType === 'DATE' && p.type !== 'date') || (p.type === 'date' && !['DATE','VARCHAR2'].includes(p.dbType)) || (p.type === 'number' && p.dbType !== 'NUMBER') || (p.type === 'text' && p.dbType !== 'VARCHAR2')) fail('Kiểu hiển thị không khớp kiểu bind');
    if (p.dateFormat !== undefined && (p.type !== 'date' || p.dbType !== 'VARCHAR2' || !['YYYY-MM-DD','DD/MM/YYYY','DDMMYYYY','YYYYMMDD'].includes(p.dateFormat))) fail('Định dạng ngày truyền vào procedure không hợp lệ');
    if (p.defaultValue !== undefined && (typeof p.defaultValue !== 'string' || p.defaultValue.length > 500)) fail('Giá trị mặc định không hợp lệ');
    if (p.role !== undefined) { if (!['from', 'to'].includes(p.role) || p.type !== 'date' || roles.has(p.role)) fail('Vai trò ngày không hợp lệ'); roles.add(p.role); }
    if (p.lookup !== undefined && (p.lookup !== 'units' || p.type !== 'select' || p.dbType !== 'VARCHAR2')) fail('Nguồn danh mục không hỗ trợ');
    if (p.options !== undefined && (!Array.isArray(p.options) || p.options.length > 300 || p.options.some(o => !object(o) || typeof o.title !== 'string' || !o.title.trim() || o.title.length > 200 || typeof o.value !== 'string' || !o.value || o.value.length > 100) || new Set(p.options.map(o => o.value)).size !== p.options.length)) fail('Danh sách lựa chọn không hợp lệ');
    if (p.type === 'select' && !p.lookup && !p.options?.length) fail('Tham số select cần danh mục lựa chọn');
    if (p.dbType === 'NUMBER' && p.options?.some(o => !/^-?\d+(?:\.\d+)?$/.test(o.value) || !Number.isFinite(Number(o.value)))) fail('Mã lựa chọn phải là số hợp lệ');
    if (p.type === 'select' && !p.lookup && p.defaultValue && !p.options?.some(o => o.value === p.defaultValue)) fail('Giá trị mặc định phải nằm trong danh sách lựa chọn');
  }
  const columns = new Set<string>();
  for (const col of c.columns) {
    if (!object(col) || typeof col.key !== 'string' || !IDENTIFIER.test(col.key) || columns.has(col.key) || typeof col.label !== 'string' || !col.label.trim() || col.label.length > 200 || !['text', 'number', 'date'].includes(col.type)) fail('Cấu hình cột không hợp lệ');
    columns.add(col.key);
    if (col.sum !== undefined && (typeof col.sum !== 'boolean' || (col.sum && col.type !== 'number'))) fail('Chỉ cộng tổng cột số');
    if (col.unit !== undefined && (typeof col.unit !== 'string' || col.unit.length > 50)) fail('Đơn vị cột không hợp lệ');
  }
  return c;
}
export function decodeRuntimeConfig(value: string | null): RuntimeConfig | null {
  if (!value?.trim().startsWith('{')) return null;
  try { const parsed: unknown = JSON.parse(value); return object(parsed) && parsed.kind === 'procedure-report' ? validateRuntimeConfig(parsed) : null; } catch { return null; }
}
