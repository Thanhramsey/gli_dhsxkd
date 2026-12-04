export interface BscRow {
  order: number | null
  unitCode: string
  unitName: string
  perspective: string
  kpi: string
  title: string
  unit: string
  weight: number | null
  target: number | null
  actual: number | null
  rate: number | null
  score: number | null
  bscScore: number | null
  category: string
  updatedAt: string | null
}
export interface BscUnit {
  code: string
  name: string
  group: string
  score: number | null
  count: number
  weight: number | null
  rank: number | null
  updatedAt: string | null
}
export interface BscReport { month: string; rows: BscRow[]; units: BscUnit[]; updatedAt: string | null }
export type BscDirectoryUnit = Pick<BscUnit, 'code' | 'name' | 'group'>
