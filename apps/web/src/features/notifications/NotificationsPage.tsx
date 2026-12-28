import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationItem, NotificationPreferences, researchApi } from "../../shared/api/client";
import { EditorialEmptyState, StatusPill } from "../../shared/ui/EditorialPrimitives";

type M05Mode = "inbox" | "newspaper" | "preferences";

const ENTITY_LINK: Record<string, string> = {
  paper: "/library",
  library_entry: "/library",
  resource: "/workspace",
  issue: "/workspace",
  task: "/tasks",
  event: "/calendar",
};

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<M05Mode>("inbox");
  const [category, setCategory] = useState<"inbox_action" | "update">("inbox_action");
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [digestFreq, setDigestFreq] = useState<"day" | "week">("week");

  const items = useQuery({
    queryKey: ["notifications", category],
    queryFn: () => researchApi.listNotifications(category),
    retry: false,
  });
  const projects = useQuery({
    queryKey: ["projects", "all"],
    queryFn: () => researchApi.listProjects(),
    enabled: mode === "newspaper",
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

  const pushPermission =
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

  return (
    <div className="ros-work-page space-y-6">
      <header className="ros-page-header flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold m-0">
            Hộp thư
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Xem thông báo và quản lý cách nhận tin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="m02-view-switch" role="group" aria-label="Mục Hộp thư">
            <button type="button" aria-pressed={mode === "inbox"} data-active={mode === "inbox"} onClick={() => setMode("inbox")}>
              Thông báo
            </button>
            <button type="button" aria-pressed={mode === "newspaper"} data-active={mode === "newspaper"} onClick={() => setMode("newspaper")}>
              Bản tin
            </button>
            <button type="button" aria-pressed={mode === "preferences"} data-active={mode === "preferences"} onClick={() => setMode("preferences")}>
              Cài đặt
            </button>
          </div>

          {mode === "inbox" && (
            <div className="m02-view-switch">
              {(["inbox_action", "update"] as const).map((cat) => (
                <button key={cat} type="button" aria-pressed={category === cat} data-active={category === cat} onClick={() => { setCategory(cat); setSelected(null); }}>
                  {cat === "inbox_action" ? "Cần xử lý" : "Cập nhật"}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* 1A UNIFIED INBOX + 2B CONTEXTUAL PANEL */}
      {mode === "inbox" && (
        <div className={`m05-inbox-grid ${selected ? "is-open" : ""}`}>
          <section className="min-w-0">
            {items.isLoading && <p className="text-xs text-[var(--text-secondary)] p-5 m-0">Đang tải thông báo...</p>}
            {items.isError && <p className="text-xs text-[var(--review-text)] p-5 m-0" role="alert">Không thể tải hộp thư.</p>}
            {items.data && items.data.length === 0 ? (
              <div className="p-5">
                <EditorialEmptyState
                  variant="orbit"
                  title="Hộp thư đã gọn gàng"
                  description={
                    category === "inbox_action"
                      ? "Không còn yêu cầu phản biện, lời mời hay đầu việc quá hạn nào đang chờ bạn xử lý."
                      : "Chưa có cập nhật mới nào từ các đề tài bạn tham gia."
                  }
                />
              </div>
            ) : (
              (() => {
                const todayStr = new Date().toDateString();
                const all = items.data ?? [];
                const todayItems = all.filter((n) => new Date(n.created_at).toDateString() === todayStr);
                const earlierItems = all.filter((n) => new Date(n.created_at).toDateString() !== todayStr);
                const groups = [
                  { key: "today", label: "Hôm nay", list: todayItems },
                  { key: "earlier", label: "Trước đó", list: earlierItems },
                ].filter((g) => g.list.length > 0);
                return groups.map((grp) => (
                  <div key={grp.key}>
                    <div className="lin-group-head">
                      <span>{grp.label}</span>
                      <span className="font-technical text-[11px] text-[var(--text-secondary)]">{grp.list.length}</span>
                    </div>
                    <div className="ros-hairline-list px-3">
                      {grp.list.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelected(n)}
                          data-active={selected?.id === n.id}
                          className="ros-hairline-row w-full text-left flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              {!n.read_at && <span className="w-2 h-2 rounded-full bg-[#E23D8B] shrink-0" />}
                              <span className={`text-sm ${n.read_at ? "font-medium text-[var(--text-muted)]" : "font-semibold text-[var(--text)]"}`}>
                                {n.title}
                              </span>
                              <StatusPill value={n.resolved_at ? "resolved" : n.event_type} />
                            </div>
                            {n.body && <p className="text-xs text-[var(--text-muted)] mt-1 mb-0 truncate">{n.body}</p>}
                          </div>
                          <span className="font-technical text-[11px] text-[var(--text-secondary)] shrink-0">
                            {new Date(n.created_at).toLocaleDateString("vi-VN")}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ));
              })()
            )}
          </section>

          {selected && (
            <aside className="p-5 space-y-4 border-l border-[var(--border-subtle)] bg-[var(--surface-panel)]" aria-label="2B Contextual Panel">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <StatusPill value={selected.resolved_at ? "resolved" : selected.event_type} />
                <button type="button" className="ros-btn-ghost !py-1 !px-2 !text-xs" onClick={() => setSelected(null)}>
                  Đóng
                </button>
              </div>
              <strong className="text-base block">{selected.title}</strong>
              {selected.body && <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">{selected.body}</p>}
              <div className="font-technical text-[11px] text-[var(--text-secondary)]">
                Trạng thái: {selected.read_at ? "Đã đọc" : "Chưa đọc"} · {selected.resolved_at ? "Đã xử lý" : "Chưa xử lý"}
              </div>
              <div className="flex flex-wrap gap-2">
                {!selected.read_at && (
                  <button type="button" onClick={() => markReadMut.mutate(selected.id)} className="ros-btn-ghost !text-xs">
                    Đánh dấu đã đọc
                  </button>
                )}
                {!selected.resolved_at && category === "inbox_action" && (
                  <button type="button" onClick={() => resolveMut.mutate(selected.id)} className="ros-btn-primary !text-xs">
                    Xử lý xong
                  </button>
                )}
                {selected.target_type && (
                  <button
                    type="button"
                    className="ros-btn-ghost !text-xs"
                    onClick={() => navigate(ENTITY_LINK[selected.target_type!] ?? "/workspace")}
                  >
                    Mở đối tượng nguồn →
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Bản tin tóm tắt */}
      {mode === "newspaper" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-secondary)]">
              Bản tin chỉ gồm hoạt động bạn có quyền xem.
            </span>
            <div className="m02-view-switch">
              <button type="button" aria-pressed={digestFreq === "day"} data-active={digestFreq === "day"} onClick={() => setDigestFreq("day")}>Hôm nay</button>
              <button type="button" aria-pressed={digestFreq === "week"} data-active={digestFreq === "week"} onClick={() => setDigestFreq("week")}>Tuần này</button>
            </div>
          </div>

          <div className="m05-paper-grid">
            <article className="ros-card p-6 space-y-3">
              <h2 className="font-display text-2xl font-bold m-0 leading-tight">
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
                      <span className="font-medium truncate">{n.title}</span>
                      <span className="font-technical text-[11px] text-[var(--text-secondary)] shrink-0">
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
                      <span className="font-technical text-[11px] text-[var(--action-primary)] shrink-0">Mở →</span>
                    </button>
                  ))
                )}
              </div>
            </aside>
          </div>
        </section>
      )}

      {/* 4A — PREFERENCE CENTER */}
      {mode === "preferences" && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="ros-card p-5 space-y-3">
            <strong className="text-sm block">Kênh nhận thông báo</strong>
            <label className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>In-app Inbox (Mặc định bật)</span>
              <input type="checkbox" className="ros-switch" checked disabled />
            </label>
            <label className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Bản tin qua email</span>
              <input
                type="checkbox"
                className="ros-switch"
                checked={prefs.data?.email_enabled ?? true}
                disabled={prefs.isLoading || updatePrefsMut.isPending}
                onChange={(e) => patchPref({ email_enabled: e.target.checked })}
              />
            </label>
            <div className="flex items-center justify-between gap-2 text-xs py-1">
              <span>PWA Push (<strong className="font-technical">{pushPermission}</strong>)</span>
              {pushPermission === "granted" ? (
                <input
                  type="checkbox"
                  className="ros-switch"
                  checked={prefs.data?.push_enabled ?? false}
                  disabled={prefs.isLoading || updatePrefsMut.isPending}
                  onChange={(e) => patchPref({ push_enabled: e.target.checked })}
                />
              ) : pushPermission === "default" ? (
                <button
                  type="button"
                  className="ros-btn-ghost !py-1 !px-2 !text-[11px]"
                  onClick={() => {
                    if ("Notification" in window) {
                      Notification.requestPermission().then((res) => {
                        if (res === "granted") patchPref({ push_enabled: true });
                      });
                    }
                  }}
                >
                  Cấp quyền Push
                </button>
              ) : (
                <span className="font-technical text-[11px] text-[var(--text-secondary)]">Chưa cấp quyền</span>
              )}
            </div>
          </div>

          <div className="ros-card p-5 space-y-3">
            <strong className="text-sm block">Loại thông báo</strong>
            <div className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Nhiệm vụ và hạn nộp</span>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">Theo đề tài</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Cuộc họp và cột mốc</span>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">Theo đề tài</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1">
              <span>Phản hồi và đánh giá</span>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">Theo đề tài</span>
            </div>
          </div>

          <div className="ros-card p-5 space-y-3">
            <strong className="text-sm block">Timing &amp; Attention</strong>
            <label className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Tần suất Digest</span>
              <select
                value={prefs.data?.digest_frequency ?? "daily"}
                disabled={prefs.isLoading || updatePrefsMut.isPending}
                onChange={(e) => patchPref({ digest_frequency: e.target.value as NotificationPreferences["digest_frequency"] })}
                className="ros-input !w-auto !py-1 !text-xs font-technical"
              >
                <option value="realtime">Realtime</option>
                <option value="daily">Hàng ngày</option>
                <option value="weekly">Hàng tuần</option>
                <option value="off">Tắt</option>
              </select>
            </label>
            <div className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Giờ yên tĩnh</span>
              <div className="flex items-center gap-1 font-technical">
                <input
                  type="time"
                  value={(prefs.data?.quiet_hours_start ?? "22:00:00").slice(0, 5)}
                  onChange={(e) => patchPref({ quiet_hours_start: `${e.target.value}:00` })}
                  className="ros-input !w-auto !py-0.5 !px-1.5 !text-[11px]"
                  aria-label="Giờ yên tĩnh bắt đầu"
                />
                <span>–</span>
                <input
                  type="time"
                  value={(prefs.data?.quiet_hours_end ?? "07:30:00").slice(0, 5)}
                  onChange={(e) => patchPref({ quiet_hours_end: `${e.target.value}:00` })}
                  className="ros-input !w-auto !py-0.5 !px-1.5 !text-[11px]"
                  aria-label="Giờ yên tĩnh kết thúc"
                />
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] m-0">
              {updatePrefsMut.isPending
                ? "Đang lưu cấu hình..."
                : updatePrefsMut.isError
                  ? "Không thể lưu cấu hình. Thử lại sau."
                  : "Cấu hình được lưu trực tiếp vào hồ sơ thông báo của bạn."}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
