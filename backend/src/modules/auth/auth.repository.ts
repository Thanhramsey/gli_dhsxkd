import { Injectable } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service.js';

interface AreaUserRow {
  MATKHAU: unknown;
  MA_ND: unknown;
  NHANVIEN_ID: unknown;
  TRANGTHAI: unknown;
  MA_NV: unknown;
  TEN_NV: unknown;
  LEVEL_ROLE: unknown;
  CHUCDANH: unknown;
  SO_DT: unknown;
  EMAIL: unknown;
  DONVI_ID: unknown;
  MA_DV: unknown;
  TEN_DV: unknown;
  NHOMND_ID: unknown;
  TEN_NHOMND: unknown;
}

export interface UserRecord {
  passwordHash: string | null;
  userId: string;
  account: string;
  displayName: string;
  groupIds: string[];
  groupId: string | null;
  groupName: string | null;
  status: string | null;
  employeeId: string | null;
  employeeCode: string | null;
  fullName: string;
  title: string | null;
  phone: string | null;
  email: string | null;
  unitId: string | null;
  unitCode: string | null;
  unitName: string | null;
  source: 'V_NGUOIDUNG_DIABAN';
}

const FIND_USER = `
  SELECT * FROM (
    SELECT u.MA_ND, u.NHANVIEN_ID, u.TRANGTHAI, u.MATKHAU,
           NVL(nv.MA_NV, u.MA_NV) AS MA_NV,
           NVL(nv.TEN_NV, u.TEN_NV) AS TEN_NV,
           u.LEVEL_ROLE, g.NHOMND_ID, g.TEN_NHOMND,
           nv.CHUCDANH, nv.SO_DT, nv.EMAIL,
           NVL(nv.DONVI_ID, u.DONVI_ID) AS DONVI_ID,
           NVL(dv.MA_DV, u.MA_DV) AS MA_DV, dv.TEN_DV
      FROM V_NGUOIDUNG_DIABAN u
      LEFT JOIN V_NHANVIEN nv ON nv.NHANVIEN_ID = u.NHANVIEN_ID
      LEFT JOIN V_DONVI dv ON dv.DONVI_ID = NVL(nv.DONVI_ID, u.DONVI_ID)
      LEFT JOIN GLI_NHOM_ND g ON g.NHOMND_ID = u.LEVEL_ROLE
     WHERE UPPER(TRIM(u.MA_ND)) = UPPER(TRIM(:account))
     ORDER BY u.MA_ND
  ) WHERE ROWNUM = 1`;

@Injectable()
export class AuthRepository {
  constructor(private readonly oracleService: OracleService) {}

  async findByAccount(account: string): Promise<UserRecord | null> {
    const rows = await this.oracleService.executeQuery<AreaUserRow>(FIND_USER, {
      account,
    });
    if (!rows[0]) return null;
    return this.mapUser(rows[0]);
  }

  async updatePassword(account: string, oldHash: string, newHash: string): Promise<boolean> {
    const affected = await this.oracleService.executeMutation(
      `UPDATE V_NGUOIDUNG_DIABAN SET MATKHAU = :newHash
        WHERE UPPER(TRIM(MA_ND)) = UPPER(TRIM(:account)) AND MATKHAU = :oldHash`,
      { account, oldHash, newHash },
    );
    return affected > 0;
  }

  private mapUser(row: AreaUserRow): UserRecord {
    const account = this.text(row.MA_ND) ?? '';
    const fullName = this.text(row.TEN_NV) ?? account;
    const groupId = this.text(row.NHOMND_ID);
    return {
      passwordHash: this.text(row.MATKHAU),
      userId: `area:${account}`,
      account,
      displayName: fullName,
      groupIds: groupId ? [groupId] : [],
      groupId,
      groupName: this.text(row.TEN_NHOMND),
      status: this.text(row.TRANGTHAI),
      employeeId: this.text(row.NHANVIEN_ID),
      employeeCode: this.text(row.MA_NV),
      fullName,
      title: this.text(row.CHUCDANH),
      phone: this.text(row.SO_DT),
      email: this.text(row.EMAIL),
      unitId: this.text(row.DONVI_ID),
      unitCode: this.text(row.MA_DV),
      unitName: this.text(row.TEN_DV),
      source: 'V_NGUOIDUNG_DIABAN',
    };
  }

  private text(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;
    return String(value).trim();
  }
}
