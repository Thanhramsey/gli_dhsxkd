import { ValidationPipe } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import oracledb from 'oracledb';
import { OracleService } from './oracle.service.js';
import { AuthRepository } from '../modules/auth/auth.repository.js';
import { AdminRepository } from '../modules/admin/admin.repository.js';
import { MenuRepository } from '../modules/menu/menu.repository.js';
import { KpiService } from '../modules/kpi/kpi.service.js';
import { KpiQueryDto } from '../modules/kpi/kpi-query.dto.js';
import { KpiTrendQueryDto } from '../modules/kpi/kpi-trend-query.dto.js';
import { KpiPscQueryDto } from '../modules/kpi/kpi-psc-query.dto.js';
import { KpiV2ReportQueryDto } from '../modules/kpi/kpi-v2-group-query.dto.js';
import { BroadbandQueryDto } from '../modules/broadband/dto/broadband-query.dto.js';
import { BscMonthDto } from '../modules/bsc/bsc.controller.js';

const payload = "' OR 1=1 --";

describe('SQL injection regression checks (mock database only)', () => {
  it('keeps login and password-update input out of SQL text', async () => {
    const executeQuery = vi.fn().mockResolvedValue([]);
    const executeMutation = vi.fn().mockResolvedValue(0);
    const repository = new AuthRepository({ executeQuery, executeMutation } as unknown as OracleService);
    await repository.findByAccount(payload);
    await repository.updatePassword(payload, 'old', 'new');
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).not.toContain(payload);
    expect(sql).toContain(':account');
    expect(binds).toEqual({ account: payload });
    const [update, updateBinds] = executeMutation.mock.calls[0]!;
    expect(update).not.toContain(payload);
    expect(updateBinds).toEqual({ account: payload, oldHash: 'old', newHash: 'new' });
  });

  it('binds admin searches and filters rather than embedding their text', async () => {
    const executeQuery = vi.fn().mockResolvedValue([]);
    const repository = new AdminRepository({ executeQuery } as unknown as OracleService);
    await repository.findUsers(payload);
    await repository.findEmployees(payload);
    await repository.findReports(payload, payload);
    expect(executeQuery).toHaveBeenCalledTimes(3);
    for (const [sql, binds] of executeQuery.mock.calls) {
      expect(sql).not.toContain(payload);
      expect(sql).toContain(':searchLike');
      expect(binds.searchLike).toBe(`%${payload}%`);
    }
    expect(executeQuery.mock.calls[2]![1].groupId).toBe(payload);
  });

  it('stores report SQL as bound data without executing it', async () => {
    const executeMutation = vi.fn().mockResolvedValue(1);
    const repository = new AdminRepository({ executeMutation } as unknown as OracleService);
    const sqlText = 'BEGIN DELETE FROM ANY_TABLE; END;';
    await repository.updateReport(payload, { name: payload, sql: sqlText, groupId: payload });
    const [sql, binds] = executeMutation.mock.calls[0]!;
    expect(sql).toContain('STRING_SQL = :sql');
    expect(sql).not.toContain(sqlText);
    expect(sql).not.toContain(payload);
    expect(binds).toMatchObject({ id: payload, name: payload, sql: { val: sqlText, type: expect.anything() }, groupId: payload });
    expect(executeMutation).toHaveBeenCalledTimes(1);
  });

  it('builds menu IN lists from placeholder names only', async () => {
    const executeQuery = vi.fn().mockResolvedValue([]);
    await new MenuRepository({ executeQuery } as unknown as OracleService).findByGroupIds(['0', payload]);
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).toContain('IN (:groupId0, :groupId1)');
    expect(sql).not.toContain(payload);
    expect(binds).toEqual({ groupId0: '0', groupId1: payload });
  });

  it.each(['actual', 'psc', 'debt'] as const)('binds arbitrary KPI/unit values for %s trends', async group => {
    const executeQuery = vi.fn().mockResolvedValue([]);
    const service = new KpiService({ executeQuery } as unknown as OracleService);
    const input = { month: '2026-10', kpi: payload, unitCode: payload, group };
    if (group === 'actual') await service.v2UnitTrend(input);
    else await service.v2OperatingTrend(input);
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).not.toContain(payload);
    expect(sql).toContain(':kpi');
    expect(sql).toContain(':unitCode');
    expect(binds.kpi.val).toBe(payload);
    expect(binds.unitCode.val).toBe(payload);
  });

  it('rejects injected dates, IDs, procedure names, table groups and unexpected SQL properties at the API boundary', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
    const cases = [
      { metatype: KpiQueryDto, value: { month: `2026-10${payload}` } },
      { metatype: BscMonthDto, value: { month: `2026-10${payload}` } },
      { metatype: KpiTrendQueryDto, value: { month: '2026-10', procedure: 'DELETE_DATA' } },
      { metatype: KpiPscQueryDto, value: { month: '2026-10', procedure: 'DELETE_DATA' } },
      { metatype: KpiV2ReportQueryDto, value: { month: '2026-10', group: 'ANY_TABLE' } },
      { metatype: BroadbandQueryDto, value: { fromDate: `2026-10-01${payload}`, toDate: '2026-10-31' } },
      { metatype: BroadbandQueryDto, value: { fromDate: '2026-10-01', toDate: '2026-10-31', unitId: payload } },
      { metatype: KpiQueryDto, value: { month: '2026-10', sql: 'SELECT * FROM ANY_TABLE' } },
    ];
    for (const item of cases) {
      await expect(pipe.transform(item.value, { type: 'body', metatype: item.metatype })).rejects.toMatchObject({ status: 400 });
    }
  });

  it('rejects executable syntax in package/procedure/parameter names before opening a connection', async () => {
    const getConnection = vi.fn();
    const service = new OracleService({} as ConfigService);
    // Inject a fake pool so this test cannot connect to or mutate the real database.
    Object.assign(service, { pool: { getConnection } });
    await expect(service.executeProcedure('PKG; DELETE FROM T; --', 'GET_DATA', {})).rejects.toThrow(TypeError);
    await expect(service.executeProcedure('SCHEMA.PKG', 'GET_DATA); END; --', {})).rejects.toThrow(TypeError);
    await expect(service.executeProcedure('SCHEMA.PKG', 'GET_DATA', { 'X) => NULL); END; --': 1 })).rejects.toThrow(TypeError);
    expect(getConnection).not.toHaveBeenCalled();
  });

  it('passes suspicious procedure values unchanged as binds, never as PL/SQL source', async () => {
    const execute = vi.fn().mockResolvedValue({});
    const close = vi.fn().mockResolvedValue(undefined);
    const service = new OracleService({} as ConfigService);
    Object.assign(service, { pool: { getConnection: vi.fn().mockResolvedValue({ execute, close }) } });
    const binds = { P_VALUE: { dir: oracledb.BIND_IN, type: oracledb.STRING, val: payload } };
    await service.executeProcedure('SCHEMA.PKG', 'GET_DATA', binds);
    expect(execute).toHaveBeenCalledWith('BEGIN SCHEMA.PKG.GET_DATA(P_VALUE => :P_VALUE); END;', binds, expect.any(Object));
    expect(close).toHaveBeenCalledOnce();
  });
});
