import ExcelJS from 'exceljs'
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces'
import type { RuntimeDefinition, RuntimeResult } from '../types/report-runtime'
import { reportFilterLabels, reportTotals, reportValue } from './report-runtime'
const filename = (result: RuntimeResult) => `${result.path.split('/').at(-1)}_${result.id}_${new Date().toISOString().slice(0,10)}`
export function reportWorkbook(definition: RuntimeDefinition, result: RuntimeResult, search = '') {
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet('Du lieu', { views: [{ state: 'frozen', ySplit: 5 }] })
  const columns = result.columns
  sheet.addRow([result.name]); sheet.mergeCells(1,1,1,columns.length+1)
  sheet.getCell('A1').font = { name:'Arial',size:15,bold:true,color:{argb:'FF086FB7'} }
  sheet.addRow([reportFilterLabels(definition,result.values).join(' · ')]); sheet.mergeCells(2,1,2,columns.length+1)
  sheet.addRow([`Số dòng: ${result.rows.length}${search ? ` · Tìm trong bảng: ${search}` : ''}`]); sheet.mergeCells(3,1,3,columns.length+1)
  sheet.addRow([]); sheet.addRow(['STT',...columns.map(c=>c.label+(c.unit ? ` (${c.unit})` : ''))])
  sheet.columns.forEach((column,index) => { column.width=index===0?7:columns[index-1]?.key.includes('DIACHI')?40:24 })
  for (const [index,row] of result.rows.entries()) { const added = sheet.addRow([index+1,...columns.map(c=>c.type==='number'?row[c.key]??null:row[c.key]==null?'':c.type==='date'?reportValue(row[c.key],c):String(row[c.key]))]); added.height=26; added.eachCell((cell,col)=>{ cell.font={name:'Arial',size:10};cell.alignment={vertical:'middle',wrapText:true,horizontal:col===1?'center':columns[col-2]?.type==='number'?'right':'left'}; if(col>1&&columns[col-2]?.type==='number')cell.numFmt='#,##0.##';if(index%2)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF3F8FC'}} }) }
  const totals=reportTotals(result.rows,columns)
  if(totals.length) { const total=sheet.addRow(['Tổng',...columns.map(c=>totals.find(t=>t.column.key===c.key)?.value??null)]);total.height=26;total.font={name:'Arial',bold:true,size:10};total.eachCell(c=>{c.numFmt='#,##0.##';c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE3EFF8'}}}) }
  sheet.getRow(5).height=32;sheet.getRow(5).eachCell(cell=>{cell.font={name:'Arial',bold:true,color:{argb:'FFFFFFFF'},size:10};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF086FB7'}};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true}})
  sheet.autoFilter={from:{row:5,column:1},to:{row:Math.max(5,result.rows.length+5),column:columns.length+1}}
  sheet.pageSetup={orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'5:5'}
  return workbook
}
export async function downloadReportExcel(definition: RuntimeDefinition,result: RuntimeResult,search='') {
  const buffer=await reportWorkbook(definition,result,search).xlsx.writeBuffer()
  const url=URL.createObjectURL(new Blob([buffer as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),link=document.createElement('a')
  try{link.href=url;link.download=`${filename(result)}.xlsx`;link.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
export function reportPdfDefinition(definition:RuntimeDefinition,result:RuntimeResult,search=''):TDocumentDefinitions {
  const columns=result.columns, totals=reportTotals(result.rows,columns)
  const content:Content[]=[{text:result.name,style:'title'},{text:reportFilterLabels(definition,result.values).join(' · '),margin:[0,4,0,8]},{text:`Số dòng: ${result.rows.length}${search?` · Tìm trong bảng: ${search}`:''}`,margin:[0,0,0,10]},
    {table:{headerRows:1,widths:[24,...columns.map(()=>'*' as const)],body:[[{text:'STT',style:'tableHeader'},...columns.map(c=>({text:c.label+(c.unit?` (${c.unit})`:''),style:'tableHeader'}))],...result.rows.map((row,i)=>[{text:String(i+1)},...columns.map(c=>({text:reportValue(row[c.key],c),alignment:c.type==='number'?'right' as const:'left' as const}))]),...(totals.length?[[{text:'Tổng',bold:true},...columns.map(c=>({text:totals.some(t=>t.column.key===c.key)?reportValue(totals.find(t=>t.column.key===c.key)?.value,c):'',bold:true,alignment:'right' as const}))]]:[])]},layout:{fillColor:(row)=>row===0?'#086fb7':row%2===0?'#f3f8fc':null,hLineColor:()=> '#dce4ea',vLineWidth:()=>0,hLineWidth:()=>0.4,paddingTop:()=>5,paddingBottom:()=>5}}]
  return {pageSize:columns.length>8?'A3':'A4',pageOrientation:'landscape',pageMargins:[24,24,24,30],defaultStyle:{font:'Roboto',fontSize:columns.length>8?7:9},content,styles:{title:{fontSize:15,bold:true,color:'#086fb7'},tableHeader:{bold:true,color:'#ffffff',alignment:'center'}},footer:(page,count)=>({text:`Trang ${page}/${count}`,alignment:'right',margin:[24,8,24,0],fontSize:8})}
}
export async function downloadReportPdf(definition:RuntimeDefinition,result:RuntimeResult,search='') {
  const [{default:pdfMake},{default:fonts}]=await Promise.all([import('pdfmake/build/pdfmake'),import('pdfmake/build/vfs_fonts')])
  await new Promise<void>((resolve,reject)=>{try{pdfMake.createPdf(reportPdfDefinition(definition,result,search),undefined,undefined,fonts).download(`${filename(result)}.pdf`,resolve)}catch(e){reject(e)}})
}
