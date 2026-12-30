# API Contract — Auth và Menu

Tất cả response thành công được bọc theo `{ success, data, meta }`. API bảo vệ yêu cầu `Authorization: Bearer <accessToken>`. Cookie HttpOnly `dhsxkd_session` chỉ để khôi phục phiên bằng `/auth/session`, không thay bearer header.

| Method | Endpoint | Xác thực | Nội dung |
|---|---|---|---|
| `POST` | `/auth/login` | Public | Nhận `{ "account": "MA_ND", "password": "...", "remember": false }`; trả `accessToken`, `tokenType: "Bearer"`, `expiresIn`, `user` |
| `POST` | `/auth/session` | Cookie HttpOnly | Khôi phục bearer token và hồ sơ; trả cùng cấu trúc với login, không kéo dài hạn cookie |
| `POST` | `/auth/change-password` | Bearer | Nhận `oldPassword`, `newPassword`, `confirmPassword`; trả bearer token mới, cập nhật cookie và vô hiệu token cũ |
| `GET` | `/auth/me` | Bearer | Hồ sơ, nhóm quyền và mã menu của người đang đăng nhập |
| `POST` | `/auth/logout` | Public | Xóa session cookie |
| `GET` | `/menus/mine` | Session | Cây menu của nhóm được map qua `LEVEL_ROLE` |
| `GET` | `/menus/catalog` | Session + mã menu quản trị | Toàn bộ cây menu để quản trị |
| `GET` | `/menus/groups` | Session + mã menu quản trị | Danh mục nhóm từ `GLI_NHOM_ND` |
| `GET/POST` | `/admin/report-groups` | Session + quyền quản trị | Danh sách hoặc thêm nhóm báo cáo |
| `PATCH/DELETE` | `/admin/report-groups/:id` | Session + quyền quản trị | Sửa hoặc xóa nhóm báo cáo |
| `GET/POST` | `/admin/reports` | Session + quyền quản trị | Danh sách hoặc thêm báo cáo |
| `PATCH/DELETE` | `/admin/reports/:id` | Session + quyền quản trị | Sửa hoặc xóa báo cáo |
| `GET` | `/broadband/procedures` | Session | Danh sách 7 báo cáo được phép gọi trong `NBH_CDS_NEW.PACK_BR` |
| `GET` | `/broadband/units` | Session | Danh mục `DONVI_ID`, `TEN_DV` từ bảng `DON_VI` |
| `POST` | `/broadband/procedures/:key` | Session | Gọi một procedure báo cáo bằng khóa allowlist và bind variables |

## Task10 — Doanh thu PSC và thu nợ trong giao ban v2

- `GET /kpi/v2-months?group=psc` hoặc `group=debt`: các tháng `THANG` có KPI `_C3` từ bảng tương ứng.
- `POST /kpi/v2-report` với `{ "month": "2026-10", "group": "psc" }` hoặc `group: "debt"`: trả `{ month, rows: [], operatingRows }`. Đây là số liệu tác nghiệp, không dùng các trường doanh thu/kế hoạch của `KpiV2Row`.
- Mỗi `operatingRows` có `kpi`, `chartName`, `unitCode`, `unitName`, `month` (`YYYY-MM`), `dataMonth` (`YYYYMM` hoặc null), `rank`, `metrics`. `metrics` giữ tên cột số của bảng nguồn; tỷ lệ đã ở đơn vị %, số tiền giữ đồng ở API và hiển thị triệu đồng trên UI.
- `POST /kpi/v2-operating-trend` với `{ "month": "2026-10", "group": "debt", "kpi": "I2_C3", "unitCode": "237.301" }`: trả `{ month, rows }` theo cấu trúc operatingRows, từ tháng 1 đến tháng báo cáo. Không tự bù tháng trống bằng 0. Endpoint cũ `/kpi/v2-unit-trend` không nhận hai nhóm này để tránh đọc nhầm `TONGHOP_KPI_ALL`.
- Bộ lọc/thẻ số liệu/biểu đồ/bảng theo layout giao ban v2. Biểu đồ cấp 2 xếp theo XEP_HANG, hiển thị DIEM và hạng; bấm đơn vị xem diễn biến, bấm lại quay về tất cả. Popup Bản đồ địa bàn dùng chung ranh giới, lọc tháng/KPI/số liệu; hover hiển thị số liệu, điểm, hạng. Màu xếp hạng dùng chung với biểu đồ; PSC không tự tạo kế hoạch hay đổi số thuê bao thành doanh thu.

### Cập nhật nguồn thu nợ 03/12/2026

