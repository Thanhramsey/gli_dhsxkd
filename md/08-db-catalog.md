# DB Catalog — Đăng nhập và phân quyền menu

## Quan hệ đang sử dụng

```text
V_NGUOIDUNG_DIABAN.NHANVIEN_ID  → V_NHANVIEN.NHANVIEN_ID
V_NHANVIEN.DONVI_ID             → V_DONVI.DONVI_ID
V_NGUOIDUNG_DIABAN.LEVEL_ROLE   → GLI_NHOM_ND.NHOMND_ID
GLI_NHOM_ND.NHOMND_ID           → GLI_NHOM_ND_MENU.NHOMND_ID
GLI_NHOM_ND_MENU.MENU_ID        → GLI_MENU.MENU_ID
GLI_MENU.MENU_CHA_ID             → GLI_MENU.MENU_ID
ONEBSS_BAOCAO_GLI.NHOMBC_ID     → ONEBSS_NHOMBC_GLI.NHOMBC_ID
```

`V_NGUOIDUNG_DIABAN` là nguồn tài khoản duy nhất cho đăng nhập và CRUD quản trị. Ứng dụng không còn đọc hoặc ghi `V_NGUOIDUNG`.

Thông tin nhân viên được map bằng `NHANVIEN_ID`. Trường `TRANGTHAI` quyết định tài khoản được phép đăng nhập. Nhóm quyền được map trực tiếp từ `V_NGUOIDUNG_DIABAN.LEVEL_ROLE` sang `GLI_NHOM_ND.NHOMND_ID`.

Mỗi người dùng thuộc tối đa một nhóm vì `LEVEL_ROLE` là một cột đơn. Menu hiệu lực là các menu được gán cho nhóm đó trong `GLI_NHOM_ND_MENU`.

## Bảng liên quan

| Đối tượng | Cột sử dụng | Mục đích |
|---|---|---|
| `V_NGUOIDUNG_DIABAN` | `MA_ND`, `MA_NV`, `TEN_NV`, `MATKHAU`, `DONVI_ID`, `MA_DV`, `LEVEL_ROLE`, `NHANVIEN_ID`, `TRANGTHAI` | Tài khoản đăng nhập và quản trị người dùng |
| `V_NHANVIEN` | `NHANVIEN_ID`, `MA_NV`, `TEN_NV`, `CHUCDANH`, `SO_DT`, `EMAIL`, `DONVI_ID` | Hồ sơ nhân viên |
| `V_DONVI` | `DONVI_ID`, `MA_DV`, `TEN_DV` | Thông tin đơn vị |
| `GLI_NHOM_ND` | `NHOMND_ID`, `TEN_NHOMND` | Danh mục nhóm người dùng |
| `GLI_NHOM_ND_MENU` | `NHOMND_ID`, `MENU_ID` | Gán menu cho nhóm |
| `GLI_MENU` | `MENU_ID`, `MENU_NAME`, `MENU_URL`, `MENU_CHA_ID`, `ORDER_INDEX`, `MENU_ICON`, `IS_HEADING` | Cây menu và đường dẫn chức năng |
| `ONEBSS_NHOMBC_GLI` | `NHOMBC_ID`, `NHOM_BC`, `GHICHU` | Danh mục nhóm báo cáo |
| `ONEBSS_BAOCAO_GLI` | `BAOCAO_ID`, `TEN_BC`, `STRING_SQL`, `TM1`–`TM7`, `RPT_VIEW`, `RPT_EXPORT`, `NHOMBC_ID`, `PROC_PK` | Cấu hình báo cáo và nguồn dữ liệu |
| `TONGHOP_KPI_PSC` | `KPI`, `THANG`, `MA_DV`, `TEN_DV`, `BIEUDO`, `PSC_THANG_BC`, `PTM_THANG_BC`, `THUC_TANG_THANG_BC`, `PSC_LUY_KE`, `PTM_LUY_KE`, `TB_THUC_TANG_LK`, `NGUNG_PSC_LUY_KE`, `TYLE_NGUNG_PSC_LK`, `DIEM`, `XEP_HANG`, `NGAY_CAP_NHAT` | Tab Doanh thu PSC: số thuê bao và tỷ lệ ngưng PSC, không phải doanh thu tiền |
| `TONGHOP_KPI_THU_NO` | `KPI`, `THANG`, `THANG_DULIEU`, `MA_DV`, `TEN_DV`, `BIEUDO`, `TONG_PHAT_SINH`, `PHAT_SINH_TTC`, `PHAT_SINH_TS`, `TRA_TTC`, `TRA_PS`, `TONG_TRA`, `TYLE_THANHTOAN`, `TYLE_HOAN_THANH`, `DIEM`, bộ cột `LK_*`, `XEP_HANG`, `NGAY_CN` | Tab Doanh thu thu nợ: phát sinh/đã thu trả trước, trả sau, trong tháng và lũy kế |

