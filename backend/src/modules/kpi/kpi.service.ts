import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { KpiQueryDto } from './kpi-query.dto.js';
import { KpiPscQueryDto } from './kpi-psc-query.dto.js';
import { KpiTrendQueryDto } from './kpi-trend-query.dto.js';
import type { KpiV2Group, PtmUnitScope } from './kpi-v2-group-query.dto.js';

const PACKAGE_NAME = 'NBH_CDS_NEW.MA_KPI_GLI_TONG';
const PROCEDURE_NAME = 'TONG_HOP_KPI';
const PTM_REVENUE_KPI = /^DTPTM_[A-Z0-9_]+$/;
const MOBILE_PTM_REVENUE_KPI = 'F3.4_C3_PTM';
const MOBILE_PTM_SUBSCRIBER_KPI = 'DIDONG_PTM_C3';
const PTM_UNIT_GROUPS = ['TTVT', 'VNPT', 'TTCSKH', 'TTKDGP'];
const OPERATING_SOURCES = {
  psc: { table: 'NBH_CDS_NEW.TONGHOP_KPI_PSC', updated: 'NGAY_CAP_NHAT', fields: ['PTM_LUY_KE', 'PSC_LUY_KE', 'PTM_THANG_BC', 'PSC_THANG_BC', 'THUC_TANG_THANG_BC', 'TB_THUC_TANG_LK', 'NGUNG_PSC_LUY_KE', 'TYLE_NGUNG_PSC_LK', 'DIEM'] },
  debt: { table: 'NBH_CDS_NEW.TONGHOP_KPI_THU_NO', updated: 'NGAY_CN', fields: ['TONG_PHAT_SINH', 'PHAT_SINH_TTC', 'PHAT_SINH_TS', 'TRA_TTC', 'TRA_PS', 'TONG_TRA', 'TYLE_THANHTOAN', 'TYLE_HOAN_THANH', 'DIEM', 'LK_TONG_PHAT_SINH', 'LK_PHAT_SINH_TTC', 'LK_PHAT_SINH_TS', 'LK_TRA_TTC', 'LK_TRA_PS', 'LK_TONG_TRA', 'LK_CON_PHAITHU', 'LK_TYLE_THANHTOAN', 'LK_TYLE_HOAN_THANH', 'LK_DIEM'] },
} as const;

export interface KpiV2OperatingRow {
  kpi: string;
  unitCode: string;
  unitName: string;
  chartName: string;
  month: string;
  dataMonth: string | null;
  rank: number | null;
  metrics: Record<string, number | null>;
}
const SNAPSHOT_KPI_CODES: Readonly<Record<string, string | undefined>> = {
  TONG_HOP_KPI_BRCD: 'F1.FIBER_C2',
  TONG_HOP_KPI_MYTV: 'F1.MYTV_C2',
  TONG_HOP_KPI_CAM: 'F1.CAM_C2',
  TONG_HOP_KPI_MESH: 'F1.MESH_C2',
  TONG_HOP_KPI_DITT: 'F1.DITT_C2',
  TONG_HOP_KPI_TSL: 'F4.3_C2',
  TONG_HOP_KPI_CNTT: 'F4.1_C2',
};

function normalizeKpiMonth(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
  }
  const text = String(value ?? '').trim();
  const dayMonthYear = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dayMonthYear) {
    const month = Number(dayMonthYear[2]);
    return month >= 1 && month <= 12 ? `${dayMonthYear[3]}-${String(month).padStart(2, '0')}` : '';
  }
  const monthYear = text.match(/^(\d{1,2})[./-](\d{4})$/);
  if (monthYear) {
    const month = Number(monthYear[1]);
    return month >= 1 && month <= 12 ? `${monthYear[2]}-${String(month).padStart(2, '0')}` : '';
  }
  const digits = text.replace(/\D/g, '');
  if (digits.length >= 6) {
    const year = digits.slice(0, 4);
    const month = Number(digits.slice(4, 6));
    if (Number(year) >= 1900 && month >= 1 && month <= 12) return `${year}-${String(month).padStart(2, '0')}`;
  }
  return '';
}

export interface KpiRow {
  name: string;
  monthlyPlan: number;
  cumulativePlan: number;
  monthlyActual: number;
  cumulativeActual: number;
  monthlyRate: number | null;
  cumulativeRate: number | null;
}

export interface KpiTrendRow {
  month: string;
  subscribers: number | null;
  revenue: number | null;
  plan?: number | null;
  completionRate?: number | null;
  cumulativeRevenue?: number | null;
  cumulativePlan?: number | null;
  cumulativeRate?: number | null;
  annualPlan?: number | null;
  annualRate?: number | null;
  snapshotMonth?: string | null;
  billingCycle?: string | null;
  chartName?: string | null;
  kpi?: string | null;
  updatedAt?: string | null;
}

export interface KpiMaintenanceRow {
  unitCode: string;
  unitName: string;
  baseRevenueFiber: number | null;
  baseRevenueMyTv: number | null;
  baseRevenue: number | null;
  cumulativeBaseRevenueFiber: number | null;
  cumulativeBaseRevenueMyTv: number | null;
  cumulativeBaseRevenue: number | null;
  fiberSubscribers: number | null;
  mytvSubscribers: number | null;
  subscribers: number | null;
  arpuFiber: number | null;
  arpuMyTv: number | null;
  stoppedFiberSubscribers: number | null;
  stoppedMyTvSubscribers: number | null;
  stoppedSubscribers: number | null;
  stoppedFiberRevenue: number | null;
  stoppedMyTvRevenue: number | null;
  stoppedRevenue: number | null;
  estimatedCanceledFiberRevenue: number | null;
  estimatedCanceledMyTvRevenue: number | null;
  estimatedCanceledRevenue: number | null;
  maintainedRevenue: number | null;
  maintainedRate: number | null;
}

export interface KpiPscRow {
  unitCode: string;
  unitName: string;
  monthlyNew: number | null;
  monthlyPsc: number | null;
  cumulativeNew: number | null;
  cumulativePsc: number | null;
  cumulativeNetGrowth: number | null;
  cumulativeStopped: number | null;
  cumulativeStopRate: number | null;
}

export interface KpiFiberPscRow {
  service: string;
  unitGroup: string;
  unitCode: string;
  unitName: string;
  monthlyPscSubscribers: number | null;
  monthlyNetPscSubscribers: number | null;
  monthlyRevenue: number | null;
  cumulativeRevenue: number | null;
  monthlyRevenuePlan: number | null;
  cumulativeRevenuePlan: number | null;
  annualRevenuePlan: number | null;
}

