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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M05 · THE SIGNALS OF DISCOVERY · QUIET INTELLIGENCE
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Hộp thư Nghiên cứu &amp; Bản tin Khoa học
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1 mb-0">
            Đã đọc không đồng nghĩa với đã xử lý · Không tự động hoàn thành nhiệm vụ gốc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="m02-view-switch" role="tablist" aria-label="Chế độ M05">
            <button type="button" role="tab" aria-selected={mode === "inbox"} data-active={mode === "inbox"} onClick={() => setMode("inbox")}>
              1A · Unified Inbox
            </button>
            <button type="button" role="tab" aria-selected={mode === "newspaper"} data-active={mode === "newspaper"} onClick={() => setMode("newspaper")}>
              3A · Research Newspaper
            </button>
            <button type="button" role="tab" aria-selected={mode === "preferences"} data-active={mode === "preferences"} onClick={() => setMode("preferences")}>
              4A · Preferences
            </button>
          </div>

          {mode === "inbox" && (
            <div className="m02-view-switch">
              {(["inbox_action", "update"] as const).map((cat) => (
                <button key={cat} type="button" data-active={category === cat} onClick={() => { setCategory(cat); setSelected(null); }}>
                  {cat === "inbox_action" ? "Actionable" : "Notification"}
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

      {/* 3A — RESEARCH NEWSPAPER (RESEARCH DIGEST) */}
      {mode === "newspaper" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-technical text-[11px] text-[var(--text-secondary)] uppercase">
              Research Digest ({digestFreq === "day" ? "Ngày" : "Tuần"}) · Tách biệt với Research Briefing GVHD
            </span>
            <div className="m02-view-switch">
              <button type="button" data-active={digestFreq === "day"} onClick={() => setDigestFreq("day")}>Bản tin Ngày</button>
              <button type="button" data-active={digestFreq === "week"} onClick={() => setDigestFreq("week")}>Bản tin Tuần</button>
            </div>
          </div>

          <div className="m05-paper-grid">
            <article className="ros-card p-6 space-y-3 bg-[var(--surface-panel)]">
              <span className="font-technical text-[11px] text-[var(--action-primary)] uppercase">Tổng hợp từ dữ liệu được phép truy cập</span>
              <h2 className="font-display text-3xl font-semibold m-0 leading-tight">
                Chuyển động Nghiên cứu Cá nhân hóa
              </h2>
              <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                Hiện ghi nhận <strong>{items.data?.length ?? 0}</strong> tín hiệu trong danh mục hiện hành trên <strong>{projects.data?.length ?? 0}</strong> đề tài bạn tham gia.
              </p>
              <div className="ros-hairline-list pt-2">
                {(items.data ?? []).slice(0, 4).map((n) => (
                  <div key={n.id} className="ros-hairline-row flex justify-between gap-3 text-xs">
                    <span className="font-medium">{n.title}</span>
                    <span className="font-technical text-[var(--text-secondary)]">{new Date(n.created_at).toLocaleDateString("vi-VN")}</span>
                  </div>
                ))}
              </div>
            </article>

            <div className="space-y-4">
              <div className="p-5 rounded-xl bg-[#5DEA90] text-[#151525] space-y-1.5">
                <span className="font-technical text-[10.5px] font-bold uppercase">M01 · M02 · M03</span>
                <strong className="font-display text-2xl block">Truy cập đối tượng nguồn</strong>
                <p className="text-xs m-0">Mọi mục trong bản tin đều dẫn trực tiếp tới tài liệu, nhiệm vụ hoặc thảo luận nếu bạn còn quyền.</p>
              </div>
              <div className="p-5 rounded-xl bg-[#2A28AD] text-[#F6FBFA] space-y-1.5">
                <span className="font-technical text-[10.5px] font-bold uppercase">MINH BẠCH</span>
                <strong className="font-display text-2xl block">Không suy diễn AI</strong>
                <p className="text-xs m-0 opacity-90">Bản tin chỉ phản ánh sự kiện thực tế đã xảy ra, không chấm điểm hay xếp hạng thành viên.</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4A — PREFERENCE CENTER */}
      {mode === "preferences" && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="ros-card p-5 space-y-3">
            <strong className="text-sm block">Delivery Channels</strong>
            <label className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>In-app Inbox (Mặc định bật)</span>
              <input type="checkbox" className="ros-switch" checked disabled />
            </label>
            <label className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Email Digest</span>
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
            <strong className="text-sm block">Notification Categories</strong>
            <div className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Nhiệm vụ &amp; Deadline (M03)</span>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">Theo đề tài</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1 border-b border-[var(--border-subtle)]">
              <span>Cuộc họp &amp; Milestone (M04)</span>
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">Theo đề tài</span>
            </div>
            <div className="flex items-center justify-between text-xs py-1">
              <span>Phản hồi &amp; Đánh giá (M02 / GVHD)</span>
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
