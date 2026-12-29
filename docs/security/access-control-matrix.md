# Access Control Matrix — ResearchOS

## 1. Phân quyền theo vai trò trong Đề tài (`researchos.project_members`)

| Tài nguyên / Thao tác | `lead` (Trưởng đề tài) | `member` (Thành viên) | `supervisor` (GVHD) | `viewer` (Chỉ xem) |
|---|---|---|---|---|
| Xem danh sách công việc, cột mốc, lịch họp | Có | Có | Có | Có |
| Tạo / giao / sửa / xóa nhiệm vụ | Có | Có (trong phạm vi) | Không | Không |
| Tạo sự kiện lịch & biên bản họp | Có | Có | Có | Không |
| Tham gia bình chọn giờ rảnh (Poll) | Có | Có | Có | **Không** |
| Chốt / đóng Poll lịch họp | Có | Có | Không | Không |
| Xem tài nguyên `project` | Có | Có | Không | Có |
| Xem tài nguyên `shared_with_supervisor` | Có | Có | Có | Có |
| Xem tài nguyên `lead_only` | Có | Không | Không | Không |
| Xem tài nguyên `private` / `restricted` | **Chỉ khi là chủ sở hữu hoặc được cấp quyền** | **Chỉ khi là chủ sở hữu hoặc được cấp quyền** | **Chỉ khi được cấp quyền** | **Không** |
| Chia sẻ lại (`can_share`) tài nguyên `private`/`restricted` qua Task | Chỉ chủ sở hữu (hoặc `lead` promote `result` đã nộp) | Chỉ chủ sở hữu | Không | Không |
| Mời / xóa thành viên đề tài, lưu trữ đề tài | Có | Không | Không | Không |
| Cấu hình lưu trữ trung tâm đề tài | Có | Không | Không | Không |

## 2. Phân quyền Thư viện (M01 Contextual Library)

| Phạm vi | Ai được xem (`can_view`) | Ai được sửa (`can_edit`) | Ai được xóa (`can_delete`) | `private_notes` |
|---|---|---|---|---|
| `personal` | Chỉ `owner_user_id` | Chỉ `owner_user_id` | Chỉ `owner_user_id` | Chỉ `owner_user_id` |
| `workspace` | Thành viên `workspace_members` | `added_by` hoặc người có `LibraryEntryPermission` active | `can_edit` hoặc Workspace `owner`/`admin` | Chỉ `added_by` |
| `project` | Thành viên `project_members` | `added_by` hoặc người có `LibraryEntryPermission` active | `can_edit` hoặc Project `lead` | Chỉ `added_by` |

## 3. Phân quyền Cơ sở dữ liệu (PostgreSQL / Supabase)

- `PUBLIC`, `anon`, `authenticated`: **Không có quyền** (`REVOKE ALL`) trên schema `researchos` và toàn bộ bảng/sequence.
- `researchos_api`: Quyền `SELECT, INSERT, UPDATE, DELETE` đi kèm `FORCE ROW LEVEL SECURITY` và policy `allow_researchos_api`.
