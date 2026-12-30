# Frontend — Vue3 + Vuetify3 Conventions

## Đồng nhất thiết kế giữa các màn hình (bắt buộc)

- Trước khi thiết kế hoặc sửa màn hình, đọc và tham chiếu màn hình tương tự đã được người dùng chấp nhận. Trong Giao ban v2, tab Doanh thu thực hiện/Duy trì là mẫu về bố cục và trình bày.
- Giữ thống nhất thứ tự/bố trí bộ lọc, tiêu đề, thẻ số liệu, khoảng cách, font chữ, căn chữ/căn số, nhóm cột, màu hover/dòng được chọn, viền, shadow và bo góc. Biểu đồ dùng chung phong cách trục, nhãn, chú thích, tooltip và màu dịch vụ/xếp hạng; bản đồ dùng chung bố cục popup, bộ lọc, thông tin địa bàn và bảng xếp hạng.
- Tái sử dụng component, theme, utility và cách tương tác hiện có; không tự thiết kế lại một kiểu khác cho mỗi tab. Có thể chọn loại biểu đồ phù hợp dữ liệu nhưng phải giữ phong cách chung.
- Nếu chưa rõ yêu cầu hiển thị, luồng tương tác hoặc ý nghĩa số liệu, phải hỏi lại ngay và nêu rõ điểm chưa rõ; không tự đoán nghiệp vụ để hoàn thành giao diện.

## Quy tắc ưu tiên Vuetify (bắt buộc)

- Trước khi tạo một UI element/component mới, phải kiểm tra Vuetify 3 đã có component tương ứng hay chưa.
- Nếu Vuetify đã có thì dùng trực tiếp component của Vuetify và cấu hình bằng `props`, `slots`, theme hoặc utility classes; không tự viết lại bằng HTML/CSS/JavaScript.
- Quy tắc này áp dụng cho button, input, select, checkbox, dialog, menu, navigation drawer, app bar, table, tabs, expansion panel, alert, snackbar, tooltip, avatar, pagination, loading và các element phổ biến khác.
- Chỉ tạo component riêng khi đó là component nghiệp vụ của dự án hoặc Vuetify không đáp ứng được yêu cầu. Nếu cần tái sử dụng cấu hình, ưu tiên viết wrapper mỏng bao quanh component Vuetify.
- Không tự dựng lại hành vi Vuetify đã xử lý sẵn như focus, keyboard navigation, accessibility, responsive, loading, disabled và validation.
- Khi chỉnh sửa màn hình cũ, nếu gặp element tự viết có component Vuetify tương đương thì ưu tiên chuyển sang Vuetify trong phạm vi thay đổi hiện tại.

## Stack

- Vue 3 (`<script setup>` + Composition API — không dùng Options API cho code mới).
- Vuetify 3 làm UI component library (layout, form, table, navigation).
- Pinia cho state management (không dùng Vuex).
- Axios cho gọi API, có 1 instance dùng chung.
- Apache ECharts (qua `vue-echarts` hoặc wrapper tự viết — xem file `05-charts-echarts.md`).
- Vue Router cho điều hướng, kèm route guard kiểm tra đăng nhập (SSO) và phân quyền theo role.

## Cấu trúc component

