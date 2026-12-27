# ResearchOS — Design Knowledge Base (Living Reference)

> **Vai trò của tài liệu:** Cơ sở tri thức thiết kế giao diện riêng của **ResearchOS**, tổng hợp các nguyên lý thị giác, bố cục, chuyển động, microcopy và kỹ thuật triển khai được chắt lọc có chọn lọc từ thư viện tham khảo cục bộ `.local-refs/awesome-vibe-coding-websites`.
>
> **Thứ tự ưu tiên nguồn chuẩn (Single Source of Truth):**
> 1. **ResearchOS Official Baseline:** Brand Guidelines (*Electric Poetry 2.0*), Design System (Phase 03–06), Sitemap, Screen Inventory (`M00–M06`), Database Schema và API Contracts.
> 2. **ResearchOS Design Knowledge Base (`docs/design-knowledge-base.md`):** Nguyên lý sáng tạo giao diện mới — **tuyệt đối không sao chép nguyên mẫu (no template cloning)** và không tự ý thay đổi thương hiệu, chức năng, cơ sở dữ liệu hay API.

---

## 1. Giấy phép & Nguyên tắc Tham chiếu (License & Fair Use)

- **Nguồn thư viện tham chiếu cục bộ:** *Awesome Vibe Coding Websites* bởi VibeFather (`https://vibefather.ai`), lưu cục bộ ngoài Git tại `.local-refs/awesome-vibe-coding-websites/`.
- **Giấy phép tài liệu gốc (`DESIGN.md`, `prompt.md`):** [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/).
- **Quy tắc tuân thủ bắt buộc trong ResearchOS:**
  1. Không đẩy thư mục `.local-refs/` hoặc văn bản `prompt.md` / `DESIGN.md` của bên thứ ba lên kho mã nguồn công khai.
  2. Không quét/đọc hàng loạt toàn bộ kho mẫu trong một phiên làm việc; chỉ tra cứu chỉ mục `data/templates.json` và đọc chọn lọc 2–4 mẫu sát nhất với bài toán giao diện hiện tại.
  3. Chỉ trích xuất **nguyên lý thiết kế trừu tượng** (tỷ lệ lưới, nhịp điệu chữ, cơ chế tương tác, kỹ thuật Canvas/SVG) kèm ghi nhận nguồn tham chiếu, sau đó tái sáng tạo trên hệ token **Electric Poetry 2.0** và thư viện miễn phí chuẩn mở (`MIT`, `Apache-2.0`, `OFL-1.1`, `ISC`).

---

## 2. Năm Trụ cột Thẩm mỹ Cốt lõi của ResearchOS

### 2.1. Mathematical Surrealism (Chủ nghĩa Siêu thực Toán học)
*Nguồn đối chiếu chọn lọc:*
- `chladni-acoustic-plate-cymatics-lab` (*VibeFather, CC BY-NC 4.0*) — Hạt cát thạch anh kết tinh trên mặt phẳng dao động sóng âm `(n, m)`.
- `interactive-science-explainer` (*VibeFather, CC BY-NC 4.0*) — Đồ họa sóng giao thoa Canvas2D, mặt cắt kỹ thuật gạch chéo `45°` (hatch pattern) và đánh số hình học thuật `FIG. 01`.
- `spring-physics-bezier-motion-lab` (*VibeFather, CC BY-NC 4.0*) — Đường cong vector trên giấy kẻ ô kỹ thuật (drafting grid) cùng thông số đo đạc thời gian thực.

**Nguyên lý chuyển hóa cho ResearchOS:**
1. **Zero Stock Imagery — 100% Code-Drawn Diagrams:** Không dùng ảnh stock hay icon trang trí vô nghĩa. Mọi minh họa (Login *Unfolding Book*, Hero Banner, Empty States, Knowledge Graph preview) đều dựng bằng **SVG hình học hoặc HTML5 Canvas2D** với nét mảnh `1.25px–1.75px`, đường quỹ đạo elip, lưới tọa độ mờ (`opacity: 0.07–0.12`) và mảng cắt chéo `45°`.
2. **Figure Numbering & Scholarly Captions:** Mỗi khối minh họa hoặc biểu đồ trong không gian nghiên cứu có thể đi kèm nhãn моно `FIG. 01 · ...` (`IBM Plex Mono`, `10px–11px`, chữ hoa, `letter-spacing: 0.1em`) và chú thích nghiêng ngắn gọn bên dưới đường kẻ `1px`.
3. **Hiệu năng Đồ họa Toán học:** Nếu dùng Canvas2D động, bắt buộc giới hạn `devicePixelRatio <= 2`, cập nhật qua `ResizeObserver`, chỉ chạy `requestAnimationFrame` khi phần tử nằm trong khung nhìn (`IntersectionObserver`), và vẽ khung tĩnh `t = 0` khi người dùng bật `prefers-reduced-motion: reduce`.

