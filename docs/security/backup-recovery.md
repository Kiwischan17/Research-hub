# Backup & Recovery Plan — ResearchOS

## 1. Dữ liệu cần sao lưu

1. **PostgreSQL (Supabase Database — schema `researchos` & `auth`):** chứa toàn bộ đề tài, thành viên, công việc, lịch, thông báo, metadata tài liệu và khóa phân quyền.
2. **Supabase Storage (`researchos-private`):** tệp nghiên cứu do người dùng tải lên trực tiếp lên kho lưu trữ ứng dụng.
3. **Tệp cấu hình triển khai & Migration:** lưu trong Git (`apps/api/alembic/versions/`), biến môi trường lưu an toàn tại secret manager của nền tảng host (không lưu trong Git).

## 2. Mục tiêu phục hồi (Beta)

- **RPO (Recovery Point Objective):** tối đa 24 giờ (sao lưu hàng ngày tự động của Supabase hoặc `pg_dump` định kỳ trước mỗi đợt nâng cấp lớn).
- **RTO (Recovery Time Objective):** dưới 2 giờ cho khôi phục schema `researchos` và dịch vụ API/Web.

## 3. Quy trình sao lưu & kiểm tra trước nâng cấp

Trước khi chạy migration Alembic mới trên staging/production:

1. Tạo bản snapshot / dump logic (không ghi vào repository):
   - Chụp snapshot trên Supabase Dashboard (hoặc `pg_dump --schema=researchos --format=custom`).
2. Kiểm tra tính toàn vẹn migration trên bản sao staging bằng `alembic upgrade head` và kiểm tra downgrade path nếu cần rollback.
3. Định kỳ hàng tháng kiểm thử khôi phục (restore drill) trên môi trường staging tách biệt để xác nhận dữ liệu và RLS policies hoạt động chính xác sau khôi phục.
