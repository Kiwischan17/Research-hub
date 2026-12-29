# POEL — Release Readiness Checklist & GO / NO-GO

**Phiên bản rà soát:** `main` (`8c3be3d`) / `audit/poel-release-readiness`  
**Frontend:** `https://poel-lab.vercel.app` · **Backend:** `https://poel-lab-api.vercel.app`

---

## 1. Checklist điều kiện phát hành

| # | Hạng mục | Trạng thái | Ghi chú |
|---|---|---|---|
| 1 | Backend API health & tắt `/docs`, `/openapi.json` ở production | **PASS** | Đã xác minh live (`200` / `404`). |
| 2 | CORS chỉ cho phép `poel-lab.vercel.app` & CSP chặt chẽ | **PASS** | Đã xác minh live header. |
| 3 | Supabase PostgreSQL: 45/45 bảng bật RLS, `PUBLIC`/`anon`/`authenticated` = 0 quyền | **PASS** | Đã xác minh trực tiếp trên DB. |
| 4 | Không còn form mật khẩu & không còn Sandbox UI trên `main` | **PASS** | Đã xác minh code + `tsc --noEmit` + `pytest` 18/18. |
| 5 | Bảo vệ `poel-lab.vercel.app` bằng Vercel SSO (`deploymentType = "all"`) | **PASS** | Đã sửa & xác minh trả `302` → SSO. |
| 6 | Đồng bộ biến môi trường cho cả `Production` và `Preview` trên Vercel | **NOT TESTED** | Chủ dự án cần tick thêm `Preview` nếu dùng Preview URL. |
| 7 | Kiểm thử thực tế Google OAuth đăng nhập qua Supabase trên `poel-lab.vercel.app` | **NOT TESTED** | Chờ bật Google Provider trên Supabase & test phiên thật. |
| 8 | Kiểm thử thực tế 5 vai trò (Chủ nhóm, Lead, Member, GVHD, Người ngoài) & đa thiết bị | **NOT TESTED** | Chờ thực hiện ở giai đoạn Kiểm thử nội bộ. |
| 9 | Kết nối Google Drive OAuth (`drive.file`) & test upload/chia sẻ | **NOT TESTED** | Thực hiện ở Bước 4 sau khi kiểm thử nội bộ xong. |
| 10 | Gỡ cảnh báo Safe Browsing cho URL cũ & xóa preview deployment cũ | **NOT TESTED** | Chủ dự án gửi form xem xét lại của Google. |

---

## 2. Kết luận GO / NO-GO theo từng giai đoạn

| Giai đoạn | Quyết định | Lý do & Điều kiện mở khóa |
|---|---|---|
| **1. Kiểm thử nội bộ (POEL / 1–2 người trong Vercel Team)** | **GO (Có điều kiện)** | Hạ tầng, DB RLS, bảo mật API và Vercel SSO Protection (`all`) đã sẵn sàng. Chỉ cần bật Google Provider trên Supabase Dashboard và thêm `https://poel-lab.vercel.app` vào Redirect URLs để bắt đầu tự test đăng nhập. |
| **2. Tích hợp Google Drive (`drive.file`)** | **GO (Sau khi qua mục 1)** | Backend `/api/v1/storage/oauth/google/*` và `poel-lab-api.vercel.app` đã sẵn sàng (signed HMAC state, mã hóa Fernet). Chỉ cần cấu hình `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_TOKEN_ENCRYPTION_KEY` và test thực tế. |
| **3. Beta nhóm 5 người** | **NO-GO (Tạm dừng)** | Chưa hoàn tất kiểm thử thực tế Google OAuth, chưa kiểm thử E2E 5 vai trò trên DB thật, và cần tắt hoặc điều chỉnh Vercel SSO Protection phù hợp cho 5 thành viên sau khi kiểm thử nội bộ đạt 100%. |
| **4. Phát hành V1.0 công khai** | **NO-GO** | Chưa qua giai đoạn Beta 5 người, chưa có Redis/WAF rate limiting đa tiến trình và chưa xác nhận xóa/gỡ hoàn toàn cảnh báo Safe Browsing trên URL cũ. |