### Task10 — PSC và thu nợ giao ban v2

- Người dùng đã xác nhận dùng đúng các chỉ tiêu của hai bảng hiện tại. Không ánh xạ thuê bao/tỷ lệ thành tiền hoặc tự tạo kế hoạch tháng/năm.
- Hai nguồn dùng KPI hậu tố `_C3` và tháng báo cáo `THANG` (`YYYYMM`). Không áp dụng điều kiện `THANG_DULIEU = THANG` của `TONGHOP_KPI_ALL`.
- Thu nợ có dữ liệu T−1; ví dụ tháng báo cáo 202610 có `THANG_DULIEU=20260901`. UI giữ bộ lọc 10/2026, ghi rõ dữ liệu 09/2026. Không tự lùi tháng truy vấn lần nữa.
- Theo mỗi KPI + tháng + đơn vị, lấy bản cập nhật mới nhất (`NGAY_CAP_NHAT` ở PSC, `NGAY_CN` ở thu nợ). Bộ lọc đều dùng bind variables; tên bảng/cột lấy từ allowlist phía server.
- Đơn vị toàn tỉnh mã `237`; dùng đúng dòng DB trả về, không cộng các địa bàn để thay thế. Giữ số 0, số âm điều chỉnh nợ và NULL theo nguồn. Tỷ lệ đã là phần trăm, không nhân thêm 100.
- Kiểm tra DB ngày 01/12/2026: PSC có C4.1_C3 (Fiber), C4.2_C3 (MyTV), 10 tháng 01–10/2026; thu nợ có I2_C3, tháng 10/2026. Các KPI `_C3` mới tự xuất hiện khi có dữ liệu.

## BSC tập thể

- `NBH_CDS_NEW.TONGHOP_KQ_BSC_DV`: `TT`, `MA_DV`, `TEN_DV`, `THANG`, `VIEN_CANH`, `MA_KPI`, `CHITIEU_KPI`, `DVT`, `TRONG_SO`, `CHI_TIEU_GIAO`, `KET_QUA_THUC_HIEN`, `TY_LE_THUC_HIEN`, `DIEM_DAT_DUOC`, `DIEM_BSC`, `KPI_DB`, `NGAY_CAP_NHAT`.
- Đọc theo THANG bằng bind, lấy lần cập nhật mới nhất theo đơn vị/KPI/KPI_DB. Tổng đơn vị cộng DIEM_BSC đã tính sẵn, không nhân trọng số lại; xếp hạng chung, không giới hạn số đơn vị/KPI và không kiểm tra đã đủ dữ liệu. Nghiệp vụ và API xem `13-bsc.md`.

## Quy tắc ghi tài khoản