- **views/**: 1 trang dashboard = 1 view, layout tổng thể + bố trí các widget/chart.
- **components/widgets/**: các khối tái sử dụng như KPI card, filter bar, bảng dữ liệu.
- **components/charts/**: wrapper cho từng loại chart (LineChart.vue, BarChart.vue, PieChart.vue...), nhận `props`
  là data đã chuẩn hoá, tự dựng `option` ECharts bên trong — view không tự viết option ECharts trực tiếp.

## API layer

```ts
// api/http.ts
import axios from 'axios';
import { useAuthStore } from '@/stores/auth.store';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 15000,
});

http.interceptors.request.use((config) => {
  const auth = useAuthStore();
  if (auth.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  return config;
});

http.interceptors.response.use(
  (res) => res.data,
  (err) => {
    if (err.response?.status === 401) {
      // điều hướng về trang login SSO
    }
    return Promise.reject(err);
  },
);
```

```ts
// api/dashboard.api.ts
import { http } from './http';

export const dashboardApi = {
  getRevenueSummary: (params: { fromDate: string; toDate: string; departmentCode?: string }) =>
    http.get('/dashboard/revenue-summary', { params }),
};
```

## State management (Pinia)

- Store nên tách theo domain (`dashboard.store.ts`, `auth.store.ts`), không gom mọi thứ vào 1 store lớn.
- Store chịu trách nhiệm gọi API layer, giữ state `loading`, `error`, `data` — component chỉ đọc state, không tự
  gọi axios trực tiếp trong component (trừ trường hợp đơn giản, dùng composable).

```ts
// stores/dashboard.store.ts
export const useDashboardStore = defineStore('dashboard', {
  state: () => ({
    revenueSummary: null as RevenueSummary | null,
    loading: false,
    error: null as string | null,
  }),
  actions: {
    async fetchRevenueSummary(filter: DashboardFilter) {
      this.loading = true;
      this.error = null;
      try {
        const res = await dashboardApi.getRevenueSummary(filter);
        this.revenueSummary = res.data;
      } catch (e: any) {
        this.error = e?.response?.data?.message ?? 'Có lỗi xảy ra';
      } finally {
        this.loading = false;
      }
    },
  },
});
```

## Vuetify — quy ước UI

- Mặc định sử dụng component Vuetify thay vì HTML element tự tạo cho các thành phần tương tác và bố cục mà Vuetify đã hỗ trợ.
- Dùng hệ thống layout của Vuetify (`v-container`, `v-row`, `v-col`) để dashboard responsive tốt trên nhiều màn hình.
- Dùng `v-card` làm khung chuẩn cho mỗi widget/chart, tiêu đề rõ ràng, có slot cho filter riêng nếu cần.
- Bo góc các khối bọc (card, bảng, panel, popup, khung bản đồ và thông tin) thống nhất **5px**, dùng token `--app-panel-radius` trong `src/style.css`. Không tăng bo góc riêng ở từng màn hình.
- Biểu đồ cơ cấu doanh thu giao ban v2 dùng màu theo dịch vụ từ `src/utils/kpi-service-color.ts`, không theo vị trí KPI: Fiber cam, MyTV/MyTVFIX đỏ hồng, Mesh tím, Camera/CAM xanh dương, Internet trực tiếp xanh ngọc, CNTT xanh lá, TSL tím hồng. Giữ cùng mã màu giữa tab thực hiện, duy trì và PTM; chú thích dùng đúng màu của lát biểu đồ. Màu đánh giá hoàn thành/xếp hạng vẫn theo quy tắc nghiệp vụ riêng.
- Các khối bao ngoài (khung biểu đồ, bảng, bản đồ, panel thông tin hoặc xếp hạng) phải có shadow nhẹ để tạo chiều sâu, đi cùng viền mờ và góc bo thống nhất. Áp dụng cho cả trang và popup, kiểm tra độ tương phản ở theme sáng/tối. Mẫu shadow: `0 2px 5px rgba(18,48,70,.05), 0 8px 22px rgba(18,48,70,.10)`; viền dùng `rgba(var(--v-border-color),.12)`. Không chồng nhiều lớp shadow đậm lên các ô nhỏ bên trong cùng khối.
- Theme màu: định nghĩa 1 lần trong `plugins/vuetify.ts` (light/dark nếu cần), không hardcode màu trong từng component
  — để đồng bộ với màu dùng trong ECharts.
- Loading state: dùng `v-skeleton-loader` hoặc `v-progress-circular` khi store đang `loading`.
- Table dữ liệu lớn: dùng `v-data-table` (server-side paging nếu dữ liệu nhiều, gọi API phân trang).
- Bảng tab PSC/Thu nợ giao ban v2 tham chiếu bố cục tab Thực hiện/Duy trì: tách STT (50px), Mã KPI (110px), Tên KPI (280px), cố định ba cột khi cuộn ngang; tiêu đề căn giữa, tên/mã căn trái, số căn phải và dùng tabular numbers. Bảng chi tiết có tiêu đề nhóm hai tầng, phân cách nhẹ giữa nhóm; màu zebra, hover và dòng KPI được chọn đồng nhất giữa các tab.
- Tab Thực hiện/Duy trì ghép địa bàn giữa các KPI theo tên chuẩn hóa (bỏ tiền tố VNPT/TTVT/Trung tâm Viễn thông), qua `utils/kpi-v2-territory.ts` tại API adapter. Không dùng chung mã nguồn `237.3xx`/`237.7xx` để ghép cột vì hai bộ mã có thể khác nhau cho cùng địa bàn. `unitCode` ở lớp hiển thị dùng định danh địa bàn ổn định, `sourceUnitCode` giữ nguyên mã DB theo từng KPI và được dùng khi gọi lịch sử tháng. Báo cáo sản lượng dùng cùng định danh để bộ lọc địa bàn đồng nhất; không cộng hay thay đổi giá trị số, không áp dụng chuyển đổi này cho PTM/PSC/Thu nợ.

## Filter dùng chung

- Báo cáo Viễn thông tỉnh tab PTM: hai biểu đồ tròn dùng cùng vùng tiêu đề cao 64px và khung hình 285px để ngang tâm, cùng kích thước. Chú thích dịch vụ rút gọn Fiber/MyTV/Camera/Mesh nhưng giữ tên KPI đầy đủ trong dữ liệu và tooltip. Thanh tiến độ năm dùng nền đến 100%, độ dài thanh dừng ở 100%; nhãn và tooltip luôn giữ tỷ lệ thực tế, thêm “Vượt” khi lớn hơn 100%. Không lấy giá trị đã giới hạn để tính số liệu báo cáo. Các tab doanh thu khác giữ cách thể hiện hiện có.

- Xây `FilterBar.vue` tái sử dụng cho các dashboard (khoảng ngày, phòng ban...), emit sự kiện `@apply` để view
  gọi store fetch lại dữ liệu — tránh mỗi dashboard tự viết logic filter riêng.

## Quy ước đặt tên

- Không dùng tiền tố class CSS `ad-`, `ads-` hoặc tên giống vị trí quảng cáo cho khung nghiệp vụ. Bộ lọc quảng cáo có thể tự ẩn các class như `ad-content`, `ad-panel`, `ad-heading`, làm màn hình trắng và biểu đồ có kích thước 0. Màn hình tấn công–phòng thủ dùng tiền tố `tcpt-`.

- Component: PascalCase (`RevenueChart.vue`).
- Composable: `useXxx.ts`.
- Store: `xxx.store.ts`.
- API module: `xxx.api.ts`.
