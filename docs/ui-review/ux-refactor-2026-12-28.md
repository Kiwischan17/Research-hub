# ResearchOS — Báo cáo cải tổ trải nghiệm giao diện

**Ngày:** 28/12/2026 · **Nhánh:** `design/professional-ux-refactor` · **Nền:** `ee207a7` (Gravity: fix studio full-color characters).

## 1. Phạm vi và nguồn chuẩn

Đọc Master UI Design Specification v1.0, Master Sitemap Screen Inventory v1.0, Soft Matte UI Guide, quy tắc AGENTS.md, skill ResearchOS nội bộ và Design Knowledge Base. Bộ ZIP UI/UX Pro Max được kiểm tra đường dẫn, license MIT, nội dung SKILL.md, imports của script và chỉ chạy truy vấn tra cứu UX cục bộ. Không cài thêm package, không xuất design system thay thế branding, không đưa ZIP hay tài nguyên mẫu vào repository.

Tham khảo nguyên lý từ sản phẩm thực tế: [Linear — Display options](https://linear.app/docs/display-options), [Linear — Board layout](https://linear.app/docs/board-layout), [Zotero — Collections and tags](https://www.zotero.org/support/collections_and_tags); [NN/g — Recognition rather than recall](https://www.nngroup.com/articles/recognition-and-recall/); [W3C — WCAG 2.2 Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum). Chỉ tiếp thu nguyên lý, không sao chép UI.

Các ràng buộc giữ nguyên: 8 mã màu Electric Poetry 2.0, 3 font, 2 chế độ màu và token hiện có, hình học/mỹ thuật, mascot Kenney, 2.5D Studio, 5 điểm truy cập toàn cục, Dock theo ngữ cảnh, tất cả route, danh sách và các chế độ xem. Không chỉnh backend, API, DB, RLS/RBAC, điều kiện phân quyền, package, endpoint hoặc mô hình nghiệp vụ.

## 2. Audit → quyết định triển khai

| Phát hiện trong mã gốc | Hướng cải tổ đã triển khai | Mức |
|---|---|---|
| Rail chỉ biểu tượng; phải nhớ ý nghĩa | Nhãn tiếng Việt luôn hiển thị cho 5 đích, đích hiện tại có aria-current, tiêu đề My Space vẫn giữ | Cao |
| Dock nổi đè vùng cuộn, nhất là mobile | Giữ Dock nổi thấp, nhưng dành chỗ riêng trong khung; nội dung và focus không phải nằm sau Dock | Cao |
| Sidebar xếp chồng dài trên màn hình hẹp | Nút có tên rõ mở/thu gọn nhóm/đề tài, lọc thư viện, khu vực Studio; desktop vẫn hiển thị | Cao |
| Drawer/form modal chỉ có role hoặc nghe Escape toàn trang | Native dialog modal, trình duyệt cô lập nền, Escape, khôi phục focus; form và handler không thay | Cao |
| Tab chỉ đổi trạng thái nhưng thiếu cấu trúc tabpanel | Chuyển sang nhóm nút chọn với aria-pressed tương ứng; vẫn giữ mọi chế độ hiển thị | Cao |
| Tên mẫu 1A/3A, mã module, tiếng Anh kỹ thuật lọt tới giao diện | Giữ tên nghệ thuật/thuật ngữ cần thiết; đổi nhãn điều hướng, tiêu đề, nút, phản hồi tiếng Việt theo tác vụ | Cao |
| Mật độ tiêu đề, điều khiển và thẻ không nhất quán | Nhịp trang làm việc, chiều cao nút/input, viền, hàng, vùng cuộn và tiêu đề có chủ đích | Trung bình |
| Nhấn phím có thể kích hoạt điều hướng khi đang ở dialog | Bảo vệ phím tắt khi modal đang mở; thêm skip link, focus visible, giảm chuyển động | Cao |

## 3. Chín cụm thiết kế

- **My Space:** tiêu đề và giải thích ngắn; giữ sơ đồ, dây nối, góc nhìn, khoảng ngày, xem danh sách, chi tiết; dịch vai trò.
- **M00:** cây nhóm/đề tài thu gọn có nhãn trên mobile; biểu mẫu tạo nhóm, đề tài, mời tham gia dùng native dialog; giữ role, slug, điều kiện và handler.
- **M01:** tiêu đề Thư viện nghiên cứu, bộ lọc thu gọn mobile, thông tin PDF dễ hiểu, thao tác tra DOI/nhập thủ công, đọc song song, gallery/list/matrix cùng tồn tại.
- **M02:** giữ Studio và đồ họa, đổi Inspector/Output/Thread thành Chi tiết/Kết quả/Thảo luận; sidebar thu gọn, vẫn truy cập đủ phòng; giới hạn khu vực hiển thị mobile.
- **M03:** bố cục trang, tên view, hành động nhiệm vụ/cột mốc, nhãn hạn nộp, liên kết nội dung; giữ tổng quan/danh sách/Kanban/lịch trình/bảng và form.
- **M04:** lịch, giờ rảnh, biên bản, lịch trình; bỏ mã sample và thuật ngữ khó hiểu, giữ thao tác.
- **M05:** hộp thư/bản tin/cài đặt nhận tin; tên kênh, loại thông báo, bản tin theo quyền; bảng chi tiết mobile xếp dọc.
- **M06:** tìm kiếm nhanh/lớn, xem trước bằng bàn phím, danh sách và sơ đồ liên kết; giữ truy vấn, lịch sử, bộ lọc, nội dung gốc.
- **GVHD:** ngôn ngữ dễ hiểu về hỏi/đáp, quyết định, báo cáo; giữ điều kiện chia sẻ, bản nháp và xác nhận. Research Digest (M05) vẫn khác báo cáo GVHD.

## 4. Quy tắc UX writing cho Gravity

1. Tên chức năng = danh từ dễ hiểu; nút = động từ + đối tượng (Tạo đề tài, Mở tài liệu, Gửi lời mời).
2. Hạn chế tiếng Anh, mã nội bộ M00…M06 và mã sample trên UI; giữ thuật ngữ như DOI, PDF, Kanban, My Space khi cần.
3. Trạng thái trống: nói điều chưa có, gợi ý bước tiếp theo, không tạo dữ liệu minh họa giả; lỗi không được trình bày giống trạng thái trống.
4. Không hứa tính năng chưa có; không gọi bản tin tổng hợp là AI; ghi rõ giới hạn quyền truy cập và xác nhận chia sẻ.
5. Không viết đoạn dài khi một nhãn đủ; không bỏ thông tin pháp lý, bảo mật hoặc ghi công tài sản.
6. Không dịch giá trị enum, tên API, payload, mã định danh; chỉ đổi nhãn hiển thị.

## 5. Kiểm thử và giới hạn

- Build TypeScript + Vite bản nền và bản sửa: đạt. Cảnh báo bundle JS > 500 kB đã có từ bản nền, không thêm dependency.
- `node tests/ux_parity_static.mjs origin/main`: đạt. 15 tệp TSX, 97 tham chiếu researchApi/supabase.auth, 27 trình xử lý submit, 68 lời gọi mutation/invalidation có cùng biểu diễn mã nguồn. Route, token, API client, package, backend và hợp đồng được kiểm tra không thay đổi.
- Kiểm tra diff, 8 token và 3 font: đạt.
- Responsive 390×844/1440×900, Vapour/Deep Ink, thao tác bàn phím, 9 route: đã viết `tests/ux_browser_preview.py` phục vụ chạy với Playwright và sandbox, không kết nối API thật. **Chưa chạy được** vì container chỉ có wrapper Chromium, thiếu executable và Playwright browser cache. Do đó chưa xác nhận visual regression, screenshot mới, WCAG AA, thao tác chuột/cảm ứng hoặc tất cả luồng nghiệp vụ; không đánh dấu 123 màn hình trong inventory là đã nghiệm thu.
- Các phần chưa được thay đổi chủ ý: backend, security, logic ngày của digest, khả năng đồng bộ, QR/link mời, schema, chi tiết truy cập nguồn, biểu mẫu nghiệp vụ; những hạn chế đã có của bản gốc không được ngầm sửa trong đợt UX.
- Quyết định cần người dùng duyệt: dùng “Cá nhân” trên rail (tiêu đề My Space còn nguyên), nhãn tiếng Việt mới, Dock chiếm chỗ riêng thay vì che canvas, sidebar mobile đóng mặc định. Giữ nguyên thiết kế đã duyệt về cấu trúc và các chế độ xem, nhưng các tinh chỉnh này là đề xuất triển khai ở nhánh riêng.
- Không merge main, không cập nhật production, không có dữ liệu thật trong preview.

## 6. Cổng nghiệm thu trước khi merge (Gravity)

1. Chạy `npm ci && npm run build` tại apps/web, rồi test static.
2. Mở sandbox local, chạy browser test với Chromium có sẵn; chụp 9 màn hình ở desktop/mobile, cả hai theme. Kiểm tra nội dung dài và các trạng thái trống, loading, lỗi.
3. Test tạo nhóm/đề tài, thêm DOI/PDF, phiên bản tài nguyên/thảo luận, nhiệm vụ/checklist, đặt lịch/poll/biên bản, đánh dấu thông báo, tìm kiếm, duyệt/chia sẻ báo cáo trong môi trường thử nghiệm được cấp quyền.
4. Kiểm tra bàn phím, focus, tương phản thực tế, screen reader, zoom 200%, reduced motion; rà soát toàn bộ sổ kiểm kê so với hành vi thực tế.
5. Xin phê duyệt giao diện và báo cáo hồi quy, sau đó mới cân nhắc merge và production.