- `MA_ND` là định danh tài khoản và không đổi sau khi tạo.
- Khi chọn `NHANVIEN_ID`, backend sao chép `MA_NV`, `TEN_NV`, `DONVI_ID`, `MA_DV` từ `V_NHANVIEN` và `V_DONVI`.
- `MATKHAU` lưu chuỗi `scrypt-v1$salt$hash` (salt ngẫu nhiên, scrypt N=131072/r=8/p=1, khóa 64 byte). Cột cần `VARCHAR2(255 CHAR)`; migration trong `backend/sql/20261130-auth-password.sql`. Không lưu mật khẩu thường; tài khoản còn `SSO_PENDING`/trống phải được cấp mật khẩu bằng công cụ trong `backend/scripts/set-password.mjs`. Khi tạo mới qua quản trị, nhập mật khẩu ban đầu 9–128 ký tự; backend băm trước khi ghi.
- `TRANGTHAI = 0` là ngừng hoạt động; giá trị khác `0`, `N`, `INACTIVE`, `LOCKED` được coi là hoạt động.
- `LEVEL_ROLE` có thể để trống nếu tài khoản chưa được phân quyền.
- Nhóm quyền thực tế chỉ lấy từ `LEVEL_ROLE`; ứng dụng không còn đọc hoặc ghi `V_NGUOIDUNG_NHOMND`.

## Quy tắc GLI_MENU

- `MENU_ID` dùng làm ID menu và mã quyền; menu mới dùng `SEQ_MENU`.
- `MENU_CHA_ID` xác định menu cha.
- `ORDER_INDEX` là thứ tự hiển thị.
- `IS_HEADING` xác định mục tiêu đề, không điều hướng trực tiếp.

## Quy tắc cấu hình báo cáo

- `NHOMBC_ID` và `BAOCAO_ID` được sinh trong transaction có khóa bảng để tránh trùng ID.
- Không được xóa nhóm báo cáo khi vẫn còn báo cáo tham chiếu đến nhóm.
- Đối chiếu DB 30/12/2026: `STRING_SQL` là CLOB; `TM1–TM7`, `PROC_PK`, `RPT_VIEW`, `RPT_EXPORT` đều NUMBER, không lưu tên proc/URL vào các cột này. `TM4`, `TM6`, `TM7` NOT NULL, không có default; báo cáo cấu hình mới dùng giá trị 0 cho ba trường legacy không được runtime sử dụng.
- Phân hệ mới lưu JSON phiên bản 1 có marker `kind: procedure-report` trong `STRING_SQL`: nguồn được duyệt, tham số, cột và quyền xuất. Nội dung SQL cũ chỉ lưu/đọc để tương thích, không thực thi. Thuộc tính path ở JSON cũ không còn dùng cho định tuyến/quyền.
- Menu gắn nhóm qua cột mới `ONEBSS_NHOMBC_GLI.MENU_ID NUMBER NULL`, unique index `UX_ONEBSS_NHOMBC_MENU`. Một nhóm chứa nhiều báo cáo qua `ONEBSS_BAOCAO_GLI.NHOMBC_ID`. URL lấy từ GLI_MENU; cần chạy script migration trước backend mới, xem `20-configured-reports.md`.
- Nguồn thử nghiệm: `NBH_CDS_NEW.BAO_CAO_GLI_PT_TB.PTM_THUEBAO_HUUTUYEN(P_TUNGAY DATE, P_DENNGAY DATE, P_LOAI_BC NUMBER, P_DONVI VARCHAR2 DEFAULT 'ALL', P_RESULT OUT SYS_REFCURSOR)`. Loại 1: địa bàn thuê bao, 2: nhân viên phát triển. Ngày đến bao gồm hết ngày theo `< TRUNC(P_DENNGAY)+1` trong proc; Node không cộng thêm ngày. Proc không giới hạn cùng tháng; cấu hình có tùy chọn này.
- Seed trên DB kết nối phát triển: báo cáo 1, nhóm 2, menu 402 `/bao-cao/pttb`. Script idempotent `backend/scripts/seed-pttb-report.mjs`, cấu hình `backend/sql/pttb-report.config.json`; không ghi đè báo cáo đã cấu hình và không sửa source/DB nghiệp vụ. Chi tiết `20-configured-reports.md`.

