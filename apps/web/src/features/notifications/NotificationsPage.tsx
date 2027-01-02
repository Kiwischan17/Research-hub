import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationItem, researchApi } from "../../shared/api/client";
import { EditorialEmptyState } from "../../shared/ui/EditorialPrimitives";
import { SettingsTab } from "../../shared/ui/SettingsModal";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";
import { buildEntityUrl } from "../../shared/lib/deepLinks";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { useToast } from "../../shared/ui/ToastProvider";

type M05Tab = "inbox" | "newspaper";
type InboxFilter = "pending" | "unread" | "all" | "resolved";

const EVENT_TYPE_LABELS: Record<string, string> = {
  review_requested: "Yêu cầu phản biện",
  revision_requested: "Yêu cầu chỉnh sửa",
  task_assigned: "Phân công công việc",
  task_review_assigned: "Phân công kiểm tra",
  task_submitted_for_review: "Chờ kiểm tra kết quả",
  task_completed: "Hoàn thành công việc",
  deadline_soon: "Sắp đến hạn",
  milestone_updated: "Cập nhật cột mốc",
  meeting_scheduled: "Lịch họp mới",
  mention: "Nhắc đến bạn",
  library_edit_requested: "Xin quyền chỉnh sửa tài liệu",
  library_edit_approved: "Đã cấp quyền chỉnh sửa",
  library_edit_rejected: "Từ chối quyền chỉnh sửa",
  library_edit_revoked: "Thu hồi quyền chỉnh sửa",
  member_invitation: "Lời mời tham gia",
  invitation_accepted: "Đã chấp nhận lời mời",
  invitation_declined: "Đã từ chối lời mời",
};

const ENTITY_CTA_LABELS: Record<string, string> = {
  issue: "Xem yêu cầu phản biện",
  review: "Xem yêu cầu phản biện",
  task: "Xem công việc",
  event: "Xem cuộc họp",
  paper: "Mở tài liệu",
  library_entry: "Mở tài liệu",
  resource: "Xem tài nguyên",
};

