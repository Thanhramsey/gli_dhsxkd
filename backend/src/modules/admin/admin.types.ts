export interface AdminUser {
  id: string;
  account: string;
  displayName: string;
  employeeId: string;
  employeeCode: string | null;
  employeeName: string | null;
  unitName: string | null;
  status: number;
  groupIds: string[];
  groupNames: string[];
}

export interface AdminGroup {
  id: string;
  name: string;
  menuIds: string[];
  userCount: number;
}

export interface EmployeeOption {
  id: string;
  code: string;
  name: string;
  unitName: string | null;
}

export interface ReportGroup {
  menuId: string | null;
  menuPath: string | null;
  menuName: string | null;
  id: string;
  name: string;
  note: string | null;
  reportCount: number;
}

export interface ReportDefinition {
  runtime?: import('../report-runtime/report-runtime.config.js').RuntimeConfig | null;
  id: string;
  name: string;
  sql: string | null;
  parameters: Array<string | null>;
  reportView: string | null;
  reportExport: string | null;
  groupId: string | null;
  groupName: string | null;
  procedurePackage: string | null;
}
