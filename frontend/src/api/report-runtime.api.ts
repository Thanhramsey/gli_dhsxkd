import { http } from './http'
import type { ApiResponse } from '../types/api'
import type { RuntimeCatalog, RuntimeDefinition, RuntimeResult, RuntimeSource } from '../types/report-runtime'
export const reportRuntimeApi = {
  async inspectSource(source:string) { return (await http.post<ApiResponse<RuntimeSource>>('/report-runtime/source/inspect',{source})).data.data },
  async catalog(path:string) { return (await http.get<ApiResponse<RuntimeCatalog>>('/report-runtime/catalog',{params:{path}})).data.data },
  async definition(path: string, reportId:string) { return (await http.get<ApiResponse<RuntimeDefinition>>('/report-runtime/definition', { params: { path, reportId } })).data.data },
  async run(path: string, reportId:string, values: Record<string, unknown>) { return (await http.post<ApiResponse<RuntimeResult>>('/report-runtime/run', { path, reportId, values }, { timeout: 120_000 })).data.data },
}
