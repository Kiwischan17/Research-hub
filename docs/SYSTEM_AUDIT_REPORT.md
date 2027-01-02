# POEL — System-Wide Functional Consistency & Workflow Audit Report

**Branch:** `fix/system-wide-functional-consistency` (based on `main` @ `e27ee6f`)  
**Date:** 2027-01-02  
**Status:** Ready for Product Owner review (NOT merged to `main` or deployed to Production)

---

## 1. Executive Summary

A full cross-module audit was performed across **My Space**, **M00–M06**, and **GVHD (Supervisor)** workflows, comparing frontend API calls (`apps/web/src/shared/api/client.ts` & feature pages) against backend FastAPI routers (`apps/api/src/modules/*`) and PostgreSQL/Supabase schemas.

### Key Findings Fixed in This Branch
1. **Frontend → Backend 404 Mismatches:** `updateProjectStatus` (`PATCH /projects/{id}`) and `updateResource` (`PATCH /projects/{id}/resources/{id}`) existed in `client.ts` but had no corresponding backend routes.
2. **One-Way CRUD & Permission Gaps:**
   - **M00:** Project member roles could not be updated without removing/re-adding; removing a project member did not revoke active `ResourcePermission` grants on that project's resources; workspace owners had no `GET`/`DELETE` endpoints for workspace members.
   - **M01:** `assigned_to` and `private_notes` in `_update_scoped_matrix` checked `is not None` instead of `model_fields_set`, preventing unassigning a reader or clearing private notes.
   - **M02:** `ResearchIssue` was create/read-only (no `PATCH` status/fields or `DELETE`).
   - **M03:** `Milestone` was create/read-only (no `PATCH` or `DELETE` with task unlinking); `TaskChecklist` had no `DELETE` endpoint.
   - **M04:** `CalendarEvent` was create/read-only (no `PATCH` reschedule/edit or `DELETE`).

---

## 2. Audit Matrix (Module × Entity × Lifecycle × Permissions)

