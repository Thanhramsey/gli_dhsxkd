export type HrKind = 'official' | 'collaborator' | 'probation';
export type HrValue = string | number | null;
export interface HrColumn { key: string; title: string; format: 'text' | 'number' | 'date' | 'money'; }
export interface HrField extends HrColumn { source: string; }
const text = (source: string, key: string, title: string): HrField => ({ source, key, title, format: 'text' });
const date = (source: string, key: string, title: string): HrField => ({ source, key, title, format: 'date' });
const number = (source: string, key: string, title: string): HrField => ({ source, key, title, format: 'number' });
const money = (source: string, key: string, title: string): HrField => ({ source, key, title, format: 'money' });
export const TRAINING_FIELDS: HrField[] = [
  text('MA_HRM', 'code', 'Mã HRM'), text('TEN_NV', 'name', 'Họ và tên'), text('TEN_PHONG', 'unit', 'Phòng / trung tâm'),
  text('TEN_TO', 'team', 'Tổ / bộ phận'), text('CHUC_DANH', 'position', 'Chức danh'),
  text('TRANGTHAI_BAITHI', 'status', 'Trạng thái bài thi'), number('SO_BAITHI', 'attempts', 'Số bài thi'),
  number('TONG_DIEM', 'score', 'Tổng điểm'), text('MA_ND', 'account', 'Tài khoản'), text('EMAIL', 'email', 'Email'),
  text('SO_DT', 'phone', 'Số điện thoại'), text('BAI_THI', 'exam', 'Bài thi'), text('QUY_NAM', 'period', 'Kỳ đào tạo'), text('TEN_NHOM', 'group', 'Nhóm đào tạo'),
];
const identity = [text('MA_NV', 'code', 'Mã nhân viên'), text('TEN_NV', 'name', 'Họ và tên'), text('TEN_PHONG', 'unit', 'Phòng / trung tâm'), text('BO_PHAN', 'team', 'Bộ phận')];
const hireDates = [date('NGAY_SINH', 'birthDate', 'Ngày sinh'), date('NGAY_VAO_DV', 'joinedUnit', 'Ngày vào đơn vị'), date('NGAY_VAO_VNPT', 'joinedVnpt', 'Ngày vào VNPT')];
const qualification = [text('GIOI_TINH', 'gender', 'Giới tính'), text('TRINH_DO', 'qualification', 'Trình độ'), text('KHOI_LD', 'workforce', 'Khối lao động'), text('CAPBAC_VITRI', 'grade', 'Cấp bậc vị trí')];
export const RECRUITMENT_SOURCES = {
  official: { view: 'VIEW_GLI_TUYENDUNG_CHINHTHUC_NV_CT', summary: 'VIEW_GLI_TUYENDUNG_CHINHTHUC_NV_TH', unit: 'TEN_PHONG', month: 'THANG_VAO_VNPT', category: 'LOAI_TUYENDUNG',
    fields: [...identity, text('CHUC_DANH', 'position', 'Chức danh'), text('VITRI_CV', 'job', 'Vị trí công việc'), text('LOAI_TUYENDUNG', 'category', 'Loại tuyển dụng'), ...hireDates, ...qualification,
      text('CHUYEN_NGANH', 'major', 'Chuyên ngành'), text('HE_DAOTAO', 'educationMode', 'Hệ đào tạo'), date('NGAY_CHUYEN_DEN', 'transferDate', 'Ngày chuyển đến'), text('NHOM_LD', 'workforceGroup', 'Nhóm lao động')] },
  collaborator: { view: 'VIEW_GLI_TUYENDUNG_CTV_CT', summary: 'VIEW_GLI_TUYENDUNG_CTV_TH', unit: 'TEN_PHONG', month: 'THANG_VAO_VNPT', category: 'LOAI_TUYENDUNG',
    fields: [...identity, text('CHUCDANH_CTV', 'position', 'Chức danh CTV'), text('NHOM_VTTRI_CTV', 'job', 'Nhóm vị trí CTV'), text('LOAI_TUYENDUNG', 'category', 'Loại tuyển dụng'), ...hireDates, ...qualification,
      text('LOAI_CTV', 'collaboratorType', 'Loại CTV'), text('LOAI_LD', 'laborType', 'Loại lao động'), text('MA_VITRI_CV_CTV', 'jobCode', 'Mã vị trí công việc'), text('CHUCDANH_CTV_KIEMNHIEM', 'additionalPosition', 'Chức danh kiêm nhiệm'), date('NGAY_QUAY_LAI_LV', 'returnDate', 'Ngày quay lại làm việc'), date('NGAY_CHUYENDEN', 'transferDate', 'Ngày chuyển đến'), text('DONVI_CHUYEN_DEN_DI', 'transferUnit', 'Đơn vị chuyển đến / đi')] },
  probation: { view: 'VIEW_GLI_TUYENDUNG_NV_KETQUA_HOCVIEC_CT', summary: 'VIEW_GLI_TUYENDUNG_NV_KETQUA_HOCVIEC_TH', unit: 'TEN_DV', month: 'THANG_HOCVIEC', category: 'KETQUA_HOCVIEC',
    fields: [text('MA_HRM', 'code', 'Mã HRM'), text('TEN_NV_MOI', 'name', 'Họ và tên'), text('TEN_DV', 'unit', 'Đơn vị học việc'), text('VTCV_HOCVIEC', 'position', 'Vị trí học việc'), text('KETQUA_HOCVIEC', 'category', 'Kết quả học việc'),
      number('THANG_HOCVIEC', 'recordMonth', 'Tháng học việc'), date('TG_KY_CTV', 'contractDate', 'Ngày ký CTV'), text('VTCTV_HIENTAI', 'currentPosition', 'Vị trí CTV hiện tại'), text('DON_VI', 'currentUnit', 'Đơn vị hiện tại'), text('QUATRINH_HOCVIEC', 'trainingProcess', 'Quá trình học việc'), text('QUATRINH_SAU_HOCVIEC', 'afterTraining', 'Sau học việc'), text('NGHI_VIEC', 'left', 'Nghỉ việc'), text('LY_DO', 'reason', 'Lý do nghỉ'), number('THANG_NGHI', 'leftMonth', 'Tháng nghỉ (nguồn)'), money('LUONG_NV_KEM_CAP', 'mentorCost', 'Chi phí nhân viên kèm cặp'),
      ...Array.from({ length: 12 }, (_, index) => money(`LUONG_THANG_${String(index + 1).padStart(2, '0')}`, `salary${index + 1}`, `Lương tháng ${index + 1}`)), text('GHI_CHU', 'note', 'Ghi chú')] },
} as const;
