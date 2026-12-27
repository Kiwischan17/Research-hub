# ResearchOS V1.0 — Database Architecture Review & Hardening Report

**Ngày rà soát:** 27/12/2026  
**Đối tượng rà soát:** Supabase Managed PostgreSQL (`jtqziandfiztxzdyupji`), Alembic Migrations, SQLAlchemy 2.x Models, FastAPI Routers (`M00–M06`), Security & Auth (`core/security.py`).

---

## 1. Tóm tắt hiện trạng đã kiểm chứng thực tế

1. **Database thực tế trên Supabase:**
   - Đã có **29 bảng** nằm trong schema cô lập **`researchos`** (không lộ qua Supabase Data API `public`).
   - Toàn bộ **29/29 bảng** đã bật `ROW LEVEL SECURITY` (`rowsecurity = true`), mỗi bảng có 1 policy cho `researchos_api`.
   - `anon` và `authenticated` có `USAGE = false` trên schema `researchos`.
   - Bucket `researchos-private` tồn tại với `public = false`.
2. **Các vấn đề phát hiện trực tiếp từ kiểm chứng:**
   - **Alembic Drift:** `apps/api/alembic/versions/0001_initial_researchos_m00_m06.py` chỉ chứa `CREATE SCHEMA researchos`, chưa chứa DDL tạo 29 bảng — nên không thể tái tạo DB sạch bằng `alembic upgrade head`.
   - **Supabase Security Advisor:** 2 hàm `researchos.immutable_unaccent` và `researchos.set_updated_at` bị cảnh báo `function_search_path_mutable`.
   - **Triggers thực tế = 0:** Chưa gắn trigger `BEFORE UPDATE` cho `set_updated_at()`, chưa có trigger bảo vệ phiên bản đã ghim (`is_pinned_version = TRUE`), chưa có trigger chống chu trình (`resource_folders`, `task_dependencies`) và chống liên kết chéo dự án.
   - **Supabase Performance Advisor:** 36 khóa ngoại chưa có index bao phủ (`unindexed_foreign_keys`).
   - **JWT Verification (`core/security.py`):** Đã kiểm tra signature (JWKS), `aud`, `exp`, `sub`, nhưng **chưa kiểm tra `iss` (issuer)**.
   - **Phân tách Role Runtime:** Role `researchos_api` đang ở trạng thái `NOLOGIN`, cần cấp `LOGIN` + mật khẩu riêng trên Supabase (ngoài Git) để API không dùng tài khoản owner `postgres`.

---

## 2. Danh sách vấn đề P0 / P1 / P2 & Phương án xử lý