- `group: debt` đọc các cột mới: `TONG_PHAT_SINH`, `PHAT_SINH_TTC` (trả trước), `PHAT_SINH_TS` (trả sau), `TRA_TTC` (thu trả trước), `TRA_PS` (thu trả sau), `TONG_TRA`, `TYLE_THANHTOAN`, `TYLE_HOAN_THANH`, `DIEM`.
- Thêm `LK_TONG_PHAT_SINH`, `LK_PHAT_SINH_TTC`, `LK_PHAT_SINH_TS`, `LK_TRA_TTC`, `LK_TRA_PS`, `LK_TONG_TRA`, `LK_CON_PHAITHU`, `LK_TYLE_THANHTOAN`, `LK_TYLE_HOAN_THANH`, `LK_DIEM` trong `metrics`, áp dụng cả report và history. Bỏ các cột cũ `NO_TON`, `PHAT_SINH`, `TONG_NO`, `TRA_TON`, `TRA_PHATSINH`.
- UI chọn Trong tháng/Lũy kế trong báo cáo và bản đồ; vòng tròn đã thu/còn phải thu và thanh tiến độ theo Trả trước/Trả sau dùng bộ cột tương ứng. Số còn phải thu tháng tính từ tổng phát sinh trừ tổng đã thu; lũy kế lấy nguyên `LK_CON_PHAITHU`. Số âm thể hiện thu vượt. Tỷ lệ và điểm dùng đúng cột DB, không tự suy diễn kế hoạch.
- Xếp hạng tháng giữ `XEP_HANG`. Nguồn chưa có xếp hạng lũy kế: UI xếp theo `LK_TYLE_THANHTOAN` giảm dần trong từng KPI, giữ đồng hạng khi bằng nhau và ghi rõ hạng theo tỷ lệ. Điểm lũy kế dùng `LK_DIEM`. Bảng cấp tỉnh không hiển thị điểm/hạng. So T−1 chỉ hiển thị trong chế độ tháng.

## Báo cáo tự cấu hình

- `POST /report-runtime/source/inspect`: JWT + quyền MenuAdmin; body `{source:'SCHEMA.PACKAGE.PROCEDURE'}`. Kiểm tra nguồn nhập tay trong schema ứng dụng và nạp metadata tham số, không chạy proc. Không còn API liệt kê toàn bộ nguồn `/sources`.
- `GET /report-runtime/catalog?path=/bao-cao/pttb`: JWT + đúng MENU_ID của nhóm; trả `{id,name,path,reports:[{id,name}]}`. Vào menu chỉ lấy nhóm và danh sách báo cáo, không gọi proc.
- `GET /report-runtime/definition?path=/bao-cao/pttb&reportId=1`: kiểm tra menu và báo cáo thuộc nhóm, trả tên/bộ lọc/options/cột/cờ xuất; chưa gọi proc. Không trả SQL/source cho người xem.
- `POST /report-runtime/run`: body `{ path, reportId: '1', values: { P_TUNGAY: '2026-12-01', P_DENNGAY: '2026-12-30', P_LOAI_BC: '1', P_DONVI: 'ALL' } }`; kiểm tra quyền nhóm + báo cáo thuộc nhóm, nguồn và metadata lưu server, typed bind. Trả `{id,name,path,values,columns,rows,total,generatedAt,excel,pdf}`. Giữ dòng trùng và mã text; cột mới tự bổ sung. Chạy khi người xem nhấn Lấy số liệu.
- `/admin/report-groups` nhận thêm `menuId`, một menu gắn một nhóm qua ONEBSS_NHOMBC_GLI.MENU_ID; URL lấy từ GLI_MENU. `/admin/reports` nhận runtime và groupId bắt buộc cho báo cáo procedure, không gán URL riêng cho từng báo cáo. Xem migration trước khi triển khai ở `20-configured-reports.md`.
- `/bao-cao/:reportPath(.*)*` dùng renderer chung; chi tiết cấu hình và vận hành trong `20-configured-reports.md`.

## BSC tập thể

- `GET /bsc/units`: danh mục `{ units: [{ code, name, group }] }` gồm đầy đủ các phòng/trung tâm/TTVT/VNPT từ `v_donvi_diaban`, độc lập số liệu BSC tháng. Không gồm dòng tổng tỉnh/KXĐ; group là TTVT/VNPT/OTHER. Dùng cho select, không làm thay đổi điểm hoặc hạng trong `/bsc/report`.
- `GET /bsc/months`: các tháng có dữ liệu từ `TONGHOP_KQ_BSC_DV`.
- `POST /bsc/report`: body `{ "month": "2026-10" }`, JWT bearer token; trả `{ month, rows, units, updatedAt }` trong envelope chung. `units.score = SUM(DIEM_BSC)` và `units.rank` là hạng chung tất cả đơn vị trong tháng, đồng điểm đồng hạng; frontend lọc không tính lại hạng. Xem schema chi tiết và nghiệp vụ ở `13-bsc.md`.

