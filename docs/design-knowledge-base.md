# ResearchOS — Design Knowledge Base & UI Architecture Principles

> **Vai trò của tài liệu:** Cơ sở kiến thức thiết kế giao diện nội bộ của **ResearchOS**, quy chuẩn hóa các nguyên lý bố cục, phân cấp thị giác, typography, chuyển động, microcopy và kỹ thuật triển khai giao diện nghiên cứu khoa học.
>
> **Nguồn chuẩn tối cao (Single Source of Truth):**
> Toàn bộ thiết kế giao diện bắt buộc tuân thủ **Brand Guidelines (*Electric Poetry 2.0*)**, **Design System (Phase 03–06)**, **Sitemap**, **Screen Inventory (`M00–M06`)**, Database Schema và API Contracts của ResearchOS.

---

## 1. Năm Trụ cột Thẩm mỹ & Kỹ nghệ Giao diện ResearchOS

### 1.1. Mathematical Surrealism (Chủ nghĩa Siêu thực Toán học)
1. **100% Code-Drawn Scientific Graphics (Zero Stock Imagery):**
   - Không sử dụng ảnh chụp stock, minh họa rập khuôn hay emoji trang trí.
   - Mọi đồ họa (trang đăng nhập *Unfolding Book*, Hero Banner, Empty States, sơ đồ liên kết tri thức) được dựng trực tiếp bằng **SVG hình học hoặc HTML5 Canvas2D**: nét mảnh `1.25px–1.75px`, đường quỹ đạo elip, sóng giao thoa, lưới tọa độ mờ (`opacity: 0.07–0.12`) và mảng gạch chéo kỹ thuật `45°` (hatch pattern).
2. **Figure Numbering & Scholarly Captions:**
   - Các sơ đồ, bảng biểu hoặc mô hình trực quan sử dụng nhãn định danh dạng `FIG. 01 · ...` (`IBM Plex Mono`, `10px–11px`, chữ hoa, `letter-spacing: 0.1em`) kèm chú thích ngắn bên dưới đường kẻ `1px`.
3. **Kỹ thuật Đồ họa Hiệu năng Cao:**
   - Với Canvas2D động: giới hạn `devicePixelRatio <= 2`, đồng bộ kích thước bằng `ResizeObserver`, chỉ chạy vòng lặp vẽ khi nằm trong vùng nhìn thấy (`IntersectionObserver`), và tự động chuyển về khung hình tĩnh `t = 0` khi người dùng bật `prefers-reduced-motion: reduce`.

---

### 1.2. Spatial Editorial Minimalism (Tối giản Biên tập Không gian)
1. **Mặt bàn Sáng & Tờ giấy Nghiên cứu (Light-Table & Archival Sheet):**
   - Nền tổng thể `--brand-vapour` (`#F6FBFA` ở chế độ sáng, `#151525` ở chế độ *Deep Ink*) đóng vai trò mặt bàn tĩnh lặng.
   - Tờ nội dung chính dùng `--surface-elevated` (`#FFFFFF` / `#1B1B2D`) với viền mảnh `--border-subtle` (`1px`), hạn chế tối đa bóng đổ nặng.
2. **Quy tắc Tối đa Một Khung Tiêu điểm (One Focal Frame Rule):**
   - Mỗi màn hình chỉ có tối đa **một** thẻ tiêu điểm (`.ros-card-featured`) mang viền đậm `--border`.
   - Tất cả danh sách đề tài, ấn phẩm, tài nguyên, nhiệm vụ và biên bản sử dụng **Editorial Hairline List** (`.ros-hairline-row` phân tách bằng đường kẻ ngang `1px`), tránh đóng khung viền đen lặp lại cho từng dòng.
3. **Nhịp Đọc Chuẩn Học thuật & Đánh số Folio:**
   - Vùng văn bản đọc sâu (tóm tắt bài báo, câu hỏi nghiên cứu, phản biện, biên bản) giữ độ rộng dòng `60ch–68ch` (`max-w-2xl`), `line-height: 1.6–1.65`.
   - Đánh số thứ tự danh mục dạng hai chữ số `[01]`, `[02]` bằng `IBM Plex Mono` (`tabular-nums`) để tạo trật tự như ấn phẩm chuyên khảo.

---

### 1.3. Experimental Layout (Bố cục Thực nghiệm 2.5D & Đa vùng Công thái học)
1. **Giấu Biểu mẫu Tạo mới khỏi Mặt tiền (Progressive Form Concealment):**
   - Không bày sẵn nhiều form nhập liệu cố định trên màn hình chính.
   - Toàn bộ tác vụ tạo mới (`+ Đề tài mới`, `+ Nhóm mới`, `+ Thêm bài báo / DOI`, `+ Thêm tài nguyên`, `+ Mở Issue`, `+ Nhiệm vụ mới`, `+ Đặt lịch họp`) đặt trong **Slide-over Drawer** hoặc **Modal lệnh**, dành trọn không gian chính cho việc đọc, đối chiếu và ra quyết định.
2. **Asymmetric Split Workbench (`7 / 5` hoặc `5 / 7` trên lưới 12 cột):**
   - Cột danh mục và cột chi tiết/tổng hợp (như *Literature Matrix* ở `M01` hoặc *Notebook Preview & Luồng phản biện* ở `M02`) đặt song hành; bảng thanh tra bên phải bám dính (`sticky top-20`) trên màn hình lớn và xếp chồng gọn trên di động (`390x844`).
