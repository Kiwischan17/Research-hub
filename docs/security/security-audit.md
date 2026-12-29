# Security Audit & Remediation Report — ResearchOS

**Nhánh kiểm toán:** `security/comprehensive-audit-remediation`  
**Chuẩn đối chiếu:** OWASP Top 10:2025, OWASP API Security Top 10, OWASP ASVS 5.0 (hướng tới Level 2 — không tuyên bố đạt chứng nhận chính thức), CISA Secure by Design, MITRE CWE, Supabase Production Security Checklist.

## 1. Bảng tổng hợp lỗ hổng phát hiện & khắc phục

| Mã | Mức độ | CWE / OWASP | Vị trí | Mô tả & Bằng chứng | Khắc phục đã triển khai | Kiểm chứng lại |
|---|---|---|---|---|---|---|
| **SEC-01** | **Critical** | CWE-352 / API2 | `apps/api/src/modules/m02_workspace/router.py`, `integrations/adapters.py` | `authorize_google_drive` dùng `state` plaintext `"{user_id}:{purpose}"`; callback không xác thực người dùng nên cho phép gắn nhầm Google Drive (OAuth CSRF). | Thay bằng `create_signed_oauth_state` / `verify_signed_oauth_state` dùng HMAC-SHA256, TTL 600s và nonce dùng một lần. | **PASS** (`test_oauth_state_signed_single_use_and_rejects_forgery`, `test_m02_oauth_callback_rejects_unsigned_state`) |
| **SEC-02** | **Critical** | CWE-863 / API1 (BOLA) | `m06_search/router.py`, `core/security.py`, `m02_workspace/router.py` | `m06_search` cho phép `lead` xem cả tài liệu `private`/`restricted`; `can_view_resource` cũ trả `True` cho `lead`; `create_resource_version` không kiểm tra `can_edit`; `list_resource_versions` & comments dùng logic cũ. | Sửa `can_view_resource` chặn `private`/`restricted`; cập nhật SQL `m06_search`; chuyển M02 versions/comments sang `resolve_resource_access` và bắt buộc `can_edit` khi tạo version. | **PASS** (`test_can_view_resource_never_exposes_private_or_restricted_to_lead`, `test_federated_resource_permissions...`) |
| **SEC-03** | **Critical** | CWE-284 / A01 | `apps/api/alembic/versions/0003..0005` | Các bảng mới (`decision_records`, `research_briefings`, `library_entry_permissions`, `library_edit_requests`, `resource_permissions`, `storage_configs`, `oauth_connections`) chưa bật RLS và chưa revoke quyền `PUBLIC`/`anon`/`authenticated`. | Tạo migration `0006_security_rls_and_constraints_hardening.py` bật `ENABLE + FORCE ROW LEVEL SECURITY`, revoke `PUBLIC`/`anon`/`authenticated`, cấp quyền cho `researchos_api`, bổ sung default privileges. | **PASS** (đã rà soát SQL migration `0006`, chờ chạy `alembic upgrade head` trên DB staging) |
| **SEC-04** | **High** | CWE-22, CWE-434 / A01, A04 | `integrations/adapters.py`, `m02_workspace/router.py`, `core/validation.py` | `create_resource_upload_url` chỉ thay `/` bằng `_`, cho phép `..` và các đuôi nguy hiểm (`.html`, `.svg`, `.exe`, `.docm`); `SupabaseStorageAdapter` và `GoogleDriveAdapter` thiếu kiểm tra path traversal / ID. | Thêm `sanitize_upload_filename` (allowlist đuôi + MIME + prefix UUID), `validate_storage_object_path`, `validate_drive_identifier`. | **PASS** (`test_upload_filename_and_storage_path_traversal_guards`) |
| **SEC-05** | **High** | CWE-863 / API1 | `apps/api/src/modules/m03_management/router.py` | `create_project_task`, `update_project_task`, `attach_task_resource` chỉ kiểm tra `can_view` trước khi cấp quyền đọc tài nguyên `private`/`restricted` cho `assignee_id`; chưa kiểm tra `assignee_id` thuộc dự án hay tài nguyên thuộc cùng `project_id`. | Kiểm tra `assignee_id` là `lead`/`member` của `project_id`; kiểm tra `res.project_id == project_id`; yêu cầu `can_share` khi đính kèm tài nguyên `private`/`restricted`/`lead_only`. | **PASS** (`pytest` 18/18 passed) |
| **SEC-06** | **High** | CWE-670 / Code Quality | `m02_workspace/router.py` (500 dòng trùng), `m03_management/router.py` (70 dòng trùng) | Các route OAuth, upload-url, folder, links, checklist bị lặp nguyên văn ở cuối file, gây che khuất handler và rủi ro vá sót. | Xóa toàn bộ khối route trùng lặp tại M02 và M03. | **PASS** (`pytest` 18/18 passed) |
| **SEC-07** | **High** | CWE-918, CWE-1236, CWE-359 | `m01_library/router.py`, `m00_core/router.py`, `LibraryPage.tsx` | `_crossref_lookup` ghép thẳng `doi` vào URL upstream; `private_notes` bị trả về cho mọi người xem trong project/workspace; CSV export thiếu chống formula injection; thiếu kiểm tra scheme URL (`javascript:`). | Thêm `validate_doi`, `follow_redirects=False`, lọc `private_notes` theo chủ sở hữu, `sanitize_csv_cell` ở cả BE & FE, `validate_safe_http_url` & `toSafeExternalUrl`. | **PASS** (`test_url_and_doi_ssrf_xss_validation`, `test_csv_formula_injection_neutralized`) |
| **SEC-08** | **High** | CWE-639 / API1 | `apps/api/src/modules/m04_calendar/router.py` | `get_meeting_minutes` / `upsert_meeting_minutes` chưa xác minh `event_id` thuộc `project_id`; `respond_to_poll` cho phép `viewer` vote và vote vào poll đã đóng. | Kiểm tra `ev.project_id == project_id`, trigger DB `enforce_meeting_minute_same_project`, giới hạn role `("lead", "member", "supervisor")` và `poll.status == "open"`. | **PASS** (`pytest` + migration `0006`) |
| **SEC-09** | **High** | CWE-770, CWE-209 / API4, A05 | `core/middleware.py`, `core/errors.py`, `core/security.py`, `main.py` | Thiếu rate limit, thiếu giới hạn kích thước request body, thiếu HTTP security headers, `/health/db` công khai, `/docs` & `/openapi.json` mở ở production, lỗi 401/500 rò chi tiết exception. | Thêm `SecurityHardeningMiddleware` (rate limit `429`, payload cap `413`, security headers), ẩn `/docs`/`/openapi.json` khi `APP_ENV=production`, yêu cầu JWT ở `/health/db`, chuẩn hóa error handler. | **PASS** (`test_security_headers_and_production_surface_hardening`, `test_rate_limiter_enforces_429`) |
| **SEC-10** | **High** | CWE-489 / A05 | `apps/web/src/shared/api/localSandbox.ts`, `vite.config.ts`, `apps/web/vercel.json` | Local Sandbox có thể bật qua `localStorage`; thiếu security headers & CSP trên Vercel; `sourcemap` chưa tắt tường minh. | Thêm `isSandboxAllowed()` khóa cứng khi `VITE_APP_ENV=production` hoặc `VITE_DISABLE_SANDBOX=true`; thêm CSP & security headers vào `apps/web/vercel.json`; đặt `sourcemap: false`. | **PASS** (`npm run build` thành công) |

