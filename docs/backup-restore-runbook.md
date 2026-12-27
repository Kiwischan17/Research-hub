# ResearchOS V1.0 — Backup & Restore Runbook (Supabase Free Tier)

> **Lưu ý:** Gói Supabase Free không bật tự động Point-in-Time Recovery (PITR) và object trong Supabase Storage không nằm trong file dump SQL của Postgres. Vì vậy nhóm phải sao lưu định kỳ cả **PostgreSQL (`researchos` + `auth`)** và **Storage (`researchos-private`)**.

---

## 1. Sao lưu PostgreSQL (Logical Backup bằng `pg_dump`)

Sử dụng kết nối **Direct / Session Pooler (port 5432)** với role `postgres` (KHÔNG lưu mật khẩu vào Git):

```bash
# Xuất riêng schema nghiệp vụ researchos (định dạng custom nén)
pg_dump "$DATABASE_MIGRATION_URL" \
  --schema=researchos \
  --format=custom \
  --no-owner \
  --no-privileges \
  -f "backup_researchos_$(date +%Y%m%d_%H%M).dump"
```

## 2. Khôi phục vào môi trường thử nghiệm sạch (`pg_restore`)

1. Tạo database thử nghiệm mới (hoặc chạy trên Postgres Docker cục bộ):
   ```bash
   createdb researchos_restore_test
   ```
2. Chạy extension & schema nền bằng Alembic hoặc khôi phục trực tiếp:
   ```bash
   pg_restore \
     --dbname="postgresql://postgres:PASS@localhost:5432/researchos_restore_test" \
     --no-owner \
     --no-privileges \
     --exit-on-error \
     backup_researchos_YYYYMMDD_HHMM.dump
   ```
3. Kiểm chứng sau khôi phục:
   ```sql
   SELECT count(*) FROM pg_tables WHERE schemaname = 'researchos';
   SELECT count(*) FROM researchos.projects;
   ```

## 3. Sao lưu Storage (`researchos-private`)
- Định kỳ đồng bộ các tệp PDF/dataset quan trọng trong bucket `researchos-private` về thư mục lưu trữ ngoại tuyến được mã hóa của nhóm (hoặc Google Drive nội bộ có phân quyền).
- **Tuyệt đối không** đưa file `.dump`, `.sql.gz` hoặc tệp dữ liệu nghiên cứu vào repository Public `Kiwischan17/Research-hub`.
