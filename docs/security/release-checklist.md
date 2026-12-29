# Security Release Checklist — ResearchOS (Beta / Production)

## 1. Cấu hình môi trường & Bí mật

- [ ] `APP_ENV=production` được đặt trên Backend (tự động tắt `/api/v1/docs` và `/api/v1/openapi.json`).
- [ ] `VITE_APP_ENV=production` và `VITE_DISABLE_SANDBOX=true` được đặt trên Vercel Frontend (khóa cứng Local Sandbox).
- [ ] `CORS_ORIGINS` chỉ liệt kê đúng domain production của ResearchOS (không dùng `*`).
- [ ] `OAUTH_TOKEN_ENCRYPTION_KEY` là khóa Fernet 32-byte hợp lệ và khác với môi trường dev.
- [ ] `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `DATABASE_URL` chỉ nằm trên server/secret manager, không có tiền tố `VITE_`.

## 2. Cơ sở dữ liệu & Migration

- [ ] Đã sao lưu snapshot DB trước khi nâng cấp.
- [ ] Đã chạy `alembic upgrade head` (bao gồm `0006_security_rls_and_constraints_hardening`).
- [ ] Đã xác nhận toàn bộ bảng trong `researchos` bật `ROW LEVEL SECURITY` và không cấp quyền cho `anon` / `authenticated` / `PUBLIC`.

## 3. Kiểm thử & CI Security Gate

- [ ] Workflow `.github/workflows/security-gate.yml` đạt trạng thái xanh:
  - Secret scan: 0 bí mật lộ.
  - Frontend: `npm audit --audit-level=high` (0 lỗ hổng), `npm run build` thành công, không có `.map` trong `dist/`.
  - Backend: `pip-audit`, `bandit -r src -ll`, `pytest -q` (100% pass).
- [ ] Đã kiểm tra thực tế các HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Content-Security-Policy`, `Strict-Transport-Security`) trên preview/staging URL.
