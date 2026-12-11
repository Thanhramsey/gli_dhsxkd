import { BadRequestException, NotFoundException } from '@nestjs/common';
import { HrService } from './hr.service.js';
import type { OracleService } from '../../database/oracle.service.js';

const courseId = Buffer.from(JSON.stringify(['ATTT', 'Exam', '2026', 'Group', 20260101, 20261231])).toString('base64url');
describe('HR source mapping and bound filters', () => {
  const executeQuery = vi.fn();
  const service = new HrService({ executeQuery } as unknown as OracleService);
  beforeEach(() => { executeQuery.mockReset(); });

  it('rejects arbitrary source identifiers before querying', async () => {
    await expect(service.recruitment('__proto__', { year: 2026, page: 1, pageSize: 20 })).rejects.toBeInstanceOf(NotFoundException);
    expect(executeQuery).not.toHaveBeenCalled();
  });
  it('rejects malformed course identities before querying', async () => {
    await expect(service.training({ courseId: 'e30', page: 1, pageSize: 20 })).rejects.toBeInstanceOf(BadRequestException);
    expect(executeQuery).not.toHaveBeenCalled();
  });
  it('uses the aggregate view columns, retains source rank, and binds pending=0 only for details', async () => {
    executeQuery.mockImplementation(async (sql: string) => sql.includes('SL_TONG')
      ? [{ UNIT_NAME: 'Unit', SL_TONG: 10, SL_DALAM: 8, SL_CHUALAM: 2, TYLE_DALAM_BAITHI: 80, XEP_HANG_DALAM_BAITHI: 7 }]
      : sql.includes('COUNT(*)') ? [{ TOTAL: 2 }] : []);
    const result = await service.training({ courseId, unit: 'Unit', status: 'pending', page: 1, pageSize: 20 });
    expect(result.summary[0]).toMatchObject({ total: 10, rank: 7, pending: 2 });
    const summary = executeQuery.mock.calls.find(([sql]) => sql.includes('SL_TONG'))!;
    expect(summary[0]).not.toContain('BAI_THI');
    expect(summary[1]).not.toHaveProperty('courseExam');
    const detail = executeQuery.mock.calls.find(([sql]) => sql.includes('OFFSET'))!;
    expect(detail[0]).toContain('BAI_THI');
    expect(detail[1].attempts.val).toBe(0);
  });
  it('binds SQL-like search/unit values and pagination; dates use calendar strings', async () => {
    const payload = "' OR 1=1 --";
    executeQuery.mockResolvedValue([]);
    await service.recruitment('official', { year: 2026, month: 9, unit: payload, search: payload, page: 2, pageSize: 20 });
    const [sql, binds] = executeQuery.mock.calls.find(([query]) => query.includes('OFFSET'))!;
    expect(sql).not.toContain(payload);
    expect(sql).toContain("TO_CHAR(NGAY_VAO_VNPT, 'YYYY-MM-DD')");
    expect(binds.unit.val).toBe(payload);
    expect(binds.search.val).toBe(`%${payload}%`);
    expect(binds.fromMonth.val).toBe(202609);
    expect(binds.toMonth.val).toBe(202609);
    expect(binds.offset.val).toBe(20);
    expect(binds.limit.val).toBe(20);
  });
  it('uses probation categories already classified by the view, without reinterpreting blank results', async () => {
    executeQuery.mockImplementation(async (sql: string) => sql.includes('GROUP BY')
      ? [{ UNIT_NAME: 'Unit', CATEGORY: 'KHONG_DAT', TOTAL: 13 }]
      : sql.includes('COUNT(*)') ? [{ TOTAL: 13 }] : []);
    const result = await service.recruitment('probation', { year: 2026, page: 1, pageSize: 20 });
    expect(result.summary[0]).toMatchObject({ category: 'KHONG_DAT', total: 13 });
    expect(executeQuery.mock.calls.every(([sql]) => sql.includes('VIEW_GLI_TUYENDUNG_NV_KETQUA_HOCVIEC_CT'))).toBe(true);
    expect(executeQuery.mock.calls.some(([sql]) => sql.includes('KETQUA_DAT IS'))).toBe(false);
  });
  it('keeps zero and missing numeric values distinct', async () => {
    executeQuery.mockImplementation(async (sql: string) => sql.includes('OFFSET') ? [{ F6: 0, F7: null }] : []);
    const result = await service.training({ courseId, page: 1, pageSize: 20 });
    expect(result.rows[0]?.attempts).toBe(0);
    expect(result.rows[0]?.score).toBeNull();
  });
  it('aggregates demographics across all filtered records, not the searched/paginated detail list', async () => {
    executeQuery.mockImplementation(async (sql: string) => sql.includes('TRIM(GIOI_TINH) AS LABEL')
      ? [{ LABEL: 'Nam', TOTAL: 50 }, { LABEL: 'Nữ', TOTAL: 22 }]
      : sql.includes('TRIM(TRINH_DO) AS LABEL') ? [{ LABEL: 'Đại học', TOTAL: 59 }, { LABEL: null, TOTAL: 13 }]
      : []);
    const result = await service.recruitment('collaborator', { year: 2026, unit: 'Unit', search: 'searched name', page: 2, pageSize: 20 });
    expect(result.breakdowns.map(item => item.key)).toEqual(['gender', 'qualification', 'job']);
    expect(result.breakdowns.find(item => item.key === 'gender')?.items.reduce((sum, item) => sum + item.total, 0)).toBe(72);
    expect(result.breakdowns.find(item => item.key === 'qualification')?.items).toContainEqual({ name: 'Chưa cập nhật', value: null, total: 13 });
    for (const [sql, binds] of executeQuery.mock.calls.filter(([sql]) => sql.includes('AS LABEL'))) {
      expect(sql).not.toContain('OFFSET'); expect(sql).not.toContain(':search');
      expect(binds).not.toHaveProperty('search'); expect(binds.unit.val).toBe('Unit');
      expect(binds.fromMonth.val).toBe(202601); expect(binds.toMonth.val).toBe(202612);
    }
    expect(executeQuery.mock.calls.some(([sql]) => sql.includes('TRIM(NHOM_VTTRI_CTV) AS LABEL'))).toBe(true);
  });
  it('only exposes the available probation position dimension, without inventing gender or education', async () => {
    executeQuery.mockResolvedValue([]);
    const result = await service.recruitment('probation', { year: 2026, month: 10, page: 1, pageSize: 20 });
    expect(result.breakdowns).toEqual([{ key: 'job', title: 'Vị trí học việc', items: [] }]);
    const [sql, binds] = executeQuery.mock.calls.find(([sql]) => sql.includes('AS LABEL'))!;
    expect(sql).toContain('TRIM(VTCV_HOCVIEC)');
    expect(binds.fromMonth.val).toBe(202610); expect(binds.toMonth.val).toBe(202610);
  });
  it('returns a full-year timeline with the same unit filter even when one month and a detail search are selected', async () => {
    executeQuery.mockImplementation(async (sql: string) => sql.includes('AS REPORT_MONTH') ? [{ REPORT_MONTH: 1, CATEGORY: 'Tuyển dụng mới', TOTAL: 68 }, { REPORT_MONTH: 10, CATEGORY: 'Tuyển dụng mới', TOTAL: 1 }] : []);
    const result = await service.recruitment('collaborator', { year: 2026, month: 10, unit: 'Unit', search: 'test', page: 2, pageSize: 20 });
    expect(result.timeline).toEqual([{ month: 1, category: 'Tuyển dụng mới', total: 68 }, { month: 10, category: 'Tuyển dụng mới', total: 1 }]);
    const [sql, binds] = executeQuery.mock.calls.find(([sql]) => sql.includes('AS REPORT_MONTH'))!;
    expect(sql).toContain('MOD(THANG_VAO_VNPT, 100)'); expect(sql).toContain(':unit');
    expect(binds.unit.val).toBe('Unit');
    expect(binds.fromMonth.val).toBe(202601); expect(binds.toMonth.val).toBe(202612);
    expect(binds).not.toHaveProperty('search'); expect(sql).not.toContain('OFFSET');
    const detail = executeQuery.mock.calls.find(([sql]) => sql.includes('OFFSET'))!;
    expect(detail[1].fromMonth.val).toBe(202610); expect(detail[1].toMonth.val).toBe(202610);
  });
  it('combines demographic filters on details only, binds values and treats missing data as NULL', async () => {
    executeQuery.mockResolvedValue([]);
    const value = "' OR 1=1 --";
    await service.recruitment('collaborator', { year: 2026, page: 1, pageSize: 20, detailFilters: { gender: 'Nữ', qualification: null, job: value } });
    const [sql, binds] = executeQuery.mock.calls.find(([sql]) => sql.includes('OFFSET'))!;
    expect(sql).toContain('TRIM(GIOI_TINH) = :detail_gender');
    expect(sql).toContain('TRIM(TRINH_DO) IS NULL');
    expect(sql).toContain('TRIM(NHOM_VTTRI_CTV) = :detail_job');
    expect(sql).not.toContain(value);
    expect(binds.detail_gender.val).toBe('Nữ'); expect(binds.detail_job.val).toBe(value);
    const count = executeQuery.mock.calls.find(([sql]) => sql.startsWith('SELECT COUNT(*)'))!;
    expect(count[1].detail_job.val).toBe(value);
    for (const [sql, binds] of executeQuery.mock.calls.filter(([sql]) => !sql.includes('OFFSET') && !sql.startsWith('SELECT COUNT(*)'))) {
      expect(sql).not.toContain(':detail_'); expect(binds).not.toHaveProperty('detail_gender');
    }
  });
  it('rejects unavailable dimensions and maps probation job filters to its actual position column', async () => {
    executeQuery.mockResolvedValue([]);
    await expect(service.recruitment('probation', { year: 2026, page: 1, pageSize: 20, detailFilters: { gender: 'Nữ' } })).rejects.toBeInstanceOf(BadRequestException);
    expect(executeQuery).not.toHaveBeenCalled();
    await service.recruitment('probation', { year: 2026, page: 1, pageSize: 20, detailFilters: { job: 'Vị trí' } });
    expect(executeQuery.mock.calls.find(([sql]) => sql.includes('OFFSET'))![0]).toContain('TRIM(VTCV_HOCVIEC) = :detail_job');
  });
});
