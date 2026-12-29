# Threat Model — ResearchOS

## 1. Tài sản cần bảo vệ (Assets)

| Tài sản | Độ nhạy cảm | Nơi lưu trữ |
|---|---|---|
| Dữ liệu nghiên cứu riêng tư (`private` / `restricted` resources, deliverables) | Cao | PostgreSQL (`researchos.resources`), Supabase Storage (`researchos-private`), Google Drive |
| Ghi chú cá nhân & Thư viện cá nhân (`private_notes`, `personal` entries) | Cao | PostgreSQL (`researchos.library_entries`, `paper_private_notes`) |
| Google OAuth tokens (`access_token`, `refresh_token`) | Rất cao | PostgreSQL (`researchos.oauth_connections`, mã hóa Fernet) |
| JWT xác thực Supabase Auth & phiên người dùng | Cao | Trình duyệt (Supabase client) → Backend JWKS verification |
| Nhật ký kiểm toán & cấu hình hệ thống (`audit_logs`, `storage_configs`) | Trung bình–Cao | PostgreSQL (`researchos`) |

## 2. ranh giới tin cậy (Trust Boundaries)

1. **Trình duyệt (Untrusted Client) ↔ Vercel Static SPA**: người dùng có thể chỉnh sửa DOM, `localStorage` và request HTTP; mọi kiểm tra phân quyền trên Frontend chỉ mang tính UX, quyết định thực tế nằm tại Backend API.
2. **Internet ↔ FastAPI Backend (`apps/api`)**: xác thực Bearer JWT qua Supabase JWKS, giới hạn kích thước payload (`2 MiB`), rate limiting sliding-window, kiểm tra đầu vào SSRF/XSS/traversal.
3. **FastAPI Backend ↔ PostgreSQL / Supabase**: kết nối bằng role ít đặc quyền `researchos_api`, các role PostgREST (`anon`, `authenticated`, `PUBLIC`) bị thu hồi quyền hoàn toàn trên schema `researchos`.
4. **FastAPI Backend ↔ Bên thứ ba (Google OAuth/Drive, Crossref)**: state OAuth ký HMAC-SHA256 dùng một lần; DOI được kiểm tra regex nghiêm ngặt và không tự động theo redirect.

## 3. Phân tích mối đe dọa theo STRIDE

| Mối đe dọa | Nguy cơ thực tế trong ResearchOS | Biện pháp giảm thiểu đã triển khai |
|---|---|---|
| **Spoofing** (Giả mạo danh tính / OAuth) | Kẻ tấn công ép nạn nhân mở URL callback OAuth với `state` giả để gắn Google Drive của kẻ tấn công vào tài khoản nạn nhân. | Ký HMAC-SHA256 + `exp` + `nonce` dùng một lần (`create_signed_oauth_state` / `verify_signed_oauth_state`). |
| **Tampering** (Chèn mã / sửa dữ liệu chéo) | Upload file `.html`/`.svg`/`.exe`, path traversal `../`, chèn công thức CSV `=CMD(...)`, ghi đè version hoặc biên bản họp chéo đề tài. | Allowlist phần mở rộng + MIME, prefix UUID, chặn traversal, `sanitize_csv_cell`, kiểm tra `can_edit` và trigger DB `enforce_meeting_minute_same_project`. |
| **Repudiation** (Chối bỏ thao tác) | Thay đổi quyền thư viện, chia sẻ tài nguyên hoặc xóa thành viên không lưu vết. | Ghi `researchos.audit_logs` cho các thao tác tạo/sửa quyền, promote tài nguyên, quản lý thành viên. |
| **Information Disclosure** (Lộ dữ liệu) | BOLA qua M06 Global Search, `private_notes` bị trả về cho thành viên khác, `/openapi.json` hoặc traceback rò rỉ thông tin nội bộ, PostgREST `anon` đọc bảng mới từ migration 0003–0005. | Sửa `can_view_resource`, M06 SQL query, ẩn `private_notes`, catch-all `500` handler, tắt `/docs`/`/openapi.json` ở production, Migration `0006` bật RLS & thu hồi quyền. |
| **Denial of Service** (Quá tải / cạn kiệt tài nguyên) | Gửi payload JSON cực lớn hoặc spam endpoint Crossref/OAuth/API. | `SecurityHardeningMiddleware` giới hạn `2 MiB` body (`413`) và rate limit sliding-window (`429` + `Retry-After`). |
| **Elevation of Privilege** (Leo thang đặc quyền) | Member dùng endpoint giao việc để tự cấp quyền đọc tài nguyên `private` của người khác; Viewer vote khảo sát lịch; kích hoạt Local Sandbox ở production. | Yêu cầu `can_share` khi đính kèm tài nguyên hạn chế vào task; chặn `viewer` ở M04 poll; `isSandboxAllowed()` khóa cứng sandbox khi `VITE_APP_ENV=production`. |