Hai bảng cũ `NBH_NHOM_ND` và `NBH_NHOM_ND_MENU` không được ứng dụng truy vấn.

## Dữ liệu giao ban v2 — KPI thu nợ L2_C3 (bổ sung 08/12/2026)

- Nguồn `NBH_CDS_NEW.TONGHOP_KPI_THU_NO`, `BIEUDO = Tỷ lệ thu cước không nhân công`. Kiểm tra DB có dữ liệu tháng báo cáo `202611`, tháng dữ liệu `20261001`, gồm toàn tỉnh, 12 địa bàn và TT_KDGP.
- Khác `I2_C3`, L2 chỉ có `PHAT_SINH_TS`, `TRA_PS`, `TYLE_THANHTOAN`, `TYLE_HOAN_THANH`, `DIEM`/`XEP_HANG`; lũy kế có `LK_PHAT_SINH_TS`, `LK_TRA_PS`, `LK_TYLE_THANHTOAN`, `LK_TYLE_HOAN_THANH`. `LK_DIEM` hiện trống. Không điền 0 vào các cột thiếu.
- Biểu đồ, tiền trên bảng/bản đồ và so tháng trước của L2 dùng `TRA_PS`, không dùng `TONG_TRA`. Bảng chi tiết chỉ có các cột thuộc KPI này. Cấp tỉnh hiển thị đồng thời I2/L2 (các KPI có dòng toàn tỉnh), không có chọn KPI; dùng chung nút Trong tháng/Lũy kế. Mỗi KPI có bảng phù hợp bộ cột riêng, không có điểm/hạng ở cấp tỉnh. Cấp địa bàn và popup bản đồ giữ chọn KPI. Giữ nhãn theo cột DB (phát sinh/đã thu trả sau), không suy diễn phần chênh thành còn nợ hay thu nhân công, không tạo biểu đồ cơ cấu đã thu/chưa thu từ các cột tổng trống. I2 giữ bộ cột tổng/trả trước/trả sau như cũ.
- Mã địa bàn L2 là VNPT `237.7xx`, I2 là TTVT `237.3xx`. FE dùng `normalizeRevenueTerritories` để đồng nhất định danh hiển thị theo tên, không cộng hai KPI. `sourceUnitCode` giữ MA_DV nguồn; lịch sử gửi đúng mã nguồn của KPI đang chọn, không gửi mã `area:*` xuống DB.
- Kiểm tra FE: `node --test tests/kpi-operating.test.cjs`; BE: `vitest run src/modules/kpi/kpi.operating.spec.ts`.

## Điều hành tấn công – phòng thủ thuê bao

- `NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN.MA_TRAN_PHONG_THU_TAN_CONG`: P_TUNGAY IN DATE, P_DENNGAY IN DATE, P_RESULT OUT SYS_REFCURSOR; xác minh Oracle và `task tancong/package.txt`. Kỳ trước do proc tính ADD_MONTHS(-1), ngày cuối lấy hết qua mốc loại trừ +1.
- Khóa khu vực PHANVUNG_ID/MA_DV/KHUVUC_ID; tên đơn vị/khu vực, TEN_NVKT/TEN_NVKD/TEN_NVAM; bốn số lượng hiện hữu/PTM/TL tổng/TL hiện hữu, cho tổng và sáu dịch vụ, cả kỳ này và hậu tố _TRUOC. Không dùng TL tổng tính giữ chân, không cộng nhóm dịch vụ làm tổng. Chi tiết `19-attack-defense.md`.
- Nguồn danh sách khu vực là tập hiện hữu hai kỳ, không bao gồm khu vực chỉ phát sinh PTM mà không có trong tập này. Giữ nguyên proc, không tự mở rộng nguồn.

