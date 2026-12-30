import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { AdReport } from '../types/attack-defense'

export const attackDefenseApi = {
  async report(fromDate: string, toDate: string): Promise<AdReport> {
    return (await http.post<ApiResponse<AdReport>>('/dhsxkd/tancong-phongthu/report', { fromDate, toDate }, { timeout: 180_000 })).data.data
  },
}