## Báo cáo băng rộng (tham số)

Body của `POST /broadband/procedures/:key`:

```json
{
  "fromDate": "2026-09-01",
  "toDate": "2026-09-21",
  "unitId": 0,
  "serviceId": 0,
  "subscriberTypeId": 0,
  "areaId": 0
}
```

`fromDate` và `toDate` dùng định dạng `YYYY-MM-DD`. Giá trị `0` ở các bộ lọc nghĩa là lấy tất cả theo quy ước của package. Frontend không được gửi tên package hoặc procedure tùy ý; `:key` chỉ nhận một trong các khóa do backend khai báo. Tên package/procedure được chọn từ allowlist phía server, còn toàn bộ giá trị đầu vào được truyền bằng typed bind variables.

Response người dùng giữ `groupId`, `groupName` và `groupIds` để tương thích giao diện hiện có. Do `LEVEL_ROLE` là một giá trị đơn, `groupIds` chỉ rỗng hoặc chứa đúng một phần tử.

Mã menu được phép mở trang quản trị cấu hình bằng biến `MENU_ADMIN_CODE`. Giá trị này phải là `MENU_ID` tương ứng trong `GLI_MENU`; frontend dùng biến `VITE_MENU_ADMIN_CODE` cùng giá trị.

## Dữ liệu giao ban v2 — Doanh thu PTM

Các API sau yêu cầu session. Trường `group` nhận `actual`, `maintenance` hoặc `ptm`:

| Method | Endpoint | Đầu vào | Nguồn nhóm `ptm` |
|---|---|---|---|
| `GET` | `/kpi/v2-months` | `?group=ptm` | Tháng có dữ liệu thực hiện của các KPI `DTPTM_*` |
| `POST` | `/kpi/v2-report` | `{ "month": "2026-10", "group": "ptm", "unitScope": "area" }` | `BCGIAOBAN_GLI.SP_VIEW_PTM` với `P_MONTH` được bind |
| `POST` | `/kpi/v2-unit-trend` | `{ "month": "2026-10", "group": "ptm", "unitScope": "area", "kpi": "DTPTM_FIBER", "unitCode": "..." }` | Cùng procedure theo từng tháng đến tháng báo cáo |

`unitScope` của nhóm PTM nhận `area` (mặc định: TTVT + VNPT cùng địa bàn), `ttvt` hoặc `vnpt`. `unitCode` trong response là `DIABAN_ID` của `v_donvi_diaban`; mã toàn tỉnh vẫn là `237`. Các chỉ tiêu tháng, lũy kế và kế hoạch năm được cộng theo KPI và địa bàn trong phạm vi đã chọn. Response dùng cấu trúc `KpiV2Row` như hai tab doanh thu còn lại. `monthlyChange` là thực hiện tháng báo cáo trừ thực hiện tháng liền trước, lấy bằng hai lần gọi procedure có bind tháng; thiếu số so sánh trả `null`. `remainingAnnual` được tính từ kế hoạch năm trừ thực hiện lũy kế khi có kế hoạch hợp lệ.

Response `/kpi/v2-report` với `group: "ptm"` có thêm `subscriberRows` gồm các KPI `SLPTM_*`: `kpi`, `unitCode`, `unitName`, `chartName`, `monthlyCount`, `previousCount`, `change`, `cumulativeCount`. Các số này tính theo thuê bao, không chia cho triệu/tỷ. Giữ `null` khi thiếu dữ liệu; `change` là tháng báo cáo trừ tháng liền trước.

Response PTM có thêm `ptmUnitContributions: [{ unitGroup: "TTVT" | "VNPT" | "OTHER", monthlyRevenue: number | null }]` cho biểu đồ đóng góp nhóm đơn vị ở báo cáo Viễn thông tỉnh. Chỉ cộng THUCHIEN_THANG của các KPI DTPTM_* trong cùng phạm vi unitScope; OTHER gồm TTCSKH và TTKDGP theo phạm vi báo cáo hiện tại. Không cộng dòng TOANTINH, không cộng SLPTM_*; tổng ba nhóm khớp tổng monthlyRevenue của các dòng toàn tỉnh đang hiển thị. Dữ liệu lấy trước khi gộp TTVT + VNPT thành địa bàn và dùng lại kết quả proc hiện có, không gọi thêm proc. Biểu đồ cập nhật theo tháng/nhóm đơn vị, hiển thị tiền và tỷ trọng với ba màu nhóm cố định; các tab khác giữ bố cục cũ.