## Điều hành kinh doanh — Dịch vụ CNTT

- Proc `NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN.BAO_CAO_CNTT`, đã đối chiếu Oracle và `task13_dvcntt/package.txt`: `P_TUNGAY IN VARCHAR2`, `P_DENNGAY IN VARCHAR2` (DD/MM/YYYY), `P_RESULT OUT SYS_REFCURSOR`.
- Cột đơn vị phát triển/tổ đội/nhân viên/thuê bao: `MA_DV, TEN_DV, TO_DV, MA_NV, TEN_NV, MA_TB, TEN_TB, NGAY_HT, LOAIHINH_TB`. Không có địa bàn thuê bao riêng, kế hoạch hay điểm.
- `DOANH_THU`, `DOANHTHU_TTC` (trả trước), `DOANHTHU_TBI` (thiết bị), `DOANHTHU_A/B/C`: đơn vị đồng, đã được người dùng xác nhận. Tổng chỉ cộng DOANH_THU; giữ các cách chia doanh thu riêng, không cộng chồng, không tự loại dòng trùng MA_TB. Chi tiết trong `18-business-cntt.md`.

## Dữ liệu giao ban v2 — Doanh thu PTM

- Tab `Doanh thu PTM` gọi `NBH_CDS_NEW.BCGIAOBAN_GLI.SP_VIEW_PTM(P_MONTH, RSOUT)` với `P_MONTH` dạng `YYYYMM` bằng Oracle bind variable.
- Lấy các KPI doanh thu có mã `DTPTM_*` mà procedure trả về, hiện gồm Fiber, MyTV, Mesh và Camera. Các dòng `SLPTM_*` được trả riêng trong `subscriberRows` để hiển thị phần sản lượng PTM theo đơn vị thuê bao, không cộng vào doanh thu. Hai phần dùng cùng bộ lọc và cùng cách gom TTVT/VNPT, lấy dữ liệu từ cùng hai lần gọi proc của tháng hiện tại/tháng trước. Sản lượng hiển thị thực hiện tháng, tháng trước, tăng giảm và lũy kế. Ở cấp 2 ghép dịch vụ bằng hậu tố mã KPI (`DTPTM_CAMERA` tương ứng `SLPTM_CAMERA`).
- Procedure trả kế hoạch và thực hiện tháng, lũy kế, kế hoạch năm theo `TOANTINH`, `TTVT` và `VNPT`. Giao ban v2 nối các dòng `TTVT`/`VNPT` với `v_donvi_diaban` bằng cặp `(NHOM_DVI, MA_DV)`, gom theo `DIABAN_ID` và `MA_KPI`. Chế độ mặc định cộng hai nhóm; có thể lọc riêng từng nhóm. Dòng toàn tỉnh được cộng từ các địa bàn trong phạm vi đã chọn, không cộng thêm dòng `TOANTINH` của procedure.
- Danh sách tháng có thực hiện lấy từ `GLI_TH_CHITIEUGB` theo các mã KPI `DTPTM_*`, hợp với `THANG` của KPI di động `F3.4_C3_PTM` trong `TONGHOP_KPI_ALL`.
- Phạm vi PTM `area` (UI: Tất cả đơn vị) còn giữ riêng các nhóm `TTCSKH`, `TTKDGP`, lấy tên và mã từ proc. Mã response của các trung tâm là `NHOM_DVI:MA_DV` để tránh trùng `DIABAN_ID`; `isTerritory: false` giúp bản đồ chỉ lấy các địa bàn có ranh giới. Hai trung tâm tham gia tổng toàn tỉnh, bảng, biểu đồ doanh thu/sản lượng và diễn biến tháng. Khi lọc riêng `ttvt` hoặc `vnpt` chỉ lấy nhóm tương ứng.
- Procedure không trả mức tăng giảm so với tháng trước. Báo cáo PTM gọi thêm procedure cho tháng liền trước (tháng 1 so với tháng 12 năm trước), gom cùng phạm vi rồi lấy thực hiện tháng báo cáo trừ tháng trước theo KPI và `DIABAN_ID`. Thiếu dữ liệu tháng trước giữ `null`, không thay bằng 0. Tổng toàn tỉnh chỉ có mức chênh khi tất cả địa bàn trong tổng có số so sánh.

