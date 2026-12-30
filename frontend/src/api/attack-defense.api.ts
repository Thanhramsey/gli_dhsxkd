import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { AdReport, AdRecentReport } from '../types/attack-defense'

export const attackDefenseApi = {
  async recentTerminations(toDate:string,days:3|5|7):Promise<AdRecentReport> {
    return (await http.post<ApiResponse<AdRecentReport>>('/dhsxkd/tancong-phongthu/recent-terminations',{toDate,days},{timeout:120_000})).data.data
  },
  async report(fromDate: string, toDate: string): Promise<AdReport> {
    return (await http.post<ApiResponse<AdReport>>('/dhsxkd/tancong-phongthu/report', { fromDate, toDate }, { timeout: 180_000 })).data.data
  },
}