---

### 2.2. Spatial Editorial Minimalism (Tối giản Biên tập Không gian)
*Nguồn đối chiếu chọn lọc:*
- `editorial-magazine-layout-studio` (*VibeFather, CC BY-NC 4.0*) — Bàn sáng biên tập (light-table workbench), lề giấy in học thuật, dấu căn lề (registration marks) và phân tách trang đôi.
- `academic-researcher-website` (*VibeFather, CC BY-NC 4.0*) — Danh mục công bố khoa học phân tách bằng đường kẻ mảnh `1px` (`py-4`), không nhốt từng mục vào hộp viền dày.
- `quantitative-researcher-dual-mode-cv` (*VibeFather, CC BY-NC 4.0*) — Tờ hồ sơ định lượng trung tâm (`max-w-[920px]`), hệ thống chữ Thụy Sĩ nghiêm cẩn, bảng số liệu sắc nét.

**Nguyên lý chuyển hóa cho ResearchOS:**
1. **Bàn sáng & Tờ giấy Nghiên cứu (Light-Table & Sheet Framing):** Nền trang `--brand-vapour` (`#F6FBFA`, hoặc `#151525` ở chế độ *Deep Ink*) đóng vai trò mặt bàn tĩnh lặng; tờ nội dung chính dùng `--surface-elevated` (`#FFFFFF` / `#1B1B2D`) với viền mảnh `--border-subtle` (`1px`).
2. **Quy tắc "Tối đa 1 Khung Tiêu điểm" (One Focal Frame Rule):** Mỗi màn hình chỉ dùng tối đa **một** khối `.ros-card-featured` có viền đậm `--border` và bóng đổ nhẹ. Toàn bộ danh sách bài báo, tài nguyên, nhiệm vụ, biên bản bên dưới sử dụng **Editorial Hairline List** (`.ros-hairline-row` ngăn cách bằng đường kẻ ngang `1px`) để mắt không bị ngộp bởi hàng chục hộp chữ nhật lồng nhau.
3. **Độ rộng Dòng đọc Chuẩn Học thuật:** Các vùng văn bản dài (tóm tắt bài báo, câu hỏi nghiên cứu, thảo luận phản biện, biên bản họp) giữ độ rộng dòng khoảng `60ch–68ch` (`max-w-2xl`) và chiều cao dòng `1.6–1.65` để đọc sâu không mỏi mắt.
4. **Đánh số Folio Biên tập:** Dùng số thứ tự hai chữ số dạng `[01]`, `[02]` bằng `IBM Plex Mono` (`tabular-nums`) ở đầu dòng ấn phẩm hoặc đề tài để tạo nhịp điệu danh mục tạp chí khoa học.

---

### 2.3. Experimental Layout (Bố cục Thực nghiệm 2.5D & Đa vùng Công thái học)
*Nguồn đối chiếu chọn lọc:*
- `physics-gesture-task-workspace` (*VibeFather, CC BY-NC 4.0*) — Không gian làm việc 3 vùng cân bằng (rail điều hướng + ngăn xếp trung tâm + studio tiêu điểm bên phải).
- `team-wiki-workspace-app` (*VibeFather, CC BY-NC 4.0*) — Thanh top bar mỏng `52px–56px` chứa breadcrumb ngữ cảnh + phím tắt `Ctrl/Cmd + K`, giấu công cụ phụ khỏi vùng soạn thảo.
- `editorial-magazine-layout-studio` (*VibeFather, CC BY-NC 4.0*) — Bảng thanh tra (Inspector) bám dính (`sticky`) song hành cùng trang đọc mở.

**Nguyên lý chuyển hóa cho ResearchOS:**
1. **Progressive Form Concealment (Giấu Form Nhập liệu khỏi Mặt tiền):** Không bày sẵn nhiều biểu mẫu tạo mới trên màn hình chính. Mọi tác vụ khởi tạo (`+ Đề tài mới`, `+ Thêm DOI`, `+ Thêm tài nguyên`, `+ Mở Issue`, `+ Nhiệm vụ mới`, `+ Đặt lịch họp`) phải đặt trong **Slide-over Drawer** hoặc **Modal lệnh**, nhường toàn bộ diện tích chính cho việc đọc, đối chiếu và ra quyết định.
2. **Asymmetric Split Workbench (`7 / 5` hoặc `5 / 7` trên lưới 12 cột):**
   - Trong `M01 Library`: cột trái (`7 col`) là danh mục ấn phẩm dạng hairline; cột phải (`5 col`, `sticky top-20`) là **Phiếu tổng quan Literature Matrix** mở song song để vừa lướt bài vừa đối chiếu gap/methodology.
   - Trong `M02 Workspace`: cột trái (`5 col`) là cây/danh sách tài nguyên; cột phải (`7 col`) là trình đọc Notebook `.ipynb` an toàn + luồng bình luận gắn chặt với mã phiên bản.