### PTM di động (task11)

- Tab Doanh thu thực hiện cũng hiển thị Di động trong báo cáo sản lượng từ `TONGHOP_KPI_SOLUONG_C3` (`DIDONG_PTM_C3`, `DIDONG_HUY_C3`), so cùng kỳ năm trước theo cột nguồn. Khi thiếu dòng `MA_DV = '237'`, cộng các địa bàn riêng theo KPI để có tổng tỉnh; không cộng thêm nếu DB đã cung cấp dòng tỉnh, không thay số thiếu bằng 0. Cấp 2 nhận diện tên dịch vụ có dấu và đối chiếu tên địa bàn với KPI doanh thu đang chọn để xử lý chênh mã VNPT giữa hai nguồn.

- Doanh thu: `TONGHOP_KPI_ALL`, `KPI = 'F3.4_C3_PTM'`; sản lượng: `TONGHOP_KPI_SOLUONG_C3`, `KPI = 'DIDONG_PTM_C3'` (không phải `FIBER_PTM_C3`). Lọc đúng `THANG = :reportMonth`, bind cả tháng và mã KPI; lấy bản ghi mới nhất theo kỳ cước/snapshot nếu trùng mã đơn vị.
- Giữ nguyên mã KPI nguồn trong API. Doanh thu dùng các cột thực hiện, kế hoạch tháng/lũy kế/năm, ba xếp hạng và `CON_LAI_NAM` như tab thực hiện. Giữ dòng toàn tỉnh `MA_DV = '237'` từ bảng nếu có; không cộng dòng này thêm vào chi tiết. Chỉ tổng hợp chi tiết khi nguồn không có dòng toàn tỉnh.
- Sản lượng tháng dùng `SL_NAM_NAY`. `SL_NAM_TRUOC` và `TANG_GIAM` của bảng là so cùng kỳ năm trước, không dùng để so tháng trước. Lấy thêm tháng T−1, kể cả tháng 12 năm trước khi chọn tháng 1. Không có dữ liệu cũ trả `null`. Bảng sản lượng chưa có kế hoạch/lũy kế nên các trường này trả `null`.
- Hai nguồn di động hiện là nhóm VNPT: hiển thị khi chọn tất cả hoặc VNPT; không cộng vào TTVT. Đóng góp VNPT cộng thêm doanh thu di động toàn tỉnh (hoặc tổng chi tiết nếu thiếu dòng tỉnh), giữ tổng ba nhóm khớp tổng doanh thu tỉnh đang hiển thị, kể cả chênh làm tròn của DB.
- Kiểm tra DB ngày 03/12/2026: `TONGHOP_KPI_ALL` có mã doanh thu không khớp tên trong danh mục, ví dụ `237.702` ghi `VNPT Quy Nhơn` trong khi `v_donvi_diaban` ghi `VNPT An Nhơn`. Riêng hai nguồn di động đối chiếu tên chuẩn hóa với danh mục VNPT để lấy `DIABAN_ID`, không hardcode danh sách trung tâm. Tên không xác định duy nhất sẽ báo lỗi, không gán nhầm vùng. Bên DB cần đồng bộ lại mã đơn vị nguồn.
- Dữ liệu di động dùng chung biểu đồ, bảng, bản đồ và lịch sử tháng với PTM hiện tại; cặp dịch vụ là `F3.4_C3_PTM` ↔ `DIDONG_PTM_C3`. Biểu đồ cơ cấu dùng nhãn `Di động`, màu cố định dùng chung các tab.
