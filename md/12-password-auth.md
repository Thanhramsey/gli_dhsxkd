# Đăng nhập mật khẩu trước SSO

## Triển khai và cấp mật khẩu đầu tiên

1. Chạy `backend/sql/20261130-auth-password.sql` bằng chủ sở hữu bảng nếu cột `V_NGUOIDUNG_DIABAN.MATKHAU` chưa đủ 255 byte. Migration chỉ mở rộng cột, không thay dữ liệu.
2. Trong thư mục `backend`, cấp mật khẩu cho tài khoản hiện có bằng Node 24 trở lên:

   ```powershell
   node --env-file=.env scripts/set-password.mjs habtt.bdh
   ```

   Thay `habtt.bdh` bằng MA_ND cần cấp. Với cấu hình production, thay `.env` bằng file cấu hình tương ứng. Công cụ hỏi mật khẩu hai lần và ẩn nội dung nhập; không truyền mật khẩu qua tham số hoặc ghi ra log. Có thể dùng lại công cụ để đặt lại mật khẩu khi quên. Lệnh chỉ đổi mật khẩu, không tạo tài khoản hoặc mở khóa tài khoản ngừng hoạt động.
3. Khởi động lại backend/frontend đang phục vụ. Tài khoản trống hoặc còn `SSO_PENDING` bị từ chối đăng nhập; hệ thống không tự gán mật khẩu chung. Cấp mật khẩu cho ít nhất một quản trị viên trước khi chuyển sang phiên bản mới.

Ngày 30/11/2026 đã kiểm tra và mở rộng cột ở DB của cấu hình `backend/.env` từ VARCHAR2(100 byte) sang VARCHAR2(255 CHAR). Sau đó, theo yêu cầu người dùng, đã cấp lại mật khẩu khởi tạo cho toàn bộ 741 tài khoản trong một transaction; mỗi tài khoản có salt riêng. Không lưu giá trị mật khẩu khởi tạo trong mã nguồn/tài liệu. Môi trường khác cần tự áp dụng migration và cấp mật khẩu phù hợp.

## Luồng xác thực

- `POST /auth/login`: account + password + remember. Xác thực trạng thái và chuỗi băm; trả accessToken/user và đặt cookie phiên HttpOnly.
- Frontend giữ accessToken trong bộ nhớ, tự gắn bearer header cho request qua `api/http.ts`. Không lưu mật khẩu/token API trong localStorage.
- Mở/tải lại trang: gọi `POST /auth/session` bằng cookie để nhận token mới. Cookie không được tự gia hạn. Khi accessToken hết hạn, các request chờ chung một lần khôi phục rồi thử lại một lần.
- Chọn **Ghi nhớ đăng nhập**: cookie tồn tại tối đa `AUTH_REMEMBER_TTL_SECONDS` (mặc định 30 ngày). Không chọn: cookie phiên, JWT phiên tối đa `AUTH_SESSION_TTL_SECONDS` (mặc định 8 giờ). Access token luôn theo `AUTH_SESSION_TTL_SECONDS`.
- Menu tài khoản → **Đổi mật khẩu**: mật khẩu cũ + mới + nhập lại. Mật khẩu mới 9–128 ký tự, phải khác mật khẩu cũ. Token và cookie trước khi đổi đều bị từ chối vì chữ ký phiên có dấu vết phiên bản mật khẩu. Phiên hiện tại nhận token/cookie mới, giữ chế độ ghi nhớ nếu cookie cũ hợp lệ.
- 5 lần đăng nhập sai trên cùng tài khoản trong 15 phút sẽ tạm chặn tài khoản ở tiến trình backend đó. Bộ đếm nằm trong bộ nhớ, không chia sẻ giữa nhiều tiến trình; cần rate limit ở reverse proxy nếu triển khai nhiều instance.
- Đăng xuất xóa cookie và trạng thái/token phía trình duyệt. JWT access đã sao chép ở nơi khác vẫn có thể sống đến hết TTL; đổi/reset mật khẩu sẽ vô hiệu hóa toàn bộ token cũ ngay ở request tiếp theo.
- Scrypt dùng salt ngẫu nhiên và so sánh constant time. Update mật khẩu dùng bind variables và điều kiện hash cũ để tránh ghi đè một lần đổi mật khẩu đồng thời.

## Quản trị tài khoản mới

Màn thêm người dùng yêu cầu **Mật khẩu ban đầu**; chỉ gửi lúc tạo và xóa khỏi state khi tạo xong. Sửa hồ sơ người dùng không đụng tới mật khẩu. API danh sách và hồ sơ không trả cột MATKHAU.

## Cấu hình

- `JWT_SECRET`: bí mật ký JWT và dấu vết phiên bản mật khẩu; dùng giá trị riêng đủ mạnh cho mỗi môi trường.
- `AUTH_SESSION_TTL_SECONDS=28800`.
- `AUTH_REMEMBER_TTL_SECONDS=2592000`.
- `AUTH_COOKIE_SECURE=true` trên HTTPS production; false chỉ cho HTTP phát triển. Origin frontend phải nằm trong `CORS_ORIGINS`.

Sau này thay bước xác minh mật khẩu bằng SSO; tiếp tục dùng hồ sơ và quyền menu hiện có.