3. **Chiều sâu 2.5D Tiết chế:** Tạo lớp không gian bằng 3 tầng rõ rệt: (Tầng 0) Nền chấm biên tập `.bg-editorial-dots` → (Tầng 1) Tờ nội dung `.ros-card` phẳng sạch → (Tầng 2) **Adaptive Dock** nổi ở đáy màn hình, **Command Palette (`Ctrl/Cmd + K`)** và **Slide-over Drawer** có lớp mờ nền `backdrop-blur` nhẹ.

---

### 2.4. Narrative Motion (Chuyển động Tự sự & Phản hồi Xúc giác)
*Nguồn đối chiếu chọn lọc:*
- `spring-physics-bezier-motion-lab` (*VibeFather, CC BY-NC 4.0*) — Tương tác trực tiếp 60fps không giật, thông số phản hồi tức thời.
- `interactive-science-explainer` (*VibeFather, CC BY-NC 4.0*) — Chuyển trạng thái điều khiển bằng `data-attributes` (`data-active`, `data-step`) và đường cong `cubic-bezier(0.2, 0.7, 0.2, 1)`.
- `academic-researcher-website` & `team-wiki-workspace-app` (*VibeFather, CC BY-NC 4.0*) — Hover-reveal `140ms` cho nút thao tác dòng và phản hồi `Copied` tại chỗ trong `2s`.

**Nguyên lý chuyển hóa cho ResearchOS:**
1. **Hover-Reveal Row Actions (`140ms`):** Các nút thao tác phụ trên từng dòng (Copy `DOI`, Copy `BibTeX`, Copy `Slug`, Thu hồi quyền, Mở liên kết ngoài, Đổi nhanh trạng thái) ẩn ở trạng thái nghỉ (`opacity: 0`) và hiện mượt trong `140ms` khi rê chuột hoặc focus bàn phím vào dòng đó (trên màn hình cảm ứng `@media (hover: none)` luôn hiển thị rõ).
2. **State-Driven CSS (`data-*` Attributes):** Ưu tiên đổi trạng thái giao diện thông qua thuộc tính ngữ nghĩa như `data-active="true"`, `data-theme="dark"` kết hợp CSS transitions thay vì viết chuỗi style động phức tạp trong JS.
3. **Inline Tactile Confirmation:** Sao chép `DOI`, `BibTeX` hay `Slug` phản hồi ngay tại nút bấm (`Copied ✓` trong `2000ms`), không bắn popup/toast gây xao nhãng dòng suy nghĩ của người nghiên cứu.
4. **Bắt buộc Hỗ trợ `prefers-reduced-motion`:** Mọi hiệu ứng dịch chuyển/chuyển cảnh đều phải tắt tức thì (`0.01ms`) khi hệ điều hành yêu cầu giảm chuyển động, nhưng vẫn giữ nguyên đầy đủ khả năng tương tác.

---

### 2.5. Poetic Intelligence (Trí tuệ Thi ca — Typography & Microcopy)
*Nguồn đối chiếu chọn lọc:*
- `academic-researcher-website` (*VibeFather, CC BY-NC 4.0*) — *"Measured and exact, like a good abstract: plain statements about questions, methods and findings, no hype."*
- `interactive-science-explainer` (*VibeFather, CC BY-NC 4.0*) — *"Calm, precise, warm, like a good science-magazine feature. Short declarative sentences, no exclamation marks."*

**Nguyên lý chuyển hóa cho ResearchOS (Giữ nguyên bộ 3 Font Electric Poetry 2.0):**
1. **Phân vai Ba Giọng Chữ (Tri-Voice Typography):**
   - **Giọng Biên tập & Học thuật (`Cormorant Garamond`):** Tiêu đề trang, tên ấn phẩm khoa học trong danh mục, tiêu đề Empty State và thông điệp thương hiệu (*"There is beauty in understanding"*). Đặt `letter-spacing: -0.015em`, `line-height: 1.1–1.2`.
   - **Giọng Chức năng & Đọc hiểu (`Be Vietnam Pro`):** Nội dung thảo luận, câu hỏi nghiên cứu, nhãn biểu mẫu, nút hành động — tối ưu tuyệt đối cho dấu tiếng Việt.
   - **Giọng Kỹ thuật & Truy xuất (`IBM Plex Mono` với `font-variant-numeric: tabular-nums`):** Nhãn phân hệ (`M01 · RESEARCH LIBRARY`), mã `DOI`, đoạn `BibTeX`, mã `RES-01`, `v1.0`, dấu thời gian, phím tắt `Ctrl K`, và các pill trạng thái.
