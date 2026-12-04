# BSC tập thể

## Phạm vi và nghiệp vụ đã chốt

- Màn `/bsc`, nối menu BSC trong `GLI_MENU` (menu hiện có URL `bsc`). Tất cả phòng, trung tâm, đơn vị có dữ liệu đều tham gia, không giới hạn 24 TTVT/VNPT và không triển khai cá nhân trong đợt này.
- Nguồn `NBH_CDS_NEW.TONGHOP_KQ_BSC_DV`, lọc theo `THANG`. KPI, trọng số, viễn cảnh và danh sách đơn vị thay đổi theo tháng; không hardcode bộ KPI hoặc số lượng KPI cần có.
- Tổng điểm đơn vị là tổng `DIEM_BSC` của các dòng KPI, không nhân `TRONG_SO` lần nữa, không tính lại `DIEM_DAT_DUOC` hoặc công thức chấm điểm. Giữ 0 khác thiếu dữ liệu. Không kiểm tra kỳ đã đủ KPI, không gắn nhãn tạm tính.
- Xếp hạng chung tất cả đơn vị theo tổng điểm giảm dần, kiểu RANK trong file mẫu: đồng điểm đồng hạng, ví dụ 1, 1, 3. Lọc khối/đơn vị/tìm kiếm chỉ thay phần đang xem, không tính lại hạng.
- Mỗi đơn vị dùng nguyên bộ KPI/trọng số của mình. Không cộng hay lấy trung bình BSC của TTVT và VNPT thành điểm địa bàn.
- Dòng trùng tháng/mã đơn vị/mã KPI/KPI_DB lấy lần cập nhật mới nhất. `TY_LE_THUC_HIEN` là text phần trăm, chuyển thành số phần trăm ở API; `TRONG_SO` là tỷ trọng thập phân, ví dụ 0.1 hiển thị 10%.

## Nguồn và luồng

- `GET /bsc/months`: `{ months: ['202610'] }`.
- `GET /bsc/units`: `{ units: [{ code, name, group }] }` từ `v_donvi_diaban`, gồm TTVT, VNPT và khối khác (các phòng/trung tâm); loại dòng tổng tỉnh và KXĐ. Danh mục độc lập với kết quả BSC tháng, hiện có 31 đơn vị, trong đó 7 đơn vị khối khác. Không tạo điểm hoặc hạng cho các đơn vị chỉ có trong danh mục.
- `POST /bsc/report`, body `{ "month": "2026-10" }`: JWT guard, DTO kiểm tra tháng, Oracle bind. Trả `{ month, rows, units, updatedAt }` trong response envelope chung.
- `rows`: order, unitCode, unitName, perspective, kpi, title, unit, weight, target, actual, rate, score, bscScore, category, updatedAt.
- `units`: code, name, group (TTVT/VNPT/OTHER theo tên nguồn), score, count, weight, rank, updatedAt. Tổng trọng số chỉ là số đang có, không được dùng làm điều kiện đủ dữ liệu. Điểm và hạng của các đơn vị có toàn bộ DIEM_BSC rỗng giữ null.
- Backend `modules/bsc`, frontend `api/bsc.api.ts`, `types/bsc.ts`, `views/BscView.vue`. Biểu đồ dùng wrapper `components/charts/BscRankingChart.vue`; bản đồ dùng `BscMapDialog.vue` và `TerritoryMapChart.vue`/ranh giới đã có.

## Giao diện

