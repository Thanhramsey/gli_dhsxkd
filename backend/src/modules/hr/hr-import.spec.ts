import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { OracleService } from '../../database/oracle.service.js';
import { HrImportService } from './hr-import.service.js';
import { checkWorkbookArchive, normalizeImportCell, parseImportWorkbook } from './hr-import.parser.js';
import { HR_IMPORT_SOURCES, importKey, type ImportColumn, type HrImportKind } from './hr-import.sources.js';

function columns(kind: HrImportKind): ImportColumn[] {
  return HR_IMPORT_SOURCES[kind].headers.map(name => ({ name, type: name.startsWith('NGAY_') || name === 'TG_KY_CTV' ? 'DATE' : name.startsWith('THANG_') || name.startsWith('LUONG_') || name === 'CHIPHI_LD_MOI' || name === 'SO_BAITHI' || name === 'TONG_DIEM' ? 'NUMBER' : 'VARCHAR2', length: 2000, charLength: 2000, charUsed: 'B', precision: 30, scale: name.startsWith('THANG_') || name === 'SO_BAITHI' ? 0 : 10, nullable: name !== 'MA_NV' }));
}
async function file(kind: HrImportKind, rows: Record<string, unknown>[]) {
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet('Dữ liệu');
  sheet.addRow(HR_IMPORT_SOURCES[kind].headers);
  rows.forEach(row => sheet.addRow(HR_IMPORT_SOURCES[kind].headers.map(name => row[name] ?? null)));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
function setup(existing: Record<string, unknown>[] = [], batchErrors: { offset: number; errorNum: number }[] = []) {
  const connection = {
    execute: vi.fn(async (sql: string) => sql.startsWith('SELECT') ? { rows: existing } : {}),
    executeMany: vi.fn(async (_sql: string, binds: unknown[]) => ({ dmlRowCounts: binds.map((_, index) => batchErrors.some(error => error.offset === index) ? 0 : 1), batchErrors })),
  };
  const executeQuery = vi.fn(async (sql: string, binds?: { tableName?: string }) => {
    if (sql.includes('ALL_TAB_COLUMNS')) {
      const kind = (Object.keys(HR_IMPORT_SOURCES) as HrImportKind[]).find(kind => HR_IMPORT_SOURCES[kind].table === binds?.tableName)!;
      return columns(kind).map(column => ({ COLUMN_NAME: column.name, DATA_TYPE: column.type, DATA_LENGTH: column.length, CHAR_LENGTH: column.charLength, CHAR_USED: column.charUsed, DATA_PRECISION: column.precision, DATA_SCALE: column.scale, NULLABLE: column.nullable ? 'Y' : 'N' }));
    }
    return existing;
  });
  const transaction = vi.fn(async (work: (value: unknown) => Promise<unknown>) => work(connection));
  const service = new HrImportService({ executeQuery, withTransaction: transaction } as unknown as OracleService);
  return { service, connection, transaction, executeQuery };
}
describe('HR import validation', () => {
  it('normalizes dates/months and preserves exact decimal text, zero and blank', () => {
    const date = columns('official').find(column => column.name === 'NGAY_SINH')!;
    expect(normalizeImportCell('7/8/1993', date)).toBe('1993-08-07');
    expect(normalizeImportCell(new Date('2026-01-04T00:00:00Z'), date)).toBe('2026-01-04');
    const month = columns('probation')[0]!;
    expect(normalizeImportCell('11/2026', month)).toBe('202611');
    expect(() => normalizeImportCell('202613', month)).toThrow();
    const salary = columns('probation').find(column => column.name === 'LUONG_THANG_01')!;
    expect(normalizeImportCell('12345678901234567890.1234567890', salary)).toBe('12345678901234567890.123456789');
    expect(normalizeImportCell(0, salary)).toBe('0'); expect(normalizeImportCell(null, salary)).toBeNull();
  });
  it('rejects invalid dates, formulas, excess precision and UTF-8 byte overflow', () => {
    const date = columns('training').find(column => column.name === 'THANG_KT')!;
    expect(() => normalizeImportCell(20263011, date)).toThrow();
    expect(() => normalizeImportCell({ formula: '1+1', result: 2 }, date)).toThrow();
    const money = { ...date, name: 'MONEY', precision: 5, scale: 2 };
    expect(() => normalizeImportCell('1234.56', money)).toThrow();
    expect(() => normalizeImportCell('12.345', money)).toThrow();
    const flag = { ...columns('official')[0]!, length: 1 };
    expect(() => normalizeImportCell('Đ', flag)).toThrow();
  });
  it('validates every spreadsheet row, rejects repeated keys and retains the original row numbers', async () => {
    const buffer = await file('official', [{ MA_NV: '001', TEN_NV: 'A' }, { MA_NV: '001', TEN_NV: 'B' }, { TEN_NV: 'No code' }, { MA_NV: '002', NGAY_SINH: '31/02/2026' }]);
    const rows = await parseImportWorkbook('official', columns('official'), buffer);
    expect(rows.map(row => row.rowNumber)).toEqual([2, 3, 4, 5]);
    expect(rows[0]!.values.MA_NV).toBe('001');
    expect(rows[1]!.errors.join(' ')).toContain('dòng 2'); expect(rows[2]!.errors.length).toBeGreaterThan(0); expect(rows[3]!.errors.length).toBeGreaterThan(0);
  });
  it('uses the approved fallback identity only for probation records without an HRM code', () => {
    const values = { THANG_HOCVIEC: '202601', MA_HRM: null, TEN_NV_MOI: 'A', TEN_DV: 'Unit', VTCV_HOCVIEC: 'Position' };
    expect(importKey('probation', values)).not.toBe(importKey('probation', { ...values, VTCV_HOCVIEC: 'Other' }));
    expect(importKey('probation', { ...values, MA_HRM: '001' })).toBe(importKey('probation', { ...values, MA_HRM: '001', TEN_NV_MOI: 'New name' }));
  });
  it('rejects non-XLSX archives and oversized ZIP directory metadata before parsing', async () => {
    expect(() => checkWorkbookArchive(Buffer.from('not a spreadsheet'))).toThrow(BadRequestException);
    const buffer = await file('official', [{ MA_NV: '001' }]);
    const central = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    buffer.writeUInt32LE(100 * 1024 * 1024, central + 24);
    expect(() => checkWorkbookArchive(buffer)).toThrow(BadRequestException);
  });
});
describe('HR preview and transactional commit', () => {
  it('generates blank templates for all four actual source layouts', async () => {
    const { service } = setup();
    for (const kind of Object.keys(HR_IMPORT_SOURCES) as HrImportKind[]) {
      const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(await service.template(kind) as unknown as ExcelJS.Buffer);
      expect(workbook.worksheets[0]!.rowCount).toBe(1);
      expect((workbook.worksheets[0]!.getRow(1).values as unknown[]).slice(1)).toEqual(HR_IMPORT_SOURCES[kind].headers);
      expect(workbook.getWorksheet('Hướng dẫn')).toBeDefined();
    }
  });
  it('does not write on preview; binds every import value, skips duplicates and keeps row-level DB failures', async () => {
    const { service, connection, transaction } = setup([{ IMPORT_RID: 'RID1', MA_NV: '001' }], [{ offset: 1, errorNum: 12899 }]);
    const malicious = "' OR 1=1 --";
    const preview = await service.preview('official', 'user', 'file.xlsx', await file('official', [{ MA_NV: '001' }, { MA_NV: '002', TEN_NV: malicious }, { MA_NV: '003' }]));
    expect(transaction).not.toHaveBeenCalled();
    const result = await service.commit('user', preview.previewId, 'skip');
    expect(result).toMatchObject({ total: 3, inserted: 1, updated: 0, skipped: 1, failed: 1 });
    const [sql, binds] = connection.executeMany.mock.calls[0]!;
    expect(sql).not.toContain(malicious); expect(JSON.stringify(binds)).toContain(malicious);
    expect(result.rows.find(row => row.rowNumber === 4)?.status).toBe('error');
    expect(connection.execute.mock.calls[0]![0]).toContain('LOCK TABLE NBH_CDS_NEW.GLI_DB_TUYENDUNG_NV_NEW');
    await service.commit('user', preview.previewId, 'skip'); expect(transaction).toHaveBeenCalledTimes(1);
  });
  it('rechecks existing records at commit and updates only their server-side ROWID', async () => {
    const existing: Record<string, unknown>[] = [];
    const { service, connection } = setup(existing);
    const preview = await service.preview('official', 'user', 'file.xlsx', await file('official', [{ MA_NV: '001', TEN_NV: 'Updated' }]));
    expect(preview.existing).toBe(0);
    existing.push({ IMPORT_RID: 'SERVER_RID', MA_NV: '001' });
    const result = await service.commit('user', preview.previewId, 'update');
    expect(result.updated).toBe(1);
    const [sql, binds] = connection.executeMany.mock.calls[0]!;
    expect(sql).toContain('WHERE ROWID=CHARTOROWID(:RID)');
    expect(binds).toEqual([expect.objectContaining({ RID: 'SERVER_RID' })]);
  });
  it('does not expose another users preview; rejects unknown sources, expired previews, and concurrent commits', async () => {
    const { service, transaction } = setup();
    await expect(service.preview('__proto__', 'user', 'file.xlsx', Buffer.alloc(0))).rejects.toBeInstanceOf(NotFoundException);
    const preview = await service.preview('official', 'user', 'file.xlsx', await file('official', [{ MA_NV: '001' }]));
    await expect(service.commit('other', preview.previewId, 'update')).rejects.toBeInstanceOf(NotFoundException);
    let finish!: (value: unknown) => void;
    transaction.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = service.commit('user', preview.previewId, 'skip');
    await expect(service.commit('user', preview.previewId, 'skip')).rejects.toBeInstanceOf(ConflictException);
    finish({ total: 0, inserted: 0, updated: 0, skipped: 0, failed: 0, rows: [] }); await pending;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16 * 60 * 1000);
    try { await expect(service.commit('user', preview.previewId, 'skip')).rejects.toBeInstanceOf(NotFoundException); } finally { vi.restoreAllMocks(); }
  });
  it('does not cache a success result when the transaction fails', async () => {
    const { service, transaction } = setup();
    const preview = await service.preview('official', 'user', 'file.xlsx', await file('official', [{ MA_NV: '001' }]));
    transaction.mockRejectedValueOnce(new Error('connection failure'));
    await expect(service.commit('user', preview.previewId, 'skip')).rejects.toThrow();
    expect((await service.commit('user', preview.previewId, 'skip')).inserted).toBe(1);
  });
});
