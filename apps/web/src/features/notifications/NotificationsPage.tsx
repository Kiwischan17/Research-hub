import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationItem, NotificationPreferences, researchApi } from "../../shared/api/client";
import { EditorialEmptyState } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

type M05Mode = "inbox" | "newspaper" | "preferences";
type InboxFilterTab = "pending" | "all" | "resolved";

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
  const [mode, setMode] = useState<M05Mode>("inbox");
  const [filterTab, setFilterTab] = useState<InboxFilterTab>("pending");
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
    enabled: mode === "preferences",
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
      if (filterTab === "pending" && n.resolved_at) return false;
      if (filterTab === "resolved" && !n.resolved_at) return false;
      if (q && !n.title.toLowerCase().includes(q) && !(n.body ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items.data, filterTab, searchQuery]);

  // Auto-select first item on desktop when opening Inbox with items
  useEffect(() => {
    if (mode !== "inbox") return;
    if (typeof window !== "undefined" && window.innerWidth <= 900) return;
    if (!selected && filteredItems.length > 0) {
      setSelected(filteredItems[0]);
    } else if (selected && !filteredItems.some((x) => x.id === selected.id)) {
      setSelected(filteredItems[0] ?? null);
    }
  }, [mode, filteredItems, selected]);

  const pushPermission =
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

  if (mode === "newspaper" || mode === "preferences") {
    return (
      <div className="ros-db-page">
        <header className="ros-db-header border-b border-[var(--border-subtle)] pb-3">
          <div className="ros-db-title-group">
            <button
              type="button"
              onClick={() => setMode("inbox")}
              className="ros-btn-ghost !min-h-[30px] !py-1 !px-2.5 !text-xs"
            >
              ← Hộp thư
            </button>
            <h1 className="ros-db-title">{mode === "newspaper" ? "Bản tin nghiên cứu" : "Cài đặt thông báo"}</h1>
          </div>
          {mode === "newspaper" && (
            <div className="m02-view-switch">
              <button type="button" aria-pressed={digestFreq === "day"} data-active={digestFreq === "day"} onClick={() => setDigestFreq("day")}>Hôm nay</button>
              <button type="button" aria-pressed={digestFreq === "week"} data-active={digestFreq === "week"} onClick={() => setDigestFreq("week")}>Tuần này</button>
            </div>
          )}
        </header>

        {mode === "newspaper" ? (
          <div className="m05-paper-grid pt-2">
            <article className="ros-card p-6 space-y-3">
              <h2 className="text-xl font-bold m-0 leading-tight">
                Hoạt động {digestFreq === "day" ? "hôm nay" : "tuần này"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] m-0">
                {items.data?.length ?? 0} thông báo · {projects.data?.length ?? 0} đề tài đang tham gia.
              </p>
              <div className="ros-hairline-list pt-1">
                {(items.data ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-4 m-0">Chưa có hoạt động mới trong khoảng thời gian này.</p>
                ) : (
                  (items.data ?? []).slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => navigate(n.target_type ? (ENTITY_LINK[n.target_type] ?? "/workspace") : "/workspace")}
                      className="ros-hairline-row w-full text-left flex items-center justify-between gap-3 text-xs cursor-pointer"
                    >
                      <span className="font-medium truncate">{cleanText(n.title)}</span>
                      <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                        {new Date(n.created_at).toLocaleDateString("vi-VN")} →
                      </span>
                    </button>
                  ))
                )}
              </div>
            </article>

            <aside className="ros-card p-5 space-y-3">
              <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">
                Đề tài của bạn
              </strong>
              <div className="ros-hairline-list">
                {(projects.data ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-3 m-0">Chưa có đề tài nào.</p>
                ) : (
                  (projects.data ?? []).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigate(`/workspace?project=${p.id}`)}
                      className="ros-hairline-row w-full text-left flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-medium truncate">{p.title}</span>
                      <span className="text-[11px] text-[var(--action-primary)] shrink-0">Mở →</span>
                    </button>
                  ))
                )}
              </div>
            </aside>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-4xl pt-2">
            <section className="ros-card p-5 space-y-3">
              <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">Kênh nhận thông báo</strong>
              <label className="flex items-center justify-between text-xs cursor-pointer py-1">
                <span>Thông báo trong ứng dụng</span>
                <input type="checkbox" checked readOnly />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer py-1">
                <span>Thông báo qua Email</span>
                <input
                  type="checkbox"
                  checked={prefs.data?.email_enabled ?? true}
                  onChange={(e) => patchPref({ email_enabled: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between text-xs cursor-pointer py-1">
                <span>Thông báo đẩy trình duyệt</span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs.data?.push_enabled) && pushPermission === "granted"}
                  onChange={(e) => patchPref({ push_enabled: e.target.checked })}
                />
              </label>
              <p className="text-[11px] text-[var(--text-secondary)] m-0">
                Quyền trình duyệt: <strong>{pushPermission === "granted" ? "Đã cấp" : pushPermission === "denied" ? "Bị chặn" : "Chưa cấp"}</strong>
              </p>
            </section>

            <section className="ros-card p-5 space-y-3">
              <strong className="text-sm block border-b border-[var(--border-subtle)] pb-2">Tần suất bản tin &amp; Giờ yên tĩnh</strong>
              <label className="block space-y-1 text-xs">
                <span>Tần suất bản tin</span>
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
              <div className="grid grid-cols-2 gap-3 text-xs">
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
        )}
      </div>
    );
  }

  const todayStr = new Date().toDateString();
  const todayItems = filteredItems.filter((n) => new Date(n.created_at).toDateString() === todayStr);
  const earlierItems = filteredItems.filter((n) => new Date(n.created_at).toDateString() !== todayStr);
  const groups = [
    { key: "today", label: "Hôm nay", list: todayItems },
    { key: "earlier", label: "Trước đó", list: earlierItems },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="m05-shell">
      {/* Notion-style Inbox Header & Filter Tabs */}
      <header className="m05-header">
        <div className="m05-header-top">
          <h1 className="ros-db-title">Hộp thư</h1>

          <div className="flex items-center gap-1.5">
            {searchOpen && (
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm thông báo..."
                className="ros-input !h-8 !py-1 !px-2.5 !text-xs !w-44 sm:!w-56"
              />
            )}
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
            <button
              type="button"
              className="m04-icon-btn"
              onClick={() => setMode("newspaper")}
              aria-label="Bản tin nghiên cứu"
              title="Bản tin nghiên cứu"
            >
              <MaterialIcon name="library" size={18} />
            </button>
            <button
              type="button"
              className="m04-icon-btn"
              onClick={() => setMode("preferences")}
              aria-label="Cài đặt thông báo"
              title="Cài đặt"
            >
              <MaterialIcon name="settings" size={18} />
            </button>
          </div>
        </div>

        <nav className="ros-db-tabs" role="tablist" aria-label="Bộ lọc hộp thư">
          {(
            [
              { id: "pending", label: "Cần xử lý" },
              { id: "all", label: "Tất cả" },
              { id: "resolved", label: "Đã xử lý" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterTab === tab.id}
              data-active={filterTab === tab.id}
              className="ros-db-tab"
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Full-Height Split-Pane Inbox */}
      <div className={`m05-split ${selected ? "is-open" : ""}`}>
        {/* Left Pane: Compact Notification List */}
        <section className="m05-list-pane" aria-label="Danh sách thông báo">
          {items.isLoading && <p className="text-xs text-[var(--text-secondary)] p-5 m-0">Đang tải thông báo...</p>}
          {items.isError && <p className="text-xs text-[var(--review-text)] p-5 m-0" role="alert">Không thể tải hộp thư.</p>}
          {!items.isLoading && !items.isError && filteredItems.length === 0 ? (
            <div className="p-6">
              <EditorialEmptyState
                variant="orbit"
                title="Hộp thư đã gọn gàng"
                description={
                  filterTab === "pending"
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

        {/* Right Pane: Spacious Email-like Notification Detail */}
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
    </div>
  );
}
