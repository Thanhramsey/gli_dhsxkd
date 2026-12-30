import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { BusinessCnttReport } from '../types/business-cntt'

export const businessCnttApi = {
  async report(fromDate: string, toDate: string): Promise<BusinessCnttReport> {
    return (await http.post<ApiResponse<BusinessCnttReport>>('/dhsxkd/cntt/report', { fromDate, toDate }, { timeout: 120_000 })).data.data
  },
}
