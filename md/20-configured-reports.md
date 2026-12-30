# Báo cáo tự cấu hình theo nhóm — 30/12/2026

## Luồng sử dụng

**Menu → nhóm báo cáo → chọn báo cáo con → hiện bộ tham số riêng → nhấn Lấy số liệu → xem / tải Excel / PDF.**

- Menu gắn với một nhóm, một nhóm có nhiều báo cáo con. Chọn báo cáo bằng autocomplete có tìm kiếm; kể cả nhóm chỉ có một báo cáo cũng không tự chọn hay tự chạy.
- Vào menu chỉ tải tên nhóm và danh sách báo cáo. Chọn báo cáo chỉ tải tham số, mặc định, danh mục select và định dạng cột. Truy vấn nghiệp vụ chạy khi nhấn Lấy số liệu.
- Đổi báo cáo xóa kết quả, tìm kiếm và toàn bộ tham số cũ, khởi tạo tham số đúng báo cáo mới. Đổi tham số xóa kết quả cũ; chống response cũ khi đổi báo cáo/route hoặc gửi lại.

## Cấu hình quản trị

1. Tạo menu trong GLI_MENU với URL `/bao-cao/...` và cấp quyền menu cho nhóm người dùng như hiện tại.
2. Vào Nhóm báo cáo (`/report-groups`), tạo/sửa nhóm, chọn **Menu / URL**. Một menu/URL chỉ gắn một nhóm; có thể lưu nhóm chưa gán menu để chuẩn bị trước.
3. Vào Báo cáo (`/reports`), thêm/sửa báo cáo và chọn nhóm. Báo cáo procedure bắt buộc có nhóm; không khai báo URL riêng ở từng báo cáo.
4. Nhập **Package (schema.package)** và **Procedure**, nhấn **Kiểm tra / Lấy tham số** để xác nhận nguồn và nạp ALL_ARGUMENTS. Đặt nhãn bộ lọc/cột, mặc định, loại điều khiển, danh mục tĩnh hoặc danh mục đơn vị động, cộng tổng cột số, đơn vị tính, giới hạn cùng tháng, Excel/PDF.
5. Dùng mẫu PT thuê bao để điền nguồn và tham số nhanh. Có thể thêm nhiều báo cáo cùng nguồn trong một nhóm với nhãn/mặc định/cách trình bày khác nhau; không cần menu riêng.

Tạo báo cáo mới bắt đầu với nguồn trống; **Dùng mẫu PT thuê bao** chỉ điền nhanh khi nhấn. Không tải hoặc cung cấp API liệt kê toàn bộ package/procedure. Chỉ kiểm tra đúng tên nguồn nhập tay, package phải VALID và thuộc schema ứng dụng hiện tại. Tên được chuẩn hóa viết hoa trên UI, kiểm tra identifier và bind khi đọc metadata. Nguồn không tồn tại/không tương thích báo lỗi. Khi sửa và kiểm tra lại cùng nguồn, ghép tham số theo tên và kiểu DB để giữ nhãn/default/options; đổi nguồn thành công nạp tham số mới và xóa cấu hình cột cũ. Sửa tên nguồn làm mất trạng thái sẵn sàng lưu cho tới khi kiểm tra thành công; response cũ không được ghi đè nguồn mới.

Chỉ quản trị được chọn/lưu nguồn báo cáo; người xem không truyền package/proc vào API chạy. Metadata xác nhận chữ ký, không chứng minh procedure chỉ đọc. Quản trị cần chọn đúng proc báo cáo. Runtime mở transaction READ ONLY và rollback trước khi trả connection để chặn ghi thông thường; đây không phải sandbox cho autonomous transaction, COMMIT/DDL hoặc logic đặc quyền trong package. Tài khoản Oracle nên được giới hạn quyền thực thi đúng package báo cáo.

Hỗ trợ input DATE/NUMBER/VARCHAR2 và đúng một REF CURSOR OUT, không overload/function/scalar OUT/IN OUT. Tên và kiểu tham số phải khớp metadata Oracle. Ngày mặc định dùng `@today`, `@monthStart` hoặc YYYY-MM-DD; vai trò from/to phục vụ kiểm tra khoảng ngày. Select tĩnh khai báo mỗi dòng `mã|tên`; select đơn vị lấy V_DONVI_DIABAN, không thực thi SQL tùy ý để lấy danh mục.

Tham số VARCHAR2 cũng có thể dùng lịch chọn ngày, với định dạng truyền vào proc được cấu hình rõ: YYYY-MM-DD, DD/MM/YYYY, DDMMYYYY hoặc YYYYMMDD. Giá trị ngày trên giao diện/API vẫn ISO. Tham số bỏ trống có DEFAULTED=Y được bỏ khỏi lời gọi để Oracle áp dụng giá trị mặc định của proc.

