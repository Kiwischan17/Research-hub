# POEL — Security Audit Report (Release Readiness)

**Nhánh kiểm định:** `audit/poel-release-readiness` (từ `main` commit `8c3be3d`)  
**Môi trường kiểm tra:**
- Frontend: `https://poel-lab.vercel.app` (`dpl_9RTqf8GWuvSQXmbgjGQH1Fia8esK`)
- Backend: `https://poel-lab-api.vercel.app` (`dpl_EtyReWsCBD1QWpgCdKN6XsHNfJ4o`)
- Database: Supabase PostgreSQL (`researchos` schema, migration `0006_security_rls_hardening`)

---

## 1. Bảng kết quả kiểm định theo hạng mục

| Hạng mục | Trạng thái | Mức độ | Bằng chứng kiểm chứng | Phương án xử lý / Ghi chú |
|---|---|---|---|---|
| **1.1 Google Safe Browsing — Điều tra commit/deployment cũ** | **PASS** | High | Truy xuất commit `704a3dbd` / `dpl_G43yipj2roEEJoCJoGLhhvEt95DF` (`researchos-web-beta-git-design-my-space-toolkit-kiwichan-17.vercel.app`). | Xem chi tiết trong `INCIDENT_REVIEW.md`. |
| **1.2 Tên miền cũ bị gỡ & không phục vụ nội dung công khai** | **PARTIAL / PASS (Gated)** | Medium | `researchos-web-beta.vercel.app` → **`404`**. Tuy nhiên `researchos-web-beta-git-design-my-space-toolkit-kiwichan-17.vercel.app` trả **`302` → `vercel.com/sso-api`** (không phục vụ nội dung công khai, nhưng alias nhánh git vẫn tồn tại). | Để trả `404` hoàn toàn, xóa các preview deployment cũ của nhánh `design/my-space-toolkit` trên Vercel Dashboard sau khi nghiệm thu. |
| **2.1 Rò rỉ Secret, API Key, Token** | **PASS** | Critical | Kiểm tra Git history & tracked files: `0` secret lộ; `dist/` tắt `sourcemap`; lỗi `401`/`500` không rò traceback hay secret. | Duy trì quy tắc không đưa `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY` vào `VITE_*`. |
| **2.2 XSS, SQLi, CSRF, SSRF** | **PASS** | Critical | `LoginPage.tsx` không còn form mật khẩu; URL/DOI/Upload qua `validation.py` & `safeUrl.ts`; OAuth state ký HMAC-SHA256 dùng 1 lần (`test_security_audit_regressions.py` + test thực tế `forged_oauth_state` → `400`). | Tiếp tục duy trì unit test hồi quy trong CI. |
| **2.3 IDOR / BOLA & RBAC Backend** | **PASS (Unit/API)** | Critical | `pytest -v`: **18/18 passed** (bao gồm `private`/`restricted` isolation, M06 search scope, M03 `can_share` check, M04 poll/minutes scope). | Cần kiểm thử thêm trên UI với 5 tài khoản thật (xem mục 4). |
| **2.4 CORS, CSP, HTTPS & Session** | **PASS** | High | Live probe `poel-lab-api.vercel.app`: `CORS evil origin` → `None`, `poel-lab.vercel.app` → khớp origin; `/api/v1/health` → `200`; `/api/v1/health/db` (no token) → `401`; `/api/v1/docs` & `/openapi.json` → `404`; CSP & HSTS đầy đủ. | Đã sửa thêm lỗ hổng `poel-lab.vercel.app` từng trả `200` công khai bằng cách đặt `ssoProtection.deploymentType = "all"` (xác minh lại trả `302` → SSO). |
| **2.5 Thư viện phụ thuộc (FE & BE)** | **PASS** | High | `npm audit`: **0 lỗ hổng**; `tsc --noEmit`: `0` lỗi; `pyproject.toml` dùng các gói PyPI chuẩn, `pytest`: 18/18 pass. | Bật chạy `pip-audit` & `bandit` tự động trên GitHub Actions (`.github/workflows/security-gate.yml`). |
| **2.6 Upload file, Rate limiting & Input validation** | **PASS (Unit/API)** | High | Allowlist extension/MIME, chặn `.html`/`.svg`/`.exe`/`..`, CSV formula sanitization, payload cap `413`, rate limit `429`. | Lưu ý: `SlidingWindowRateLimiter` hiện lưu theo in-memory instance (phù hợp Beta; lên V1.0 tải cao nên bổ sung Redis/WAF). |
| **2.7 PostgreSQL, RLS & Runtime Role** | **PASS** | Critical | Kiểm tra trực tiếp trên Supabase DB: `tables=45`, `rls_on=45`, `pub_anon_auth_grants=0`, `api_tables_granted=45` (`researchos_api`). | Đạt chuẩn least-privilege và FORCE RLS. |
| **3.1 Google OAuth Đăng nhập (Cấu hình & Tách Scope)** | **PASS** | High | Đã kiểm tra live `GET /auth/v1/authorize?provider=google&redirect_to=https://poel-lab.vercel.app` → **`302` → `accounts.google.com`**, `scope=['email profile']` (**không** xin `drive.file`), `redirect_uri` trỏ `*.supabase.co`. `LoginPage.tsx` không có `<input type="password">`. | Tách biệt hoàn toàn khỏi OAuth lưu trữ `/api/v1/storage/oauth/google/*`. |
| **3.2 Google OAuth Thực tế (Login, Sync, Logout, Hết hạn/Thu hồi phiên)** | **NOT TESTED (Chờ POEL thao tác)** | High | Chưa thể tự động hoàn tất bước đăng nhập Google thật vì không được phép dùng/thu thập mật khẩu Google. | POEL thực hiện đăng nhập thủ công theo hướng dẫn để xác nhận `/api/v1/me`, đăng xuất và thu hồi phiên. |
| **4.1 Kiểm thử 5 tài khoản thật (Chủ nhóm, Lead, Member, GVHD, Người ngoài) & Đồng bộ đa thiết bị** | **NOT TESTED** | High | Đã khóa sạch Sandbox UI trên `main`; chưa có 5 tài khoản Supabase thật để chạy E2E trên `poel-lab.vercel.app`. | Thực hiện ngay ở giai đoạn **Kiểm thử nội bộ** trước khi mở Beta 5 người. |

---

## 2. Lỗ hổng phát hiện & đã khắc phục trong đợt rà soát này

1. **HIGH — `poel-lab.vercel.app` bị mở công khai (`200 OK`) dù đang tạm dừng Beta:**
   - **Nguyên nhân:** Cấu hình `ssoProtection.deploymentType = "all_except_custom_domains"` không áp dụng Vercel SSO cho domain thêm qua `add_project_domain` (`poel-lab.vercel.app`).
   - **Khắc phục:** Đã cập nhật `ssoProtection.deploymentType = "all"` trên project `researchos-web-beta`; kiểm chứng lại `GET https://poel-lab.vercel.app` không xác thực trả **`302` → `vercel.com/sso-api`**.