export interface KpiV2Row {
  kpi: string;
  unitCode: string;
  unitName: string;
  chartName: string;
  monthlyRevenue: number | null;
  monthlyPlan: number | null;
  cumulativeRevenue: number | null;
  cumulativePlan: number | null;
  annualPlan: number | null;
  rank: number | null;
  cumulativeRank: number | null;
  annualRank: number | null;
  monthlyChange: number | null;
  remainingAnnual: number | null;
  isTerritory?: boolean;
}

export interface KpiV2TrendRow {
  month: string;
  monthlyRevenue: number | null;
  monthlyPlan: number | null;
  cumulativeRevenue: number | null;
  cumulativePlan: number | null;
  annualPlan: number | null;
  monthlyChange: number | null;
  remainingAnnual: number | null;
}

export interface KpiV2SubscriberRow {
  kpi: string;
  unitCode: string;
  unitName: string;
  service: string;
  indicator: string;
  previousYear: number | null;
  currentYear: number | null;
  previousCount: number | null;
  currentCount: number | null;
  change: number | null;
}

@Injectable()
export class KpiService {
  constructor(private readonly oracleService: OracleService) {}

  async v2Months(group: KpiV2Group = 'actual'): Promise<{ months: string[] }> {
    if (group === 'psc' || group === 'debt') {
      const rows = await this.oracleService.executeQuery<{ REPORT_MONTH: unknown }>(
        `SELECT DISTINCT TRIM(THANG) AS REPORT_MONTH FROM ${OPERATING_SOURCES[group].table}
          WHERE REGEXP_LIKE(TRIM(KPI), :kpiPattern)
            AND REGEXP_LIKE(TRIM(THANG), '^20[0-9]{4}$') ORDER BY REPORT_MONTH DESC`,
        { kpiPattern: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: '_C3$' } },
      );
      return { months: rows.map(row => String(row.REPORT_MONTH).trim()) };
    }
    if (group === 'ptm') {
      const rows = await this.oracleService.executeQuery<{ REPORT_MONTH: unknown }>(
        `SELECT DISTINCT REPORT_MONTH FROM (
         SELECT TRIM(TO_CHAR(THANG)) AS REPORT_MONTH
           FROM NBH_CDS_NEW.GLI_TH_CHITIEUGB
          WHERE REGEXP_LIKE(TRIM(UPPER(MA_KPI)), '^DTPTM_[A-Z0-9_]+$')
            AND REGEXP_LIKE(TRIM(TO_CHAR(THANG)), '^20[0-9]{4}$')
         UNION
         SELECT TRIM(THANG) FROM NBH_CDS_NEW.TONGHOP_KPI_ALL
          WHERE TRIM(KPI) = :mobileKpi AND REGEXP_LIKE(TRIM(THANG), '^20[0-9]{4}$'))
         ORDER BY REPORT_MONTH DESC`,
        { mobileKpi: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: MOBILE_PTM_REVENUE_KPI } },
      );
      return { months: rows.map(row => String(row.REPORT_MONTH).trim()) };
    }
    const kpiPattern = group === 'maintenance' ? '_C3_DT$' : '_C3$';
    const rows = await this.oracleService.executeQuery<{ REPORT_MONTH: unknown }>(
      `SELECT DISTINCT TRIM(THANG_DULIEU) AS REPORT_MONTH
         FROM NBH_CDS_NEW.TONGHOP_KPI_ALL
        WHERE REGEXP_LIKE(TRIM(KPI), :kpiPattern)
          AND REGEXP_LIKE(TRIM(THANG_DULIEU), '^20[0-9]{4}$')
          AND TRIM(THANG) = TRIM(THANG_DULIEU)
        ORDER BY REPORT_MONTH DESC`,
      { kpiPattern: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: kpiPattern } },
    );
    return { months: rows.map(row => String(row.REPORT_MONTH).trim()) };
  }

  async v2Report(month: string, group: KpiV2Group = 'actual', unitScope: PtmUnitScope = 'area') {
    if (group === 'psc' || group === 'debt') {
      return { month, rows: [] as KpiV2Row[], operatingRows: await this.v2OperatingRows(group, month) };
    }
    if (group === 'ptm') return this.v2PtmReport(month, unitScope);
    const snapshot = month.replace('-', '');
    const kpiPattern = group === 'maintenance' ? '_C3_DT$' : '_C3$';
    const rows = await this.oracleService.executeQuery<Record<string, unknown>>(
      `SELECT KPI, MA_DV, TEN_DV, BIEUDO, DOANH_THU, KE_HOACH_THANG,
              DOANH_THU_LK, KE_HOACH_LK_THANG, KE_HOACH_LK_NAM, XEP_HANG,
              XEP_HANG_LK_THANG, XEP_HANG_LK_NAM, TANG_GIAM, CON_LAI_NAM
         FROM (
           SELECT t.*, ROW_NUMBER() OVER (
             PARTITION BY KPI, MA_DV ORDER BY KY_CUOC DESC
           ) AS RN
             FROM NBH_CDS_NEW.TONGHOP_KPI_ALL t
            WHERE REGEXP_LIKE(TRIM(KPI), :kpiPattern)
              AND TRIM(THANG_DULIEU) = :reportMonth
              AND TRIM(THANG) = :reportMonth
         )
        WHERE RN = 1
        ORDER BY KPI, MA_DV`,
      {
        reportMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: snapshot },
        kpiPattern: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: kpiPattern },
      },
    );
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      month,
      rows: rows.map(row => ({
        kpi: String(row.KPI).trim(),
        unitCode: String(row.MA_DV ?? '').trim(),
        unitName: String(row.TEN_DV ?? '').trim(),
        chartName: String(row.BIEUDO ?? '').trim(),
        monthlyRevenue: number(row.DOANH_THU),
        monthlyPlan: number(row.KE_HOACH_THANG),
        cumulativeRevenue: number(row.DOANH_THU_LK),
        cumulativePlan: number(row.KE_HOACH_LK_THANG),
        annualPlan: number(row.KE_HOACH_LK_NAM),
        rank: number(row.XEP_HANG),
        cumulativeRank: number(row.XEP_HANG_LK_THANG),
        annualRank: number(row.XEP_HANG_LK_NAM),
        monthlyChange: number(row.TANG_GIAM),
        remainingAnnual: number(row.CON_LAI_NAM),
      })),
    };
  }

  private async v2OperatingRows(group: 'psc' | 'debt', month: string, trend?: { kpi: string; unitCode: string }): Promise<KpiV2OperatingRow[]> {
    const source = OPERATING_SOURCES[group];
    const reportMonth = month.replace('-', '');
    const binds: oracledb.BindParameters = {
      reportMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: reportMonth },
      kpiPattern: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: '_C3$' },
    };
    if (trend) {
      binds.firstMonth = { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${reportMonth.slice(0, 4)}01` };
      binds.kpi = { dir: oracledb.BIND_IN, type: oracledb.STRING, val: trend.kpi };
      binds.unitCode = { dir: oracledb.BIND_IN, type: oracledb.STRING, val: trend.unitCode };
    }
    // Only identifiers from the server allowlist are interpolated; every filter is bound.
    const result = await this.oracleService.executeQuery<Record<string, unknown>>(
      `SELECT KPI, MA_DV, TEN_DV, BIEUDO, THANG, XEP_HANG,
              ${group === 'debt' ? 'THANG_DULIEU' : 'NULL'} AS DATA_MONTH, ${source.fields.join(', ')}
         FROM (
           SELECT t.*, ROW_NUMBER() OVER (
             PARTITION BY TRIM(KPI), TRIM(THANG), TRIM(MA_DV)
             ORDER BY ${source.updated} DESC NULLS LAST
           ) AS RN FROM ${source.table} t
           WHERE REGEXP_LIKE(TRIM(KPI), :kpiPattern)
             AND ${trend ? 'TRIM(THANG) BETWEEN :firstMonth AND :reportMonth AND TRIM(KPI) = :kpi AND TRIM(MA_DV) = :unitCode' : 'TRIM(THANG) = :reportMonth'}
         ) WHERE RN = 1 ORDER BY THANG, KPI, MA_DV`, binds,
    );
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return result.map(row => ({
      kpi: String(row.KPI ?? '').trim(), unitCode: String(row.MA_DV ?? '').trim(),
      unitName: String(row.TEN_DV ?? '').trim(), chartName: String(row.BIEUDO ?? '').trim(),
      month: `${String(row.THANG).trim().slice(0, 4)}-${String(row.THANG).trim().slice(4, 6)}`,
      dataMonth: row.DATA_MONTH ? String(row.DATA_MONTH).trim().slice(0, 6) : null,
      rank: number(row.XEP_HANG),
      metrics: Object.fromEntries(source.fields.map(field => [field, number(row[field])])),
    }));
  }

  async v2OperatingTrend(input: { month: string; kpi: string; unitCode: string; group?: KpiV2Group }) {
    if (input.group !== 'psc' && input.group !== 'debt') throw new BadRequestException('Nhóm báo cáo không hợp lệ');
    return { month: input.month, rows: await this.v2OperatingRows(input.group, input.month, input) };
  }

  private async ptmAreaLookup(): Promise<Map<string, { code: string; name: string }>> {
    const rows = await this.oracleService.executeQuery<{ UNIT_GROUP: unknown; UNIT_CODE: unknown; AREA_ID: unknown; AREA_NAME: unknown }>(
      `SELECT DISTINCT UPPER(TRIM(NHOM_DVI)) AS UNIT_GROUP,
              TRIM(TO_CHAR(MA_DV)) AS UNIT_CODE,
              TRIM(TO_CHAR(DIABAN_ID)) AS AREA_ID,
              TRIM(TEN_DIABAN) AS AREA_NAME
         FROM v_donvi_diaban
        WHERE UPPER(TRIM(NHOM_DVI)) IN ('TTVT', 'VNPT')
          AND DIABAN_ID IS NOT NULL`,
    );
    const lookup = new Map<string, { code: string; name: string }>();
    for (const row of rows) {
      const key = `${String(row.UNIT_GROUP ?? '').trim()}|${String(row.UNIT_CODE ?? '').trim()}`;
      const area = { code: String(row.AREA_ID ?? '').trim(), name: String(row.AREA_NAME ?? '').trim() };
      if (!area.code || !area.name) continue;
      if (lookup.has(key) && lookup.get(key)!.code !== area.code) {
        throw new UnprocessableEntityException(`Mã đơn vị ${key} thuộc nhiều địa bàn trong v_donvi_diaban.`);
      }
      lookup.set(key, area);
    }
    return lookup;
  }

  private ptmAreaRows(source: Awaited<ReturnType<KpiService['fiberDevelopment']>>['rows'], lookup: Map<string, { code: string; name: string }>, unitScope: PtmUnitScope, pattern = PTM_REVENUE_KPI): KpiV2Row[] {
    const byKpiArea = new Map<string, KpiV2Row>();
    const numericKeys = ['monthlyRevenue', 'monthlyPlan', 'cumulativeRevenue', 'cumulativePlan', 'annualPlan'] as const;
    for (const item of source) {
      const group = item.unitGroup.toUpperCase();
      const standalone = ['TTCSKH', 'TTKDGP'].includes(group);
      if (!pattern.test(item.kpi.toUpperCase()) || !PTM_UNIT_GROUPS.includes(group)) continue;
      if (unitScope !== 'area' && group !== unitScope.toUpperCase()) continue;
      const area = standalone
        ? { code: `${group}:${item.unitCode}`, name: item.unitName || group }
        : lookup.get(`${group}|${item.unitCode}`);
      if (!area) throw new UnprocessableEntityException(`Không tìm thấy địa bàn cho ${group}, mã đơn vị ${item.unitCode} trong v_donvi_diaban.`);
      const kpi = item.kpi.toUpperCase();
      const key = `${kpi}|${area.code}`;
      let row = byKpiArea.get(key);
      if (!row) {
        row = { kpi, unitCode: area.code, unitName: area.name, chartName: item.kpiName, isTerritory: !standalone,
          monthlyRevenue: null, monthlyPlan: null, cumulativeRevenue: null, cumulativePlan: null, annualPlan: null,
          rank: null, cumulativeRank: null, annualRank: null, monthlyChange: null, remainingAnnual: null };
        byKpiArea.set(key, row);
      }
      const values = [item.actual, item.plan, item.cumulativeActual, item.cumulativePlan, item.annualPlan];
      numericKeys.forEach((field, index) => {
        const value = values[index];
        if (value != null) row![field] = (row![field] ?? 0) + value;
      });
    }
    const rows = [...byKpiArea.values()];
    for (const row of rows) {
      row.remainingAnnual = row.annualPlan != null && row.annualPlan > 0 && row.cumulativeRevenue != null
        ? row.annualPlan - row.cumulativeRevenue : null;
    }
    const rankBy = (actual: 'monthlyRevenue' | 'cumulativeRevenue', plan: 'monthlyPlan' | 'cumulativePlan' | 'annualPlan', field: 'rank' | 'cumulativeRank' | 'annualRank') => {
      const kpis = [...new Set(rows.map(row => row.kpi))];
      for (const kpi of kpis) {
        rows.filter(row => row.kpi === kpi && row[actual] != null && row[plan] != null && row[plan]! > 0)
          .sort((a, b) => b[actual]! / b[plan]! - a[actual]! / a[plan]!)
          .forEach((row, index) => { row[field] = index + 1; });
      }
    };
    rankBy('monthlyRevenue', 'monthlyPlan', 'rank');
    rankBy('cumulativeRevenue', 'cumulativePlan', 'cumulativeRank');
    rankBy('cumulativeRevenue', 'annualPlan', 'annualRank');
    return rows;
  }

  private async mobilePtmRows(month: string, unitScope: PtmUnitScope, lookup: Map<string, { code: string; name: string }>, subscribers = false): Promise<KpiV2Row[]> {
    // Both mobile sources currently contain VNPT units only.
    if (unitScope === 'ttvt') return [];
    const kpi = subscribers ? MOBILE_PTM_SUBSCRIBER_KPI : MOBILE_PTM_REVENUE_KPI;
    const source = subscribers ? 'NBH_CDS_NEW.TONGHOP_KPI_SOLUONG_C3' : 'NBH_CDS_NEW.TONGHOP_KPI_ALL';
    const result = await this.oracleService.executeQuery<Record<string, unknown>>(
      `SELECT * FROM (
         SELECT t.*, ROW_NUMBER() OVER (PARTITION BY TRIM(KPI), TRIM(MA_DV)
           ORDER BY KY_CUOC DESC, THANG_DULIEU DESC${subscribers ? ', NGAY_CAP_NHAT DESC NULLS LAST' : ''}) RN
         FROM ${source} t WHERE TRIM(KPI) = :kpi AND TRIM(THANG) = :reportMonth
       ) WHERE RN = 1`,
      { kpi: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: kpi },
        reportMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: month.replace('-', '') } },
    );
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const normalize = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toUpperCase().replace(/^(?:VNPT|TTVT|TRUNG TAM VIEN THONG)\s+/, '').replace(/\s+/g, ' ').trim();
    const areas = [...new Map([...lookup].filter(([key]) => key.startsWith('VNPT|')).map(([, area]) => [area.code, area])).values()];
    return result.filter(raw => String(raw.KPI).trim() === kpi).map(raw => {
      const code = String(raw.MA_DV ?? '').trim();
      const name = String(raw.TEN_DV ?? '').trim();
      const province = code === '237';
      // Revenue source codes can disagree with the directory; match its explicit name first.
      const matches = name ? areas.filter(area => normalize(area.name) === normalize(name)) : [];
      const area = province ? { code: '237', name: 'Toàn tỉnh' }
        : matches.length === 1 ? matches[0] : !name ? lookup.get(`VNPT|${code}`) : undefined;
      if (!area) throw new UnprocessableEntityException(`Không xác định được địa bàn di động: ${code}, ${name}.`);
      return { kpi, unitCode: area.code, unitName: area.name,
        chartName: subscribers ? 'Sản lượng PTM Di động' : String(raw.BIEUDO ?? 'Doanh thu PTM Di động').trim(),
        isTerritory: !province,
        monthlyRevenue: number(subscribers ? raw.SL_NAM_NAY : raw.DOANH_THU),
        monthlyPlan: subscribers ? null : number(raw.KE_HOACH_THANG),
        cumulativeRevenue: subscribers ? null : number(raw.DOANH_THU_LK),
        cumulativePlan: subscribers ? null : number(raw.KE_HOACH_LK_THANG),
        annualPlan: subscribers ? null : number(raw.KE_HOACH_LK_NAM),
        rank: province || subscribers ? null : number(raw.XEP_HANG),
        cumulativeRank: province || subscribers ? null : number(raw.XEP_HANG_LK_THANG),
        annualRank: province || subscribers ? null : number(raw.XEP_HANG_LK_NAM),
        monthlyChange: null, remainingAnnual: subscribers ? null : number(raw.CON_LAI_NAM) };
    });
  }

  private async v2PtmReport(month: string, unitScope: PtmUnitScope) {
    const [year, monthNumber] = month.split('-').map(Number);
    const previousMonth = monthNumber === 1 ? `${year! - 1}-12` : `${year}-${String(monthNumber! - 1).padStart(2, '0')}`;
    const [report, previousReport, lookup] = await Promise.all([
      this.fiberDevelopment(month), this.fiberDevelopment(previousMonth), this.ptmAreaLookup(),
    ]);
    const [mobile, previousMobile, mobileSubscribers, previousMobileSubscribers] = await Promise.all([
      this.mobilePtmRows(month, unitScope, lookup), this.mobilePtmRows(previousMonth, unitScope, lookup),
      this.mobilePtmRows(month, unitScope, lookup, true), this.mobilePtmRows(previousMonth, unitScope, lookup, true),
    ]);
    const buildRows = (current: KpiV2Row[], previousRows: KpiV2Row[]) => {
      const areas = current.filter(row => row.unitCode !== '237');
      const previousAreas = new Map(previousRows.map(row => [`${row.kpi}|${row.unitCode}`, row]));
      for (const row of current) {
        const previous = previousAreas.get(`${row.kpi}|${row.unitCode}`);
        row.monthlyChange = row.monthlyRevenue != null && previous?.monthlyRevenue != null
          ? row.monthlyRevenue - previous.monthlyRevenue : null;
      }
      const provinces: KpiV2Row[] = [];
      for (const kpi of [...new Set(areas.map(row => row.kpi))]) {
        const province = current.find(row => row.kpi === kpi && row.unitCode === '237');
        if (province) { provinces.push(province); continue; }
        const members = areas.filter(row => row.kpi === kpi);
        const sum = (field: 'monthlyRevenue' | 'monthlyPlan' | 'cumulativeRevenue' | 'cumulativePlan' | 'annualPlan') => {
          const values = members.map(row => row[field]).filter((value): value is number => value != null);
          return values.length ? values.reduce((total, value) => total + value, 0) : null;
        };
        const annualPlan = sum('annualPlan');
        const cumulativeRevenue = sum('cumulativeRevenue');
        provinces.push({ kpi, unitCode: '237', unitName: 'Toàn tỉnh', chartName: members[0]!.chartName,
          monthlyRevenue: sum('monthlyRevenue'), monthlyPlan: sum('monthlyPlan'), cumulativeRevenue,
          cumulativePlan: sum('cumulativePlan'), annualPlan, rank: null, cumulativeRank: null, annualRank: null,
          monthlyChange: members.every(row => row.monthlyChange != null)
            ? members.reduce((total, row) => total + row.monthlyChange!, 0) : null,
          remainingAnnual: annualPlan != null && annualPlan > 0 && cumulativeRevenue != null ? annualPlan - cumulativeRevenue : null });
      }
      return [...provinces, ...current.filter(row => row.unitCode === '237' && !provinces.some(item => item.kpi === row.kpi)), ...areas];
    };
    const ptmUnitContributions = (['TTVT', 'VNPT', 'OTHER'] as const).map(unitGroup => {
      const members = report.rows.filter(row => {
        const group = row.unitGroup.toUpperCase();
        return PTM_REVENUE_KPI.test(row.kpi.toUpperCase()) && PTM_UNIT_GROUPS.includes(group)
          && (unitScope === 'area' || group === unitScope.toUpperCase())
          && (unitGroup === 'OTHER' ? group !== 'TTVT' && group !== 'VNPT' : group === unitGroup);
      });
      const values = members.map(row => row.actual).filter((value): value is number => value != null);
      const mobileProvince = mobile.find(row => row.unitCode === '237');
      const mobileValues = unitGroup !== 'VNPT' ? [] : mobileProvince
        ? [mobileProvince.monthlyRevenue] : mobile.map(row => row.monthlyRevenue);
      const amounts = [...values, ...mobileValues.filter((value): value is number => value != null)];
      return { unitGroup, monthlyRevenue: (members.length || mobileValues.length) && !amounts.length ? null : amounts.reduce((total, value) => total + value, 0) };
    });
    return { month, rows: buildRows([...this.ptmAreaRows(report.rows, lookup, unitScope), ...mobile],
        [...this.ptmAreaRows(previousReport.rows, lookup, unitScope), ...previousMobile]), ptmUnitContributions,
      subscriberRows: buildRows([...this.ptmAreaRows(report.rows, lookup, unitScope, /^SLPTM_[A-Z0-9_]+$/), ...mobileSubscribers],
        [...this.ptmAreaRows(previousReport.rows, lookup, unitScope, /^SLPTM_[A-Z0-9_]+$/), ...previousMobileSubscribers]).map(row => ({
        kpi: row.kpi, unitCode: row.unitCode, unitName: row.unitName, chartName: row.chartName,
        isTerritory: row.isTerritory,
        monthlyCount: row.monthlyRevenue, cumulativeCount: row.cumulativeRevenue,
        monthlyPlan: row.monthlyPlan, annualPlan: row.annualPlan,
        previousCount: row.monthlyRevenue != null && row.monthlyChange != null ? row.monthlyRevenue - row.monthlyChange : null,
        change: row.monthlyChange,
      })),
    };
  }

  async v2SubscriberReport(month: string): Promise<{ month: string; rows: KpiV2SubscriberRow[] }> {
    const snapshot = month.replace('-', '');
    const rows = await this.oracleService.executeQuery<Record<string, unknown>>(
      `SELECT KPI, MA_DV, TEN_DV, DICH_VU, CHI_TIEU, NAM_TRUOC, NAM_NAY,
              SL_NAM_TRUOC, SL_NAM_NAY, TANG_GIAM
         FROM (
           SELECT t.*, ROW_NUMBER() OVER (
             PARTITION BY KPI, MA_DV ORDER BY KY_CUOC DESC, NGAY_CAP_NHAT DESC
           ) AS RN
             FROM NBH_CDS_NEW.TONGHOP_KPI_SOLUONG_C3 t
            WHERE TRIM(THANG_DULIEU) = :reportMonth
              AND TRIM(THANG) = :reportMonth
         )
        WHERE RN = 1
        ORDER BY DICH_VU, CHI_TIEU, MA_DV`,
      { reportMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: snapshot } },
    );
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const mapped = rows.map(row => ({
        kpi: String(row.KPI ?? '').trim(),
        unitCode: String(row.MA_DV ?? '').trim(),
        unitName: String(row.TEN_DV ?? '').trim(),
        service: String(row.DICH_VU ?? '').trim(),
        indicator: String(row.CHI_TIEU ?? '').trim(),
        previousYear: number(row.NAM_TRUOC),
        currentYear: number(row.NAM_NAY),
        previousCount: number(row.SL_NAM_TRUOC),
        currentCount: number(row.SL_NAM_NAY),
        change: number(row.TANG_GIAM),
      }));
    // Mobile currently has only area rows; keep an existing province row when supplied.
    for (const kpi of new Set(mapped.filter(row => row.service.toUpperCase() === 'DIDONG').map(row => row.kpi))) {
      if (mapped.some(row => row.kpi === kpi && row.unitCode === '237')) continue;
      const members = mapped.filter(row => row.kpi === kpi && row.unitCode !== '237');
      const total = (field: 'previousCount' | 'currentCount' | 'change') => members.every(row => row[field] != null)
        ? members.reduce((sum, row) => sum + row[field]!, 0) : null;
      mapped.push({ ...members[0]!, unitCode: '237', unitName: 'Toàn tỉnh',
        previousCount: total('previousCount'), currentCount: total('currentCount'), change: total('change') });
    }
    return { month, rows: mapped };
  }

  async v2UnitTrend(input: { month: string; kpi: string; unitCode: string; group?: KpiV2Group; unitScope?: PtmUnitScope }): Promise<{ month: string; kpi: string; unitCode: string; rows: KpiV2TrendRow[] }> {
    if (input.group === 'psc' || input.group === 'debt') throw new BadRequestException('Báo cáo PSC/thu nợ dùng /kpi/v2-operating-trend');
    if (input.group === 'ptm') return this.v2PtmUnitTrend(input);
    const reportMonth = input.month.replace('-', '');
    const firstMonth = `${reportMonth.slice(0, 4)}01`;
    const result = await this.oracleService.executeQuery<Record<string, unknown>>(
      `SELECT REPORT_MONTH, DOANH_THU, KE_HOACH_THANG, DOANH_THU_LK,
              KE_HOACH_LK_THANG, KE_HOACH_LK_NAM, TANG_GIAM, CON_LAI_NAM
         FROM (
           SELECT TRIM(THANG) AS REPORT_MONTH, DOANH_THU, KE_HOACH_THANG,
                  DOANH_THU_LK, KE_HOACH_LK_THANG, KE_HOACH_LK_NAM,
                  TANG_GIAM, CON_LAI_NAM,
                  ROW_NUMBER() OVER (
                    PARTITION BY TRIM(THANG)
                    ORDER BY TRIM(THANG_DULIEU) DESC, KY_CUOC DESC
                  ) AS RN
             FROM NBH_CDS_NEW.TONGHOP_KPI_ALL
            WHERE TRIM(KPI) = :kpi
              AND TRIM(MA_DV) = :unitCode
              AND TRIM(THANG) BETWEEN :firstMonth AND :reportMonth
              AND TRIM(THANG_DULIEU) BETWEEN TRIM(THANG) AND :reportMonth
         )
        WHERE RN = 1
        ORDER BY REPORT_MONTH`,
      {
        kpi: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: input.kpi },
        unitCode: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: input.unitCode },
        firstMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: firstMonth },
        reportMonth: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: reportMonth },
      },
    );
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const byMonth = new Map(result.map(row => [String(row.REPORT_MONTH).trim(), row]));
    return {
      month: input.month,
      kpi: input.kpi,
      unitCode: input.unitCode,
      rows: Array.from({ length: Number(reportMonth.slice(4)) }, (_, index) => {
        const month = `${reportMonth.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`;
        const row = byMonth.get(month.replace('-', ''));
        return {
          month,
          monthlyRevenue: number(row?.DOANH_THU),
          monthlyPlan: number(row?.KE_HOACH_THANG),
          cumulativeRevenue: number(row?.DOANH_THU_LK),
          cumulativePlan: number(row?.KE_HOACH_LK_THANG),
          annualPlan: number(row?.KE_HOACH_LK_NAM),
          monthlyChange: number(row?.TANG_GIAM),
          remainingAnnual: number(row?.CON_LAI_NAM),
        };
      }),
    };
  }

  private async v2PtmUnitTrend(input: { month: string; kpi: string; unitCode: string; unitScope?: PtmUnitScope }): Promise<{ month: string; kpi: string; unitCode: string; rows: KpiV2TrendRow[] }> {
    const reportMonth = input.month.replace('-', '');
    const months = Array.from({ length: Number(reportMonth.slice(4)) }, (_, index) =>
      `${reportMonth.slice(0, 4)}-${String(index + 1).padStart(2, '0')}`);
    const byMonth = new Map<string, KpiV2Row>();
    if (input.kpi.toUpperCase() === MOBILE_PTM_REVENUE_KPI) {
      const lookup = await this.ptmAreaLookup();
      const mobileMonths = [`${Number(reportMonth.slice(0, 4)) - 1}-12`, ...months];
      for (let index = 0; index < mobileMonths.length; index += 3) {
        const batch = mobileMonths.slice(index, index + 3);
        const reports = await Promise.all(batch.map(month => this.mobilePtmRows(month, input.unitScope ?? 'area', lookup)));
        reports.forEach((rows, offset) => {
          const row = rows.find(item => item.unitCode === input.unitCode);
          if (row) byMonth.set(batch[offset]!, row);
        });
      }
    }
    if (PTM_REVENUE_KPI.test(input.kpi.toUpperCase())) {
      const lookup = await this.ptmAreaLookup();
      for (let index = 0; index < months.length; index += 3) {
        const batch = months.slice(index, index + 3);
        const reports = await Promise.all(batch.map(month => this.fiberDevelopment(month)));
        reports.forEach((report, offset) => {
          const row = this.ptmAreaRows(report.rows, lookup, input.unitScope ?? 'area')
            .find(item => item.kpi === input.kpi.toUpperCase() && item.unitCode === input.unitCode);
          if (row) byMonth.set(batch[offset]!, row);
        });
      }
    }
    return { month: input.month, kpi: input.kpi, unitCode: input.unitCode, rows: months.map((month, index) => {
      const row = byMonth.get(month);
      const previous = byMonth.get(index > 0 ? months[index - 1]! : `${Number(reportMonth.slice(0, 4)) - 1}-12`);
      return {
        month,
        monthlyRevenue: row?.monthlyRevenue ?? null,
        monthlyPlan: row?.monthlyPlan ?? null,
        cumulativeRevenue: row?.cumulativeRevenue ?? null,
        cumulativePlan: row?.cumulativePlan ?? null,
        annualPlan: row?.annualPlan ?? null,
        monthlyChange: row?.monthlyRevenue != null && previous?.monthlyRevenue != null ? row.monthlyRevenue - previous.monthlyRevenue : null,
        remainingAnnual: row?.remainingAnnual ?? null,
      };
    }) };
  }

  async fiberPsc(month: string): Promise<{ month: string; rows: KpiFiberPscRow[] }> {
    const result = await this.oracleService.executeProcedure(
      'NBH_CDS_NEW.BCGIAOBAN_GLI',
      'SP_VIEW_PSC',
      {
        P_MONTH: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: month.replace('-', '') },
        RSOUT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const rawRows = result.outBinds?.RSOUT;
    // SP_VIEW_PSC labels TTVT rows DB_CHUNG; resolve their display group from the unit source.
    const unitGroups = new Map<string, string>();
    if (Array.isArray(rawRows) && rawRows.length) {
      const groupRows = await this.oracleService.executeQuery<{ MA_DV: unknown; NHOM_DVI: unknown }>(
        `SELECT DISTINCT TO_CHAR(DIABAN_ID) AS MA_DV, NHOM_DVI
           FROM v_donvi_diaban WHERE NHOM_DVI = 'TTVT'
         UNION
         SELECT DISTINCT MA_DV, NHOM_DVI
           FROM v_donvi_diaban WHERE NHOM_DVI = 'TOANTINH'`,
      );
      for (const row of groupRows) {
        unitGroups.set(String(row.MA_DV ?? '').trim(), String(row.NHOM_DVI ?? '').trim().toUpperCase());
      }
    }
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      month,
      rows: Array.isArray(rawRows) ? rawRows.map((row: Record<string, unknown>) => ({
        service: String(row.NHOM_DICHVUGB ?? '').trim().toUpperCase(),
        unitGroup: unitGroups.get(String(row.MA_DV ?? '').trim()) ?? String(row.NHOM_DVI ?? '').trim().toUpperCase(),
        unitCode: String(row.MA_DV ?? '').trim(),
        unitName: String(row.TEN_DV ?? '').trim(),
        monthlyPscSubscribers: number(row.TBPSC_THANG),
        monthlyNetPscSubscribers: number(row.TBPSCTT_THANG),
        monthlyRevenue: number(row.DT_THUCHIEN_THANG),
        cumulativeRevenue: number(row.DT_THUCHIEN_LK),
        monthlyRevenuePlan: number(row.DT_KE_HOACH_THANG),
        cumulativeRevenuePlan: number(row.DT_KE_HOACH_THANG_LK),
        annualRevenuePlan: number(row.DT_KE_HOACH_NAM),
      })) : [],
    };
  }

  async fiberDevelopment(month: string) {
    const result = await this.oracleService.executeProcedure(
      'NBH_CDS_NEW.BCGIAOBAN_GLI',
      'SP_VIEW_PTM',
      {
        P_MONTH: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: month.replace('-', '') },
        RSOUT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const rawRows = result.outBinds?.RSOUT;
    const number = (value: unknown): number | null => {
      if (value == null || String(value).trim() === '') return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      month,
      rows: Array.isArray(rawRows) ? rawRows.map((row: Record<string, unknown>) => ({
        kpi: String(row.MA_KPI ?? '').trim(),
        kpiName: String(row.TEN_KPI ?? '').trim(),
        unitGroup: String(row.NHOM_DVI ?? '').trim().toUpperCase(),
        unitCode: String(row.MA_DV ?? '').trim(),
        unitName: String(row.TEN_DV ?? '').trim(),
        plan: number(row.KE_HOACH_THANG),
        actual: number(row.THUCHIEN_THANG),
        cumulativePlan: number(row.KE_HOACH_THANG_LK),
        cumulativeActual: number(row.THUCHIEN_LK),
        annualPlan: number(row.KE_HOACH_NAM),
      })) : [],
    };
  }

  async subscriberMovement(month: string) {
    const [year, monthNumber] = month.split('-').map(Number);
    const monthText = String(monthNumber).padStart(2, '0');
    const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const result = await this.oracleService.executeProcedure(
      'NBH_CDS_NEW.GLI_BAOCAO',
      'TH_TANGGIAMTB_DB',
      {
        P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `01/${monthText}/${year}` },
        P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${lastDay}/${monthText}/${year}` },
        P_RS: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const fields = [
      ...['CD', 'GP', 'IMS', 'MESH', 'FTTX', 'MYTV'].flatMap(prefix =>
        ['PT', 'HUY', 'NG', 'KP', 'TT'].map(suffix => `${prefix}_${suffix}`)),
      'IMS_CD', 'FTTX_PT_GPON', 'FTTX_PT_SW', 'FTTX_PT_CD', 'FTTX_KPTL',
      'FTTX_H_TD', 'FTTX_HUY_TT', 'MYTV_PT_APP', 'MYTV_KPTL', 'MYTV_H_TD', 'MYTV_HUY_TT',
    ];
    const rawRows = result.outBinds?.P_RS;
    return {
      month,
      rows: Array.isArray(rawRows) ? rawRows.map((raw: Record<string, unknown>) => {
        const text = (key: string) => String(raw[key] ?? '').trim();
        const values: Record<string, number | null> = {};
        for (const field of fields) {
          const value = raw[field];
          const parsed = value == null || String(value).trim() === '' ? NaN : Number(value);
          values[field] = Number.isFinite(parsed) ? parsed : null;
        }
        return {
          centerCode: text('MA_TTVT'), centerName: text('TTVT'),
          teamCode: text('MA_TOVT'), teamName: text('TOVT'),
          areaCode: text('KHUVUC_ID'), areaName: text('DIA_BAN'), values,
        };
      }) : [],
    };
  }

  async latestMonth(procedure?: string): Promise<{ month: string | null }> {
    const snapshotKpi = procedure ? SNAPSHOT_KPI_CODES[procedure] : undefined;
    const [row] = snapshotKpi
      ? await this.oracleService.executeQuery<{ LATEST_MONTH: unknown }>(
        `SELECT MAX(TRIM(TO_CHAR(THANG_DULIEU))) AS LATEST_MONTH
           FROM NBH_CDS_NEW.TONGHOP_KPI
          WHERE KPI = :KPI`,
        { KPI: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: snapshotKpi } },
      )
      : await this.oracleService.executeQuery<{ LATEST_MONTH: unknown }>(
        `SELECT MAX(LATEST_MONTH) AS LATEST_MONTH
           FROM (
             SELECT TO_CHAR(MAX(THANG)) AS LATEST_MONTH
               FROM NBH_CDS_NEW.GLI_KQ_KPI_TONG
             UNION ALL
             SELECT MAX(TRIM(TO_CHAR(THANG_DULIEU))) AS LATEST_MONTH
               FROM NBH_CDS_NEW.TONGHOP_KPI
              WHERE KPI IN ('F1.MYTV_C2', 'F1.FIBER_C2', 'F1.DITT_C2', 'F4.3_C2', 'F4.1_C2', 'F1.CAM_C2', 'F1.MESH_C2')
           )`,
      );
    const value = String(row?.LATEST_MONTH ?? '').trim();
    return { month: /^\d{6}$/.test(value) ? `${value.slice(0, 4)}-${value.slice(4)}` : null };
  }

  async summary(input: KpiQueryDto): Promise<{ month: string; rows: KpiRow[] }> {
    const [year, month] = input.month.split('-').map(Number);
    if (!year || !month) throw new BadRequestException('Tháng báo cáo không hợp lệ');
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthText = String(month).padStart(2, '0');
    const result = await this.oracleService.executeProcedure(
      PACKAGE_NAME,
      PROCEDURE_NAME,
      {
        P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `01/${monthText}/${year}` },
        P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${String(lastDay).padStart(2, '0')}/${monthText}/${year}` },
        P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const rawRows = result.outBinds?.P_RESULT;
    return {
      month: input.month,
      rows: Array.isArray(rawRows)
        ? rawRows.map((row) => this.normalizeRow(row as Record<string, unknown>))
        : [],
    };
  }

  async trend(input: KpiTrendQueryDto): Promise<{ month: string; rows: KpiTrendRow[] }> {
    const [year, month] = input.month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const snapshotKpi = SNAPSHOT_KPI_CODES[input.procedure];
    const number = (value: unknown): number | null => {
      if (value == null) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    if (snapshotKpi) {
      const snapshotMonth = `${year}${String(month).padStart(2, '0')}`;
      const rows = await this.oracleService.executeQuery<Record<string, unknown>>(
        `SELECT BIEUDO, KPI, KY_CUOC, THANG, THANG_DULIEU, DOANH_THU,
                KE_HOACH_THANG, TY_LE_THANG, DOANH_THU_LK, KE_HOACH_LK_THANG,
                TY_LE_LK_THANG, KE_HOACH_LK_NAM, TY_LE_LK_NAM,
                TO_CHAR(NGAY_CAP_NHAT, 'DD/MM/YYYY HH24:MI:SS') AS NGAY_CAP_NHAT
           FROM NBH_CDS_NEW.TONGHOP_KPI
          WHERE KPI = :KPI AND TRIM(TO_CHAR(THANG_DULIEU)) = :THANG_DULIEU
          ORDER BY KY_CUOC`,
        {
          KPI: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: snapshotKpi },
          THANG_DULIEU: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: snapshotMonth },
        },
      );
      return {
        month: input.month,
        rows: rows.map((row) => {
          const yearMonth = normalizeKpiMonth(row.THANG) || normalizeKpiMonth(row.KY_CUOC);
          const snapshot = String(row.THANG_DULIEU ?? '').trim();
          return {
            month: yearMonth,
            subscribers: null,
            revenue: number(row.DOANH_THU),
            plan: number(row.KE_HOACH_THANG),
            completionRate: number(row.TY_LE_THANG),
            cumulativeRevenue: number(row.DOANH_THU_LK),
            cumulativePlan: number(row.KE_HOACH_LK_THANG),
            cumulativeRate: number(row.TY_LE_LK_THANG),
            annualPlan: number(row.KE_HOACH_LK_NAM),
            annualRate: number(row.TY_LE_LK_NAM),
            snapshotMonth: /^\d{6}$/.test(snapshot) ? `${snapshot.slice(0, 4)}-${snapshot.slice(4)}` : snapshot || null,
            billingCycle: row.KY_CUOC == null ? null : String(row.KY_CUOC).trim(),
            chartName: row.BIEUDO == null ? null : String(row.BIEUDO).trim(),
            kpi: row.KPI == null ? null : String(row.KPI).trim(),
            updatedAt: row.NGAY_CAP_NHAT == null ? null : String(row.NGAY_CAP_NHAT).trim(),
          };
        }).filter((row) => /^\d{4}-(0[1-9]|1[0-2])$/.test(row.month)),
      };
    }
    const result = await this.oracleService.executeProcedure(
      PACKAGE_NAME,
      input.procedure,
      {
        P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `01/01/${year}` },
        P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${String(lastDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}` },
        P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const rawRows = result.outBinds?.P_RESULT;
    const row = Array.isArray(rawRows) ? rawRows[0] as Record<string, unknown> | undefined : undefined;
    return {
      month: input.month,
      rows: Array.from({ length: month }, (_, index) => {
        const monthText = `${year}${String(index + 1).padStart(2, '0')}`;
        return {
          month: `${year}-${String(index + 1).padStart(2, '0')}`,
          subscribers: number(row?.[`SL_TB_${monthText}01`]),
          revenue: number(row?.[`DOANH_THU_${monthText}01`]),
        };
      }),
    };
  }

  async maintenance(monthValue: string): Promise<{ month: string; rows: KpiMaintenanceRow[] }> {
    const [year, month] = monthValue.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthText = String(month).padStart(2, '0');
    const result = await this.oracleService.executeProcedure(
      PACKAGE_NAME,
      'BC_DT_DUY_TRI_FIBER_MYTV',
      {
        P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `01/${monthText}/${year}` },
        P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${String(lastDay).padStart(2, '0')}/${monthText}/${year}` },
        P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
      },
    );
    const rawRows = result.outBinds?.P_RESULT;
    const number = (value: unknown): number | null => {
      if (value == null) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      month: monthValue,
      rows: Array.isArray(rawRows) ? rawRows.map((value) => {
        const row = value as Record<string, unknown>;
        return {
          unitCode: String(row.MA_DV ?? '').trim(),
          unitName: String(row.TEN_DV ?? '').trim(),
          baseRevenueFiber: number(row.DT_GOC_FIBER),
          baseRevenueMyTv: number(row.DT_GOC_MYTV),
          baseRevenue: number(row.DT_GOC),
          cumulativeBaseRevenueFiber: number(row.DT_GOC_LK_FIBER),
          cumulativeBaseRevenueMyTv: number(row.DT_GOC_LK_MYTV),
          cumulativeBaseRevenue: number(row.DT_GOC_LUY_KE),
          fiberSubscribers: number(row.SL_TB_FIBER),
          mytvSubscribers: number(row.SL_TB_MYTV),
          subscribers: number(row.SL_TB_GOC),
          arpuFiber: number(row.ARPU_FIBER),
          arpuMyTv: number(row.ARPU_MYTV),
          stoppedFiberSubscribers: number(row.SL_NGUNG_FIBER_LK),
          stoppedMyTvSubscribers: number(row.SL_NGUNG_MYTV_LK),
          stoppedSubscribers: number(row.SL_NGUNG_PSC_LK),
          stoppedFiberRevenue: number(row.DT_NGUNG_FIBER_LK),
          stoppedMyTvRevenue: number(row.DT_NGUNG_MYTV_LK),
          stoppedRevenue: number(row.DT_NGUNG_PSC_LK),
          estimatedCanceledFiberRevenue: number(row.DT_HUY_FIBER),
          estimatedCanceledMyTvRevenue: number(row.DT_HUY_MYTV),
          estimatedCanceledRevenue: number(row.DT_HUY_LUY_KE),
          maintainedRevenue: number(row.DT_DUY_TRI),
          maintainedRate: number(row.TYLE_DT_DUY_TRI),
        };
      }) : [],
    };
  }

  async psc(input: KpiPscQueryDto): Promise<{ month: string; rows: KpiPscRow[] }> {
    const [year, month] = input.month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthText = String(month).padStart(2, '0');
    const result = await this.oracleService.executeProcedure(PACKAGE_NAME, input.procedure, {
      P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `01/${monthText}/${year}` },
      P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: `${String(lastDay).padStart(2, '0')}/${monthText}/${year}` },
      P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });
    const rawRows = result.outBinds?.P_RESULT;
    const number = (value: unknown): number | null => {
      if (value == null) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      month: input.month,
      rows: Array.isArray(rawRows) ? rawRows.map((value) => {
        const row = value as Record<string, unknown>;
        return {
          unitCode: String(row.MA_DV ?? '').trim(),
          unitName: String(row.TEN_DV ?? '').trim(),
          monthlyNew: number(row.PTM_THANG_BC),
          monthlyPsc: number(row.PSC_THANG_BC),
          cumulativeNew: number(row.PTM_LUY_KE),
          cumulativePsc: number(row.PSC_LUY_KE),
          cumulativeNetGrowth: number(row.TB_THUC_TANG_LK),
          cumulativeStopped: number(row.NGUNG_PSC_LUY_KE),
          cumulativeStopRate: number(row.TYLE_NGUNG_PSC_LK),
        };
      }) : [],
    };
  }

  private normalizeRow(row: Record<string, unknown>): KpiRow {
    const values = Object.values(row);
    const number = (value: unknown): number => {
      const parsed = Number(value);
      return value == null || !Number.isFinite(parsed) ? 0 : parsed;
    };
    return {
      name: String(values[0] ?? '').trim(),
      monthlyPlan: number(values[1]),
      cumulativePlan: number(values[2]),
      monthlyActual: number(values[3]),
      cumulativeActual: number(values[4]),
      monthlyRate: values[5] == null ? null : number(values[5]),
      cumulativeRate: values[6] == null ? null : number(values[6]),
    };
  }
}