## Lưu trữ và nâng cấp

- `ONEBSS_NHOMBC_GLI` thêm **MENU_ID NUMBER NULL**, unique index `UX_ONEBSS_NHOMBC_MENU` để một menu chỉ gắn một nhóm. URL luôn đọc từ GLI_MENU, không lặp tại từng báo cáo. Nhóm chưa gán menu giữ null.
- **Chạy trước khi triển khai backend mới:** `cd backend`, `node --env-file=.env.production scripts/migrate-report-group-menu.mjs` (thay env đúng môi trường). Script idempotent, chỉ thêm cột/index và chuyển ánh xạ URL cũ sang nhóm khi xác định được duy nhất; không đoán nhóm có nhiều URL cũ hoặc nhiều menu trùng URL. Quản trị chọn menu thủ công cho trường hợp chưa rõ.
- Đã chạy trên DB kết nối phát triển: nhóm 2 **Phát triển thuê bao** gắn menu 402 `/bao-cao/pttb`; giữ nguyên báo cáo 1. Không sửa package/procedure/dữ liệu thuê bao. DDL Oracle có implicit commit; script không xóa hoặc ghi đè dữ liệu báo cáo.
- Báo cáo con liên kết nhóm bằng `ONEBSS_BAOCAO_GLI.NHOMBC_ID`. JSON phiên bản 1 trong STRING_SQL CLOB chứa nguồn, parameters, columns, sameMonth, excel/pdf. Thuộc tính path cũ chỉ được đọc để tương thích/migration, **không dùng để định tuyến hoặc cấp quyền**.
- Các cột TM*, PROC_PK/RPT_VIEW/RPT_EXPORT thực tế là NUMBER. Cấu hình mới không lưu tên proc/URL vào đó; TM4/6/7 NOT NULL dùng 0 ở trường legacy không dùng, các cờ khác theo cấu hình hiện tại. JSON bind CLOB rõ ràng. SQL/PLSQL cũ chỉ lưu/đọc tham chiếu, không thực thi.
- Seed mẫu: `node --env-file=.env scripts/seed-pttb-report.mjs` sau migration, cấu hình `backend/sql/pttb-report.config.json`. Seed tìm nhóm theo menu và giữ nguyên báo cáo nguồn đã có, không tạo thêm mỗi lần chạy. Nếu DB server khác, mang script migration/seed và JSON sang môi trường đó.
- Không xóa nhóm có báo cáo. Không xóa menu đang liên kết nhóm; cần bỏ liên kết trước. Menu đang gắn nhóm phải giữ URL hợp lệ `/bao-cao/...` và không trở thành heading.

## API và phân quyền

- `POST /report-runtime/source/inspect`: JWT + MenuAdmin, body `{source:'SCHEMA.PACKAGE.PROCEDURE'}`; chỉ đọc metadata đúng nguồn, trả `{source,arguments,supported:true,reason:null}` nếu hợp lệ, không thực thi procedure. Endpoint danh mục `/sources` đã bỏ. API thêm/sửa báo cáo cũng giữ JWT + MenuAdmin, không dựa riêng vào ẩn UI.
- `GET /report-runtime/catalog?path=/bao-cao/pttb`: JWT + đúng MENU_ID mà nhóm liên kết; trả `{id,name,path,reports:[{id,name}]}`. Chỉ có báo cáo trong nhóm này, không truy vấn proc.
- `GET /report-runtime/definition?path=/bao-cao/pttb&reportId=1`: kiểm tra lại menu + báo cáo thuộc nhóm; trả bộ lọc, options, cột và cờ xuất, không trả SQL/source cho người xem.
- `POST /report-runtime/run`: `{path:'/bao-cao/pttb',reportId:'1',values:{P_TUNGAY:'2026-12-01',P_DENNGAY:'2026-12-30',P_LOAI_BC:'1',P_DONVI:'ALL'}}`. Kiểm tra quyền menu, báo cáo đúng nhóm, nguồn thuộc schema ứng dụng, chữ ký proc và giá trị trước typed bind. Không cho truyền source/SQL/bind tùy ý. ID báo cáo thuộc nhóm khác bị từ chối dù người xem có quyền menu hiện tại.
- Admin report-group POST/PATCH nhận thêm menuId (rỗng để bỏ liên kết); admin report POST/PATCH nhận runtime và groupId. Các thao tác giữ MenuAdminGuard hiện có. Nhóm/người dùng/menu không tự đổi quyền khi gắn báo cáo.

## Nguồn báo cáo mẫu

`PTM_THUEBAO_HUUTUYEN(P_TUNGAY DATE,P_DENNGAY DATE,P_LOAI_BC NUMBER,P_DONVI VARCHAR2 DEFAULT 'ALL',P_RESULT OUT SYS_REFCURSOR)`.

