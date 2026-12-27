import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { researchApi } from "../../shared/api/client";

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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[11px] uppercase tracking-widest text-[var(--action)] m-0">M05 · NOTIFICATION CENTER</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 mb-0">Hộp thư Công việc &amp; Thông báo</h1>
        </div>
        <div className="flex gap-2">
          {(["inbox_action", "update"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`font-technical text-[11px] px-3.5 py-2 rounded-lg border cursor-pointer transition ${
                category === cat
                  ? "bg-[var(--action)] text-[var(--on-action)] border-[var(--border)] font-bold"
                  : "bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text)]"
              }`}
            >
              {cat === "inbox_action" ? "Inbox (Cần xử lý)" : "Cập nhật chung"}
            </button>
          ))}
        </div>
      </header>

      <section className="ros-card p-5 space-y-3">
        {items.data?.map((n) => (
          <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)]">
            <div>
              <div className={`text-sm ${n.read_at ? "font-medium" : "font-bold"}`}>{n.title}</div>
              {n.body && <p className="text-xs text-[var(--text-muted)] mt-1 mb-0">{n.body}</p>}
            </div>
            <div className="flex gap-2">
              {!n.read_at && (
                <button type="button" onClick={() => markReadMut.mutate(n.id)} className="font-technical text-xs px-3 py-1 rounded-lg border border-[var(--border)] cursor-pointer">
                  Đã đọc
                </button>
              )}
              {!n.resolved_at && (
                <button type="button" onClick={() => resolveMut.mutate(n.id)} className="ros-btn-mint !py-1 !px-3 !text-xs">
                  Đã xử lý
                </button>
              )}
            </div>
          </div>
        ))}
        {items.data?.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] text-center py-6">Không có mục nào trong danh sách này.</p>
        )}
      </section>
    </div>
  );
}
