# Rà soát truy cập dữ liệu và SQL injection — 07/12/2026

## Kết luận và phạm vi

Chưa phát hiện đường SQL injection trực tiếp từ tham số HTTP trong code backend đã rà. Không coi đây là chứng nhận an toàn toàn hệ thống: còn hai điểm về quyền truy cập cần xử lý bên dưới. Rà mã nguồn runtime trong `backend/src`, cấu hình ValidationPipe, lớp Oracle, các repository và service của auth/menu/admin/broadband/CNTT/KPI/BSC; đọc source proc trên DB kết nối bằng `backend/.env`. Không gửi payload phá hoại vào DB thật, không sửa dữ liệu, proc hay quyền DB.

## Điểm cần xử lý

1. **Ưu tiên cao — API báo cáo chưa kiểm tra quyền menu.** Các controller `/kpi`, `/broadband`, `/cntt`, `/bsc` chỉ gắn `JwtAuthGuard`; guard xác thực phiên và trạng thái tài khoản, không yêu cầu menu của module. Người dùng đăng nhập hợp lệ có thể gọi API dù không thấy menu trên FE. Đây là thiếu kiểm tra quyền, không phải SQL injection. Cần xác định quyền API theo module/menu hiện có và yêu cầu giới hạn dữ liệu theo đơn vị trước khi áp dụng; không tự suy ra quyền phòng/địa bàn từ mã nguồn dữ liệu. `/admin` có thêm `MenuAdminGuard`.
2. **Ưu tiên cao — kết nối kiểm tra đang dùng chủ schema.** Phiên mở bằng `backend/.env` xác nhận `USER = NBH_CDS_NEW`, có `CREATE TABLE`, `CREATE PROCEDURE`. Quyền owner rộng hơn mức ứng dụng cần, làm tăng hậu quả nếu ứng dụng bị khai thác. Nên dùng tài khoản runtime riêng, cấp SELECT/EXECUTE và DML đúng các bảng quản trị cần dùng; DBA giữ tài khoản owner để triển khai. Chưa thay quyền hay chuyển tài khoản, chưa xác minh phiên DB thực tế của môi trường production. Phải đối chiếu cả `.env.local`/`.env.production` theo môi trường triển khai.

## Những phần đã đối chiếu

- `OracleService.executeQuery/executeMutation/executeProcedure`: giá trị được truyền riêng qua binds. Tên package/procedure/tham số được kiểm tra dạng Oracle identifier trước khi dựng PL/SQL.
- Auth: MA_ND và các hash mật khẩu đều bind. Tìm kiếm quản trị dùng bind `searchLike`; ký tự `%`/`_` có thể mở rộng kết quả LIKE nhưng không thay đổi cú pháp SQL.
- Menu: danh sách IN được dựng từ tên placeholder `:groupId0`, `:groupId1`, không ghép giá trị groupId vào SQL.
- Admin CRUD: tên, ID, URL, nhóm, cấu hình báo cáo và nội dung `STRING_SQL` đều bind. Code hiện tại chỉ lưu/đọc `STRING_SQL`, không thực thi nội dung này. Nếu bổ sung chức năng chạy SQL lưu trong DB phải rà lại riêng để tránh injection bậc hai và vượt quyền; không thêm endpoint nhận SQL tùy ý.
- Băng rộng: key báo cáo phải thuộc `BROADBAND_PROCEDURES`; ngày và ID được validate, ID bind kiểu NUMBER. Người gọi không được chọn package/procedure tùy ý.
- KPI: bảng/cột của PSC/thu nợ và nguồn di động chọn từ hằng số server; các bộ lọc tháng, KPI, đơn vị là bind. DTO giới hạn nhóm báo cáo và tên procedure theo allowlist. BSC bind tháng.
- `ValidationPipe` toàn cục có transform, whitelist và forbidNonWhitelisted. Không dùng validation thay cho binding.
- `AllExceptionsFilter` không trả nguyên lỗi Oracle/SQL về client khi lỗi ngoài HttpException; chi tiết được ghi phía server.

## Đọc source DB

Đã tra `ALL_SOURCE` cho `NBH_CDS_NEW`: `PACK_BR`, `PACK_CNTT`, `BCGIAOBAN_GLI`, `GLI_BAOCAO`, `MA_KPI_GLI_TONG` và procedure `TONGHOP_PTM_CAP`.

- Các cursor tĩnh dùng biến PL/SQL; phép nối `P_MONTH || '01'` trong biểu thức SQL tĩnh không phải ghép câu SQL để chạy.
- Sáu đoạn `OPEN P_RESULT FOR V_SQL` của `MA_KPI_GLI_TONG` có `USING V_TUNGAY, V_DENNGAY`. Cột PIVOT động sinh từ tháng đã chuyển DATE và định dạng YYYYMMDD; không lấy tên cột trực tiếp từ HTTP.
- Không phát hiện `EXECUTE IMMEDIATE` hoặc `DBMS_SQL` qua tìm kiếm source của các đối tượng trên. Không mở rộng kết luận sang mọi package, trigger, synonym, DB link hoặc môi trường DB khác.

## Kiểm tra và duy trì

- `backend/src/database/sql-injection.spec.ts`: mock DB, kiểm tra auth, admin tìm kiếm/lưu SQL, menu IN, KPI trend, DTO và tên định danh Oracle. Không chạy câu lệnh thử nghiệm trên dữ liệu thật.
- Chạy `cd backend` rồi `npm.cmd test -- src/database/sql-injection.spec.ts`.
- Kiểm tra TypeScript bằng `node_modules/.bin/tsc.cmd --noEmit -p tsconfig.build.json`; không chạy build.
- Mỗi thay đổi procedure hoặc chức năng thực thi báo cáo phải kiểm tra lại đường nhận input, allowlist định danh và bind trong cả Node lẫn SQL động của proc.

Tham chiếu: [node-oracledb — Bind variables](https://node-oracledb.readthedocs.io/en/latest/user_guide/bind.html), [OWASP — SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).
