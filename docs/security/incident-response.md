# Incident Response Playbook — ResearchOS

## 1. Phân loại mức độ sự cố

- **P0 (Khẩn cấp — xử lý ngay < 1 giờ):** Lộ secret (`SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `OAUTH_TOKEN_ENCRYPTION_KEY`, DB credentials), rò rỉ dữ liệu `private` giữa các người dùng/đề tài, hoặc chiếm quyền tài khoản.
- **P1 (Cao — < 4 giờ):** Lỗ hổng BOLA/IDOR, XSS hoặc bất thường xác thực JWT/OAuth.
- **P2 (Trung bình — < 24 giờ):** Tấn công spam/DoS làm nghẽn API hoặc lỗi cấu hình header.

## 2. Quy trình phản ứng 5 bước

1. **Cô lập (Contain):**
   - Nếu nghi lộ API/OAuth/DB key: thu hồi và xoay vòng (rotate) khóa ngay trên Supabase Dashboard, Google Cloud Console và Vercel/Render environment variables.
   - Nếu nghi rò rỉ dữ liệu qua một endpoint cụ thể: tạm tắt route hoặc bật chế độ bảo trì tại Reverse Proxy / Vercel.
2. **Đánh giá phạm vi (Assess):**
   - Kiểm tra `researchos.audit_logs` và access logs của backend/Supabase theo `actor_id`, `project_id`, `target_id` và mốc thời gian xảy ra sự cố.
3. **Thu hồi phiên & Token (Eradicate):**
   - Nếu liên quan tài khoản người dùng: vô hiệu hóa user hoặc ép đăng xuất toàn bộ phiên trong Supabase Auth.
   - Nếu liên quan Google Drive OAuth: xóa bản ghi trong `researchos.oauth_connections` và thu hồi quyền ứng dụng từ Google Account.
4. **Khắc phục & Kiểm thử (Recover):**
   - Vá lỗi trên nhánh hotfix, bổ sung test hồi quy vào `apps/api/tests/test_security_audit_regressions.py`, chạy Security Gate CI trước khi phát hành.
5. **Tổng kết sau sự cố (Post-mortem):**
   - Cập nhật `docs/security/security-audit.md` và `docs/security/release-checklist.md` để ngăn tái diễn.
