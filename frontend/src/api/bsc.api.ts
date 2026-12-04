import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { BscReport, BscDirectoryUnit } from '../types/bsc'

export const bscApi = {
  async units(): Promise<BscDirectoryUnit[]> {
    return (await http.get<ApiResponse<{ units: BscDirectoryUnit[] }>>('/bsc/units')).data.data.units
  },
  async months() {
    return (await http.get<ApiResponse<{ months: string[] }>>('/bsc/months')).data.data.months
  },
  async report(month: string): Promise<BscReport> {
    return (await http.post<ApiResponse<BscReport>>('/bsc/report', { month }, { timeout: 120_000 })).data.data
  },
}
