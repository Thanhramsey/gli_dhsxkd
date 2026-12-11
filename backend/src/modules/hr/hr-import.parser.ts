import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { inflateRawSync } from 'node:zlib';
import { HR_IMPORT_SOURCES, importKey, type HrImportKind, type ImportColumn, type ImportRow } from './hr-import.sources.js';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 10000;

// Inspect the ZIP directory before ExcelJS expands uploaded XLSX XML into memory.
export function checkWorkbookArchive(buffer: Buffer) {
  if (buffer.length > IMPORT_MAX_BYTES || buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) throw new BadRequestException('Chỉ nhận file XLSX tối đa 5 MiB.');
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) if (buffer.readUInt32LE(i) === 0x06054b50 && i + 22 + buffer.readUInt16LE(i + 20) === buffer.length) { end = i; break; }
  if (end < 0) throw new BadRequestException('File XLSX không hợp lệ.');
  const entries = buffer.readUInt16LE(end + 10), size = buffer.readUInt32LE(end + 12);
  let offset = buffer.readUInt32LE(end + 16), total = 0, actualTotal = 0;
  if (buffer.readUInt16LE(end + 4) || buffer.readUInt16LE(end + 6) || entries > 2048 || entries === 0 || offset + size !== end) throw new BadRequestException('Cấu trúc XLSX không được hỗ trợ.');
  for (let index = 0; index < entries; index++) {
    if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) throw new BadRequestException('Cấu trúc XLSX bị lỗi.');
    const expanded = buffer.readUInt32LE(offset + 24);
    total += expanded;
    if (buffer.readUInt16LE(offset + 8) & 1 || expanded > 50 * 1024 * 1024 || total > 50 * 1024 * 1024) throw new BadRequestException('File XLSX được mã hóa hoặc dữ liệu giải nén quá lớn.');
    const local = buffer.readUInt32LE(offset + 42), compressed = buffer.readUInt32LE(offset + 20), method = buffer.readUInt16LE(offset + 10);
    if (local + 30 > end || buffer.readUInt32LE(local) !== 0x04034b50) throw new BadRequestException('Cấu trúc XLSX bị lỗi.');
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    if (start + compressed > end || ![0, 8].includes(method)) throw new BadRequestException('Kiểu nén XLSX không hợp lệ.');
    try {
      const data = buffer.subarray(start, start + compressed);
      const actual = method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, 50 * 1024 * 1024 - actualTotal) }).length : data.length;
      actualTotal += actual;
      if (actual !== expanded || actualTotal > 50 * 1024 * 1024) throw new Error();
    } catch { throw new BadRequestException('Dữ liệu nén XLSX bị lỗi hoặc quá lớn.'); }
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  if (offset !== end) throw new BadRequestException('Cấu trúc XLSX bị lỗi.');
}

function calendar(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 2199 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error('ngày không hợp lệ');
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function dateValue(value: string | number | Date) {
  if (value instanceof Date) return calendar(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  const text = String(value).trim();
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return calendar(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) return calendar(Number(match[3]), Number(match[2]), Number(match[1]));
  match = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) return calendar(Number(match[1]), Number(match[2]), Number(match[3]));
  throw new Error('dùng DD/MM/YYYY hoặc YYYY-MM-DD');
}
function decimal(value: string | number) {
  let text = String(value).trim();
  const exponent = text.match(/^([+-]?)(\d+)(?:\.(\d*))?[eE]([+-]?\d+)$/);
  if (exponent) {
    const point = exponent[2]!.length + Number(exponent[4]);
    if (Math.abs(point) > 100) throw new Error('số quá lớn hoặc quá nhỏ');
    const digits = exponent[2]! + (exponent[3] ?? '');
    text = exponent[1] + (point <= 0 ? `0.${'0'.repeat(-point)}${digits}` : point >= digits.length ? `${digits}${'0'.repeat(point - digits.length)}` : `${digits.slice(0, point)}.${digits.slice(point)}`);
  }
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) throw new Error('phải là số, dùng dấu chấm thập phân, không dấu phân cách hàng nghìn');
  const [integer, fraction = ''] = text.replace(/^[+-]/, '').split('.');
  const whole = integer!.replace(/^0+(?=\d)/, ''), part = fraction.replace(/0+$/, '');
  return `${text.startsWith('-') && (whole !== '0' || part) ? '-' : ''}${whole}${part ? `.${part}` : ''}`;
}
export function normalizeImportCell(raw: ExcelJS.CellValue, column: ImportColumn): string | null {
  if (raw == null || typeof raw === 'string' && !raw.trim()) return null;
  let value: string | number | Date;
  if (typeof raw === 'object' && !(raw instanceof Date)) {
    if ('richText' in raw) value = raw.richText.map(part => part.text).join('');
    else throw new Error('không nhận công thức, liên kết hoặc ô lỗi; hãy dán giá trị');
  } else if (typeof raw === 'string' || typeof raw === 'number' || raw instanceof Date) value = raw;
  else throw new Error('kiểu dữ liệu không được hỗ trợ');
  if (column.type === 'DATE') return dateValue(value);
  if (column.type === 'VARCHAR2') {
    if (value instanceof Date) throw new Error('cần dữ liệu văn bản');
    if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error('hãy định dạng ô mã dưới dạng Text');
    const text = String(value).trim();
    if ((column.charUsed === 'C' ? [...text].length > column.charLength : Buffer.byteLength(text, 'utf8') > column.length)) throw new Error(`vượt ${column.charUsed === 'C' ? column.charLength + ' ký tự' : column.length + ' byte'}`);
    return text || null;
  }
  if (column.name === 'THANG_BD' || column.name === 'THANG_KT') return dateValue(value).replaceAll('-', '');
  if (value instanceof Date) throw new Error('cần dữ liệu số');
  if (column.name === 'THANG_HOCVIEC') {
    const text = String(value).trim(), match = text.match(/^(\d{1,2})\/(\d{4})$/);
    const month = match ? `${match[2]}${match[1]!.padStart(2, '0')}` : text;
    if (!/^\d{6}$/.test(month)) throw new Error('dùng YYYYMM hoặc MM/YYYY');
    calendar(Number(month.slice(0, 4)), Number(month.slice(4)), 1);
    return month;
  }
  const normalized = decimal(value);
  const [whole, part = ''] = normalized.replace('-', '').split('.');
  if (column.precision != null && ((whole === '0' ? 0 : whole!.length) > column.precision - (column.scale ?? 0) || part.length > (column.scale ?? 0))) throw new Error(`vượt độ chính xác NUMBER(${column.precision},${column.scale ?? 0}); cần sửa giá trị`);
  return normalized;
}

