export type HrImportKind = 'training' | 'official' | 'collaborator' | 'probation';
export const HR_IMPORT_SOURCES = {
  training: { title: 'Đào tạo / bài thi', table: 'GLI_DB_DAOTAO_NV_HRM_NEW', headers: 'MA_HRM TEN_NV MA_ND EMAIL SODT TEN_DV CHUC_DANH SO_BAITHI TONG_DIEM TRANGTHAI_BAITHI BAI_THI TEN_TAT THANG_BD THANG_KT QUY_NAM TEN_NHOM'.split(' '), key: ['MA_HRM', 'BAI_THI', 'TEN_NHOM', 'QUY_NAM', 'THANG_BD', 'THANG_KT'] },
  official: { title: 'Nhân viên chính thức', table: 'GLI_DB_TUYENDUNG_NV_NEW', headers: 'MA_NV TEN_DV TEN_PHONG BO_PHAN TEN_NV GIOI_TINH NGAY_SINH CHUC_DANH VITRI_CV TRINH_DO CHUYEN_NGANH HE_DAOTAO NGAY_VAO_DV NGAY_VAO_VNPT NGAY_CHUYEN_DEN NHOM_LD KHOI_LD CAPBAC_VITRI GHI_CHU'.split(' '), key: ['MA_NV'] },
  collaborator: { title: 'Cộng tác viên', table: 'GLI_DB_TUYENDUNG_CTV_NEW', headers: 'MA_NV TEN_DV TEN_PHONG BO_PHAN TEN_NV GIOI_TINH NGAY_SINH LOAI_CTV MA_CD_CTV CHUCDANH_CTV MA_VITRI_CV_CTV VITRI_CV_CTV NHOM_VTTRI_CTV CAPBAC_VITRI LOAI_LD KHOI_LD LOAI_HDLD CHUCDANH_CTV_KIEMNHIEM TRINH_DO NGAY_VAO_DV NGAY_VAO_VNPT LOAI_TANG NGAY_QUAY_LAI_LV NGAY_CHUYENDEN DONVI_CHUYEN_DEN_DI'.split(' '), key: ['MA_NV'] },
  probation: { title: 'Kết quả học việc', table: 'GLI_DB_KQ_THUVIEC_NV_NEW', headers: ['THANG_HOCVIEC', 'MA_HRM', 'TEN_NV_MOI', 'VTCV_HOCVIEC', 'TEN_DV', 'KETQUA_KHONG_DAT', 'KETQUA_DAT', 'CHIPHI_LD_MOI', 'LUONG_NV_KEM_CAP', 'QUATRINH_HOCVIEC', 'TG_KY_CTV', 'VTCTV_HIENTAI', 'DON_VI', ...Array.from({ length: 12 }, (_, i) => `LUONG_THANG_${String(i + 1).padStart(2, '0')}`), 'NGHI_VIEC', 'LY_DO', 'THANG_NGHI', 'QUATRINH_SAU_HOCVIEC', 'GHI_CHU'], key: ['THANG_HOCVIEC', 'MA_HRM', 'TEN_NV_MOI', 'TEN_DV', 'VTCV_HOCVIEC'] },
} as const;
export interface ImportColumn { name: string; type: 'VARCHAR2' | 'DATE' | 'NUMBER'; length: number; charLength: number; charUsed: string | null; precision: number | null; scale: number | null; nullable: boolean; }
export type ImportValues = Record<string, string | null>;
export interface ImportRow { rowNumber: number; values: ImportValues; errors: string[]; warnings: string[]; exists: boolean; }
export function importKey(kind: HrImportKind, values: ImportValues): string {
  const fields = kind !== 'probation' ? HR_IMPORT_SOURCES[kind].key : values.MA_HRM ? ['THANG_HOCVIEC', 'MA_HRM'] : ['THANG_HOCVIEC', 'TEN_NV_MOI', 'TEN_DV', 'VTCV_HOCVIEC'];
  return JSON.stringify(fields.map(field => values[field]?.trim() || null));
}