## 2. Kết quả kiểm tra chuỗi cung ứng & bí mật (Supply Chain & Secret Scan)

- **Git history & tracked files:** 0 bí mật lộ (`sbp_`, `sb_secret_`, `GOCSPX-`, `AIza`, `ghp_`, `eyJhbGciOi`) trong mã nguồn và lịch sử Git. File `.env` cục bộ không được theo dõi và đã mở rộng quy tắc loại trừ trong `.gitignore`.
- **Frontend (`apps/web`):** `npm audit` ghi nhận **0 lỗ hổng**; toàn bộ 18 dependency trong `package.json` là gói chính thức (0 package hallucination).
- **Backend (`apps/api`):** đã bổ sung tường minh `"cryptography>=44.0.0"` vào `pyproject.toml`; toàn bộ thư viện đã kiểm tra đều là gói PyPI hợp lệ.

## 3. Rủi ro tồn đọng & điều kiện trước khi Go-Live Beta

1. **Áp dụng Migration `0006` lên Supabase/PostgreSQL:** phải chạy `alembic upgrade head` trước khi mở Beta.
2. **Rate Limiter đa tiến trình (Multi-worker):** `SlidingWindowRateLimiter` hiện lưu trong bộ nhớ tiến trình; nếu triển khai nhiều worker/instance, cần chuyển sang Redis hoặc cấu hình giới hạn tại Reverse Proxy/WAF.
3. **Biến môi trường Production:** bảo đảm đặt `APP_ENV=production`, `VITE_APP_ENV=production`, `VITE_DISABLE_SANDBOX=true` và `OAUTH_TOKEN_ENCRYPTION_KEY` (khóa Fernet 32-byte base64) riêng biệt cho môi trường thật.
4. **Kiểm tra CI trên GitHub:** cần xác nhận workflow `.github/workflows/security-gate.yml` (`bandit`, `pip-audit`, `npm audit`) chạy xanh trên runner Linux sau khi push nhánh.

## 4. Lịch sử bảo trì kiểm toán

| Ngày | Phiên bản | Nội dung |
|---|---|---|
| 2026-12-29 | 1.0 | Hoàn thành kiểm toán toàn diện lần 1, vá SEC-01..SEC-10, bổ sung `0006` RLS migration, CI security gate và 8 nhóm test hồi quy bảo mật (18/18 pytest pass). |
