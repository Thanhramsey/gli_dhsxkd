import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { HrPageDto, HrRecruitmentDto, HrTrainingDto } from './hr.dto.js';
import { RECRUITMENT_SOURCES, TRAINING_FIELDS, type HrField, type HrKind, type HrValue } from './hr.sources.js';

type Raw = Record<string, unknown>;
const text = (value: unknown) => value == null ? '' : String(value).trim();
const number = (value: unknown): number | null => value == null || text(value) === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const bindText = (value: string | null) => ({ dir: oracledb.BIND_IN, type: oracledb.STRING, val: value });
const bindNumber = (value: number | null) => ({ dir: oracledb.BIND_IN, type: oracledb.NUMBER, val: value });
const source = (name: string) => `NBH_CDS_NEW.${name}`;
const trainingUnit = `COALESCE(TRIM(TEN_PHONG), TRIM(TEN_DV), 'Chưa xác định')`;

@Injectable()
export class HrService {
  constructor(private readonly oracle: OracleService) {}

  private kind(value: string): HrKind {
    if (!Object.hasOwn(RECRUITMENT_SOURCES, value)) throw new NotFoundException('Không tìm thấy báo cáo tuyển dụng');
    return value as HrKind;
  }

  private courseId(row: Raw) {
    return Buffer.from(JSON.stringify([text(row.TEN_TAT), text(row.BAI_THI), text(row.QUY_NAM), text(row.TEN_NHOM), number(row.THANG_BD), number(row.THANG_KT)])).toString('base64url');
  }

