import { FormEvent, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { SearchHit, researchApi } from "../shared/api/client";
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
  const [dark, setDark] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const health = useQuery({ queryKey: ["api-health"], queryFn: researchApi.health, retry: false });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  }, [dark]);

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
    if (supabase) await supabase.auth.signOut();
    navigate("/login");
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const hits = await researchApi.globalSearch(searchTerm.trim());
      setSearchResults(hits);
    } catch {
      setSearchResults([]);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-editorial-dots pb-28">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface-elevated)]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5 no-underline text-[var(--text)]">
              <div className="w-8 h-8 rounded-lg bg-[#151525] border border-[#5DEA90] flex items-center justify-center">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="8" stroke="#5DEA90" strokeWidth="2" />
                  <circle cx="12" cy="12" r="3" fill="#E23D8B" />
                </svg>
              </div>
              <span className="font-display text-2xl font-bold tracking-tight">ResearchOS</span>
            </Link>

            <span className="hidden sm:inline-flex items-center gap-1.5 font-technical text-[11px] px-2.5 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-muted)]">
              <span className={`w-1.5 h-1.5 rounded-full ${health.isSuccess ? "bg-[#5DEA90]" : "bg-[#E23D8B]"}`} />
              {health.isSuccess ? "API Connected" : "API Offline"}
            </span>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex items-center flex-1 max-w-md relative">
            <input
              placeholder="Tìm tài liệu, mã nguồn, nhiệm vụ (có/không dấu)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="ros-input !rounded-full !pl-4 !pr-10 !py-1.5"
            />
            <button
              type="submit"
              aria-label="Tìm kiếm"
              className="absolute right-2 p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <MaterialIcon name="search" size={18} />
            </button>
          </form>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="font-technical text-[11px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer hover:opacity-80"
            >
              {dark ? "☀ Vapour" : "☾ Deep Ink"}
            </button>

            {userEmail ? (
              <div className="flex items-center gap-2">
                <span className="hidden lg:inline font-technical text-[11px] text-[var(--text-muted)]">{userEmail}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="font-technical text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] bg-transparent text-[var(--text)] cursor-pointer hover:bg-[var(--surface)]"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="ros-btn-primary !py-1.5 !px-3.5 !text-xs no-underline"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Search Results Drawer */}
      {searchResults !== null && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="ros-card p-4">
            <div className="flex items-center justify-between mb-3">
              <strong className="font-technical text-xs uppercase tracking-wider text-[var(--action)]">
                Kết quả tìm kiếm ({searchResults.length})
              </strong>
              <button type="button" onClick={() => setSearchResults(null)} className="font-technical text-xs text-[var(--text-muted)] hover:underline cursor-pointer">
                Đóng ✕
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] m-0">Không tìm thấy kết quả phù hợp trong phạm vi quyền truy cập của bạn.</p>
            ) : (
              <div className="grid gap-2">
                {searchResults.map((hit) => (
                  <div key={hit.entity_id} className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border-subtle)] text-xs">
                    <div>
                      <span className="font-technical text-[11px] px-1.5 py-0.5 rounded bg-[#2A28AD] text-[#F6FBFA] mr-2">
                        {hit.entity_type}
                      </span>
                      <strong>{hit.title}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
        <Outlet />
      </main>

      {/* Adaptive Dock (Phase 06) */}
      <nav
        aria-label="Điều hướng chính"
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#151525] text-[#F6FBFA] rounded-full px-3 py-2 flex items-center gap-1.5 border border-[#5DEA90]/40 shadow-xl max-w-[95vw] overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap no-underline transition ${
                active
                  ? "bg-[#5DEA90] text-[#151525] font-bold"
                  : "text-[#F6FBFA]/85 hover:bg-white/10 font-medium"
              }`}
            >
              <MaterialIcon name={item.icon} size={17} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
