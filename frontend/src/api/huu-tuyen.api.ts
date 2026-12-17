import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { HuuTuyenReport } from '../types/huu-tuyen'

export const huuTuyenApi = {
  async report(fromDate: string, toDate: string): Promise<HuuTuyenReport> {
    return (await http.post<ApiResponse<HuuTuyenReport>>('/dhsxkd/huu-tuyen/report', { fromDate, toDate }, { timeout: 120_000 })).data.data
  },
}