| Mức độ | Mã | Vấn đề phát hiện | Tác động | Phương án xử lý |
|---|---|---|---|---|
| **P0** | `DB-01` | Alembic `0001` không tái tạo được 29 bảng trên Postgres sạch | Không thể chạy migration độc lập / CI / khôi phục | Hoàn thiện migration `0001` (baseline đầy đủ `IF NOT EXISTS`) + `0002_hardening.py` |
| **P0** | `DB-02` | `core/security.py` chưa xác minh `iss` của JWT Supabase | Rủi ro chấp nhận token từ issuer không đúng nếu cùng JWKS | Bắt buộc kiểm tra `issuer = https://<ref>.supabase.co/auth/v1` |
| **P0** | `DB-03` | `researchos_api` là `NOLOGIN`, runtime đang dùng `postgres` owner | API có quyền DDL/owner vượt mức cần thiết | Cấp `LOGIN` cho `researchos_api`, cập nhật `DATABASE_URL` dùng role này |
| **P1** | `DB-04` | Thiếu bảng phân quyền chi tiết GVHD theo từng tài nguyên (`resource_supervisor_grants`) | Chưa hỗ trợ cấp/thu hồi quyền cho từng GVHD cụ thể | Thêm `researchos.resource_supervisor_grants` + cập nhật logic ACL |
| **P1** | `DB-05` | `library_entries.private_notes` gắn theo dự án, chưa tách riêng theo `user_id` | Nguy cơ lộ ghi chú cá nhân cho thành viên khác cùng dự án | Thêm bảng `researchos.paper_private_notes (user_id, library_entry_id)` |
| **P1** | `DB-06` | Thiếu trigger bảo vệ `resource_versions` khi `is_pinned_version = TRUE` | Phiên bản đã ghim có thể bị sửa/xóa nhầm | Thêm trigger `trg_protect_pinned_version` chặn `UPDATE`/`DELETE` |
| **P1** | `DB-07` | Thiếu kiểm tra cùng `project_id` và chống chu trình cho `resource_folders`, `tasks`, `task_dependencies` | Có thể tạo vòng lặp vô hạn hoặc trỏ nhầm sang dự án khác | Thêm trigger chống chu trình & kiểm tra đồng nhất `project_id` |
| **P1** | `DB-08` | `immutable_unaccent` & `set_updated_at` thiếu `SET search_path` | Cảnh báo bảo mật `function_search_path_mutable` | Đặt `SET search_path = researchos, extensions, pg_temp` |
| **P2** | `DB-09` | 36 khóa ngoại chưa có index bao phủ & chưa gắn `updated_at` triggers | Truy vấn JOIN/DELETE chậm khi dữ liệu lớn; `updated_at` không tự cập nhật | Tạo index cho các FK còn thiếu và gắn `BEFORE UPDATE` triggers |
| **P2** | `DB-10` | Thiếu bảng mời (`invitations`), `library_collections`, `task_checklists`, `task_collaborators`, `task_status_history`, `push_subscriptions`, `job_queue` (`idempotency_key`, `lease_expires_at`) | Chưa đủ cấu trúc dữ liệu cho toàn bộ đặc tả Phase 01–06 | Bổ sung đầy đủ trong migration `0002_hardening.py` |

---

## 3. Bảng đối chiếu yêu cầu Phase 01–06 với Schema thực tế

| Module | Đã có trong DB hiện tại | Bổ sung trong Migration `0002` |
|---|---|---|
| **M00** | `users`, `workspaces`, `workspace_members`, `projects`, `project_members`, `external_connections`, `audit_logs` | `invitations` (lời mời invite-only theo email/workspace/project) |
| **M01** | `papers`, `library_entries`, `literature_matrix_rows` | `library_collections`, `paper_private_notes` (riêng tư theo `user_id`) |
| **M02** | `resource_folders`, `resources`, `resource_versions`, `resource_links`, `research_issues`, `review_requests`, `threads`, `comments` | `resource_supervisor_grants` (cấp/thu hồi theo từng GVHD), trigger bảo vệ Pinned Version, trigger chống chu trình thư mục |
| **M03** | `milestones`, `tasks`, `task_dependencies` | `task_collaborators`, `task_checklists`, `task_status_history`, trigger chống chu trình dependency |
| **M04** | `calendar_events`, `availability_polls`, `poll_responses`, `meeting_minutes` | Đã đủ cấu trúc cốt lõi + index FK |
| **M05** | `notifications`, `notification_preferences`, `job_queue` | `push_subscriptions`, bổ sung `idempotency_key` & `lease_expires_at` cho `job_queue` |
| **M06** | `search_documents` (`immutable_unaccent`, GIN FTS & `pg_trgm`) | Fix `search_path` cho `immutable_unaccent` + lọc chặt theo `resource_supervisor_grants` |

---

## 4. Database Permission Matrix

