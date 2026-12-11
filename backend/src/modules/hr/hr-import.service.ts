import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { HR_IMPORT_SOURCES, importKey, type HrImportKind, type ImportColumn, type ImportRow, type ImportValues } from './hr-import.sources.js';
import { parseImportWorkbook } from './hr-import.parser.js';

type Raw = Record<string, unknown>;
type Outcome = { rowNumber: number; status: 'inserted' | 'updated' | 'skipped' | 'error'; message: string };
export interface ImportResult { inserted: number; updated: number; skipped: number; failed: number; total: number; rows: Outcome[]; }
interface Stage { owner: string; kind: HrImportKind; filename: string; columns: ImportColumn[]; rows: ImportRow[]; bytes: number; expires: number; busy: boolean; result?: ImportResult; }
const target = (kind: HrImportKind) => `NBH_CDS_NEW.${HR_IMPORT_SOURCES[kind].table}`;
const NUMERIC_FORMAT = "'99999999999999999999999999999999999999D99999999999999999999','NLS_NUMERIC_CHARACTERS=''.,'''";

@Injectable()
export class HrImportService {
  private readonly stages = new Map<string, Stage>();
  private parsing = 0;
  constructor(private readonly oracle: OracleService) {}

  private kind(value: string): HrImportKind {
    if (!Object.hasOwn(HR_IMPORT_SOURCES, value)) throw new NotFoundException('Loại dữ liệu import không tồn tại.');
    return value as HrImportKind;
  }
  private async columns(kind: HrImportKind): Promise<ImportColumn[]> {
    const rows = await this.oracle.executeQuery<Raw>(`SELECT COLUMN_NAME,DATA_TYPE,DATA_LENGTH,CHAR_LENGTH,CHAR_USED,DATA_PRECISION,DATA_SCALE,NULLABLE
      FROM ALL_TAB_COLUMNS WHERE OWNER=:owner AND TABLE_NAME=:tableName ORDER BY COLUMN_ID`, { owner: 'NBH_CDS_NEW', tableName: HR_IMPORT_SOURCES[kind].table });
    return HR_IMPORT_SOURCES[kind].headers.map(name => {
      const row = rows.find(row => row.COLUMN_NAME === name);
      if (!row || !['VARCHAR2', 'NUMBER', 'DATE'].includes(String(row.DATA_TYPE))) throw new ServiceUnavailableException('Cấu trúc bảng đã thay đổi. Cần cập nhật mẫu import.');
      return { name, type: row.DATA_TYPE as ImportColumn['type'], length: Number(row.DATA_LENGTH), charLength: Number(row.CHAR_LENGTH), charUsed: row.CHAR_USED == null ? null : String(row.CHAR_USED), precision: row.DATA_PRECISION == null ? null : Number(row.DATA_PRECISION), scale: row.DATA_SCALE == null ? null : Number(row.DATA_SCALE), nullable: row.NULLABLE === 'Y' };
    });
  }
  options() {
    return Object.entries(HR_IMPORT_SOURCES).map(([kind, source]) => ({ kind, title: source.title, table: source.table, headers: source.headers }));
  }
  async template(value: string) {
    const kind = this.kind(value), columns = await this.columns(kind), workbook = new ExcelJS.Workbook();
    workbook.creator = 'VNPT Gia Lai';
    const sheet = workbook.addWorksheet('Dữ liệu', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns.map(column => ({ header: column.name, key: column.name, width: column.name.includes('QUATRINH') || column.name === 'GHI_CHU' ? 45 : 24, style: { numFmt: column.type === 'VARCHAR2' || column.type === 'NUMBER' ? '@' : 'dd/mm/yyyy' } }));
    sheet.getRow(1).height = 30;
    sheet.getRow(1).eachCell(cell => { cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '086FB7' } }; cell.alignment = { wrapText: true, vertical: 'middle' }; });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    const guide = workbook.addWorksheet('Hướng dẫn');
    guide.columns = [{ width: 30 }, { width: 100 }];
    guide.addRows([
      ['Loại dữ liệu', HR_IMPORT_SOURCES[kind].title], ['Bảng đích', HR_IMPORT_SOURCES[kind].table],
      ['Cách dùng', 'Điền dữ liệu vào sheet Dữ liệu từ dòng 2. Giữ nguyên tên cột, không gộp ô, không dùng công thức.'],
      ['Mã và điện thoại', 'Nhập dạng Text để giữ số 0 đầu.'], ['Ngày', 'DD/MM/YYYY, YYYY-MM-DD hoặc ô ngày Excel.'],
      ['THANG_BD / THANG_KT', 'Ngày lịch YYYYMMDD, ví dụ 20261130.'], ['THANG_HOCVIEC', 'YYYYMM hoặc MM/YYYY, ví dụ 202611 hoặc 11/2026.'],
      ['Số và tiền', 'Nhập số Excel hoặc chuỗi dùng dấu chấm thập phân; không có phân cách hàng nghìn. Không tự làm tròn giá trị vượt cột DB.'],
      ['Hồ sơ đã tồn tại', 'Khi import được chọn Bỏ qua hoặc Cập nhật. Cập nhật ghi toàn bộ cột, ô trống ghi NULL.'],
      ['Dòng bị lỗi', 'Không nhập; xem lỗi theo dòng Excel, sửa file và kiểm tra lại.'], ['Giới hạn', 'XLSX tối đa 5 MiB, 10.000 dòng dữ liệu.'],
      ...columns.map(column => [column.name, `${column.type}${column.type === 'NUMBER' ? `(${column.precision},${column.scale})` : column.type === 'VARCHAR2' ? ` tối đa ${column.charUsed === 'C' ? column.charLength + ' ký tự' : column.length + ' byte'}` : ''}${column.nullable ? '' : ' · Bắt buộc'}`]),
    ]);
    guide.eachRow(row => { row.height = 30; row.eachCell(cell => { cell.font = { name: 'Arial', size: 10 }; cell.alignment = { vertical: 'middle', wrapText: true }; }); });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
  private async existing(kind: HrImportKind, query: (sql: string) => Promise<Raw[]>) {
    const fields = HR_IMPORT_SOURCES[kind].key;
    const rows = await query(`SELECT ROWIDTOCHAR(ROWID) AS IMPORT_RID, ${fields.map(field => `${field.startsWith('THANG_') ? `TO_CHAR(${field})` : `TRIM(${field})`} AS ${field}`).join(', ')} FROM ${target(kind)}`);
    const keys = new Map<string, string[]>();
    for (const row of rows) {
      const values: ImportValues = Object.fromEntries(fields.map(field => [field, row[field] == null ? null : String(row[field]).trim()]));
      const key = importKey(kind, values), previous = keys.get(key) ?? [];
      previous.push(String(row.IMPORT_RID)); keys.set(key, previous);
    }
    return keys;
  }
  async preview(value: string, owner: string, filename: string, buffer: Buffer) {
    const kind = this.kind(value);
    if (!/\.xlsx$/i.test(filename)) throw new BadRequestException('Chỉ nhận file .xlsx.');
    for (const [id, stage] of this.stages) if (!stage.busy && stage.expires < Date.now()) this.stages.delete(id);
    if (this.parsing >= 2 || this.stages.size >= 20) throw new HttpException('Hệ thống đang có nhiều file chờ. Vui lòng thử lại sau.', 429);
    this.parsing++;
    try {
      const columns = await this.columns(kind), rows = await parseImportWorkbook(kind, columns, buffer);
      const bytes = Buffer.byteLength(JSON.stringify(rows), 'utf8');
      if (bytes > 8 * 1024 * 1024 || [...this.stages.values()].reduce((sum, stage) => sum + stage.bytes, 0) + bytes > 32 * 1024 * 1024) throw new HttpException('Dung lượng dữ liệu xem trước quá lớn. Vui lòng chia nhỏ file hoặc thử lại sau.', 429);
      const keys = await this.existing(kind, sql => this.oracle.executeQuery<Raw>(sql));
      for (const row of rows) {
        const matches = keys.get(importKey(kind, row.values));
        row.exists = !!matches?.length;
        if (matches && matches.length > 1 && !row.errors.length) row.errors.push('Khóa này khớp nhiều hồ sơ trong DB; cần kiểm tra dữ liệu trước.');
      }
      const previewId = randomUUID(), expires = Date.now() + 15 * 60 * 1000;
      this.stages.set(previewId, { owner, kind, filename, columns, rows, bytes, expires, busy: false });
      return { previewId, kind, filename, expiresAt: new Date(expires).toISOString(), columns, rows, total: rows.length, valid: rows.filter(row => !row.errors.length).length, invalid: rows.filter(row => row.errors.length).length, existing: rows.filter(row => !row.errors.length && row.exists).length };
    } finally { this.parsing--; }
  }
  async commit(owner: string, previewId: string, mode: 'skip' | 'update') {
    const stage = this.stages.get(previewId);
    if (!stage || stage.owner !== owner || stage.expires < Date.now()) throw new NotFoundException('Bản xem trước không tồn tại hoặc đã hết hạn. Vui lòng chọn lại file.');
    if (stage.result) return stage.result;
    if (stage.busy) throw new ConflictException('File này đang được import, vui lòng chờ kết quả.');
    if (!stage.rows.some(row => !row.errors.length)) throw new BadRequestException('Chưa có dòng hợp lệ để import.');
    stage.busy = true;
    try {
      const result = await this.oracle.withTransaction(async connection => {
        await connection.execute(`LOCK TABLE ${target(stage.kind)} IN EXCLUSIVE MODE NOWAIT`);
        const keys = await this.existing(stage.kind, async sql => (await connection.execute<Raw>(sql, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT })).rows ?? []);
        const outcomes: Outcome[] = [], inserts: { row: ImportRow; rid?: string }[] = [], updates: { row: ImportRow; rid?: string }[] = [];
        for (const row of stage.rows) {
          const matches = keys.get(importKey(stage.kind, row.values));
          if (row.errors.length || matches && matches.length > 1) outcomes.push({ rowNumber: row.rowNumber, status: 'error', message: row.errors.join('; ') || 'Khóa khớp nhiều dòng DB, chưa nhập.' });
          else if (matches?.length && mode === 'skip') outcomes.push({ rowNumber: row.rowNumber, status: 'skipped', message: 'Hồ sơ đã tồn tại, đã bỏ qua.' });
          else if (matches?.length) updates.push({ row, rid: matches[0]! });
          else inserts.push({ row });
        }
        const columns = stage.columns;
        const expression = (column: ImportColumn, index: number) => column.type === 'DATE' ? `TO_DATE(:V${index}, 'FXYYYY-MM-DD')` : column.type === 'NUMBER' ? `TO_NUMBER(:V${index},${NUMERIC_FORMAT})` : `:V${index}`;
        for (const [items, status] of [[inserts, 'inserted'], [updates, 'updated']] as const) {
          const sql = status === 'inserted' ? `INSERT INTO ${target(stage.kind)} (${columns.map(column => column.name).join(',')}) VALUES (${columns.map(expression).join(',')})`
            : `UPDATE ${target(stage.kind)} SET ${columns.map((column, index) => `${column.name}=${expression(column, index)}`).join(',')} WHERE ROWID=CHARTOROWID(:RID)`;
          for (let offset = 0; offset < items.length; offset += 500) {
            const batch = items.slice(offset, offset + 500);
            const bindDefs = Object.fromEntries(columns.map((column, index) => [`V${index}`, { type: oracledb.STRING, maxSize: column.type === 'VARCHAR2' ? column.length : 100 }]));
            if (status === 'updated') bindDefs.RID = { type: oracledb.STRING, maxSize: 32 };
            const result = await connection.executeMany(sql, batch.map(item => ({ ...Object.fromEntries(columns.map((column, index) => [`V${index}`, item.row.values[column.name] ?? null])), ...(item.rid ? { RID: item.rid } : {}) })), { bindDefs, batchErrors: true, dmlRowCounts: true });
            const errors = new Map((result.batchErrors ?? []).map(error => [error.offset, error]));
            for (let index = 0; index < batch.length; index++) {
              const error = errors.get(index);
              if (error) {
                if (![1, 1400, 1438, 1722, 12899, 1841, 1843, 1861].includes(error.errorNum ?? 0)) throw new ServiceUnavailableException('Có lỗi DB khi import; toàn bộ lượt nhập đã được rollback.');
                outcomes.push({ rowNumber: batch[index]!.row.rowNumber, status: 'error', message: `DB từ chối dòng (ORA-${String(error.errorNum).padStart(5, '0')}). Kiểm tra mã trùng, độ dài hoặc định dạng dữ liệu.` });
              } else if (result.dmlRowCounts?.[index] !== 1) throw new ConflictException('Dữ liệu thay đổi trong lúc import. Lượt nhập đã rollback, vui lòng kiểm tra lại.');
              else outcomes.push({ rowNumber: batch[index]!.row.rowNumber, status, message: status === 'inserted' ? 'Đã thêm mới.' : 'Đã cập nhật hồ sơ.' });
            }
          }
        }
        outcomes.sort((a, b) => a.rowNumber - b.rowNumber);
        return { inserted: outcomes.filter(row => row.status === 'inserted').length, updated: outcomes.filter(row => row.status === 'updated').length, skipped: outcomes.filter(row => row.status === 'skipped').length, failed: outcomes.filter(row => row.status === 'error').length, total: outcomes.length, rows: outcomes };
      });
      stage.result = result;
      stage.rows = []; // Retain the idempotent result, release employee payloads after commit.
      stage.bytes = 0;
      return result;
    } catch (error) {
      if ((error as { errorNum?: number }).errorNum === 54) throw new ConflictException('Bảng đang được cập nhật bởi tiến trình khác. Chưa nhập dữ liệu, vui lòng thử lại.');
      if (error instanceof ConflictException || error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException('Không hoàn tất được import. Lượt nhập chưa được xác nhận; vui lòng kiểm tra lại.');
    } finally { stage.busy = false; }
  }
}
