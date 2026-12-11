import { http } from './http'
import type { ApiResponse } from '../types/api'

export type ImportKind = 'training' | 'official' | 'collaborator' | 'probation'
export interface ImportSource { kind: ImportKind; title: string; table: string; headers: string[] }
export interface ImportColumn { name: string; type: string; length: number; nullable: boolean }
export interface ImportRow { rowNumber: number; values: Record<string, string | null>; errors: string[]; warnings: string[]; exists: boolean }
export interface ImportPreview { previewId: string; kind: ImportKind; filename: string; expiresAt: string; columns: ImportColumn[]; rows: ImportRow[]; total: number; valid: number; invalid: number; existing: number }
export interface ImportOutcome { rowNumber: number; status: 'inserted' | 'updated' | 'skipped' | 'error'; message: string }
export interface ImportResult { inserted: number; updated: number; skipped: number; failed: number; total: number; rows: ImportOutcome[] }
export const hrImportApi = {
  async options() { return (await http.get<ApiResponse<ImportSource[]>>('/hr/import/options')).data.data },
  async template(kind: ImportKind) {
    const result = await http.get<Blob>(`/hr/import/template/${kind}`, { responseType: 'blob', timeout: 60_000 })
    const url = URL.createObjectURL(result.data), link = document.createElement('a')
    link.href = url; link.download = `Mau_import_${kind}.xlsx`; document.body.appendChild(link)
    try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
  },
  async preview(kind: ImportKind, file: File) {
    const body = new FormData(); body.append('file', file)
    return (await http.post<ApiResponse<ImportPreview>>(`/hr/import/preview/${kind}`, body, { timeout: 120_000 })).data.data
  },
  async commit(previewId: string, mode: 'skip' | 'update') {
    return (await http.post<ApiResponse<ImportResult>>('/hr/import/commit', { previewId, mode }, { timeout: 300_000 })).data.data
  },
}
export function importError(cause: unknown) {
  const error = cause as { response?: { data?: { message?: string | string[] } } }
  const message = error.response?.data?.message
  return Array.isArray(message) ? message.join(', ') : typeof message === 'string' ? message : 'Không thể xử lý file. Vui lòng kiểm tra lại và thử lại.'
}