- Tham chiếu Giao ban v2 về bộ lọc, màu tiêu đề, font, bảng, shadow nhẹ, viền mờ, góc bo 5px; dùng component Vuetify. Chọn tháng bằng lịch Vuetify ở chế độ months (`ReportMonthPicker.vue`) trên trang và popup bản đồ, được chọn bất kỳ tháng/năm, không giới hạn theo danh sách tháng có dữ liệu. Mặc định tháng liền trước tháng hiện tại (tháng 1 chọn tháng 12 năm trước); đổi tháng tự tải, tháng rỗng giữ nguyên lựa chọn và báo chưa có dữ liệu, không tự quay về tháng gần nhất. Xóa dữ liệu cũ khi tải tháng mới để không hiển thị sai kỳ.
- Tổng quan có bảng công bố và biểu đồ điểm cùng chiều cao; tháng/khối/đơn vị/tìm kiếm cập nhật trực tiếp. Nhấn dòng/thanh mở chi tiết đơn vị; nút Tất cả đơn vị quay lại tổng quan.
- Select khối/đơn vị lấy hợp của danh mục và đơn vị có BSC, kể cả phòng ban chưa có kết quả trong tháng. Chọn đơn vị chưa có BSC hiện thông báo rõ, giữ lựa chọn khi tải lại/đổi tháng nếu vẫn có trong danh mục; không gán 0 hoặc đưa vào xếp hạng. Nhãn OTHER là “Khối khác”.
- Chi tiết nhóm KPI theo viễn cảnh, hiện mã/tên/ĐVT/trọng số/giao/thực hiện/tỷ lệ/điểm/điểm BSC. Lọc viễn cảnh/KPI chỉ lọc dòng chi tiết; tổng điểm ghi rõ tất cả KPI và vẫn giữ hạng chung. Select KPI chỉ hiện tên.
- Popup bản đồ có tháng và khối TTVT/VNPT; mỗi vùng hiển thị một khối, điểm và hạng chung, không cộng hai khối. Các phòng/trung tâm không có ranh giới vẫn đầy đủ trong bảng/biểu đồ. Hover chỉ đổi thông tin bên cạnh, không cập nhật lại cấu hình bản đồ.
- Màu theo hạng chung: Top 3 xanh dương, các hạng khác xanh lá, ba hạng cuối đỏ, thiếu điểm xám; không diễn giải là đạt/chưa đạt kế hoạch.

## Kiểm tra

- Nút **Tải xuống dữ liệu** màu xanh lá, icon Excel, đặt cạnh **Bản đồ địa bàn**. Xuất snapshot toàn bộ đơn vị của tháng đang xem, không giới hạn theo bộ lọc khối/đơn vị/tìm kiếm hoặc viễn cảnh/KPI.
- File `BSC_tap_the_YYYYMM.xlsx` gồm đúng hai sheet: **Tổng hợp xếp hạng** (TT, đơn vị, điểm BSC, xếp hạng chung, ghi chú) và **Chi tiết đơn vị** (nhóm theo đơn vị và viễn cảnh, trọng số, giao, thực hiện, tỷ lệ, điểm, điểm BSC). Bám bố cục bảng công bố và chi tiết của file mẫu, không xuất các sheet nguồn phụ trong mẫu.
- Giữ nguyên điểm/hạng từ báo cáo, không tính lại trọng số hoặc hạng theo bộ lọc. Đơn vị trong danh mục chưa có BSC để trống điểm/hạng, ghi **Chưa có dữ liệu**. Số liệu được ghi dưới dạng số, trọng số/tỷ lệ định dạng phần trăm; không biến ô thiếu thành 0. Không sửa file mẫu hay DB.
- ExcelJS chỉ tải khi nhấn xuất file. Kiểm tra xuất/đọc lại XLSX: `cd frontend` rồi `node --test tests/bsc-export.test.cjs`.

- Unit tests: cộng điểm có trọng số sẵn, KPI/đơn vị mới, nhóm OTHER, đồng hạng, null/0, precision, bind và DTO.
- Kiểm tra DB 04/12/2026: 24 dòng F2.1 tháng 10/2026, 24 đơn vị; tổng điểm và hạng đối chiếu với SUM/RANK độc lập, lọc khối giữ hạng chung, bản đồ có 12 vùng mỗi khối.
- Không thay đổi file Excel nguồn hay dữ liệu DB. Không chạy build sau tính năng theo quy tắc dự án.
