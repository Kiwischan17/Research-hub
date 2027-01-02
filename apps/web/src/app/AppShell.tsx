import { FormEvent, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ApiError, SearchHit, researchApi } from "../shared/api/client";
import { supabase } from "../shared/api/supabase";
import { SettingsModal, SettingsTab } from "../shared/ui/SettingsModal";
import { FloatingFocusTimer } from "../features/toolkit/FloatingFocusTimer";
import { MaterialIcon, MaterialIconName } from "../shared/ui/MaterialIcon";
import { UserAvatar } from "../shared/ui/UserAvatar";
import { buildEntityUrl } from "../shared/lib/deepLinks";

const GLOBAL_NAV: { to: string; match: string[]; label: string; shortcut: string; icon: MaterialIconName }[] = [
  { to: "/", match: ["/", "/toolkit/notebook", "/toolkit/map"], label: "Trang cá nhân", shortcut: "1", icon: "home" },
  { to: "/projects", match: ["/projects", "/workspace", "/tasks"], label: "Nhóm & Đề tài", shortcut: "2", icon: "folder" },
  { to: "/library", match: ["/library"], label: "Thư viện cá nhân", shortcut: "3", icon: "library" },
  { to: "/calendar", match: ["/calendar"], label: "Lịch", shortcut: "4", icon: "calendar" },
  { to: "/notifications", match: ["/notifications"], label: "Hộp thư", shortcut: "5", icon: "notifications" },
];

const PROJECT_DOCK: { to: string; label: string; supervisorLabel?: string; icon: MaterialIconName; preserveProject?: boolean }[] = [
  { to: "/projects", label: "Nhóm & Đề tài", icon: "folder", preserveProject: false },
  { to: "/workspace", label: "Không gian & Tài nguyên", supervisorLabel: "Tổng quan & Hướng dẫn", icon: "workspace", preserveProject: true },
  { to: "/tasks", label: "Công việc & Tiến độ", supervisorLabel: "Tiến độ & Cột mốc", icon: "tasks", preserveProject: true },
  { to: "/library", label: "Thư viện đề tài", icon: "library", preserveProject: true },
];

const ENTITY_ROUTE_FALLBACK = "/workspace";

