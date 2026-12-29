# Security Policy — ResearchOS

## Phạm vi áp dụng

Chính sách này áp dụng cho toàn bộ mã nguồn ResearchOS (`apps/web`, `apps/api`, `infra/`, `.github/workflows/`) và dữ liệu nghiên cứu lưu trữ trên Supabase / Google Drive.

## Báo cáo lỗ hổng bảo mật

Vui lòng **không** mở GitHub Issue công khai cho các lỗ hổng bảo mật hoặc lỗi phân quyền dữ liệu.

- Kênh tiếp nhận: liên hệ trực tiếp quản trị viên kỹ thuật hoặc mở GitHub Private Vulnerability Reporting (Security Advisories) trên repository.
- Thông tin cần cung cấp: mô tả tác động, endpoint/màn hình bị ảnh hưởng, các bước tái hiện tối thiểu (không đính kèm token hoặc dữ liệu thật của người dùng khác).
- Thời gian phản hồi mục tiêu:
  - Mức Critical / High: xác nhận trong vòng 24 giờ, vá lỗi khẩn cấp trước khi phát hành.
  - Mức Medium / Low: đánh giá và đưa vào chu kỳ bảo trì tiếp theo.

## Nguyên tắc bảo mật cốt lõi

1. **Zero Secret in Client / Git**: `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY` và `DATABASE_URL` chỉ được cấu hình trên backend/CI secrets, tuyệt đối không xuất hiện trong `apps/web` hoặc lịch sử Git.
2. **Default-Deny Authorization**: mọi tài nguyên mặc định từ chối truy cập trừ khi vượt qua kiểm tra vai trò dự án/nhóm và `resolve_resource_access()`.
3. **Minimal OAuth Scope**: Google Drive chỉ sử dụng `https://www.googleapis.com/auth/drive.file`, token mã hóa Fernet khi lưu trữ.
4. **Defense-in-Depth Database**: mọi bảng trong schema `researchos` bật `ENABLE ROW LEVEL SECURITY` và `FORCE ROW LEVEL SECURITY`, thu hồi toàn bộ quyền từ `PUBLIC`, `anon` và `authenticated`.
