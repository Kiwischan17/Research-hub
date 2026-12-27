# ResearchOS — UI Benchmark v1.0 (chờ duyệt)

Hai màn hình Login và My Space, nằm độc lập tại `ui-benchmark/`; không import app chính, API, Supabase hay database. Tất cả nội dung là dữ liệu hư cấu, nút đăng nhập chỉ chuyển màn hình, không nhận mật khẩu thật.

## Chạy
```bash
cd ui-benchmark
npm install
npm run dev
# Mở địa chỉ local Vite in ra. Login mặc định, #space mở My Space.
npm run build
npm run preview
```

## Chuẩn mỹ thuật
- Electric Poetry 2.0: #2A28AD #5DEA90 #E23D8B #222174 #45214D #FBF09E #F6FBFA #151525. Các màu bổ trợ chức năng (muted/line) tách riêng.
- Cormorant Garamond (display), Be Vietnam Pro (thao tác và nội dung), IBM Plex Mono (thời gian). Fontsource tự phục vụ Latin + Vietnamese; không gọi Google Fonts runtime. Material Design SVG dạng outlined.
- Login Editorial Split: artwork sách mở, cầu thang phi thực và dải liên tục tượng trưng cho sự khám phá. My Space: một phiên bản thu gọn của cùng chủ thể tạo tính liên tục từ đăng nhập sang làm việc; không có vật thể giả ngẫu nhiên. Artwork WebP nguyên bản do AI tạo cho benchmark, chưa phải tài sản thương hiệu chính thức.
- My Space Daily Edition: một hero, danh sách công việc, lịch, đề tài; không phần trăm chung, không xếp hạng. Dock trái desktop, đáy mobile. Chất thơ ở lời chào, thao tác dùng tiếng Việt ngắn; không nhãn kỹ thuật, mã module hoặc khẩu hiệu lặp.
- Guided Atmosphere: Sáng tạo (mặc định thử nghiệm), Tập trung, Ấm áp, Tối giản. Người dùng đổi từ avatar; không đổi dữ liệu/quyền. Reduced motion và chuyển động mở sách 650 ms (reveal, không 3D thực), không delay form, không âm thanh.
- Tên ResearchOS tiếp tục dùng như tên tạm, không tạo logo.

## Chức năng minh họa
Login bằng tài khoản cố định không gửi dữ liệu; hiện/ẩn mật khẩu; đổi trang; hộp thoại tài liệu, việc, lịch, thông báo; tìm và lọc danh sách cục bộ; đánh dấu/hoàn tác task; đổi 4 bầu không khí. Không tích hợp tính năng thật.

## Kiểm thử
- npm run build: TypeScript + Vite, pass với node_modules sẵn có tại môi trường thiết kế (Vite 8, TypeScript 7); package.json dự kiến dùng Vite 6/TS5 theo repo, chưa cài sạch từ registry tại môi trường hạn chế mạng.
- Có script Playwright `tests/smoke.py` (Python Playwright + Chromium, Vite chạy cổng 4179 bằng `npm run dev -- --port 4179`); cần chạy trên máy có Chromium: `mkdir -p review && python tests/smoke.py`. Chromium tại môi trường thiết kế thiếu binary; trình duyệt cloud không truy cập loopback của môi trường này. Chưa xác nhận ảnh render, responsive, keyboard và tương phản toàn trang. Không tuyên bố đạt WCAG.
- Không deploy, không merge main, không đổi database, không thay API, không thêm dịch vụ trả phí.

## Gravity: chỉ tích hợp sau khi chủ dự án duyệt
1. Giữ nguyên mã màu, font và nội dung đã khóa. Dùng benchmark này làm mẫu nhìn trực tiếp, không bê ảnh tham chiếu bên ngoài.
2. Tách shell, theme tokens, LoginView, MySpaceView và các primitive CSS. Lấy dữ liệu từ API/Auth đang có thay cho fixtures. Không dùng bản login giả làm xác thực.
3. Dùng các trạng thái loading/error/empty thật; không đoán dữ liệu và không thay hợp đồng API.
4. Kiểm tra visual diff desktop/mobile, reduced motion, keyboard, focus, độ tương phản, lưới và glyph tiếng Việt trước PR. Không tự merge.