function extractSender(n: NotificationItem): { name: string; initials: string } {
  const title = n.title.trim();
  const honorific = title.match(/^((?:PGS\.TS|TS\.|ThS\.)\s+[^\s]+(?:\s+[^\s]+)?)/);
  if (honorific) {
    const name = honorific[1];
    const parts = name.split(/\s+/).filter(Boolean);
    const initials = parts.slice(-2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "HT";
    return { name, initials };
  }
  return { name: "Hệ thống ResearchOS", initials: "RO" };
}

function cleanText(text: string): string {
  return text.replace(/Review Studio/gi, "Không gian phản biện");
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const outletCtx = useOutletContext<{ openSettings?: (tab?: SettingsTab) => void } | null>();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<M05Tab>("inbox");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("pending");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [digestFreq, setDigestFreq] = useState<"day" | "week">("week");

  const items = useQuery({
    queryKey: ["notifications", "all"],
    queryFn: () => researchApi.listNotifications(),
    retry: false,
  });
  const projects = useQuery({
    queryKey: ["projects", "all"],
    queryFn: () => researchApi.listProjects(),
    retry: false,
  });

  const markReadMut = useMutation({
    mutationFn: researchApi.markNotificationRead,
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (selected?.id === updated.id) setSelected(updated);
    },
  });

  const resolveMut = useMutation({
    mutationFn: researchApi.resolveNotification,
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      if (selected?.id === updated.id) setSelected(updated);
    },
  });

  const editReqDetail = useQuery({
    queryKey: ["library-edit-request", selected?.target_id],
    queryFn: () => researchApi.getLibraryEditRequest(selected!.target_id!),
    enabled: selected?.target_type === "library_edit_request" && Boolean(selected?.target_id),
    retry: false,
  });

  const approveEditMut = useMutation({
    mutationFn: (requestId: string) => researchApi.approveLibraryEditRequest(requestId),
    onSuccess: () => {
      toast.success("Đã chấp thuận quyền chỉnh sửa tài liệu.");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["library"] });
      queryClient.invalidateQueries({ queryKey: ["library-edit-request"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectEditMut = useMutation({
    mutationFn: (requestId: string) => researchApi.rejectLibraryEditRequest(requestId),
    onSuccess: () => {
      toast.info("Đã từ chối yêu cầu chỉnh sửa.");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["library-edit-request"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const acceptInviteMut = useMutation({
    mutationFn: (invitationId: string) => researchApi.acceptInvitation(invitationId),
    onSuccess: (inv) => {
      toast.success(`Đã tham gia ${inv.scope_title}.`);
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      queryClient.invalidateQueries({ queryKey: ["workspace-members"] });
      queryClient.invalidateQueries({ queryKey: ["project-members"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const declineInviteMut = useMutation({
    mutationFn: (invitationId: string) => researchApi.declineInvitation(invitationId),
    onSuccess: () => {
      toast.info("Đã từ chối lời mời.");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    (projects.data ?? []).forEach((p) => map.set(p.id, p.title));
    return map;
  }, [projects.data]);

  const filteredItems = useMemo(() => {
    const list = items.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((n) => {
      if (inboxFilter === "pending" && n.resolved_at) return false;
      if (inboxFilter === "unread" && n.read_at) return false;
      if (inboxFilter === "resolved" && !n.resolved_at) return false;
      if (q && !n.title.toLowerCase().includes(q) && !(n.body ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items.data, inboxFilter, searchQuery]);

  // Auto-select first item on desktop when opening Thông báo tab
  useEffect(() => {
    if (activeTab !== "inbox") return;
    if (typeof window !== "undefined" && window.innerWidth <= 900) return;
    if (!selected && filteredItems.length > 0) {
      setSelected(filteredItems[0]);
    } else if (selected && !filteredItems.some((x) => x.id === selected.id)) {
      setSelected(filteredItems[0] ?? null);
    }
  }, [activeTab, filteredItems, selected]);

  const todayStr = new Date().toDateString();
  const todayItems = filteredItems.filter((n) => new Date(n.created_at).toDateString() === todayStr);
  const earlierItems = filteredItems.filter((n) => new Date(n.created_at).toDateString() !== todayStr);
  const groups = [
    { key: "today", label: "Hôm nay", list: todayItems },
    { key: "earlier", label: "Trước đó", list: earlierItems },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="m05-shell">
      {/* Unified Header: Hộp thư + 2 small tabs (Thông báo | Bản tin) + Settings gear */}
      <header className="m05-header">
        <div className="m05-header-top">
          <h1 className="ros-db-title">Hộp thư</h1>

          <div className="flex items-center gap-1.5">
            {activeTab === "inbox" && searchOpen && (
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm thông báo..."
                className="ros-input !h-8 !py-1 !px-2.5 !text-xs !w-44 sm:!w-56"
              />
            )}
            {activeTab === "inbox" && (
              <button
                type="button"
                className="m04-icon-btn"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Tìm kiếm thông báo"
                aria-expanded={searchOpen}
                title="Tìm kiếm"
              >
                <MaterialIcon name="search" size={18} />
              </button>
            )}
            <button
              type="button"
              className="m04-icon-btn"
              onClick={() => outletCtx?.openSettings?.("notifications")}
              aria-label="Cài đặt thông báo"
              title="Cài đặt thông báo"
            >
              <MaterialIcon name="settings" size={18} />
            </button>
          </div>
        </div>

        <nav className="ros-db-tabs" role="tablist" aria-label="Chế độ Hộp thư">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "inbox"}
            data-active={activeTab === "inbox"}
            className="ros-db-tab"
            onClick={() => setActiveTab("inbox")}
          >
            <MaterialIcon name="notifications" size={15} />
            <span>Thông báo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "newspaper"}
            data-active={activeTab === "newspaper"}
            className="ros-db-tab"
            onClick={() => setActiveTab("newspaper")}
          >
            <MaterialIcon name="library" size={15} />
            <span>Bản tin</span>
          </button>
        </nav>
      </header>

      {/* TAB 1: THÔNG BÁO (Full-Height Split-Pane) */}
      {activeTab === "inbox" && (
        <div className={`m05-split ${selected ? "is-open" : ""}`}>
          <section className="m05-list-pane" aria-label="Danh sách thông báo">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2">
              <select
                value={inboxFilter}
                onChange={(e) => setInboxFilter(e.target.value as InboxFilter)}
                aria-label="Lọc thông báo"
                className="ros-input !min-h-[32px] !py-1 !px-3 !text-xs !rounded-full font-medium"
              >
                <option value="pending">Cần xử lý</option>
                <option value="unread">Chưa đọc</option>
                <option value="all">Tất cả</option>
                <option value="resolved">Đã xử lý</option>
              </select>
            </div>

            {items.isLoading && <p className="text-xs text-[var(--text-secondary)] p-5 m-0">Đang tải thông báo...</p>}
            {items.isError && <p className="text-xs text-[var(--review-text)] p-5 m-0" role="alert">Không thể tải hộp thư.</p>}
            {!items.isLoading && !items.isError && filteredItems.length === 0 ? (
              <div className="p-6">
                <EditorialEmptyState
                  variant="orbit"
                  title="Hộp thư đã gọn gàng"
                  description={
                    inboxFilter === "pending"
                      ? "Không còn yêu cầu phản biện hay đầu việc nào đang chờ bạn xử lý."
                      : "Chưa có thông báo nào phù hợp bộ lọc hiện tại."
                  }
                />
              </div>
            ) : (
              groups.map((grp) => (
                <div key={grp.key}>
                  <div className="m05-group-label">{grp.label}</div>
                  {grp.list.map((n) => {
                    const sender = extractSender(n);
                    const projectTitle = n.project_id ? projectMap.get(n.project_id) : null;
                    const shortDate = new Date(n.created_at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => setSelected(n)}
                        data-active={selected?.id === n.id}
                        className="m05-item-row"
                      >
                        <UserAvatar name={sender.name} seed={sender.name} size={30} decorative />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-semibold text-[var(--text-primary)] truncate">{sender.name}</span>
                            <span className="text-[11px] text-[var(--text-secondary)] shrink-0">{shortDate}</span>
                          </div>
                          <div className={`text-[13px] leading-snug truncate ${n.read_at ? "font-normal text-[var(--text-secondary)]" : "font-semibold text-[var(--text-primary)]"}`}>
                            {cleanText(n.title)}
                          </div>
                          {projectTitle && (
                            <div className="text-[11.5px] text-[var(--text-secondary)] truncate">{projectTitle}</div>
                          )}
                        </div>
                        {!n.read_at ? <span className="m05-unread-dot" aria-label="Chưa đọc" /> : <span />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </section>

          {selected && (() => {
            const sender = extractSender(selected);
            const typeLabel = EVENT_TYPE_LABELS[selected.event_type] ?? "Cập nhật nghiên cứu";
            const ctaLabel = selected.target_type ? (ENTITY_CTA_LABELS[selected.target_type] ?? "Xem chi tiết") : null;
            const projectTitle = selected.project_id ? projectMap.get(selected.project_id) : null;
            const fullDate = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(selected.created_at));
            return (
              <aside className="m05-detail-pane" aria-label="Chi tiết thông báo">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="md:hidden ros-btn-ghost !min-h-[28px] !py-1 !px-2 !text-xs"
                    >
                      ← Quay lại
                    </button>
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {typeLabel}{selected.resolved_at ? " · Đã xử lý" : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {!selected.read_at && (
                      <button
                        type="button"
                        className="m04-icon-btn"
                        onClick={() => markReadMut.mutate(selected.id)}
                        aria-label="Đánh dấu đã đọc"
                        title="Đánh dấu đã đọc"
                      >
                        <MaterialIcon name="check" size={17} />
                      </button>
                    )}
                    {!selected.resolved_at && (
                      <button
                        type="button"
                        className="m04-icon-btn"
                        onClick={() => resolveMut.mutate(selected.id)}
                        aria-label="Đánh dấu đã xử lý"
                        title="Xử lý xong"
                      >
                        <MaterialIcon name="tasks" size={17} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="m04-icon-btn"
                      onClick={() => setSelected(null)}
                      aria-label="Đóng chi tiết thông báo"
                      title="Đóng"
                    >
                      <MaterialIcon name="close" size={17} />
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="text-2xl font-bold m-0 leading-snug text-[var(--text-primary)]">
                    {cleanText(selected.title)}
                  </h2>

                  <div className="flex items-center gap-3 pb-4 border-b border-[var(--border-subtle)]">
                    <UserAvatar name={sender.name} seed={sender.name} size={34} decorative />
                    <div className="min-w-0">
                      <strong className="text-sm font-semibold block text-[var(--text-primary)]">{sender.name}</strong>
                      <span className="text-xs text-[var(--text-secondary)]">{fullDate}</span>
                    </div>
                  </div>

                  {selected.body && (
                    <p className="text-sm text-[var(--text-primary)] m-0 leading-relaxed">
                      {cleanText(selected.body)}
                    </p>
                  )}

                  {projectTitle && (
                    <div className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <MaterialIcon name="folder" size={15} />
                      <span>{projectTitle}</span>
                    </div>
                  )}

                  {selected.target_type === "library_edit_request" && editReqDetail.data && (
                    <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3 text-xs">
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                          {editReqDetail.data.scope_label}
                        </div>
                        <strong className="text-sm text-[var(--text-primary)] block">
                          {editReqDetail.data.paper_title}
                        </strong>
                        {editReqDetail.data.reason && (
                          <p className="m-0 text-[var(--text-secondary)]">
                            Lý do: {editReqDetail.data.reason}
                          </p>
                        )}
                      </div>

                      {editReqDetail.data.can_decide ? (
                        <>
                          <div className="p-2.5 rounded-md bg-[var(--pastel-butter-bg)] text-[var(--pastel-butter-fg)] leading-relaxed">
                            Lưu ý: Khi chấp thuận, <strong>{editReqDetail.data.requester_name}</strong> sẽ có quyền chỉnh sửa và <strong>quyền xóa tài liệu này</strong> khỏi phạm vi thư viện tương ứng.
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={approveEditMut.isPending || rejectEditMut.isPending}
                              onClick={() => approveEditMut.mutate(editReqDetail.data!.id)}
                              className="ros-btn-primary !min-h-[34px] !py-1.5 !px-4 !text-xs"
                            >
                              {approveEditMut.isPending ? "Đang xử lý…" : "Chấp thuận"}
                            </button>
                            <button
                              type="button"
                              disabled={approveEditMut.isPending || rejectEditMut.isPending}
                              onClick={() => rejectEditMut.mutate(editReqDetail.data!.id)}
                              className="ros-btn-ghost !min-h-[34px] !py-1.5 !px-4 !text-xs"
                            >
                              Từ chối
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="text-xs font-medium text-[var(--text-secondary)]">
                          Trạng thái:{" "}
                          {editReqDetail.data.status === "approved"
                            ? "Đã chấp thuận"
                            : editReqDetail.data.status === "rejected"
                              ? "Đã từ chối"
                              : editReqDetail.data.status === "cancelled"
                                ? "Người gửi đã hủy"
                                : "Đang chờ"}
                        </div>
                      )}
                    </div>
                  )}

                  {selected.target_type === "invitation" && selected.target_id && (
                    <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3 text-xs">
                      <div className="space-y-1">
                        <strong className="text-sm text-[var(--text-primary)] block">{selected.title}</strong>
                        {selected.body && <p className="m-0 text-[var(--text-secondary)]">{selected.body}</p>}
                      </div>
                      {!selected.resolved_at ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={acceptInviteMut.isPending || declineInviteMut.isPending}
                            onClick={() => acceptInviteMut.mutate(selected.target_id!)}
                            className="ros-btn-primary !min-h-[34px] !py-1.5 !px-4 !text-xs"
                          >
                            {acceptInviteMut.isPending ? "Đang xử lý…" : "Chấp nhận"}
                          </button>
                          <button
                            type="button"
                            disabled={acceptInviteMut.isPending || declineInviteMut.isPending}
                            onClick={() => declineInviteMut.mutate(selected.target_id!)}
                            className="ros-btn-ghost !min-h-[34px] !py-1.5 !px-4 !text-xs"
                          >
                            Từ chối
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-[var(--text-secondary)]">Đã phản hồi lời mời này.</div>
                      )}
                    </div>
                  )}

                  {ctaLabel && selected.target_type && selected.target_type !== "library_edit_request" && selected.target_type !== "invitation" && (
                    <div className="pt-2">
                      <button
                        type="button"
                        className="ros-btn-primary w-full sm:w-auto sm:min-w-[260px]"
                        onClick={() => {
                          navigate(
                            buildEntityUrl({
                              entityType: selected.target_type,
                              entityId: selected.target_id,
                              projectId: selected.project_id,
                            })
                          );
                        }}
                      >
                        <span>{ctaLabel}</span>
                        <MaterialIcon name="diagonal" size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            );
          })()}
        </div>
      )}

      {/* TAB 2: BẢN TIN (Minimal Research Digest) */}
      {activeTab === "newspaper" && (
        <div className="flex-1 min-h-0 overflow-y-auto px-6 sm:px-10 py-6">
          <div className="w-full max-w-[1140px] mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5 border-b border-[var(--border-subtle)]">
              <div>
                <h2 className="text-lg font-bold m-0 text-[var(--text-primary)]">
                  Bản tin nghiên cứu {digestFreq === "day" ? "hôm nay" : "tuần này"}
                </h2>
                <span className="text-xs text-[var(--text-secondary)]">
                  Tổng hợp hoạt động thực tế trong các đề tài bạn tham gia.
                </span>
              </div>
              <div className="m02-view-switch" role="group" aria-label="Kỳ bản tin">
                <button type="button" aria-pressed={digestFreq === "day"} data-active={digestFreq === "day"} onClick={() => setDigestFreq("day")}>
                  Hôm nay
                </button>
                <button type="button" aria-pressed={digestFreq === "week"} data-active={digestFreq === "week"} onClick={() => setDigestFreq("week")}>
                  Tuần này
                </button>
              </div>
            </div>

            {(items.data ?? []).length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] m-0">Chưa có hoạt động mới trong kỳ bản tin này.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {(items.data ?? []).map((n) => {
                  const projectTitle = n.project_id ? projectMap.get(n.project_id) : null;
                  const typeLabel = EVENT_TYPE_LABELS[n.event_type] ?? "Cập nhật nghiên cứu";
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() =>
                        navigate(
                          buildEntityUrl({
                            entityType: n.target_type,
                            entityId: n.target_id,
                            projectId: n.project_id,
                          })
                        )
                      }
                      className="w-full text-left py-4 px-0 bg-transparent border-0 hover:bg-[var(--surface-hover)] rounded-md transition-colors cursor-pointer flex items-center justify-between gap-6"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                          {typeLabel}{projectTitle ? ` · ${projectTitle}` : ""}
                        </div>
                        <strong className="text-sm font-semibold text-[var(--text-primary)] block truncate">
                          {cleanText(n.title)}
                        </strong>
                        {n.body && (
                          <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">{cleanText(n.body)}</p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] tabular-nums shrink-0">
                        <span>{new Date(n.created_at).toLocaleDateString("vi-VN")}</span>
                        <span aria-hidden="true">→</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* End of unified M05 Tabs (Settings opens via shared Global SettingsModal) */}
    </div>
  );
}
