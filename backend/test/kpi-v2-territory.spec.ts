import { describe, expect, it } from 'vitest';
import { normalizeRevenueTerritories } from '../../frontend/src/utils/kpi-v2-territory';

describe('shared revenue territory display identity', () => {
  it('aligns fixed and mobile services by area name despite different or reused source codes', () => {
    const source = [
      { kpi: 'FIBER', unitCode: '237.301', unitName: 'An Khê', amount: 10 },
      { kpi: 'FIBER', unitCode: '237.302', unitName: 'An Nhơn', amount: 20 },
      { kpi: 'MOBILE', unitCode: '237.701', unitName: 'VNPT An Khê', amount: 30 },
      { kpi: 'MOBILE', unitCode: '237.703', unitName: 'VNPT An Nhơn', amount: 40 },
      { kpi: 'MOBILE', unitCode: '237.702', unitName: 'VNPT Quy Nhơn', amount: 50 },
    ];
    const mapped = normalizeRevenueTerritories(source);
    expect(mapped[0]?.unitCode).toBe(mapped[2]?.unitCode);
    expect(mapped[1]?.unitCode).toBe(mapped[3]?.unitCode);
    expect(mapped[1]?.unitCode).not.toBe(mapped[4]?.unitCode);
    for (const unit of ['area:an-khe', 'area:an-nhon']) {
      expect(mapped.filter(row => row.unitCode === unit).map(row => row.kpi)).toEqual(['FIBER', 'MOBILE']);
    }
    expect(mapped.map(row => row.amount)).toEqual(source.map(row => row.amount));
    expect(mapped.map(row => row.sourceUnitCode)).toEqual(source.map(row => row.unitCode));
    expect(source[0]?.unitCode).toBe('237.301');
  });

  it('uses stable identities across months/order and preserves province and history source codes', () => {
    const source = [{ unitCode: '237', unitName: 'GLI' }, { unitCode: '237.701', unitName: ' VNPT An Khê ' }];
    const mapped = normalizeRevenueTerritories(source);
    expect(mapped[0]).toBe(source[0]);
    expect(normalizeRevenueTerritories(mapped)).toEqual(mapped);
    expect(normalizeRevenueTerritories([{ unitCode: '237.301', unitName: 'Trung tâm Viễn thông An Khê' }])[0]?.unitCode).toBe(mapped[1]?.unitCode);
    expect(normalizeRevenueTerritories([...source].reverse())[0]?.unitCode).toBe(mapped[1]?.unitCode);
  });

  it('uses the same identity for subscriber rows without changing service or year comparison', () => {
    const [subscriber] = normalizeRevenueTerritories([{ unitCode: '237.711', unitName: 'VNPT Quy Nhơn', service: 'DIDONG', previousCount: 10, currentCount: 20 }]);
    const [revenue] = normalizeRevenueTerritories([{ unitCode: '237.702', unitName: 'VNPT Quy Nhơn' }]);
    expect(subscriber?.unitCode).toBe(revenue?.unitCode);
    expect(subscriber).toMatchObject({ sourceUnitCode: '237.711', previousCount: 10, currentCount: 20, service: 'DIDONG' });
  });
});