export function AppShell() {
  const location = useLocation(), navigate = useNavigate(), queryClient = useQueryClient();
  const [email,setEmail] = useState<string|null>(null);
  const [authChecked,setAuthChecked] = useState<boolean>(!supabase);
  const [searchOpen,setSearchOpen] = useState(false);
  const [term,setTerm] = useState("");
  const [result,setResult] = useState<SearchHit[]|null>(null);
  const [previewHit,setPreviewHit] = useState<SearchHit|null>(null);
  const [searchError,setSearchError] = useState(false);
  const [searching,setSearching] = useState(false);
  const [signOutError,setSignOutError] = useState(false);
  const [theme, setTheme] = useState<"soft-matte" | "dark">(() => {
    const saved = localStorage.getItem("ros-theme");
    return saved === "dark" ? "dark" : "soft-matte";
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("profile");
  const openSettings = (tab: SettingsTab = "profile") => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };
  const [timerSignal, setTimerSignal] = useState(0);
  const openFocusTimer = () => setTimerSignal((s) => s + 1);
  const request=useRef(0), dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null), trigger=useRef<HTMLButtonElement>(null);
  const health=useQuery({queryKey:["api-health"],queryFn:researchApi.health,retry:false});
  const me=useQuery({queryKey:["me"],queryFn:researchApi.getMe,enabled:Boolean(email),retry:false});
  const badgeNotifs=useQuery({queryKey:["notifications","badge"],queryFn:()=>researchApi.listNotifications(),enabled:Boolean(me.data?.id),staleTime:30_000,retry:false});
  const hasUnreadNotifications=(badgeNotifs.data??[]).some((n)=>!n.read_at&&!n.resolved_at);
  const projects=useQuery({queryKey:["projects","all"],queryFn:()=>researchApi.listProjects(),enabled:Boolean(email),retry:false});
  const displayName = me.data?.full_name || email || "Tài khoản";
  const initials = displayName.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "U";

  useEffect(()=>{
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ros-theme", theme);
    delete document.documentElement.dataset.atmosphere;
  },[theme]);
  useEffect(()=>{
    if(!supabase){setAuthChecked(true);return;}
    let mounted=true;
    supabase.auth.getSession().then(({data})=>{
      if(!mounted)return;
      setEmail(data.session?.user.email??null);
      setAuthChecked(true);
    });
    const {data:sub}=supabase.auth.onAuthStateChange((event,session)=>{
      setEmail(session?.user.email??null);
      setAuthChecked(true);
      if(event==="SIGNED_IN" && session){
        const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
        const fullName = typeof meta.full_name === "string" ? meta.full_name : (typeof meta.name === "string" ? meta.name : undefined);
        const avatarUrl = typeof meta.avatar_url === "string" ? meta.avatar_url : undefined;
        researchApi.syncAuth(fullName).catch(()=>{});
        void avatarUrl;
      }
      if(event==="SIGNED_OUT"){queryClient.clear();setResult(null);}
    });
    return ()=>{mounted=false;sub.subscription.unsubscribe()};
  },[queryClient]);
  useEffect(()=>{
    if(authChecked && !email){
      navigate("/login", { replace: true });
    }
  },[authChecked, email, navigate]);
  useEffect(()=>{
    const listener=(e:KeyboardEvent)=>{
      if (document.querySelector("dialog[open]") && !searchOpen) return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setSearchOpen(x=>!x);return;}
      if (searchOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const hit = GLOBAL_NAV.find((item) => item.shortcut === e.key);
        if (hit) navigate(hit.to);
      }
    };
    window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);
  },[navigate,searchOpen]);
  useEffect(()=>{
    if(searchOpen){dialog.current?.showModal();input.current?.focus()}
    else if(dialog.current?.open){dialog.current.close();trigger.current?.focus()}
  },[searchOpen]);
  useEffect(()=>{
    const id=++request.current;
    if(!searchOpen||!term.trim()){setResult(null);setSearching(false);setSearchError(false);return;}
    setSearching(true);setSearchError(false);setResult(null);
    const timer=window.setTimeout(async()=>{
      try{const hits=await researchApi.globalSearch(term.trim());if(request.current===id)setResult(hits)}
      catch{if(request.current===id)setSearchError(true)}
      finally{if(request.current===id)setSearching(false)}
    },260);
    return()=>{window.clearTimeout(timer);++request.current};
  },[term,searchOpen]);
  async function signOut(){setSignOutError(false);try{if(supabase){const {error}=await supabase.auth.signOut();if(error)throw error;}queryClient.clear();setResult(null);navigate("/login");}catch{setSignOutError(true)}}
  function go(to:string){setSearchOpen(false);setTerm("");navigate(to)}
  function submit(e:FormEvent){e.preventDefault();if(!term.trim())return;const id=++request.current;setSearching(true);setSearchError(false);setResult(null);researchApi.globalSearch(term.trim()).then(h=>{if(request.current===id)setResult(h)}).catch(()=>{if(request.current===id)setSearchError(true)}).finally(()=>{if(request.current===id)setSearching(false)})}
  const home=location.pathname==="/", fullBleed=home||location.pathname==="/projects"||location.pathname==="/library"||location.pathname==="/workspace"||location.pathname==="/notifications";
  const urlProjectId = new URLSearchParams(location.search).get("project");
  const [rememberedProjectId, setRememberedProjectId] = useState<string | null>(() => {
    try {
      return localStorage.getItem("ros-active-project-id");
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (urlProjectId) {
      setRememberedProjectId(urlProjectId);
      try {
        localStorage.setItem("ros-active-project-id", urlProjectId);
      } catch {
        // ignore
      }
    }
  }, [urlProjectId]);
  const activeProjectId = urlProjectId || rememberedProjectId;
  const activeProjectForDock = (projects.data ?? []).find((p) => p.id === activeProjectId) ?? null;
  const isSupervisorDock = activeProjectForDock?.my_role === "supervisor";
  const inProjectWorkspace =
    location.pathname === "/workspace" ||
    location.pathname === "/tasks" ||
    (location.pathname === "/library" && Boolean(urlProjectId));

  if (!authChecked || !email) {
    return null;
  }

  return <div className="mp-app-shell">
    <a className="ros-skip-link" href="#researchos-content">Đến nội dung chính</a>
    <aside className="ros-global-rail" aria-label="Điều hướng toàn cục">
      <div className="ros-rail-group">
        <Link className="ros-rail-brand font-display" to="/" title="ResearchOS" aria-label="ResearchOS">R</Link>
        <nav className="ros-rail-nav" aria-label="5 điểm truy cập chính">
          {GLOBAL_NAV.map((item) => {
            const active = item.match.includes(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                className="ros-rail-btn"
                data-active={active}
                data-tooltip={`${item.label} (${item.shortcut})`}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                aria-keyshortcuts={item.shortcut}
              >
                <MaterialIcon name={item.icon} size={19} />
                <span className="ros-nav-label">{item.label}</span>
                {item.to === "/notifications" && hasUnreadNotifications && <span className="mp-bell-dot" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="ros-rail-group">
        <button
          type="button"
          ref={trigger}
          className="ros-rail-btn"
          onClick={() => setSearchOpen(true)}
          data-tooltip="Tìm kiếm (Ctrl+K)"
          aria-label="Tìm kiếm nhanh"
        >
          <MaterialIcon name="search" size={18} />
          <span className="ros-nav-label">Tìm kiếm</span>
        </button>
        <button
          type="button"
          className="ros-rail-btn"
          onClick={() => setTheme((t) => (t === "soft-matte" ? "dark" : "soft-matte"))}
          data-tooltip={theme === "soft-matte" ? "Chế độ Dark Matte" : "Chế độ Soft Matte"}
          aria-label="Chuyển giao diện"
          title="Chuyển giao diện"
        >
          {theme === "soft-matte" ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          )}
          <span className="ros-nav-label">Giao diện</span>
        </button>
        <span
          className="mp-status-dot"
          role="status"
          data-connected={health.isSuccess}
          title={health.isSuccess ? "API đã kết nối" : "API mất kết nối"}
        />
        {email ? (
          <button
            className="ros-rail-btn"
            type="button"
            onClick={() => openSettings("profile")}
            data-tooltip={`${displayName} · Hồ sơ`}
            aria-label="Hồ sơ cá nhân"
            title="Hồ sơ cá nhân"
          >
            <UserAvatar
              name={displayName}
              avatarUrl={me.data?.avatar_url}
              seed={me.data?.id || email || displayName}
              size={28}
              decorative
            />
            <span className="ros-nav-label">Hồ sơ</span>
          </button>
        ) : (
          <Link className="ros-rail-btn" to="/login" data-tooltip="Đăng nhập" aria-label="Đăng nhập">
            <MaterialIcon name="arrow" size={17} />
            <span className="ros-nav-label">Đăng nhập</span>
          </Link>
        )}
      </div>
    </aside>

    <div className="ros-workspace-frame" data-project-dock={inProjectWorkspace}>
      {signOutError&&<p className="folio-global-error" role="alert">Chưa đăng xuất được. Hãy thử lại.</p>}
      <main id="researchos-content" tabIndex={-1} className="mp-app-main" data-home={fullBleed} data-toolkit={location.pathname.startsWith("/toolkit/")}>
        {email && me.isError ? (() => {
          const isBetaDenied = me.error instanceof ApiError && me.error.status === 403;
          return (
            <div className="max-w-md mx-auto my-16 p-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] space-y-3 text-center">
              <h2 className="text-base font-semibold text-[var(--text-primary)] m-0">
                {isBetaDenied ? "Chưa có quyền truy cập Beta" : "Không thể kết nối máy chủ POEL"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                {me.error instanceof Error
                  ? me.error.message
                  : isBetaDenied
                    ? "Tài khoản Google của bạn chưa nằm trong danh sách mời Beta nội bộ POEL."
                    : "Máy chủ tạm thời không phản hồi. Vui lòng thử lại sau ít phút."}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] m-0">
                Email hiện tại: <strong>{email}</strong>
              </p>
              <div className="pt-2 flex items-center justify-center gap-2">
                {!isBetaDenied && (
                  <button type="button" className="ros-btn-secondary !text-xs" onClick={() => me.refetch()}>
                    Thử lại
                  </button>
                )}
                <button type="button" className="ros-btn-primary !text-xs" onClick={signOut}>
                  Đăng xuất
                </button>
              </div>
            </div>
          );
        })() : (
          <Outlet context={{ openSettings, openFocusTimer }} />
        )}
      </main>
      {inProjectWorkspace && (
        <nav className="ros-context-dock" aria-label="Điều hướng trong đề tài">
          {activeProjectForDock && (
            <span className="ros-dock-ctx" title={activeProjectForDock.title}>
              {activeProjectForDock.title}
            </span>
          )}
          {PROJECT_DOCK.map((d) => {
            const tabSuffix = isSupervisorDock && d.to === "/tasks" ? "&tab=progress" : "";
            const href = d.preserveProject && activeProjectId ? `${d.to}?project=${encodeURIComponent(activeProjectId)}${tabSuffix}` : d.to;
            const label = isSupervisorDock && d.supervisorLabel ? d.supervisorLabel : d.label;
            const active = location.pathname === d.to;
            return (
              <Link key={d.to} to={href} className="ros-dock-link" data-active={active} aria-current={active ? "page" : undefined}>
                <MaterialIcon name={d.icon} size={15} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>

    <dialog ref={dialog} aria-label="Tìm kiếm nhanh" className="folio-command" onCancel={e=>{e.preventDefault();setSearchOpen(false)}} onClick={e=>{if(e.target===dialog.current)setSearchOpen(false)}}>
      <form onSubmit={submit} className="folio-command-search"><MaterialIcon name="search"/><input ref={input} aria-label="Từ khóa tìm kiếm" placeholder="Tìm tài liệu, đề tài, nhiệm vụ…" value={term} onChange={e=>setTerm(e.target.value)}/><button type="button" className="ros-btn-ghost !py-1 !px-2 !text-[11px] shrink-0" onClick={()=>{const q=term.trim();setSearchOpen(false);navigate(q?`/search?q=${encodeURIComponent(q)}`:"/search");}}>Tìm nâng cao →</button><button type="button" onClick={()=>setSearchOpen(false)} aria-label="Đóng tìm kiếm"><MaterialIcon name="close"/></button></form>
      <div className={`folio-command-body ${previewHit && result?.length ? "m06-split-cmd" : ""}`} aria-live="polite">
        <div className="min-w-0">
          {searching?<p>Đang tìm kiếm…</p>:searchError?<p role="alert">Chưa tìm được vì lỗi kết nối. Hãy thử lại.</p>:result!==null?(result.length?result.map(h=><button className="folio-command-result" data-selected={previewHit?.entity_id===h.entity_id} type="button" key={h.entity_type+h.entity_id} onMouseEnter={()=>setPreviewHit(h)} onFocus={()=>setPreviewHit(h)} onClick={()=>go(buildEntityUrl({entityType:h.entity_type,entityId:h.entity_id,projectId:h.project_id})||ENTITY_ROUTE_FALLBACK)}><strong>{h.title}</strong><small>{h.snippet||h.entity_type}</small><MaterialIcon name="arrow" size={16}/></button>):<p>Không có kết quả phù hợp.</p>):<><p className="folio-muted">Mở nhanh</p>{GLOBAL_NAV.map(i=><button className="folio-command-result" type="button" key={i.to} onClick={()=>go(i.to)}><MaterialIcon name={i.icon}/><strong>{i.label}</strong><MaterialIcon name="arrow" size={16}/></button>)}</>}
        </div>
        {previewHit && result && result.length > 0 && (
          <aside className="m06-cmd-preview" aria-label="Xem trước kết quả">
            <span className="font-technical text-[10px] uppercase text-[var(--action-primary)]">{previewHit.entity_type}</span>
            <strong className="text-sm block mt-1">{previewHit.title}</strong>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 mb-3 leading-relaxed">{previewHit.snippet || "Mở nội dung gốc nếu bạn có quyền truy cập."}</p>
            <button type="button" className="ros-btn-primary !text-xs" onClick={() => go(buildEntityUrl({ entityType: previewHit.entity_type, entityId: previewHit.entity_id, projectId: previewHit.project_id }))}>
              Mở nội dung →
            </button>
          </aside>
        )}
      </div>
    </dialog>

    <SettingsModal
      open={settingsOpen}
      initialTab={settingsTab}
      onClose={() => setSettingsOpen(false)}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === "soft-matte" ? "dark" : "soft-matte"))}
      displayName={displayName}
      email={email}
      avatarUrl={me.data?.avatar_url}
      userId={me.data?.id}
      initials={initials}
      onSignOut={signOut}
    />
    <FloatingFocusTimer userId={me.data?.id || "default"} openSignal={timerSignal} />
  </div>
}
