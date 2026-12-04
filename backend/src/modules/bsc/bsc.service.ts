import { Injectable } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';

const number = (value: unknown): number | null => {
  if (value == null || String(value).trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

@Injectable()
export class BscService {
  constructor(private readonly oracle: OracleService) {}

  async units() {
    const rows = await this.oracle.executeQuery<{ UNIT_CODE: string; UNIT_NAME: string; UNIT_GROUP: string }>(
      `SELECT DISTINCT TRIM(TO_CHAR(MA_DV)) AS UNIT_CODE, TRIM(TEN_DV) AS UNIT_NAME,
              UPPER(TRIM(NHOM_DVI)) AS UNIT_GROUP
       FROM v_donvi_diaban
       WHERE UPPER(TRIM(NHOM_DVI)) NOT IN ('TOANTINH', 'KXD')
         AND MA_DV IS NOT NULL AND TEN_DV IS NOT NULL
       ORDER BY UNIT_CODE, UNIT_NAME`);
    const units = new Map<string, { code: string; name: string; group: string }>();
    for (const row of rows) {
      if (!row.UNIT_CODE?.trim() || !row.UNIT_NAME?.trim()) continue;
      const group = row.UNIT_GROUP === 'TTVT' || row.UNIT_GROUP === 'VNPT' ? row.UNIT_GROUP : 'OTHER';
      if (!units.has(row.UNIT_CODE)) units.set(row.UNIT_CODE, { code: row.UNIT_CODE, name: row.UNIT_NAME, group });
    }
    return { units: [...units.values()] };
  }

  async months() {
    const rows = await this.oracle.executeQuery<{ MONTH: string }>(
      `SELECT DISTINCT TRIM(THANG) AS MONTH FROM NBH_CDS_NEW.TONGHOP_KQ_BSC_DV
       WHERE REGEXP_LIKE(TRIM(THANG), '^20[0-9]{4}$') ORDER BY MONTH DESC`);
    return { months: rows.map(row => row.MONTH) };
  }

  async report(month: string) {
    const result = await this.oracle.executeQuery<Record<string, unknown>>(
      `SELECT TT, MA_DV, TEN_DV, THANG, VIEN_CANH, MA_KPI, CHITIEU_KPI, DVT,
              TRONG_SO, CHI_TIEU_GIAO, KET_QUA_THUC_HIEN, TY_LE_THUC_HIEN,
              DIEM_DAT_DUOC, DIEM_BSC, KPI_DB, NGAY_CAP_NHAT
       FROM (SELECT t.*, ROW_NUMBER() OVER (
         PARTITION BY TRIM(MA_DV), TRIM(MA_KPI), TRIM(KPI_DB)
         ORDER BY NGAY_CAP_NHAT DESC NULLS LAST, TT ASC NULLS LAST) RN
         FROM NBH_CDS_NEW.TONGHOP_KQ_BSC_DV t WHERE TRIM(THANG) = :month)
       WHERE RN = 1 ORDER BY MA_DV, TT, MA_KPI`,
      { month: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: month.replace('-', '') } });
    const rows = result.map(raw => ({
      order: number(raw.TT), unitCode: String(raw.MA_DV ?? '').trim(), unitName: String(raw.TEN_DV ?? '').trim(),
      perspective: String(raw.VIEN_CANH ?? '').trim(), kpi: String(raw.MA_KPI ?? '').trim(),
      title: String(raw.CHITIEU_KPI ?? '').trim(), unit: String(raw.DVT ?? '').trim(),
      weight: number(raw.TRONG_SO), target: number(raw.CHI_TIEU_GIAO), actual: number(raw.KET_QUA_THUC_HIEN),
      rate: number(String(raw.TY_LE_THUC_HIEN ?? '').replace('%', '').replace(',', '.').trim()),
      score: number(raw.DIEM_DAT_DUOC), bscScore: number(raw.DIEM_BSC), category: String(raw.KPI_DB ?? '').trim(),
      updatedAt: raw.NGAY_CAP_NHAT instanceof Date ? raw.NGAY_CAP_NHAT.toISOString() : null,
    }));
    const sum = (values: Array<number | null>) => {
      const known = values.filter((value): value is number => value != null);
      // Avoid binary floating-point noise while retaining the source score precision.
      return known.length ? Math.round(known.reduce((total, value) => total + value, 0) * 1e10) / 1e10 : null;
    };
    const units = [...new Set(rows.map(row => row.unitCode))].map(code => {
      const members = rows.filter(row => row.unitCode === code);
      const name = members[0]!.unitName;
      return { code, name, group: /^TTVT\b/i.test(name) ? 'TTVT' : /^VNPT\b/i.test(name) ? 'VNPT' : 'OTHER',
        score: sum(members.map(row => row.bscScore)), count: members.length,
        weight: sum(members.map(row => row.weight)), rank: null as number | null,
        updatedAt: members.map(row => row.updatedAt).filter((value): value is string => value != null).sort().at(-1) ?? null };
    }).sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || a.name.localeCompare(b.name, 'vi'));
    units.forEach((unit, index) => {
      if (unit.score != null) unit.rank = index > 0 && unit.score === units[index - 1]!.score ? units[index - 1]!.rank : index + 1;
    });
    return { month, rows, units, updatedAt: units.map(unit => unit.updatedAt).filter((value): value is string => value != null).sort().at(-1) ?? null };
  }
}
