import { FormEvent, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { SearchHit, researchApi } from "../shared/api/client";
import { supabase } from "../shared/api/supabase";
import { StatusPill } from "../shared/ui/EditorialPrimitives";
import { MaterialIcon, MaterialIconName } from "../shared/ui/MaterialIcon";

const NAV_ITEMS: Array<{ to: string; label: string; hint: string; icon: MaterialIconName }> = [
  { to: "/", label: "Không gian", hint: "M00 · Nhóm & Đề tài", icon: "home" },
  { to: "/library", label: "Thư viện", hint: "M01 · DOI & Literature Matrix", icon: "library" },
  { to: "/workspace", label: "Workspace", hint: "M02 · Tài nguyên & Phản biện", icon: "workspace" },
  { to: "/tasks", label: "Nhiệm vụ", hint: "M03 · Tiến độ & Cột mốc", icon: "tasks" },
  { to: "/calendar", label: "Lịch họp", hint: "M04 · Khảo sát & Biên bản", icon: "calendar" },
  { to: "/notifications", label: "Thông báo", hint: "M05 · Hộp thư hành động", icon: "notifications" },
];

const ENTITY_ROUTE_MAP: Record<string, string> = {
  paper: "/library",
  library_entry: "/library",
  resource: "/workspace",
  issue: "/workspace",
  task: "/tasks",
  event: "/calendar",
};

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [dark, setDark] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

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

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape" && paletteOpen) {
        setPaletteOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen]);

  useEffect(() => {
    if (paletteOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  // Debounced live search inside Command Palette
  useEffect(() => {
    if (!paletteOpen) return;
    const q = searchTerm.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const hits = await researchApi.globalSearch(q);
        setSearchResults(hits);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchTerm, paletteOpen]);

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    navigate("/login");
  }

  async function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    setSearching(true);
    try {
      const hits = await researchApi.globalSearch(q);
      setSearchResults(hits);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  const currentNav = NAV_ITEMS.find((i) => i.to === location.pathname) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex flex-col bg-editorial-dots pb-28">
      {/* Sticky Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 no-underline text-[var(--text)] shrink-0">
              <div className="w-7 h-7 rounded-lg bg-[#151525] border border-[#5DEA90]/70 flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="8" stroke="#5DEA90" strokeWidth="2" />
                  <circle cx="12" cy="12" r="3" fill="#E23D8B" />
                </svg>
              </div>
              <span className="font-display text-xl font-bold tracking-tight">ResearchOS</span>
            </Link>

            <span className="hidden md:inline text-[var(--border-subtle)]">/</span>
            <span className="hidden md:inline font-technical text-[11px] text-[var(--text-muted)] truncate">
              {currentNav.hint}
            </span>
          </div>

          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--border)] hover:text-[var(--text)] transition cursor-pointer w-full max-w-xs sm:max-w-sm text-left"
          >
            <span className="inline-flex items-center gap-2 text-xs truncate">
              <MaterialIcon name="search" size={16} />
              <span className="truncate">Tìm bài báo, tài nguyên, nhiệm vụ...</span>
            </span>
            <kbd className="hidden sm:inline-block font-technical text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-muted)] shrink-0">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title={health.isSuccess ? "FastAPI & PostgreSQL sẵn sàng" : "API chưa phản hồi"}
              className="hidden sm:inline-flex items-center gap-1.5 font-technical text-[11px] px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${health.isSuccess ? "bg-[#5DEA90]" : "bg-[#E23D8B]"}`} />
              <span className="hidden lg:inline">{health.isSuccess ? "Synced" : "Offline"}</span>
            </span>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="ros-btn-ghost !py-1 !px-2.5 font-technical !text-[11px]"
            >
              {dark ? "Vapour" : "Deep Ink"}
            </button>

            {userEmail ? (
              <div className="flex items-center gap-2">
                <span className="hidden xl:inline font-technical text-[11px] text-[var(--text-muted)] max-w-[160px] truncate">
                  {userEmail}
                </span>
                <button type="button" onClick={handleSignOut} className="ros-btn-ghost !py-1 !px-2.5 !text-xs">
                  Thoát
                </button>
              </div>
            ) : (
              <Link to="/login" className="ros-btn-primary !py-1 !px-3 !text-xs no-underline">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Command Palette Overlay (Ctrl/Cmd + K) */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
          <div
            className="fixed inset-0 bg-[#151525]/50 backdrop-blur-[2px]"
            onClick={() => setPaletteOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm nhanh ResearchOS"
            className="relative z-10 w-full max-w-xl rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] shadow-2xl overflow-hidden"
          >
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
              <MaterialIcon name="search" size={18} />
              <input
                ref={searchInputRef}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Nhập từ khóa tiếng Việt có/không dấu, DOI, mã Issue..."
                className="w-full bg-transparent border-none outline-none text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="font-technical text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Xóa
                </button>
              )}
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="font-technical text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] cursor-pointer"
              >
                ESC
              </button>
            </form>

            <div className="max-h-96 overflow-y-auto p-3 space-y-3">
              {searching && (
                <p className="font-technical text-xs text-[var(--text-muted)] px-2 py-3 m-0">
                  Đang truy vấn chỉ mục tiếng Việt...
                </p>
              )}

              {!searching && searchResults !== null && (
                <div>
                  <div className="font-technical text-[10px] uppercase tracking-wider text-[var(--text-muted)] px-2 mb-1.5">
                    Kết quả trong phạm vi quyền truy cập ({searchResults.length})
                  </div>
                  {searchResults.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] px-2 py-4 m-0">
                      Không tìm thấy tài liệu hoặc nhiệm vụ khớp với từ khóa.
                    </p>
                  ) : (
                    <div className="ros-hairline-list">
                      {searchResults.map((hit) => {
                        const dest = ENTITY_ROUTE_MAP[hit.entity_type] ?? "/workspace";
                        return (
                          <button
                            key={`${hit.entity_type}-${hit.entity_id}`}
                            type="button"
                            onClick={() => {
                              setPaletteOpen(false);
                              navigate(dest);
                            }}
                            className="ros-hairline-row w-full text-left flex items-center justify-between gap-3 cursor-pointer bg-transparent border-x-0 border-t-0"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-sm truncate">{hit.title}</div>
                              {hit.snippet && (
                                <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">{hit.snippet}</div>
                              )}
                            </div>
                            <StatusPill value={hit.entity_type} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {searchResults === null && (
                <div>
                  <div className="font-technical text-[10px] uppercase tracking-wider text-[var(--text-muted)] px-2 mb-1.5">
                    Chuyển nhanh phân hệ
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {NAV_ITEMS.map((item) => (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => {
                          setPaletteOpen(false);
                          navigate(item.to);
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[var(--surface-tint)] transition cursor-pointer bg-transparent border-none text-[var(--text)]"
                      >
                        <MaterialIcon name={item.icon} size={17} />
                        <div>
                          <div className="text-xs font-semibold">{item.label}</div>
                          <div className="font-technical text-[10px] text-[var(--text-muted)]">{item.hint}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Centered Editorial Canvas */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>

      {/* Adaptive Dock (Phase 06) */}
      <nav
        aria-label="Điều hướng chính"
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#151525]/95 backdrop-blur-md text-[#F6FBFA] rounded-full px-2.5 py-1.5 flex items-center gap-1 border border-[#5DEA90]/35 shadow-xl max-w-[95vw] overflow-x-auto"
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
                  ? "bg-[#5DEA90] text-[#151525] font-semibold"
                  : "text-[#F6FBFA]/80 hover:text-[#F6FBFA] hover:bg-white/10 font-medium"
              }`}
            >
              <MaterialIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
