export interface ReportParameter {
  name: string; label: string; type: 'date' | 'number' | 'text' | 'select'; dbType: 'DATE' | 'NUMBER' | 'VARCHAR2';
  required: boolean; defaultValue?: string; lookup?: 'units'; role?: 'from' | 'to'; options?: Array<{ title: string; value: string }>;
  dateFormat?: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DDMMYYYY' | 'YYYYMMDD';
}
export interface ReportColumn { key: string; label: string; type: 'text' | 'number' | 'date'; sum?: boolean; unit?: string }
export interface RuntimeConfig {
  kind: 'procedure-report'; version: 1; path?: string; source: string; parameters: ReportParameter[]; columns: ReportColumn[]; sameMonth: boolean; excel: boolean; pdf: boolean;
}
export interface RuntimeCatalog { id: string; name: string; path: string; reports: Array<{id:string;name:string}> }
export interface RuntimeDefinition { id: string; name: string; group: string | null; path: string; parameters: ReportParameter[]; columns: ReportColumn[]; sameMonth: boolean; excel: boolean; pdf: boolean }
export interface RuntimeResult { id: string; name: string; path: string; values: Record<string, string | number | null>; columns: ReportColumn[]; rows: Array<Record<string, string | number | null>>; total: number; generatedAt: string; excel: boolean; pdf: boolean }
export interface RuntimeSource { source: string; supported: boolean; reason: string | null; arguments: Array<{ ARGUMENT_NAME: string; DATA_TYPE: string; IN_OUT: string; DEFAULTED: string }> }
