import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { HrCourse, HrKind, HrPageInput, HrReport, HrRecruitmentDetailFilters } from '../types/hr'

export const hrApi = {
  async trainingOptions() {
    return (await http.get<ApiResponse<{ courses: HrCourse[]; units: string[] }>>('/hr/training/options')).data.data
  },
  async training(input: HrPageInput & { courseId: string; status?: string }) {
    return (await http.post<ApiResponse<HrReport>>('/hr/training/report', input, { timeout: 120_000 })).data.data
  },
  async recruitmentOptions(kind: HrKind) {
    return (await http.get<ApiResponse<{ years: number[]; units: string[] }>>(`/hr/recruitment/${kind}/options`)).data.data
  },
  async recruitment(kind: HrKind, input: HrPageInput & { year: number; month?: number; detailFilters?: HrRecruitmentDetailFilters }) {
    return (await http.post<ApiResponse<HrReport>>(`/hr/recruitment/${kind}/report`, input, { timeout: 120_000 })).data.data
  },
}