export async function parseImportWorkbook(kind: HrImportKind, columns: ImportColumn[], buffer: Buffer) {
  checkWorkbookArchive(buffer);
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer); } catch { throw new BadRequestException('Không đọc được file XLSX. File không được đặt mật khẩu.'); }
  const sheets = workbook.worksheets.filter(sheet => sheet.name !== 'Hướng dẫn' && sheet.actualRowCount > 0 && sheet.getRow(1).hasValues);
  if (sheets.length !== 1) throw new BadRequestException('File cần đúng một sheet dữ liệu, dòng đầu tiên là tên cột.');
  const sheet = sheets[0]!;
  if (sheet.rowCount > IMPORT_MAX_ROWS + 1 || sheet.columnCount > 60) throw new BadRequestException('File tối đa 10.000 dòng dữ liệu và 60 cột.');
  const headers = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, index) => {
    if (typeof cell.value !== 'string') throw new BadRequestException('Dòng đầu phải là tên cột văn bản theo file mẫu.');
    const name = cell.value.trim().toUpperCase();
    if (headers.has(name) || !HR_IMPORT_SOURCES[kind].headers.includes(name)) throw new BadRequestException(`Cột không đúng mẫu hoặc bị lặp: ${name.slice(0, 80)}`);
    headers.set(name, index);
  });
  const missing = columns.filter(column => !headers.has(column.name));
  if (missing.length) throw new BadRequestException(`Thiếu cột: ${missing.map(column => column.name).join(', ')}`);
  const rows: ImportRow[] = [], seen = new Map<string, number>();
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || !row.hasValues || columns.every(column => { const value = row.getCell(headers.get(column.name)!).value; return value == null || value === ''; })) return;
    const result: ImportRow = { rowNumber, values: {}, errors: [], warnings: [], exists: false };
    for (const column of columns) {
      try {
        const cell = row.getCell(headers.get(column.name)!);
        if (cell.isMerged) throw new Error('không được gộp ô trong dữ liệu');
        const value = normalizeImportCell(cell.value, column);
        if (!column.nullable && value === null) throw new Error('không được để trống');
        result.values[column.name] = value;
      } catch (error) { const raw = row.getCell(headers.get(column.name)!).value; result.values[column.name] = typeof raw === 'string' || typeof raw === 'number' ? String(raw).slice(0, 2000) : null; result.errors.push(`${column.name}: ${(error as Error).message}`); }
    }
    const required = kind === 'probation' ? result.values.MA_HRM ? ['THANG_HOCVIEC', 'MA_HRM'] : ['THANG_HOCVIEC', 'TEN_NV_MOI', 'TEN_DV', 'VTCV_HOCVIEC'] : HR_IMPORT_SOURCES[kind].key;
    for (const field of required) if (!result.values[field] && !result.errors.some(error => error.startsWith(`${field}:`))) result.errors.push(`${field}: cần có để nhận diện hồ sơ`);
    if (!result.errors.length) {
      const key = importKey(kind, result.values), previous = seen.get(key);
      if (previous) result.errors.push(`Trùng khóa hồ sơ với dòng ${previous} trong file; giữ dòng đầu tiên.`);
      else seen.set(key, rowNumber);
    }
    if (!result.values[kind === 'probation' ? 'TEN_NV_MOI' : 'TEN_NV']) result.warnings.push('Họ tên đang trống.');
    if (kind === 'probation' && !result.values.KETQUA_DAT && !result.values.KETQUA_KHONG_DAT) result.warnings.push('Hai cột kết quả trống; view hiện tính là Không đạt.');
    if (kind === 'probation' && result.values.KETQUA_DAT && result.values.KETQUA_KHONG_DAT) result.warnings.push('Hai cột kết quả đều có giá trị; view hiện tính là Đạt.');
    rows.push(result);
  });
  if (!rows.length) throw new BadRequestException('File chưa có dòng dữ liệu.');
  return rows;
}
