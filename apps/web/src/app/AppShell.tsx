import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { researchApi } from "../shared/api/client";
import { supabase } from "../shared/api/supabase";
import { MaterialIcon, MaterialIconName } from "../shared/ui/MaterialIcon";

const NAV_ITEMS: Array<{ to: string; label: string; icon: MaterialIconName }> = [
  { to: "/", label: "Không gian", icon: "home" },
  { to: "/library", label: "Thư viện", icon: "library" },
  { to: "/workspace", label: "Workspace", icon: "workspace" },
  { to: "/tasks", label: "Nhiệm vụ", icon: "tasks" },
  { to: "/calendar", label: "Lịch họp", icon: "calendar" },
  { to: "/notifications", label: "Thông báo", icon: "notifications" },
];

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const health = useQuery({ queryKey: ["api-health"], queryFn: researchApi.health, retry: false });

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUserEmail(data.session?.user?.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    navigate("/login");
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", paddingBottom: 88 }}>
      <header
        style={{
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--surface-elevated)",
          padding: "12px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <strong className="font-display" style={{ fontSize: 22 }}>ResearchOS</strong>
          <span className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>
            API: {health.isSuccess ? "connected" : health.isError ? "offline" : "checking"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {userEmail ? (
            <>
              <span className="font-technical" style={{ fontSize: 11, color: "var(--text-muted)" }}>{userEmail}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="font-technical"
                style={{
                  fontSize: 12,
                  padding: "6px 12px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "transparent",
                  color: "var(--text)",
                  cursor: "pointer",
                }}
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="font-technical"
              style={{
                fontSize: 12,
                padding: "6px 12px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                color: "var(--text)",
                textDecoration: "none",
              }}
            >
              Đăng nhập
            </Link>
          )}
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "28px 24px" }}>
        <Outlet />
      </main>

      <nav
        aria-label="Điều hướng chính"
        style={{
          position: "fixed",
          bottom: 20,
          left: "50%",
          transform: "translateX(-50%)",
          background: "var(--brand-deep-ink)",
          color: "var(--brand-vapour)",
          borderRadius: 999,
          padding: "8px 14px",
          display: "flex",
          alignItems: "center",
          gap: 8,
          border: "1px solid rgba(93, 234, 144, 0.35)",
          boxShadow: "0 10px 30px rgba(21, 21, 37, 0.25)",
        }}
      >
        {NAV_ITEMS.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 12px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: active ? 600 : 400,
                textDecoration: "none",
                background: active ? "var(--brand-digital-mint)" : "transparent",
                color: active ? "var(--brand-deep-ink)" : "var(--brand-vapour)",
              }}
            >
              <MaterialIcon name={item.icon} size={18} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