2. **Tiết chế Màu Nhấn (Color Restraint trên nền Electric Poetry 2.0):**
   - Giữ `--brand-electric-navy` (`#2A28AD`), `--brand-digital-mint` (`#5DEA90`), `--brand-intense-hot-pink` (`#E23D8B`) và `--brand-electric-yellow` (`#FBF09E`) làm điểm nhấn chiến lược (CTA chính, trạng thái active trên Adaptive Dock, chấm thông báo chưa đọc, điểm hội tụ trên đồ họa SVG).
   - Các nhãn phân loại/trạng thái lặp lại nhiều lần dùng **Pastel Semantic Tints** (`.ros-pill-navy`, `.ros-pill-mint`, `.ros-pill-pink`, `.ros-pill-amber`, `.ros-pill-neutral` với nền mờ `10%–20%`) để bảng dữ liệu nhiều thông tin vẫn êm mắt.
3. **Microcopy Chuẩn Học thuật:**
   - Viết câu khẳng định ngắn, rõ nghĩa, đúng thuật ngữ nghiên cứu (*"Ấn phẩm"*, *"Phiên bản bất biến"*, *"Khoảng trống nghiên cứu"*, *"Luồng phản biện"*, *"Phạm vi chia sẻ GVHD"*).
   - Tránh chấm than (`!`), tránh khẩu hiệu quảng cáo sáo rỗng, và luôn nói rõ trạng thái quyền hạn (ví dụ: nêu rõ khi nào tài nguyên chỉ hiển thị nội bộ đề tài và khi nào đã chia sẻ cho GVHD).

---

## 3. Quy trình 5 Bước Bắt buộc Trước Mỗi Nhiệm vụ Thiết kế UI

Mọi tác vụ thiết kế màn hình mới hoặc nâng cấp trải nghiệm trong ResearchOS đều thực hiện tuần tự qua skill `.agents/skills/researchos-ui-design/SKILL.md`:

1. **Tra cứu có mục tiêu:** Chạy `.agents/skills/researchos-ui-design/scripts/query_refs.py` trên `.local-refs/awesome-vibe-coding-websites/data/templates.json` theo từ khóa, `style` hoặc `type` phù hợp.
2. **Đọc chọn lọc (2–4 mẫu):** Chỉ mở `DESIGN.md`, `prompt.md` và thông tin bản trình diễn (`url` / `demos`) của vài mẫu tiêu biểu nhất.
3. **Phân tích cấu trúc:** Bóc tách bố cục lưới, phân cấp thị giác, nhịp chữ, microcopy, chuyển động, tương tác và kỹ thuật dựng (SVG/Canvas/CSS state).
4. **Cập nhật Tri thức:** Bổ sung nguyên lý mới có giá trị vào mục Nhật ký Mở rộng bên dưới kèm ghi nguồn `slug` + giấy phép `CC BY-NC 4.0`.
5. **Sáng tạo trên nền ResearchOS:** Vận dụng nguyên lý đã đúc kết để thiết kế giao diện nguyên bản tuân thủ 100% Brand Guidelines *Electric Poetry 2.0*, Sitemap và API hiện có.

---

## 4. Nhật ký Mở rộng Tri thức (Synthesis Log)

| Ngày | Hạng mục áp dụng trong ResearchOS | Mẫu tham chiếu chọn lọc (`CC BY-NC 4.0`, VibeFather) | Nguyên lý đúc kết & Vận dụng sáng tạo |
|---|---|---|---|
| 2026-12-27 | Nâng cấp nền tảng Editorial UI toàn hệ thống (`M00–M06`, `AppShell`, `EditorialPrimitives`) | `team-wiki-workspace-app`, `academic-researcher-website`, `editorial-magazine-layout-studio`, `interactive-science-explainer`, `chladni-acoustic-plate-cymatics-lab`, `physics-gesture-task-workspace`, `quantitative-researcher-dual-mode-cv`, `spring-physics-bezier-motion-lab` | Thay danh sách hộp viền dày bằng `1px` Hairline List + đánh số folio `[01]`; giấu toàn bộ form tạo mới vào `SlideDrawer`; thêm `Ctrl/Cmd + K` Command Palette; áp dụng Hover-reveal actions `140ms`, inline `CopyChip` (`DOI`/`BibTeX` 2s), Pastel Semantic Pills và Empty States SVG hình học theo đúng bảng màu Electric Poetry 2.0. |
