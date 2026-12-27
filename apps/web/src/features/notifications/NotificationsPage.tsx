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
    <div style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <p className="font-technical" style={{ fontSize: 11, color: "var(--action)", margin: 0 }}>M05 · NOTIFICATION CENTER</p>
          <h1 className="font-display" style={{ fontSize: 32, margin: "2px 0 0" }}>Hộp thư Công việc &amp; Thông báo</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {(["inbox_action", "update"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className="font-technical"
              style={{
                padding: "7px 12px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                background: category === cat ? "var(--action)" : "var(--surface-elevated)",
                color: category === cat ? "var(--on-action)" : "var(--text)",
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {cat === "inbox_action" ? "Inbox (Cần xử lý)" : "Cập nhật chung"}
            </button>
          ))}
        </div>
      </header>

      <section style={{ background: "var(--surface-elevated)", border: "1px solid var(--border)", borderRadius: 12, padding: 18, display: "grid", gap: 10 }}>
        {items.data?.map((n) => (
          <div key={n.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border-subtle)" }}>
            <div>
              <div style={{ fontWeight: n.read_at ? 500 : 700, fontSize: 13 }}>{n.title}</div>
              {n.body && <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0 0" }}>{n.body}</p>}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {!n.read_at && (
                <button type="button" onClick={() => markReadMut.mutate(n.id)} className="font-technical" style={{ fontSize: 11, padding: "5px 10px", borderRadius: 6, border: "1px solid var(--border)", cursor: "pointer" }}>
                  Đã đọc
                </button>
              )}
              {!n.resolved_at && (
                <button type="button" onClick={() => resolveMut.mutate(n.id)} className="font-technical" style={{ fontSize: 11, padding: "5px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--brand-digital-mint)", color: "var(--brand-deep-ink)", fontWeight: 600, cursor: "pointer" }}>
                  Đã xử lý
                </button>
              )}
            </div>
          </div>
        ))}
        {items.data?.length === 0 && <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Không có mục nào trong danh sách này.</p>}
      </section>
    </div>
  );
}
