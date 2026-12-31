# POEL — Google Drive Integration Audit (`drive.file`)

**Nhánh kiểm định:** `audit/poel-release-readiness`  
**Backend Live:** `https://poel-lab-api.vercel.app` (`dpl_8Ei5b2iDuakWA62waThHQ4jibv1j`, `READY`)  
**Biến môi trường đã xác minh có mặt trên Vercel (`production`):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_TOKEN_ENCRYPTION_KEY`.

---

## 1. Bảng đánh giá từng hạng mục

| # | Chức năng / Yêu cầu | Trạng thái | Mức độ | Bằng chứng & Ghi nhận |
|---|---|---|---|---|
| 1 | Cấu hình OAuth `drive.file` (không xin quyền toàn bộ Drive) | **PASS** | Critical | `DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file"` (`adapters.py`); `test_google_oauth_url_uses_minimal_drive_file_scope_and_fernet_encryption` **PASS**. |
| 2 | Tách biệt OAuth Đăng nhập & OAuth Lưu trữ Drive | **PASS** | High | Đăng nhập dùng Supabase (`scope: email profile`), Drive dùng `/api/v1/storage/oauth/google/*` với OAuth Client riêng. |
| 3 | Callback OAuth chống CSRF / Replay (`state` ký HMAC) | **PASS** | Critical | `create_signed_oauth_state` / `verify_signed_oauth_state` + probe live `poel-lab-api.vercel.app/api/v1/storage/oauth/google/callback?code=fake&state=bad` → **`400 Invalid OAuth State`**. *(Lưu ý V1.0: chuyển `_CONSUMED_OAUTH_NONCES` sang DB/Redis để dùng chung giữa các serverless instance).* |
| 4 | Mã hóa token (`access_token`, `refresh_token`) & không lộ trong log | **PASS** | Critical | Mã hóa Fernet trước khi lưu `researchos.oauth_connections.encrypted_meta`; API `/status` chỉ trả `id`, `account_email`, `status`, `scopes`, `purpose`. |
| 5 | Nút "Kết nối Google Drive" trên UI | **PASS (Đã vá trên nhánh audit)** | High | **Lỗi phát hiện:** Trên `main` (`ProjectsPage.tsx:904`), nút dùng `<a href="/api/v1/storage/oauth/google/authorize?purpose=central">` (link tương đối trỏ nhầm về Frontend & thiếu Bearer JWT). **Đã sửa** trên `audit/poel-release-readiness` thành `researchApi.authorizeGoogleDrive("central")` gửi JWT rồi chuyển hướng `https://accounts.google.com/...`. |
| 6 | Ngắt kết nối (`DELETE /connections/{id}`) không xóa tài liệu | **PASS (Code)** | High | `disconnect_google_drive` kiểm tra `conn.user_id == user.user_id` và chỉ xóa bản ghi `OAuthConnection`, giữ nguyên file Drive và `Resource` trong POEL. |
| 7 | Tách Drive cá nhân vs. Drive tập trung nhóm & cô lập quyền | **PASS (Code/Unit)** | Critical | `resolve_resource_access` cô lập `private`/`restricted`; `GoogleDriveAdapter.share_file_with_user` chỉ chia sẻ theo email đích (`type: "user"`), không tạo link công khai `anyoneWithLink`. |
| 8 | Tải lên, chọn tệp có sẵn, mở tệp, hết hạn token, thu hồi quyền & đầy dung lượng thực tế trên Google Drive | **NOT TESTED** | High | Chưa thể chạy tự động vì yêu cầu phiên đăng nhập Google thật của POEL trên `poel-lab.vercel.app` (không được phép dùng mật khẩu/tài khoản thật tự động). |

---

## 2. Thao tác thủ công bắt buộc từ Product Owner

1. **Duyệt & merge nhánh `audit/poel-release-readiness` lên `main`** để bản vá nút **"Kết nối Google Drive"** trong `ProjectsPage.tsx` (cùng bản bỏ nút đồng hồ ở thanh trái) được deploy lên `https://poel-lab.vercel.app`.
2. **Test thực tế 1 vòng Drive trên `https://poel-lab.vercel.app` bằng tài khoản thử nghiệm:**
   - Vào **Nhóm & Đề tài → Chọn nhóm → Kết nối Google Drive** → xác nhận màn hình Google chỉ xin quyền *"Xem, chỉnh sửa, tạo và xóa chỉ các tệp cụ thể trên Google Drive mà bạn sử dụng với ứng dụng này"* (`drive.file`).
   - Thử đăng ký/liên kết 1 tài liệu mẫu (`ResourcePicker`), mở link, thử chia sẻ cho 1 thành viên `member` và kiểm tra tài khoản `outsider` không xem được.
   - Thử **Ngắt kết nối** và kiểm tra file mẫu trên Google Drive vẫn còn nguyên.