| Module | Đối tượng | Thao tác | Quyền hạn | Lỗi phát hiện | Nguyên nhân gốc | Bản sửa | Kết quả kiểm thử | Giới hạn còn tồn tại |
|---|---|---|---|---|---|---|---|---|
| **M00** | Project | Sửa tên, mô tả, đổi trạng thái (`active`/`paused`/`completed`/`archived`) | Chỉ `lead` | `client.ts` gọi `PATCH /projects/{id}` bị `404` | Backend chỉ có `PATCH /projects/{id}/archive` | Thêm `PATCH /projects/{project_id}` (`ProjectUpdateIn`) trong `m00_core/router.py` | **NOT TESTED** live (route mới, đã pass import/build) | Chưa có modal sửa trực tiếp trên UI ngoài archive/status |
| **M00** | ProjectMember | Đổi vai trò, xóa thành viên | Chỉ `lead`; không xóa/hạ quyền `lead` cuối cùng | Không đổi được role trực tiếp; xóa thành viên không thu hồi `ResourcePermission` của đề tài | Thiếu `PATCH /projects/{id}/members/{uid}`; `remove_project_member` không dọn `ResourcePermission` | Thêm `PATCH /projects/{id}/members/{uid}` + thu hồi `ResourcePermission` khi xóa thành viên | **NOT TESTED** live | UI `ProjectsPage` chưa gắn nút đổi role inline |
| **M00** | WorkspaceMember | Xem danh sách, xóa thành viên nhóm | Xem: thành viên nhóm; Xóa: chỉ `owner`, không xóa `owner` cuối | Chỉ có `POST /workspaces/{id}/members`, thiếu `GET` và `DELETE` | Chưa triển khai 2 route này ở backend | Thêm `GET` & `DELETE /workspaces/{id}/members/{uid}` | **NOT TESTED** live | UI quản lý thành viên cấp nhóm chưa nối nút xóa |
| **M01** | LibraryEntry | Gán/bỏ gán người đọc (`assigned_to`), sửa/xóa ghi chú cá nhân (`private_notes`), ghim/bỏ ghim | Theo `_entry_access` (`can_edit`, chủ sở hữu) | Không thể bỏ gán người đọc hoặc xóa trắng `private_notes` | `_update_scoped_matrix` kiểm tra `is not None` thay vì `model_fields_set` | Dùng `"assigned_to" in body.model_fields_set` và `"private_notes" in body.model_fields_set` | **PASS** unit suite (`test_m01_contextual_permissions.py`) | Chưa test E2E trình duyệt với 2 tài khoản |
| **M02** | Resource | Sửa tên, loại, thư mục, phạm vi chia sẻ, URL | `can_edit` / `can_share` theo `resolve_resource_access` | `client.ts` gọi `PATCH /projects/{id}/resources/{id}` bị `404` | Backend chỉ có `PATCH .../resources/{id}/share` | Thêm `PATCH /projects/{id}/resources/{id}` (`ResourceUpdateIn`) trong `m02_workspace/router.py` | **PASS** unit suite (`test_federated_resources.py`) | Upload Google Drive thật vẫn cần cấu hình phiên OAuth của người dùng |
| **M02** | ResearchIssue | Cập nhật trạng thái (`open`/`resolved`/`closed`), sửa nội dung, xóa | Tác giả hoặc `lead` | Tạo được nhưng không đóng/giải quyết/xóa được | Thiếu `PATCH` và `DELETE` trên `/issues/{issue_id}` | Thêm `PATCH` & `DELETE /projects/{id}/issues/{issue_id}` | **NOT TESTED** live | Cần nối thêm nút sửa/đóng nhanh trên UI Workspace nếu cần |
| **M03** | Milestone | Sửa, đánh dấu hoàn thành, xóa (gỡ liên kết khỏi task) | Chỉ `lead` | Tạo được nhưng không sửa hoặc xóa được | Thiếu `PATCH` & `DELETE` trên `/milestones/{milestone_id}` | Thêm `PATCH` & `DELETE` (set `task.milestone_id = None` trước khi xóa) | **NOT TESTED** live | Cần nối thêm nút sửa/xóa milestone trên UI tab Tiến độ |
| **M03** | TaskChecklist | Xóa mục checklist | `lead` hoặc `member` | Thêm/tích được nhưng không xóa được mục checklist | Thiếu `DELETE .../checklists/{item_id}` | Thêm `DELETE /projects/{id}/tasks/{id}/checklists/{item_id}` + `client.ts` | **NOT TESTED** live | Cần gắn icon xóa cạnh từng checklist item trên UI |
| **M04** | CalendarEvent | Sửa giờ/địa điểm/link họp, xóa sự kiện | Người tạo (`organizer_id`) hoặc `lead` | Tạo được nhưng không sửa hoặc hủy/xóa lịch họp được | Thiếu `PATCH` & `DELETE` trên `/events/{event_id}` | Thêm `PATCH` & `DELETE /projects/{id}/events/{event_id}` + `client.ts` | **NOT TESTED** live | Cần gắn nút sửa/xóa trong panel chi tiết sự kiện trên `CalendarPage` |
| **My Space** | ThinkingCanvas / FocusTimer | Tạo, sửa, lưu, mở lại, xóa bảng tư duy & đồng hồ | Cô lập theo `userId` (`ros-toolkit-boards-v1:${userId}`) | — | Đã cô lập theo `userId` trên trình duyệt theo đặc tả giai đoạn thử nghiệm | Giữ nguyên theo thiết kế đã duyệt | **NOT TESTED** E2E trong đợt này | Lưu trên trình duyệt (`localStorage`), chưa đồng bộ đa thiết bị qua backend |

---

## 3. Automated Checks Executed on `fix/system-wide-functional-consistency`

- **Backend `pytest`:** `21 passed` (`apps/api/tests/*`) — covers auth, JWT, Beta allowlist, M01 contextual permissions, federated resources, SSRF/XSS/CSV/path-traversal security regressions, 500 CORS + secret redaction, env whitespace stripping, and storage adapters.
- **Frontend Build (`npm run build`):** `tsc -b && vite build` succeeded with `0` errors (`dist/` generated cleanly).

## 4. Remaining Gaps Before Final Production Sign-Off

1. **Multi-Account Live E2E Verification:** Real browser walkthroughs across all 9 journeys with separate `lead`, `member`, `supervisor` (GVHD), and uninvited accounts are **NOT TESTED** in this branch and must be run on Preview/Staging before merging to `main`.
2. **UI Wiring for New Update/Delete Endpoints:** Backend endpoints and `client.ts` methods are ready for ProjectMember role update, Issue update/delete, Milestone update/delete, Checklist delete, and CalendarEvent update/delete; corresponding inline action buttons can be wired into `ProjectsPage`, `WorkspacePage`, `TasksPage`, and `CalendarPage` in the next UI pass.
