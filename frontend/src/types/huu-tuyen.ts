export interface HuuTuyenRow {
  id: number
  territoryCode: string
  territoryName: string
  unitCode: string
  unitName: string
  employeeCode: string
  employeeName: string
  completedDate: string | null
  service: string
  charge: number | null
  quantityPlan: number | null
  revenuePlan: number | null
}
export interface HuuTuyenReport { fromDate: string; toDate: string; rows: HuuTuyenRow[] }
export interface HuuTuyenSummary {
  key: string; name: string; count: number; charge: number | null
  quantityPlan: number | null; revenuePlan: number | null; planConflict: boolean
}
