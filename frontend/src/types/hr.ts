export type HrKind = 'official' | 'collaborator' | 'probation'
export type HrValue = string | number | null
export type HrRow = Record<string, HrValue>
export interface HrColumn { key: string; title: string; format: 'text' | 'number' | 'date' | 'money' }
export interface HrSummary { unit: string; category: string | null; total: number | null; done: number | null; pending: number | null; rate: number | null; rank: number | null }
export type HrRecruitmentDimension = 'gender' | 'qualification' | 'job'
export type HrRecruitmentDetailFilters = Partial<Record<HrRecruitmentDimension, string | null>>
export interface HrBreakdown { key: HrRecruitmentDimension; title: string; items: { name: string; value: string | null; total: number }[] }
export interface HrTimelineItem { month: number | null; category: string; total: number }
export interface HrReport { rows: HrRow[]; columns: HrColumn[]; summary: HrSummary[]; breakdowns?: HrBreakdown[]; timeline?: HrTimelineItem[]; total: number; page: number; pageSize: number }
export interface HrCourse { id: string; title: string; code: string; period: string; group: string; start: number | null; end: number | null }
export interface HrPageInput { unit?: string; search?: string; page: number; pageSize: number }
