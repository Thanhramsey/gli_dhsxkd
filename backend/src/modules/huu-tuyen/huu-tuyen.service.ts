import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from '../../database/oracle.service.js';
import { HuuTuyenReportDto, validateHuuTuyenRange } from './huu-tuyen.dto.js';

const text = (value: unknown) => String(value ?? '').trim();
const number = (value: unknown): number | null => {
  if (value == null || text(value) === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};
export function mapHuuTuyenRow(row: Record<string, unknown>, index: number) {
  const date = row.NGAY_HT;
  // Oracle DATE is a local calendar value; do not shift it through UTC.
  const completedDate = date instanceof Date && !Number.isNaN(date.getTime())
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : null;
  return {
    id: index, territoryCode: text(row.MA_DV_TTVT), territoryName: text(row.TEN_DV_TTVT),
    unitCode: text(row.MA_DV), unitName: text(row.TEN_DV),
    employeeCode: text(row.MA_NV), employeeName: text(row.TEN_NV), completedDate,
    service: text(row.LOAI_TB), charge: number(row.CUOC_TB_CHOT),
    quantityPlan: number(row.KE_HOACH_SL), revenuePlan: number(row.KE_HOACH_DT),
  };
}

@Injectable()
export class HuuTuyenService {
  constructor(private readonly oracle: OracleService) {}
  async report(input: HuuTuyenReportDto) {
    validateHuuTuyenRange(input);
    const toOracle = (value: string) => value.split('-').reverse().join('/');
    const result = await this.oracle.executeProcedure('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'BAO_CAO_PTM', {
      P_TUNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: toOracle(input.fromDate) },
      P_DENNGAY: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: toOracle(input.toDate) },
      P_RESULT: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });
    const rows = result.outBinds?.P_RESULT;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('Nguồn dữ liệu hữu tuyến chưa trả kết quả hợp lệ');
    return { fromDate: input.fromDate, toDate: input.toDate,
      rows: (rows as Record<string, unknown>[]).map(mapHuuTuyenRow) };
  }
}
