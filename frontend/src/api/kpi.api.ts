import { http } from './http'
import { normalizeRevenueTerritories } from '../utils/kpi-v2-territory'
import type { KpiV2OperatingRow } from '../types/kpi'
import type { ApiResponse } from '../types/api'
import type { KpiMaintenance, KpiPsc, KpiPscProcedure, KpiSummary, KpiTrend, KpiTrendProcedure, KpiSubscriberMovement, KpiFiberDevelopment, KpiFiberPsc, KpiV2Report, KpiV2UnitTrend, KpiV2SubscriberReport, KpiV2Group, PtmUnitScope } from '../types/kpi'

export const kpiApi = {
  async v2OperatingTrend(month: string, kpi: string, unitCode: string, group: 'psc' | 'debt'): Promise<KpiV2OperatingRow[]> {
    const response = await http.post<ApiResponse<{ rows: KpiV2OperatingRow[] }>>('/kpi/v2-operating-trend', { month, kpi, unitCode, group }, { timeout: 120_000 })
    return group === 'debt' ? normalizeRevenueTerritories(response.data.data.rows) : response.data.data.rows
  },
  async v2Months(group: KpiV2Group = 'actual'): Promise<string[]> {
    const response = await http.get<ApiResponse<{ months: string[] }>>('/kpi/v2-months', { params: { group } })
    return response.data.data.months
  },
  async v2Report(month: string, group: KpiV2Group = 'actual', unitScope: PtmUnitScope = 'area'): Promise<KpiV2Report> {
    const response = await http.post<ApiResponse<KpiV2Report>>('/kpi/v2-report', { month, group, ...(group === 'ptm' ? { unitScope } : {}) }, { timeout: 120_000 })
    const report = response.data.data
    if (group === 'debt') return { ...report, operatingRows: normalizeRevenueTerritories(report.operatingRows ?? []) }
    return group === 'actual' || group === 'maintenance' ? { ...report, rows: normalizeRevenueTerritories(report.rows) } : report
  },
  async v2SubscriberReport(month: string): Promise<KpiV2SubscriberReport> {
    const response = await http.post<ApiResponse<KpiV2SubscriberReport>>('/kpi/v2-subscriber-report', { month }, { timeout: 120_000 })
    const report = response.data.data
    return { ...report, rows: normalizeRevenueTerritories(report.rows) }
  },
  async v2UnitTrend(month: string, kpi: string, unitCode: string, group: KpiV2Group = 'actual', unitScope: PtmUnitScope = 'area'): Promise<KpiV2UnitTrend> {
    const response = await http.post<ApiResponse<KpiV2UnitTrend>>('/kpi/v2-unit-trend', { month, kpi, unitCode, group, ...(group === 'ptm' ? { unitScope } : {}) }, { timeout: 120_000 })
    return response.data.data
  },
  async fiberPsc(month: string): Promise<KpiFiberPsc> {
    const response = await http.post<ApiResponse<KpiFiberPsc>>('/kpi/fiber-psc', { month }, { timeout: 120_000 })
    return response.data.data
  },
  async fiberDevelopment(month: string): Promise<KpiFiberDevelopment> {
    const response = await http.post<ApiResponse<KpiFiberDevelopment>>('/kpi/fiber-development', { month }, { timeout: 120_000 })
    return response.data.data
  },
  async subscriberMovement(month: string): Promise<KpiSubscriberMovement> {
    const response = await http.post<ApiResponse<KpiSubscriberMovement>>('/kpi/subscriber-movement', { month }, { timeout: 120_000 })
    return response.data.data
  },
  async latestMonth(procedure?: KpiTrendProcedure): Promise<string | null> {
    const response = await http.get<ApiResponse<{ month: string | null }>>('/kpi/latest-month', { params: procedure ? { procedure } : undefined })
    return response.data.data.month
  },
  async summary(month: string): Promise<KpiSummary> {
    const response = await http.post<ApiResponse<KpiSummary>>('/kpi/summary', { month }, { timeout: 120_000 })
    return response.data.data
  },
  async trend(month: string, procedure: KpiTrendProcedure): Promise<KpiTrend> {
    const response = await http.post<ApiResponse<KpiTrend>>('/kpi/trend', { month, procedure }, { timeout: 120_000 })
    return response.data.data
  },
  async psc(month: string, procedure: KpiPscProcedure): Promise<KpiPsc> {
    const response = await http.post<ApiResponse<KpiPsc>>('/kpi/psc', { month, procedure }, { timeout: 120_000 })
    return response.data.data
  },
  async maintenance(month: string): Promise<KpiMaintenance> {
    const response = await http.post<ApiResponse<KpiMaintenance>>('/kpi/maintenance', { month }, { timeout: 120_000 })
    return response.data.data
  },
}
