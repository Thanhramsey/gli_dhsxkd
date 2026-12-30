export type AdService = 'all' | 'fixed' | 'fiber' | 'mytv' | 'tsl' | 'mesh' | 'camera'
export interface AdCounts { existing: number | null; developed: number | null; terminated: number | null; existingTerminated: number | null }
export interface AdMetrics extends AdCounts { attack: number | null; churn: number | null; retention: number | null }
export interface AdRow {
  id: number; partitionCode: string; unitCode: string; unitName: string; areaCode: string; areaName: string
  technicalStaff: string; businessStaff: string; amStaff: string
  services: Record<AdService, { current: AdCounts; previous: AdCounts }>
}
export interface AdReport { fromDate: string; toDate: string; previousFromDate: string; previousToDate: string; rows: AdRow[] }
export interface AdRecentRow {partitionCode:string;unitCode:string;unitName:string;areaCode:string;services:Record<AdService,{current:number|null;previous:number|null}>}
export interface AdRecentReport {days:3|5|7;fromDate:string;toDate:string;previousFromDate:string;previousToDate:string;rows:AdRecentRow[]}
export type AdStatus = 'good' | 'grow' | 'retain' | 'critical' | 'unknown'
export interface AdSummary {
  key: string; name: string; unitName: string; unitKey: string; areaCode: string; areaCount: number
  technicalStaff: string; businessStaff: string; amStaff: string
  current: AdMetrics; previous: AdMetrics; attackChange: number | null; retentionChange: number | null
  attackGap: number | null; churnGap: number | null; status: AdStatus; attackRank: number | null; retentionRank: number | null
}