  private courseBinds(id: string): Record<string, oracledb.BindParameter> {
    try {
      const values: unknown = JSON.parse(Buffer.from(id, 'base64url').toString('utf8'));
      if (!Array.isArray(values) || values.length !== 6 || !values.slice(0, 4).every(value => typeof value === 'string' && value.length <= 1000)
        || !values.slice(4).every(value => value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 99999999))) throw new Error();
      return { courseCode: bindText(values[0] || null), courseExam: bindText(values[1] || null),
        coursePeriod: bindText(values[2] || null), courseGroup: bindText(values[3] || null),
        courseStart: bindNumber(values[4]), courseEnd: bindNumber(values[5]) };
    } catch { throw new BadRequestException('Đợt đào tạo không hợp lệ'); }
  }

  private courseWhere(includeExam = true) {
    return [['TEN_TAT', 'courseCode'], ['BAI_THI', 'courseExam'], ['QUY_NAM', 'coursePeriod'], ['TEN_NHOM', 'courseGroup'],
      ['THANG_BD', 'courseStart'], ['THANG_KT', 'courseEnd']].filter(([column]) => includeExam || column !== 'BAI_THI').map(([column, parameter]) =>
      `(${column!.startsWith('THANG_') ? column : `TRIM(${column})`} = :${parameter} OR (${column} IS NULL AND :${parameter} IS NULL))`).join(' AND ');
  }

  async trainingOptions() {
    const [courses, units] = await Promise.all([
      this.oracle.executeQuery<Raw>(`SELECT DISTINCT TEN_TAT, BAI_THI, QUY_NAM, TEN_NHOM, THANG_BD, THANG_KT FROM ${source('VIEW_GLI_DAOTAO_HRM_CT')} ORDER BY THANG_BD DESC, TEN_TAT, TEN_NHOM`),
      this.oracle.executeQuery<Raw>(`SELECT DISTINCT ${trainingUnit} AS UNIT_NAME FROM ${source('VIEW_GLI_DAOTAO_HRM_CT')} ORDER BY UNIT_NAME`),
    ]);
    return { courses: courses.map(row => ({ id: this.courseId(row), title: text(row.BAI_THI), code: text(row.TEN_TAT),
      period: text(row.QUY_NAM), group: text(row.TEN_NHOM), start: number(row.THANG_BD), end: number(row.THANG_KT) })),
      units: units.map(row => text(row.UNIT_NAME)) };
  }

  async training(input: HrTrainingDto) {
    const binds: Record<string, oracledb.BindParameter> = { ...this.courseBinds(input.courseId), unit: bindText(input.unit?.trim() || null) };
    const where = `${this.courseWhere()} AND (:unit IS NULL OR ${trainingUnit} = :unit)`;
    const detailConditions = [where];
    const detailBinds: Record<string, oracledb.BindParameter> = { ...binds };
    if (input.status) { detailConditions.push('SO_BAITHI = :attempts'); detailBinds.attempts = bindNumber(input.status === 'completed' ? 1 : 0); }
    // The aggregate view groups by code/period/group/dates and does not expose BAI_THI.
    const { courseExam: _exam, ...summaryBinds } = binds;
    const summaryPromise = this.oracle.executeQuery<Raw>(
      `SELECT ${trainingUnit} AS UNIT_NAME, SL_TONG, SL_DALAM, SL_CHUALAM, TYLE_DALAM_BAITHI, XEP_HANG_DALAM_BAITHI
         FROM ${source('VIEW_GLI_DAOTAO_HRM_TH')} WHERE ${this.courseWhere(false)} AND (:unit IS NULL OR ${trainingUnit} = :unit) ORDER BY XEP_HANG_DALAM_BAITHI, UNIT_NAME`, summaryBinds);
    const [summary, detail] = await Promise.all([summaryPromise,
      this.details('VIEW_GLI_DAOTAO_HRM_CT', TRAINING_FIELDS, detailConditions.join(' AND '), detailBinds, input)]);
    return { ...detail, summary: summary.map(row => ({ unit: text(row.UNIT_NAME), category: null, total: number(row.SL_TONG),
      done: number(row.SL_DALAM), pending: number(row.SL_CHUALAM), rate: number(row.TYLE_DALAM_BAITHI), rank: number(row.XEP_HANG_DALAM_BAITHI) })) };
  }

  async recruitmentOptions(value: string) {
    const config = RECRUITMENT_SOURCES[this.kind(value)];
    const [years, units] = await Promise.all([
      this.oracle.executeQuery<Raw>(`SELECT DISTINCT TRUNC(${config.month} / 100) AS YEAR FROM ${source(config.view)} WHERE ${config.month} IS NOT NULL ORDER BY YEAR DESC`),
      this.oracle.executeQuery<Raw>(`SELECT DISTINCT COALESCE(TRIM(${config.unit}), 'Chưa xác định') AS UNIT_NAME FROM ${source(config.view)} ORDER BY UNIT_NAME`),
    ]);
    return { years: years.map(row => number(row.YEAR)).filter((year): year is number => year != null && year >= 1900 && year <= 2199), units: units.map(row => text(row.UNIT_NAME)) };
  }

  async recruitment(value: string, input: HrRecruitmentDto) {
    const kind = this.kind(value);
    const config = RECRUITMENT_SOURCES[kind];
    const unit = `COALESCE(TRIM(${config.unit}), 'Chưa xác định')`;
    const where = `${config.month} BETWEEN :fromMonth AND :toMonth AND (:unit IS NULL OR ${unit} = :unit)`;
    const binds = { fromMonth: bindNumber(input.year * 100 + (input.month ?? 1)), toMonth: bindNumber(input.year * 100 + (input.month ?? 12)), unit: bindText(input.unit?.trim() || null) };
    let detailWhere = where;
    const detailBinds: Record<string, oracledb.BindParameter> = { ...binds };
    for (const key of ['gender', 'qualification', 'job'] as const) {
      const value = input.detailFilters?.[key];
      if (value === undefined) continue;
      const field = this.recruitmentDimension(config.fields, key);
      if (!field) throw new BadRequestException('Bộ lọc không có trong nguồn báo cáo này');
      if (value === null) detailWhere += ` AND TRIM(${field.source}) IS NULL`;
      else { detailWhere += ` AND TRIM(${field.source}) = :detail_${key}`; detailBinds[`detail_${key}`] = bindText(value.trim()); }
    }
    // Group records from the detail views without rewriting their recruitment/outcome rules.
    const [summary, detail, breakdowns, timeline] = await Promise.all([
      this.oracle.executeQuery<Raw>(`SELECT ${unit} AS UNIT_NAME, ${config.category} AS CATEGORY, COUNT(*) AS TOTAL
        FROM ${source(config.view)} WHERE ${where} GROUP BY ${unit}, ${config.category} ORDER BY UNIT_NAME, CATEGORY`, binds),
      this.details(config.view, [...config.fields], detailWhere, detailBinds, input),
      this.recruitmentBreakdowns(config.view, config.fields, where, binds),
      // The timeline provides the full-year context even when one month is selected.
      this.oracle.executeQuery<Raw>(`SELECT MOD(${config.month}, 100) AS REPORT_MONTH, TRIM(${config.category}) AS CATEGORY, COUNT(*) AS TOTAL
        FROM ${source(config.view)} WHERE ${where} GROUP BY MOD(${config.month}, 100), TRIM(${config.category}) ORDER BY REPORT_MONTH, CATEGORY`,
      { ...binds, fromMonth: bindNumber(input.year * 100 + 1), toMonth: bindNumber(input.year * 100 + 12) }),
    ]);
    return { ...detail, breakdowns, timeline: timeline.map(row => ({ month: number(row.REPORT_MONTH), category: text(row.CATEGORY) || 'Chưa phân loại', total: number(row.TOTAL) ?? 0 })),
      summary: summary.map(row => ({ unit: text(row.UNIT_NAME), category: text(row.CATEGORY) || 'Chưa phân loại',
      total: number(row.TOTAL), done: null, pending: null, rate: null, rank: null })) };
  }

  private recruitmentDimension(fields: readonly HrField[], key: string) {
    return fields.find(field => field.key === key) ?? (key === 'job' ? fields.find(field => field.key === 'position') : undefined);
  }

  private async recruitmentBreakdowns(view: string, fields: readonly HrField[], where: string, binds: oracledb.BindParameters) {
    // Aggregate the entire selected scope, independently of detail search and pagination.
    const dimensions = ['gender', 'qualification', 'job'].flatMap(key => {
      const field = this.recruitmentDimension(fields, key);
      return field ? [{ key, field }] : [];
    });
    return Promise.all(dimensions.map(async ({ key, field }) => {
      const rows = await this.oracle.executeQuery<Raw>(`SELECT TRIM(${field.source}) AS LABEL, COUNT(*) AS TOTAL
        FROM ${source(view)} WHERE ${where} GROUP BY TRIM(${field.source}) ORDER BY TOTAL DESC, LABEL`, binds);
      return { key, title: field.title, items: rows.map(row => ({ name: text(row.LABEL) || 'Chưa cập nhật', value: text(row.LABEL) || null, total: number(row.TOTAL) ?? 0 })) };
    }));
  }

  private async details(view: string, fields: HrField[], where: string, binds: oracledb.BindParameters, input: HrPageDto) {
    const search = input.search?.trim();
    const searchFields = fields.filter(field => ['code', 'name', 'position', 'category'].includes(field.key));
    const conditions = search ? `${where} AND (${searchFields.map(field => `UPPER(${field.source}) LIKE :search`).join(' OR ')})` : where;
    const queryBinds = { ...binds, ...(search ? { search: bindText(`%${search.toUpperCase()}%`) } : {}) };
    const projection = fields.map((field, index) => `${field.format === 'date' ? `TO_CHAR(${field.source}, 'YYYY-MM-DD')` : field.source} AS F${index}`).join(', ');
    const order = ['unit', 'name', 'code'].map(key => fields.find(field => field.key === key)!.source).join(', ');
    const offset = (input.page - 1) * input.pageSize;
    const [rows, count] = await Promise.all([
      this.oracle.executeQuery<Raw>(`SELECT ${projection} FROM ${source(view)} WHERE ${conditions} ORDER BY ${order} OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY`,
        { ...queryBinds, offset: bindNumber(offset), limit: bindNumber(input.pageSize) }),
      this.oracle.executeQuery<{ TOTAL: unknown }>(`SELECT COUNT(*) AS TOTAL FROM ${source(view)} WHERE ${conditions}`, queryBinds),
    ]);
    return { rows: rows.map((row, index) => {
      const mapped: Record<string, HrValue> = { id: String(offset + index + 1) };
      fields.forEach((field, position) => { const value = row[`F${position}`]; mapped[field.key] = field.format === 'number' || field.format === 'money' ? number(value) : text(value) || null; });
      return mapped;
    }), columns: fields.map(({ key, title, format }) => ({ key, title, format })), total: number(count[0]?.TOTAL) ?? 0, page: input.page, pageSize: input.pageSize };
  }
}