Task11 bổ sung vào response PTM mà không đổi endpoint/body:
- `rows` có thêm doanh thu di động mã `F3.4_C3_PTM`, lấy từ `TONGHOP_KPI_ALL` theo `THANG`; giữ các trường kế hoạch, lũy kế và xếp hạng DB.
- `subscriberRows` có thêm mã `DIDONG_PTM_C3`, lấy từ `TONGHOP_KPI_SOLUONG_C3`: `monthlyCount = SL_NAM_NAY`, `previousCount` từ tháng T−1, `change` là chênh hai tháng. `cumulativeCount`, `monthlyPlan`, `annualPlan` giữ `null` do nguồn chưa cung cấp.
- Hai mã dùng chung mã địa bàn `DIABAN_ID` trong response để đồng bộ chọn dòng, biểu đồ và bản đồ. Hiển thị ở `unitScope: area | vnpt`, không cộng vào `ttvt`.
- `ptmUnitContributions` nhóm VNPT bao gồm thêm doanh thu di động; không cộng trùng dòng tỉnh với chi tiết. `/kpi/v2-months?group=ptm` hợp cả tháng có doanh thu di động. `/kpi/v2-unit-trend` nhận `kpi: "F3.4_C3_PTM"` và đọc lịch sử tháng từ bảng, không gọi proc cho KPI này.

`subscriberRows` còn trả `monthlyPlan`, `annualPlan` từ proc sau khi gom đơn vị. Giao diện sản lượng dùng biểu đồ hai thanh ghép so sánh tháng trước (cam vàng) và tháng báo cáo (xanh VNPT), cùng bảng tháng trước, tháng báo cáo, tăng/giảm, thực hiện lũy kế; sắp theo sản lượng tháng giảm dần.

Phạm vi PTM `area` bao gồm cả `TTCSKH`, `TTKDGP` dưới dạng đơn vị riêng. Các dòng này có `unitCode` dạng `TTCSKH:MA_DV` / `TTKDGP:MA_DV`, `isTerritory: false` trong cả `rows` và `subscriberRows`; không hiển thị trên bản đồ vùng. Dùng nguyên `unitCode` đó khi gọi `/kpi/v2-unit-trend`.

## Điều hành dịch vụ CNTT

- `POST /dhsxkd/cntt/report`, body `{ "fromDate": "2026-11-01", "toDate": "2026-11-30" }`; JWT + MENU_ID đúng `/dhsxkd/cntt`. Ngày ISO thực, cùng tháng, từ <= đến; sai/thừa trường trả 400 trước khi gọi Oracle.
- Response envelope chuẩn, `data: { fromDate, toDate, rows }`. Row gồm `id, unitCode, unitName, teamName, employeeCode, employeeName, subscriberCode, subscriberName, completedDate, service, revenue, prepaidRevenue, equipmentRevenue, groupARevenue, groupBRevenue, groupCRevenue`.
- Ngày YYYY-MM-DD theo Oracle DATE địa phương hoặc null. Tiền đồng dạng number/null, giữ số 0; mã là string. Không phân trang/loại trùng ở API. Cursor rỗng trả rows rỗng; cursor thiếu/không hợp lệ trả 503, lỗi Oracle qua filter hệ thống.
- Không thay endpoint báo cáo CNTT cũ. Mapping, cách tổng hợp và giao diện trong `18-business-cntt.md`.

## Điều hành tấn công – phòng thủ

- `POST /dhsxkd/tancong-phongthu/report`, body `{ "fromDate": "2026-12-01", "toDate": "2026-12-20" }`; JWT và MENU_ID đúng URL, validate ngày thực/cùng tháng/từ <= đến. Bind DATE, không nhận tên SQL/proc từ client.
- Response envelope chuẩn, data `{ fromDate, toDate, previousFromDate, previousToDate, rows }`. Metadata kỳ trước khớp ADD_MONTHS Oracle, bảo toàn ngày cuối tháng. Row gồm định danh phân vùng/đơn vị/khu vực, tên nhân sự ba vai trò, `services` với all/fixed/fiber/mytv/tsl/mesh/camera, mỗi dịch vụ có current/previous bốn trường existing/developed/terminated/existingTerminated dạng number/null. Không trả tỷ lệ từ nguồn giả, frontend tính từ số gốc.
- Cursor thiếu trả 503; rỗng trả rows rỗng; lỗi Oracle qua filter chung. Khóa và công thức/đánh giá/XLSX trong `19-attack-defense.md`. Không thay API CNTT/hữu tuyến.

## Chuyển sang SSO

`JwtAuthGuard`, `AuthenticatedUser` và contract `/auth/me` được giữ ổn định. Khi có thông tin OIDC chính thức, thay bước nhận `MA_ND` trong `/auth/login` bằng callback SSO và ánh xạ claim SSO sang đúng `MA_ND`.