| Đối tượng / Role | Schema `researchos` | Bảng nghiệp vụ (`researchos.*`) | Storage Bucket `researchos-private` | Ghi chú |
|---|---|---|---|---|
| `anon` (Supabase Client) | Không quyền (`USAGE = false`) | Bị chặn mặc định (RLS) | Không truy cập | Không bao giờ gọi trực tiếp bảng nghiệp vụ |
| `authenticated` (Supabase Client) | Không quyền (`USAGE = false`) | Bị chặn mặc định (RLS) | Chỉ qua Signed URL do Backend cấp | Auth token chỉ dùng để gửi tới FastAPI |
| `researchos_api` (FastAPI Runtime) | `USAGE` | `SELECT, INSERT, UPDATE, DELETE` | Qua Backend adapter | Không có `BYPASSRLS`, không thể `DROP/ALTER TABLE` |
| `postgres` (Migration Owner) | `ALL` (Owner) | `ALL` (DDL + DML) | `ALL` | Chỉ dùng khi chạy `alembic upgrade head` |


---

## 5. Kết quả kiểm thử thực tế (Verified Test Evidence)

1. **Unit & Security Tests (`pytest -v` trong `apps/api`):**
   - `tests/test_foundation_authz.py`: **6/6 PASSED** (`2.43s`):
     - `test_health_endpoint` — PASSED
     - `test_missing_jwt_returns_401_problem_details` — PASSED
     - `test_invalid_jwt_returns_401` — PASSED
     - `test_jwt_enforces_issuer_audience_and_expiration` — PASSED (từ chối JWT sai `iss` hoặc hết hạn `exp`)
     - `test_supervisor_visibility_isolated_from_pinned_flag_and_supports_grant_revoke` — PASSED (ghim không đồng nghĩa cấp quyền; hỗ trợ cấp & thu hồi quyền GVHD)
     - `test_unconfigured_integration_returns_501` — PASSED
2. **PostgreSQL Thực tế (Transaction `BEGIN; ... ROLLBACK;` trên Supabase `jtqziandfiztxzdyupji`):**
   - `researchos.immutable_unaccent('Nghiên cứu khoa học dữ liệu')` trả về chính xác `'Nghien cuu khoa hoc du lieu'` — PASSED.
   - `researchos.search_documents` với truy vấn tiếng Việt không dấu (`plainto_tsquery('simple', researchos.immutable_unaccent('phan tich du lieu'))`) khớp chính xác bản ghi có dấu — PASSED.
   - Trigger `protect_pinned_version` chặn thành công thao tác `DELETE` trên `resource_versions` có `is_pinned_version = TRUE` — PASSED.
   - Trigger `prevent_folder_cycle` chặn thành công vòng lặp trong `resource_folders` — PASSED.
   - Trigger `prevent_task_dependency_cycle` chặn thành công vòng lặp trong `task_dependencies` — PASSED.
   - Toàn bộ dữ liệu kiểm thử được `ROLLBACK`, không làm thay đổi dữ liệu production.

---

## 6. Trạng thái & Bước chờ Product Owner phê duyệt

- **Đã hoàn thành & sẵn sàng trên nhánh `main`:**
  - `apps/api/alembic/versions/0001_initial_researchos_m00_m06.py` (đủ 29 bảng baseline + RLS + `researchos_api`, tái tạo được DB sạch).
  - `apps/api/alembic/versions/0002_hardening_integrity_and_phase06_gaps.py` (hardening triggers, bảng Phase 01–06 còn thiếu, FK indexes, `search_path` fix, `updated_at` triggers).
  - `apps/api/src/core/config.py` & `apps/api/src/core/security.py` (xác minh JWT `iss` + ACL GVHD).
  - `docs/database-architecture-review.md` & `docs/backup-restore-runbook.md`.
- **Chưa áp dụng lên Supabase đang chạy (chờ phê duyệt của PO theo quy định):**
  1. Áp dụng migration `0002_hardening_integrity_and_phase06_gaps` lên Supabase `jtqziandfiztxzdyupji`.
  2. Cấp `LOGIN` + mật khẩu riêng cho role `researchos_api` trên Supabase để tách khỏi role `postgres` trong `.env`.