3. **Phân tầng Không gian 2.5D Tiết chế:**
   - Tầng 0: Nền chấm biên tập `.bg-editorial-dots`.
   - Tầng 1: Tờ nội dung nghiên cứu `.ros-card` phẳng, rõ nét.
   - Tầng 2: **Adaptive Dock** nổi ở cạnh dưới, **Command Palette (`Ctrl/Cmd + K`)** và **Slide-over Drawer** có lớp mờ nền `backdrop-blur` nhẹ.

---

### 1.4. Narrative Motion (Chuyển động Tự sự & Phản hồi Xúc giác)
1. **Hover-Reveal Row Actions (`140ms`):**
   - Các thao tác phụ trên từng dòng (Sao chép `DOI`, `BibTeX`, `Slug`, Thu hồi quyền, Mở liên kết gốc, Đổi nhanh trạng thái) ẩn khi nghỉ (`opacity: 0`) và hiện mượt trong `140ms` khi rê chuột hoặc focus bàn phím vào dòng đó (luôn hiện trên thiết bị cảm ứng `@media (hover: none)`).
2. **State-Driven CSS (`data-*` Attributes):**
   - Điều khiển trạng thái giao diện thông qua thuộc tính ngữ nghĩa (`data-active="true"`, `data-theme="dark"`) kết hợp CSS custom properties thay vì chèn chuỗi style động rời rạc.
3. **Phản hồi Tại chỗ Không Gây Xao nhãng (Inline Tactile Feedback):**
   - Hành động sao chép (`DOI`, `BibTeX`, `Slug`) báo `Copied` kèm dấu kiểm ngay tại nút bấm trong `2s`, hạn chế lạm dụng popup/toast cắt ngang luồng tư duy.
4. **Hỗ trợ Tuyệt đối `prefers-reduced-motion`:**
   - Khi hệ thống bật giảm chuyển động, mọi hiệu ứng dịch chuyển và thời lượng animation hạ xuống tức thì (`0.01ms`) trong khi giữ nguyên 100% chức năng.

---

### 1.5. Poetic Intelligence (Trí tuệ Thi ca — Typography, Màu sắc & Microcopy)
1. **Phân vai Ba Giọng Chữ (*Electric Poetry 2.0*):**
   - `Cormorant Garamond` (*Display & Editorial Voice*): Tiêu đề trang, tên bài báo khoa học, tiêu đề Empty State và thông điệp học thuật (`letter-spacing: -0.015em`, `line-height: 1.1–1.2`).
   - `Be Vietnam Pro` (*Functional & Vietnamese Reading Voice*): Văn bản thảo luận, mô tả đề tài, nhãn điều khiển, nút bấm.
   - `IBM Plex Mono` (*Technical & Traceability Voice*, `font-variant-numeric: tabular-nums`): Mã phân hệ (`M01`), `DOI`, `BibTeX`, mã `RES-01`, nhãn phiên bản `v1.0`, dấu thời gian, phím tắt `Ctrl K` và nhãn trạng thái.
2. **Tiết chế Bảng màu *Electric Poetry 2.0*:**
   - Dùng màu nguyên bản đậm (`#2A28AD` Electric Navy, `#5DEA90` Digital Mint, `#E23D8B` Intense Hot Pink, `#FBF09E` Electric Yellow) có chọn lọc cho nút hành động chính, trạng thái đang chọn trên Adaptive Dock và điểm nhấn đồ họa SVG.
   - Các badge/status pill lặp lại nhiều lần trong bảng sử dụng **Pastel Semantic Tints** (`.ros-pill-navy`, `.ros-pill-mint`, `.ros-pill-pink`, `.ros-pill-amber`, `.ros-pill-neutral` nền mờ `10%–20%`) để giao diện dày dữ liệu vẫn thoáng và sang.
3. **Microcopy Chuẩn Học thuật:**
   - Ngắn gọn, điềm tĩnh, chính xác như một bản tóm tắt bài báo khoa học (abstract); tránh câu cảm thán cường điệu, đồng thời luôn thể hiện minh bạch phạm vi quyền truy cập (ví dụ: phân biệt rõ tài nguyên nội bộ đề tài và tài nguyên đã chia sẻ với GVHD).

### 1.6. Open Canvas — Dòng thời gian theo ngữ cảnh (M00)
- Dùng chung nền matte, phân vùng bằng khoảng trắng và phân cấp chữ; không dựng vách ngăn giữa danh mục, timeline và thanh tra. Thanh tra xuất hiện khi chọn nút, đóng được bằng nút đóng hoặc Escape.
- Vai trò là góc nhìn theo quyền dự án đã trả về từ API. Dropdown chỉ liệt kê vai trò thực tế trong các đề tài truy cập được; chọn vai trò chuyển sang một đề tài tương ứng, không thay đổi quyền.
- Nút và đường nối dựa trên thực thể thật. Tài nguyên cấp đề tài nối với đề tài; liên kết nhiệm vụ chỉ hiện khi có trường liên kết cột mốc hoặc nhận xét nguồn. Không tự suy ra tài nguyên liên quan hay phiên bản từ tiêu đề nhiệm vụ.
- Điều phối nhóm theo thành viên và hạn nộp (hôm nay, 7 ngày, 30 ngày). Không biểu diễn khoảng làm việc, tải nguồn lực, phần trăm tiến độ hay số liệu giả khi hợp đồng API không cung cấp dữ liệu. 
- Đây là hướng triển khai M00; kiểm tra hình ảnh và hành vi trên dữ liệu thật trước khi áp dụng sang các phân hệ khác.
