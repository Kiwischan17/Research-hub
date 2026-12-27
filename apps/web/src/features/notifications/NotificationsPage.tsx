import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { researchApi } from "../../shared/api/client";
import { EditorialEmptyState, StatusPill } from "../../shared/ui/EditorialPrimitives";
import { MaterialIcon } from "../../shared/ui/MaterialIcon";

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<"inbox_action" | "update">("inbox_action");

  const items = useQuery({
    queryKey: ["notifications", category],
    queryFn: () => researchApi.listNotifications(category),
  });

  const markReadMut = useMutation({
    mutationFn: researchApi.markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const resolveMut = useMutation({
    mutationFn: researchApi.resolveNotification,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">
            M05 · ACTIONABLE INBOX &amp; UPDATES
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">
            Hộp thư Công việc &amp; Thông báo
          </h1>
        </div>

        <div className="flex gap-1.5">
          {(["inbox_action", "update"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`font-technical text-[11px] px-3.5 py-1.5 rounded-full border cursor-pointer transition ${
                category === cat
                  ? "bg-[var(--action)] text-[var(--on-action)] border-transparent font-semibold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {cat === "inbox_action" ? "Cần xử lý (Actionable)" : "Cập nhật chung"}
            </button>
          ))}
        </div>
      </header>

      <section className="ros-card p-6">
        {items.data && items.data.length === 0 ? (
          <EditorialEmptyState
            variant="orbit"
            title="Hộp thư đã gọn gàng"
            description={
              category === "inbox_action"
                ? "Không còn yêu cầu phản biện, lời mời hay đầu việc quá hạn nào đang chờ bạn xử lý."
                : "Chưa có cập nhật mới nào từ các đề tài bạn tham gia."
            }
          />
        ) : (
          <div className="ros-hairline-list">
            {items.data?.map((n) => (
              <div key={n.id} className="ros-hairline-row flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.read_at && <span className="w-2 h-2 rounded-full bg-[#E23D8B] shrink-0" />}
                    <span className={`text-sm ${n.read_at ? "font-medium text-[var(--text-muted)]" : "font-semibold text-[var(--text)]"}`}>
                      {n.title}
                    </span>
                    <StatusPill value={n.resolved_at ? "resolved" : n.event_type} />
                  </div>
                  {n.body && <p className="text-xs text-[var(--text-muted)] mt-1 mb-0 leading-relaxed">{n.body}</p>}
                </div>

                <div className="ros-row-actions flex items-center gap-2 shrink-0">
                  {!n.read_at && (
                    <button
                      type="button"
                      onClick={() => markReadMut.mutate(n.id)}
                      className="ros-btn-ghost !py-1 !px-2.5 !text-xs"
                    >
                      Đã đọc
                    </button>
                  )}
                  {!n.resolved_at && (
                    <button
                      type="button"
                      onClick={() => resolveMut.mutate(n.id)}
                      className="ros-btn-primary !py-1 !px-2.5 !text-xs"
                    >
                      <MaterialIcon name="check" size={14} />
                      <span>Hoàn tất</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
