# Nhập Excel đào tạo và tuyển dụng

## Contract trước triển khai

Menu `/daotao-tuyendung/upload`; JWT Bearer và quyền riêng menu upload (tra GLI_MENU theo URL, không dựa ID cố định). Không dùng quyền xem báo cáo để cho phép ghi dữ liệu.

- `GET /hr/import/options`: bốn loại training/official/collaborator/probation, bảng đích cố định, cột và hướng dẫn.
- `GET /hr/import/template/:kind`: workbook XLSX trống, header theo bốn file người dùng cung cấp, sheet hướng dẫn; không chứa hồ sơ thật.
- `POST /hr/import/preview/:kind`: multipart file `.xlsx`, tối đa 5 MiB/10.000 dòng; parse và kiểm tra tại server. Trả previewId, columns, rows `{ rowNumber, values, errors, warnings, exists }`, số dòng hợp lệ/lỗi/trùng. Chưa ghi DB. Preview gắn tài khoản, hết hạn sau 15 phút, giới hạn số bản chờ trong bộ nhớ.
- `POST /hr/import/commit`: `{ previewId, mode: 'skip'|'update' }`; chỉ dùng dữ liệu đã kiểm tra lưu ở server, không nhận tên bảng/cột/SQL hoặc dữ liệu tự khai là hợp lệ từ client. Chỉ nhập các dòng hợp lệ; các dòng lỗi được báo rõ và không nhập. Trả inserted/updated/skipped/failed và kết quả theo số dòng Excel. Token đã hoàn thành trả lại kết quả để tránh bấm lại nhập hai lần.

## Nguồn và nghiệp vụ đã được xác nhận

- Đào tạo → `GLI_DB_DAOTAO_NV_HRM_NEW`: MA_HRM + BAI_THI + TEN_NHOM + QUY_NAM + THANG_BD + THANG_KT.
- Chính thức → `GLI_DB_TUYENDUNG_NV_NEW`: MA_NV (PK).
- CTV → `GLI_DB_TUYENDUNG_CTV_NEW`: MA_NV (PK).
- Học việc → `GLI_DB_KQ_THUVIEC_NV_NEW`: THANG_HOCVIEC + MA_HRM; nếu không có HRM thì tháng + TEN_NV_MOI + TEN_DV + VTCV_HOCVIEC.
- Người dùng đã xác nhận cho chọn bỏ qua hoặc cập nhật hồ sơ đã tồn tại. Cập nhật toàn bộ cột trong mẫu, ô trống ghi NULL; không xóa dữ liệu khác. Khóa trùng lặp trong chính file: giữ dòng đầu, báo lỗi các dòng lặp sau. Khóa khớp nhiều dòng DB: báo lỗi, không tự cập nhật nhiều bản ghi.
- Ngày DATE nhận DD/MM/YYYY, YYYY-MM-DD hoặc ô ngày Excel. THANG_BD/KT cần ngày lịch hợp lệ YYYYMMDD; THANG_HOCVIEC nhận YYYYMM hoặc MM/YYYY. THANG_NGHI giữ số nguồn vì cách mã hóa cũ chưa thống nhất; không suy diễn lại.
- Chuỗi được kiểm tra số byte theo metadata Oracle; giữ mã/điện thoại dạng text. Số chuẩn hóa dấu chấm thập phân, kiểm tra precision/scale; không tự cắt bớt hoặc làm tròn giá trị vượt cột. Ngày không hợp lệ như 20263011 trong file mẫu cũ được báo lỗi, không tự đổi.

## Tính toàn vẹn

Tên bảng/cột lấy từ allowlist và metadata DB, mọi giá trị bind. Parse XLSX tại server, từ chối công thức/đối tượng ô không được hỗ trợ và ZIP quá lớn. Khi commit: khóa bảng NOWAIT trong transaction, đọc lại khóa tồn tại rồi INSERT/UPDATE bằng ROWID do server đọc. Không sửa schema/view/proc. Batch errors được gắn đúng dòng; lỗi hệ thống/commit rollback toàn bộ, không báo thành công giả. Kết quả hiển thị số thêm/cập nhật/bỏ qua/lỗi, không trả thông tin kết nối hay SQL.

Không tự chạy import các file thật khi phát triển: kiểm thử ghi bằng transaction/mocks hoặc rollback, đối chiếu file và schema bằng truy vấn đọc.

## Kiểm tra đã thực hiện

- `backend/src/modules/hr/hr-import.spec.ts`: parse, kiểu số/ngày, giới hạn byte UTF-8, công thức, ZIP, khóa trùng, 4 mẫu trống, preview không ghi DB, mode skip/update, token gắn người dùng, idempotence, lỗi theo dòng và transaction thất bại.
- `backend/src/modules/hr/hr-import.http.spec.ts`: Bearer/quyền menu upload riêng, multipart/giới hạn file, validation commit và template tải xuống dạng binary qua interceptor hiện tại.
- `frontend/tests/hr-import.test.cjs`: kiểm tra không tự commit sau preview, bắt buộc xác nhận lại khi đổi mode, chặn file sai/quá lớn, hiển thị dòng lỗi sau kết quả.
- Đối chiếu schema và thử INSERT/SKIP/UPDATE trên Oracle cho cả bốn bảng với mã giả ngẫu nhiên, tất cả rollback rồi kiểm tra không còn bản ghi thử. Không nhập lại bất kỳ dòng dữ liệu nào của 4 file mẫu.
- TypeScript FE/BE; không chạy build. Requests mẫu tại `postman/collections/hr-import`; lint 4 requests không lỗi/cảnh báo, commit mặc định bị skip trừ khi bật `allowImportWrites=true`. Không chứa token hay dữ liệu nhân viên, không chạy bộ request lên DB thật.

Runtime backend thêm ExcelJS; pin override multer 2.5 và unzipper 0.12.5 cho phần nhận file. Cần cập nhật dependencies và khởi động lại backend khi triển khai. Preview tạm lưu trong bộ nhớ của một process; restart hoặc chuyển sang instance khác sẽ yêu cầu chọn file/kiểm tra lại. Không thêm bảng tạm hay thay đổi schema.
