// Display identity is shared across services; history requests still use each source's MA_DV.
export function normalizeRevenueTerritories<T extends { unitCode: string; unitName: string; sourceUnitCode?: string }>(rows: T[]): T[] {
  return rows.map(row => {
    if (row.unitCode === '237') return row
    const name = row.unitName.trim().replace(/^(?:VNPT|TTVT|Trung tâm Viễn thông)\s+/i, '').trim()
    if (!name) return row
    const identity = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().replace(/\s+/g, '-')
    return { ...row, sourceUnitCode: row.sourceUnitCode ?? row.unitCode, unitCode: `area:${identity}`, unitName: name }
  })
}
