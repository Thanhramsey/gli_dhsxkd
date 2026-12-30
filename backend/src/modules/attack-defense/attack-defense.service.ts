import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { HuuTuyenReportDto, validateHuuTuyenRange } from '../huu-tuyen/huu-tuyen.dto.js';
import { recentTerminationRanges, type RecentTerminationsDto } from './recent-terminations.dto.js';

const columns = {
  all: ['TONG_HIEN_HUU', 'TONG_PTM', 'TONG_TL', 'THANHLY_HIEN_HUU_TONG'],
  fixed: ['HIEN_HUU_CO_DINH', 'CO_DINH_PTM', 'CO_DINH_TL', 'THANHLY_HIEN_HUU_CO_DINH'],
  fiber: ['HIEN_HUU_FIBER', 'FIBER_PTM', 'FIBER_TL', 'THANHLY_HIEN_HUU_FIBER'],
  mytv: ['HIEN_HUU_MYTV', 'MYTV_PTM', 'MYTV_TL', 'THANHLY_HIEN_HUU_MYTV'],
  tsl: ['HIEN_HUU_TSL', 'TSL_PTM', 'TSL_TL', 'THANHLY_HIEN_HUU_TSL'],
  mesh: ['HIEN_HUU_MESH', 'MESH_PTM', 'MESH_TL', 'THANHLY_HIEN_HUU_MESH'],
  camera: ['HIEN_HUU_CAM', 'CAM_PTM', 'CAM_TL', 'THANHLY_HIEN_HUU_CAM'],
} as const;
const text = (value: unknown) => String(value ?? '').trim();
const count = (value: unknown): number | null => {
  if (value == null || text(value) === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const localDate = (value: string) => { const [year, month, day] = value.split('-').map(Number); return new Date(year!, month! - 1, day!); };
// Oracle ADD_MONTHS preserves month-end, including Nov 30 -> Oct 31.
export function previousOracleDate(value: string) {
  const date = localDate(value);
  const sourceLast = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const targetLast = new Date(date.getFullYear(), date.getMonth(), 0).getDate();
  return iso(new Date(date.getFullYear(), date.getMonth() - 1, date.getDate() === sourceLast ? targetLast : Math.min(date.getDate(), targetLast)));
}
export function mapAttackDefenseRow(row: Record<string, unknown>, id: number) {
  const period = (fields: readonly string[], suffix: string) => ({
    existing: count(row[fields[0]! + suffix]), developed: count(row[fields[1]! + suffix]),
    terminated: count(row[fields[2]! + suffix]), existingTerminated: count(row[fields[3]! + suffix]),
  });
  return {
    id, partitionCode: text(row.PHANVUNG_ID), unitCode: text(row.MA_DV), unitName: text(row.TEN_DV),
    areaCode: text(row.KHUVUC_ID), areaName: text(row.TEN_KV),
    technicalStaff: text(row.TEN_NVKT), businessStaff: text(row.TEN_NVKD), amStaff: text(row.TEN_NVAM),
    services: Object.fromEntries(Object.entries(columns).map(([service, fields]) => [service, {
      current: period(fields, ''), previous: period(fields, '_TRUOC'),
    }])),
  };
}

@Injectable()
export class AttackDefenseService {
  constructor(private readonly oracle: OracleService) {}
  async recentTerminations(input:RecentTerminationsDto) {
    const range=recentTerminationRanges(input);
    // Same completion date, service conditions and DISTINCT subscriber counting as THANHLY_CT in the report proc.
    // Independent of its snapshot-derived area list, so cancellation-only areas are not discarded.
    const services={all:'1=1',fixed:'A.DICHVUVT_ID IN (1,10,11)',fiber:'A.LOAITB_ID=58',mytv:'A.LOAITB_ID IN (61,171)',tsl:'A.DICHVUVT_ID IN (7,8,9)',mesh:'A.LOAITB_ID=210',camera:'A.LOAITB_ID IN (222,224)'};
    const projection=Object.entries(services).flatMap(([key,condition])=>[
      `COUNT(DISTINCT CASE WHEN A.NGAY_HT >= :currentFrom AND (${condition}) THEN A.THUEBAO_ID END) AS NOW_${key.toUpperCase()}`,
      `COUNT(DISTINCT CASE WHEN A.NGAY_HT < :currentFrom AND (${condition}) THEN A.THUEBAO_ID END) AS BEFORE_${key.toUpperCase()}`,
    ]).join(', ');
    const rows=await this.oracle.executeQuery<Record<string,unknown>>(`SELECT A.PHANVUNG_ID,A.MA_DV_TTVT AS MA_DV,A.KHUVUC_ID,MAX(A.TEN_DV_TTVT) AS TEN_DV,${projection}
      FROM NBH_CDS_NEW.GLI_TB_THANHLY A
      WHERE A.NGAY_HT >= :previousFrom AND A.NGAY_HT < :exclusiveEnd
      AND (A.DICHVUVT_ID IN (1,10,11,7,8,9) OR A.LOAITB_ID IN (58,61,171,210,222,224)) AND A.KHUVUC_ID IS NOT NULL
      GROUP BY A.PHANVUNG_ID,A.MA_DV_TTVT,A.KHUVUC_ID`,{
        currentFrom:{dir:oracledb.BIND_IN,type:oracledb.DATE,val:localDate(range.fromDate)},
        previousFrom:{dir:oracledb.BIND_IN,type:oracledb.DATE,val:localDate(range.previousFromDate)},
        exclusiveEnd:{dir:oracledb.BIND_IN,type:oracledb.DATE,val:localDate(range.exclusiveEnd)},
      });
    const {exclusiveEnd:_end,...periods}=range;
    return {...periods,rows:rows.map(row=>({partitionCode:text(row.PHANVUNG_ID),unitCode:text(row.MA_DV),unitName:text(row.TEN_DV),areaCode:text(row.KHUVUC_ID),
      services:Object.fromEntries(Object.keys(services).map(key=>[key,{current:count(row[`NOW_${key.toUpperCase()}`]),previous:count(row[`BEFORE_${key.toUpperCase()}`])}]))}))};
  }
  async report(input: HuuTuyenReportDto) {
    validateHuuTuyenRange(input);
    const result = await this.oracle.executeProcedure('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'MA_TRAN_PHONG_THU_TAN_CONG', {
      P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.DATE, val: localDate(input.fromDate) },
      P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.DATE, val: localDate(input.toDate) },
      P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });
    const rows = result.outBinds?.P_RESULT;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('Nguồn dữ liệu tấn công–phòng thủ chưa trả kết quả hợp lệ');
    return { fromDate: input.fromDate, toDate: input.toDate,
      previousFromDate: previousOracleDate(input.fromDate), previousToDate: previousOracleDate(input.toDate),
      rows: (rows as Record<string, unknown>[]).map(mapAttackDefenseRow) };
  }
}
