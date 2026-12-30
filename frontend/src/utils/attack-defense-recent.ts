import type { AdRecentReport, AdService, AdSummary } from '../types/attack-defense'

export function adRecentAreas(report:AdRecentReport,areas:AdSummary[],service:AdService,unitKey:string|null=null,areaKey:string|null=null) {
  const known=new Map(areas.map(area=>[area.key,area]))
  return report.rows.flatMap(row=>{
    const key=JSON.stringify([row.partitionCode,row.unitCode,row.areaCode]),unit=JSON.stringify([row.partitionCode,row.unitCode])
    if((unitKey&&unitKey!==unit)||(areaKey&&areaKey!==key))return []
    const area=known.get(key),counts=row.services[service],now=counts.current,before=counts.previous
    const valid=(n:number|null):n is number=>n!=null&&Number.isFinite(n)&&n>=0
    const delta=valid(now)&&valid(before)?now-before:null
    const existing=area?.current.existing
    return [{key,name:area?.name||`Khu vực ${row.areaCode}`,unitName:area?.unitName||row.unitName,canSelect:!!area,
      current:valid(now)?now:null,previous:valid(before)?before:null,delta,
      changeRate:delta!=null&&before!>0?delta/before!*100:null,
      ratio:valid(now)&&existing!=null&&Number.isFinite(existing)&&existing>0?now/existing*100:null,
      existing:existing!=null&&Number.isFinite(existing)&&existing>0?existing:null,
    }]
  }).sort((a,b)=>(b.current??-1)-(a.current??-1)||(b.delta??-Infinity)-(a.delta??-Infinity)||a.key.localeCompare(b.key))
}
