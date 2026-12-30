# AI Coding Guide — Dashboard Điều Hành

Bộ tài liệu này dùng để "nạp ngữ cảnh" cho AI (Claude, Copilot, Cursor...) khi hỗ trợ code dự án
**Dashboard điều hành** kết nối Oracle DB (package/procedure có sẵn), backend NestJS, frontend Vue3 + Vuetify3,
biểu đồ Apache ECharts, và tích hợp SSO tập đoàn VNPT trong tương lai.

## Cách dùng

- Đặt các file `.md` này ở gốc repo, ví dụ thư mục `docs/ai/`.
- Với Claude Code / Cursor: có thể gộp nội dung vào `CLAUDE.md` hoặc `.cursorrules` ở root, hoặc để AI đọc riêng
  từng file khi cần theo ngữ cảnh (backend, frontend, DB, SSO).
- Khi bắt đầu 1 task mới, luôn nhắc AI đọc: `01-architecture.md` + file chuyên biệt liên quan đến task
  (VD: sửa API → đọc `02-backend-nestjs.md` + `03-database-oracle.md`).

## Danh sách file

| File | Nội dung |
|---|---|
| `01-architecture.md` | Kiến trúc tổng thể, luồng dữ liệu, quy ước thư mục |
| `02-backend-nestjs.md` | Quy ước code NestJS: module, service, DTO, error handling |
| `03-database-oracle.md` | Quy ước gọi package/procedure Oracle, mapping cursor → JSON |
| `04-frontend-vue3.md` | Quy ước Vue3 + Vuetify3: cấu trúc component, state, API layer |
| `05-charts-echarts.md` | Quy ước dựng biểu đồ ECharts, wrapper component, theme |
| `06-sso-vnpt.md` | Thiết kế tích hợp SSO VNPT (OAuth2/OIDC), phân quyền |
| `07-coding-standards.md` | Coding convention chung, git, review checklist |
| `12-password-auth.md` | Đăng nhập mật khẩu, bearer token, ghi nhớ phiên và cấp mật khẩu đầu tiên |
| `13-bsc.md` | Nguồn dữ liệu, tổng điểm/xếp hạng chung, giao diện và bản đồ BSC tập thể |
| `14-data-security-review.md` | Rà soát SQL injection, kiểm tra bind/proc và các điểm cần xử lý về quyền API/DB |
| `15-hr.md` | Đào tạo, tuyển dụng và kết quả học việc: nguồn view, bộ lọc, quyền menu và cách tính tổng hợp |
| `16-hr-import.md` | Nhập Excel đào tạo/tuyển dụng: file mẫu, xem trước, khóa trùng, quyền ghi và transaction |
| `17-huu-tuyen.md` | Điều hành hữu tuyến: proc, khoảng ngày, kế hoạch đơn vị phát triển và bản đồ địa bàn thuê bao |
| `18-business-cntt.md` | Điều hành dịch vụ CNTT: proc, nhóm doanh thu, đơn vị/tổ đội/nhân viên, bản đồ và Excel |
| `19-attack-defense.md` | Tấn công–phòng thủ thuê bao: hai kỳ, bình quân có trọng số, ma trận, bản đồ và khu vực phụ trách |
| `20-configured-reports.md` | Báo cáo tự cấu hình: nguồn proc, tham số động, URL/menu, xuất Excel/PDF và báo cáo PT thuê bao |

## Nguyên tắc AI cần tuân thủ khi code dự án này

1. **Không tự ý sửa logic nghiệp vụ trong package/procedure Oracle** — đó là phần do team DBA/BA khác phụ trách.
   Backend chỉ gọi và map dữ liệu.
2. **Luôn qua DTO + validation** ở NestJS trước khi gọi procedure, không truyền thẳng input người dùng vào SQL/PLSQL.
3. **Không hardcode chuỗi kết nối, secret, token** — dùng biến môi trường (`.env`, ConfigModule).
4. **Chart component phải tái sử dụng được** — không viết option ECharts lặp lại ở nhiều nơi.
5. **SSO là lớp xác thực trung tâm** — mọi API (trừ health-check) phải đi qua Guard xác thực khi SSO được bật.
6. **Khi có điểm rối, thiếu thông tin hoặc mâu thuẫn về nghiệp vụ/dữ liệu, phải hỏi lại người dùng ngay, không đoán bừa.** Áp dụng cả tên bảng/procedure, tham số, ý nghĩa cột, kỳ so sánh, cách cộng số liệu và ánh xạ đơn vị. Không triển khai phần phụ thuộc vào thông tin chưa rõ trước khi được làm rõ.
7. **Các màn hình phải đồng nhất phong cách thiết kế**: bố cục bộ lọc, thẻ số liệu, bảng, biểu đồ, bản đồ và popup phải tham chiếu màn hình đã được chấp nhận. Giao ban v2 lấy tab Doanh thu thực hiện/Duy trì làm mẫu; tái sử dụng component và quy tắc trong `04-frontend-vue3.md`, không tự tạo mỗi tab một kiểu.