- Loại 1 địa bàn thuê bao: MA_DV/TEN_DV, MA_DV_PT/TEN_DV_PT, MA_NV_PT/TEN_NV_PT, NGAY_HT, MA_TB, TEN_TB, DIACHI_TB, LOAI_TB, CUOC_TB_CHOT.
- Loại 2 nhân viên: không có hai cột *_DV_PT; MA_DV/TEN_DV là đơn vị nhân viên. Không ghép/gộp TTVT/VNPT hoặc mã thuê bao.
- Ngày đến inclusive theo `< TRUNC(P_DENNGAY)+1` trong proc; Node bind nguyên ngày, không cộng thêm ngày. Proc tự lọc các trường hợp cắt cùng tháng hoàn thành, không tự thay nghiệp vụ này. Proc không giới hạn cùng tháng, cấu hình có tùy chọn giới hạn.
- Giữ nguyên cước nguồn, chưa tự quy đổi hoặc mặc định nhãn tiền tệ; có thể đặt đơn vị tính cột sau khi xác nhận nghiệp vụ.

## Giao diện và xuất file

Renderer chung `/bao-cao/...`, Vuetify + ReportDatePicker, tên nhóm ở đầu, ô chọn báo cáo phía trên bộ tham số. Bảng header xanh căn giữa, số đậm căn phải, zebra, bo 5px, padding và scrollbar ngang.

Giữ mọi dòng kể cả trùng mã. Ngày giữ wall-clock Oracle, mã text giữ số 0 đầu. Khi có dữ liệu, cột cấu hình không có trong cursor không hiện; cột mới từ nguồn tự bổ sung. Cursor rỗng dùng cột cấu hình. Tìm kiếm theo giá trị đã định dạng; chỉ cộng cột bật sum và không coi số thiếu bằng 0. Phân trang 20/50/100 không giới hạn file tải xuống.

ExcelJS: snapshot toàn kết quả tìm kiếm, nhãn tham số đã chạy, mã text và chuỗi giống công thức vẫn là text, dòng 26pt, freeze/header/filter. PDF: pdfmake 0.2.20 và font Roboto đóng trong bundle, tải trực tiếp, tiếng Việt, header lặp/footer trang, A3 ngang khi hơn 8 cột, còn lại A4 ngang. Không CDN/AI/dịch vụ xuất file bên ngoài. Tên file có ID báo cáo để phân biệt các báo cáo chung menu.

Dependency mới chỉ frontend: pdfmake + dev @types/pdfmake nhánh 0.2, dùng lazy import. Chạy npm ci theo lockfile mới trước build FE. Backend không thêm package; triển khai dist + env như cũ nhưng cần chạy migration nếu DB chưa có MENU_ID và build/restart backend mới. Không chạy build trong tác vụ này theo quy tắc dự án.

## Kiểm chứng

- Đã đọc ALL_OBJECTS/ARGUMENTS/SOURCE, schema, xác nhận package VALID và proc đã đọc không có DML. Ngày 01/12/2026 cả hai chế độ: 133 dòng, tổng CUOC_TB_CHOT 16.672.743; 12 cột địa bàn/10 cột nhân viên.
- Service thực tế trên DB sau migration: catalog nhóm 2 chứa báo cáo 1, definition có bốn tham số riêng, run phải truyền reportId. Cả hai chế độ vẫn khớp số dòng/cột/tổng trên. Không ghi dữ liệu thuê bao hoặc lưu PII ra log/file.
- Backend 28 test (runtime/admin repository/SQL injection/read-only transaction), frontend 10 test (seed, ngày/định dạng/tổng, Excel 53 dòng, PDF thật/font, vào nhóm không gọi proc, đổi báo cáo đổi tham số/xóa kết quả, chống response cũ, chọn nguồn động và giữ cấu hình khi sửa). Type-check kiểm tra riêng FE/BE, không build.
- Đợt kiểm tra chọn nguồn động: 37 package, 546 chữ ký, 208 tương thích. Chạy proc mẫu qua OracleService thật với read-only transaction: hai chế độ vẫn 133 dòng, 12/10 cột, tổng 16.672.743. Không chạy các procedure khác chỉ vì có trong danh mục metadata.
- Chưa kiểm tra trực quan đầy đủ: công cụ browser/computer-use lỗi module. Backend localhost:3000 đang chạy dist/main cũ, cần build/restart theo quy trình người dùng rồi xem menu.
- npm audit từ vòng triển khai ban đầu không có finding pdfmake; có 7 finding hiện hữu ở dependency khác (1 critical Vite dev). Chưa nâng các package không liên quan; xử lý riêng, xem log audit.

Tham chiếu thư viện: [pdfmake client-side 0.1/0.2](https://pdfmake.github.io/docs/0.1/getting-started/client-side/).
