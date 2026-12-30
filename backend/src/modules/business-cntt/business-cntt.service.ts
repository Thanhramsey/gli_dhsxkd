import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { HuuTuyenReportDto, validateHuuTuyenRange } from '../huu-tuyen/huu-tuyen.dto.js';

const text = (value: unknown) => String(value ?? '').trim();
const amount = (value: unknown): number | null => {
  if (value == null || text(value) === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};
export function mapBusinessCnttRow(row: Record<string, unknown>, id: number) {
  const date = row.NGAY_HT;
  return {
    id, unitCode: text(row.MA_DV), unitName: text(row.TEN_DV), teamName: text(row.TO_DV),
    employeeCode: text(row.MA_NV), employeeName: text(row.TEN_NV),
    subscriberCode: text(row.MA_TB), subscriberName: text(row.TEN_TB),
    completedDate: date instanceof Date && !Number.isNaN(date.getTime())
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : null,
    service: text(row.LOAIHINH_TB), revenue: amount(row.DOANH_THU),
    prepaidRevenue: amount(row.DOANHTHU_TTC), equipmentRevenue: amount(row.DOANHTHU_TBI),
    groupARevenue: amount(row.DOANHTHU_A), groupBRevenue: amount(row.DOANHTHU_B), groupCRevenue: amount(row.DOANHTHU_C),
  };
}

@Injectable()
export class BusinessCnttService {
  constructor(private readonly oracle: OracleService) {}
  async report(input: HuuTuyenReportDto) {
    validateHuuTuyenRange(input);
    const date = (value: string) => value.split('-').reverse().join('/');
    const result = await this.oracle.executeProcedure('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'BAO_CAO_CNTT', {
      P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: date(input.fromDate) },
      P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: date(input.toDate) },
      P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });
    const rows = result.outBinds?.P_RESULT;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('Nguồn dữ liệu CNTT chưa trả kết quả hợp lệ');
    return { fromDate: input.fromDate, toDate: input.toDate, rows: (rows as Record<string, unknown>[]).map(mapBusinessCnttRow) };
  }
}
