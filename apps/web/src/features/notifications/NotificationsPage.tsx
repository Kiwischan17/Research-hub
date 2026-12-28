import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationItem, NotificationPreferences, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, SlideDrawer } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type M05Tab = "inbox" | "newspaper";
type InboxFilter = "pending" | "unread" | "all" | "resolved";

const ENTITY_LINK: Record<string, string> = {
  paper: "/library",
  library_entry: "/library",
  resource: "/workspace",
  issue: "/workspace",
  task: "/tasks",
  event: "/calendar",
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  review_requested: "Yêu cầu phản biện",
  revision_requested: "Yêu cầu chỉnh sửa",
  task_assigned: "Phân công công việc",
  deadline_soon: "Sắp đến hạn",
  milestone_updated: "Cập nhật cột mốc",
  meeting_scheduled: "Lịch họp mới",
  mention: "Nhắc đến bạn",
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
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<M05Tab>("inbox");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("pending");
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const prefs = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: researchApi.getNotificationPreferences,
    enabled: settingsOpen,
    retry: false,
  });
  const updatePrefsMut = useMutation({
    mutationFn: researchApi.updateNotificationPreferences,
    onSuccess: (updated) => {
      queryClient.setQueryData(["notification-preferences"], updated);
    },
  });

  function patchPref(patch: Partial<NotificationPreferences>) {
    const current: NotificationPreferences = prefs.data ?? {
      email_enabled: true,
      push_enabled: false,
      digest_frequency: "daily",
      quiet_hours_start: "22:00:00",
      quiet_hours_end: "07:30:00",
    };
    updatePrefsMut.mutate({ ...current, ...patch });
  }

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

  const pushPermission =
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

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
              onClick={() => setSettingsOpen(true)}
              aria-label="Cài đặt thông báo"
              aria-expanded={settingsOpen}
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
                        <span className="m05-item-avatar" aria-hidden="true">{sender.initials}</span>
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
                    <span className="m05-item-avatar" aria-hidden="true">{sender.initials}</span>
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

                  {ctaLabel && selected.target_type && (
                    <div className="pt-2">
                      <button
                        type="button"
                        className="ros-btn-primary w-full sm:w-auto sm:min-w-[260px]"
                        onClick={() => navigate(ENTITY_LINK[selected.target_type!] ?? "/workspace")}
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
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
          <div className="max-w-4xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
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
                      onClick={() => navigate(n.target_type ? (ENTITY_LINK[n.target_type] ?? "/workspace") : "/workspace")}
                      className="w-full text-left py-3.5 px-2 bg-transparent border-0 hover:bg-[var(--surface-panel)] rounded transition-colors cursor-pointer flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                          {typeLabel}{projectTitle ? ` · ${projectTitle}` : ""}
                        </div>
                        <strong className="text-sm font-semibold text-[var(--text-primary)] block">
                          {cleanText(n.title)}
                        </strong>
                        {n.body && (
                          <p className="text-xs text-[var(--text-secondary)] m-0">{cleanText(n.body)}</p>
                        )}
                      </div>
                      <span className="text-xs text-[var(--text-secondary)] shrink-0">
                        {new Date(n.created_at).toLocaleDateString("vi-VN")} →
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONTEXTUAL SETTINGS DRAWER (preserves current tab, filter & scroll) */}
      <SlideDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        eyebrow="Hộp thư"
        title="Cài đặt thông báo"
        description="Cấu hình kênh nhận, tần suất bản tin và giờ yên tĩnh."
      >
        <div className="space-y-5 text-xs">
          <section className="space-y-3 pb-4 border-b border-[var(--border-subtle)]">
            <strong className="text-xs uppercase tracking-wider text-[var(--text-secondary)] block">Kênh nhận thông báo</strong>
            <label className="flex items-center justify-between cursor-pointer py-1">
              <span>Thông báo trong ứng dụng</span>
              <input type="checkbox" className="ros-switch" checked readOnly />
            </label>
            <label className="flex items-center justify-between cursor-pointer py-1">
              <span>Thông báo qua Email</span>
              <input
                type="checkbox"
                className="ros-switch"
                checked={prefs.data?.email_enabled ?? true}
                onChange={(e) => patchPref({ email_enabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer py-1">
              <span>Thông báo đẩy trình duyệt</span>
              <input
                type="checkbox"
                className="ros-switch"
                checked={Boolean(prefs.data?.push_enabled) && pushPermission === "granted"}
                onChange={(e) => patchPref({ push_enabled: e.target.checked })}
              />
            </label>
            <p className="text-[11px] text-[var(--text-secondary)] m-0">
              Quyền trình duyệt: <strong>{pushPermission === "granted" ? "Đã cấp" : pushPermission === "denied" ? "Bị chặn" : "Chưa cấp"}</strong>
            </p>
          </section>

          <section className="space-y-3">
            <strong className="text-xs uppercase tracking-wider text-[var(--text-secondary)] block">Bản tin &amp; Giờ yên tĩnh</strong>
            <label className="block space-y-1">
              <span>Tần suất gửi bản tin</span>
              <select
                value={prefs.data?.digest_frequency ?? "daily"}
                onChange={(e) => patchPref({ digest_frequency: e.target.value as NotificationPreferences["digest_frequency"] })}
                className="ros-input"
              >
                <option value="realtime">Ngay lập tức</option>
                <option value="daily">Tổng hợp hằng ngày</option>
                <option value="weekly">Tổng hợp hằng tuần</option>
                <option value="off">Tạm tắt</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span>Bắt đầu yên tĩnh</span>
                <input
                  type="time"
                  value={(prefs.data?.quiet_hours_start ?? "22:00:00").slice(0, 5)}
                  onChange={(e) => patchPref({ quiet_hours_start: `${e.target.value}:00` })}
                  className="ros-input"
                />
              </label>
              <label className="block space-y-1">
                <span>Kết thúc yên tĩnh</span>
                <input
                  type="time"
                  value={(prefs.data?.quiet_hours_end ?? "07:30:00").slice(0, 5)}
                  onChange={(e) => patchPref({ quiet_hours_end: `${e.target.value}:00` })}
                  className="ros-input"
                />
              </label>
            </div>
          </section>
        </div>
      </SlideDrawer>
    </div>
  );
}
