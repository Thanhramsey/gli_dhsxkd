export interface BusinessCnttRow {
  id: number
  unitCode: string
  unitName: string
  teamName: string
  employeeCode: string
  employeeName: string
  subscriberCode: string
  subscriberName: string
  completedDate: string | null
  service: string
  revenue: number | null
  prepaidRevenue: number | null
  equipmentRevenue: number | null
  groupARevenue: number | null
  groupBRevenue: number | null
  groupCRevenue: number | null
  /** Derived on the client from total minus A/B/C; not an Oracle column. */
  otherRevenue?: number | null
}
export type CnttMoneyKey = 'revenue' | 'prepaidRevenue' | 'equipmentRevenue' | 'groupARevenue' | 'groupBRevenue' | 'groupCRevenue' | 'otherRevenue'
export type CnttDimension = 'unit' | 'team' | 'employee' | 'service'
export type BusinessCnttSummary = Record<CnttMoneyKey, number | null> & {
  key: string; name: string; count: number; unitName: string; employeeCode: string
}
export interface BusinessCnttReport { fromDate: string; toDate: string; rows: BusinessCnttRow[] }
