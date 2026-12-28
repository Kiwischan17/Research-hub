import { FormEvent, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { SearchHit, researchApi } from "../shared/api/client";
import { isSandboxEnabled, resetSandboxData, setSandboxEnabled } from "../shared/api/localSandbox";
import { supabase } from "../shared/api/supabase";
import { SlideDrawer } from "../shared/ui/EditorialPrimitives";
import { MaterialIcon, MaterialIconName } from "../shared/ui/MaterialIcon";
import char0 from "../assets/studio/character-female-a.png";
import char1 from "../assets/studio/character-male-a.png";
import char2 from "../assets/studio/character-female-c.png";
import char3 from "../assets/studio/character-male-c.png";

const CHIBI_AVATARS = [
  { id: "0", label: "Scholar A", src: char0 },
  { id: "1", label: "Scholar B", src: char1 },
  { id: "2", label: "Scholar C", src: char2 },
  { id: "3", label: "Scholar D", src: char3 },
];

const GLOBAL_NAV: { to: string; match: string[]; label: string; shortcut: string; icon: MaterialIconName }[] = [
  { to: "/", match: ["/"], label: "Cá nhân", shortcut: "1", icon: "home" },
  { to: "/projects", match: ["/projects", "/workspace", "/tasks", "/observatory"], label: "Đề tài", shortcut: "2", icon: "folder" },
  { to: "/library", match: ["/library"], label: "Thư viện", shortcut: "3", icon: "library" },
  { to: "/calendar", match: ["/calendar"], label: "Lịch", shortcut: "4", icon: "calendar" },
  { to: "/notifications", match: ["/notifications"], label: "Hộp thư", shortcut: "5", icon: "notifications" },
];

const PROJECT_DOCK: { to: string; label: string; icon: MaterialIconName }[] = [
  { to: "/projects", label: "Đề tài", icon: "folder" },
  { to: "/workspace", label: "Tài nguyên", icon: "workspace" },
  { to: "/tasks", label: "Công việc", icon: "tasks" },
  { to: "/observatory", label: "Hướng dẫn", icon: "library" },
];

const ENTITY_ROUTE: Record<string,string> = {paper:"/library",library_entry:"/library",resource:"/workspace",issue:"/workspace",task:"/tasks",event:"/calendar"};

export function AppShell() {
  const location = useLocation(), navigate = useNavigate(), queryClient = useQueryClient();
  const [email,setEmail] = useState<string|null>(null);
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
  const [profileOpen, setProfileOpen] = useState(false);
  const [sandbox, setSandbox] = useState<boolean>(() => isSandboxEnabled());
  const [avatarId, setAvatarId] = useState<string>(() => localStorage.getItem("ros-avatar") ?? "0");
  const request=useRef(0), dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null), trigger=useRef<HTMLButtonElement>(null);
  const health=useQuery({queryKey:["api-health", sandbox],queryFn:researchApi.health,retry:false});
  const me=useQuery({queryKey:["me", sandbox],queryFn:researchApi.getMe,enabled:Boolean(email) || sandbox,retry:false});
  const activeAvatar = CHIBI_AVATARS.find((a) => a.id === avatarId) ?? CHIBI_AVATARS[0];

  function toggleSandbox(next: boolean) {
    setSandboxEnabled(next);
    setSandbox(next);
    queryClient.clear();
  }
  useEffect(()=>{
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ros-theme", theme);
    delete document.documentElement.dataset.atmosphere;
  },[theme]);
  useEffect(()=>{
    if(!supabase)return;
    let mounted=true;
    supabase.auth.getSession().then(({data})=>{if(mounted)setEmail(data.session?.user.email??null)});
    const {data:sub}=supabase.auth.onAuthStateChange((event,session)=>{
      setEmail(session?.user.email??null);
      if(event==="SIGNED_OUT"){queryClient.clear();setResult(null);}
    });
    return ()=>{mounted=false;sub.subscription.unsubscribe()};
  },[queryClient]);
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
  const home=location.pathname==="/", fullBleed=home||location.pathname==="/projects"||location.pathname==="/library"||location.pathname==="/workspace";
  const inProjectHub =
    location.pathname === "/projects" ||
    location.pathname === "/workspace" ||
    location.pathname === "/tasks" ||
    location.pathname === "/observatory";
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
                {item.to === "/notifications" && <span className="mp-bell-dot" aria-hidden="true" />}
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
          data-active={sandbox}
          onClick={() => toggleSandbox(!sandbox)}
          data-tooltip={sandbox ? "Đang bật Lưu tạm (Preview) · Bấm để tắt" : "Bật Chế độ Lưu tạm (Local Preview)"}
          aria-label="Chế độ lưu tạm"
          aria-pressed={sandbox}
        >
          <span className="font-technical text-[10px] font-bold">{sandbox ? "TMP" : "API"}</span>
          <span className="ros-nav-label">{sandbox ? "Dùng thử" : "Kết nối"}</span>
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
          title={sandbox ? "Chế độ Lưu tạm (LocalStorage)" : health.isSuccess ? "API đã kết nối" : "API mất kết nối"}
        />
        {email || sandbox ? (
          <button
            className="ros-rail-btn"
            type="button"
            onClick={() => setProfileOpen(true)}
            data-tooltip={`${me.data?.full_name || email || "Lưu tạm"} · Hồ sơ`}
            aria-label="Hồ sơ cá nhân" title="Hồ sơ cá nhân"
          >
            <img src={activeAvatar.src} alt={activeAvatar.label} className="w-7 h-7 object-contain" />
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

    <div className="ros-workspace-frame" data-project-dock={inProjectHub}>
      {sandbox && (
        <div
          role="status"
          className="px-4 py-1.5 text-[11.5px] font-technical flex flex-wrap items-center justify-between gap-2 bg-[#FBF09E] text-[#151525] border-b border-[var(--border-subtle)]"
        >
          <span>
            <strong>Chế độ dùng thử:</strong> Dữ liệu chỉ lưu trên trình duyệt, không ghi vào hệ thống thật.
          </span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetSandboxData();
                queryClient.invalidateQueries();
              }}
              className="underline bg-transparent border-0 cursor-pointer font-semibold text-[#151525]"
            >
              Đặt lại dữ liệu tạm
            </button>
            <button
              type="button"
              onClick={() => toggleSandbox(false)}
              className="px-2 py-0.5 rounded bg-[#151525] text-[#F6FBFA] border-0 cursor-pointer"
            >
              Thoát Lưu tạm
            </button>
          </span>
        </div>
      )}
      {signOutError&&<p className="folio-global-error" role="alert">Chưa đăng xuất được. Hãy thử lại.</p>}
      <main id="researchos-content" tabIndex={-1} className="mp-app-main" data-home={fullBleed}><Outlet/></main>
      {inProjectHub && (
        <nav className="ros-context-dock" aria-label="Thanh công cụ Quản lý dự án">
          {PROJECT_DOCK.map((d) => (
            <Link key={d.to} to={d.to} className="ros-dock-link" data-active={location.pathname === d.to} aria-current={location.pathname === d.to ? "page" : undefined}>
              <MaterialIcon name={d.icon} size={15} />
              <span>{d.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>

    <dialog ref={dialog} aria-label="Tìm kiếm nhanh" className="folio-command" onCancel={e=>{e.preventDefault();setSearchOpen(false)}} onClick={e=>{if(e.target===dialog.current)setSearchOpen(false)}}>
      <form onSubmit={submit} className="folio-command-search"><MaterialIcon name="search"/><input ref={input} aria-label="Từ khóa tìm kiếm" placeholder="Tìm tài liệu, đề tài, nhiệm vụ…" value={term} onChange={e=>setTerm(e.target.value)}/><button type="button" className="ros-btn-ghost !py-1 !px-2 !text-[11px] shrink-0" onClick={()=>{const q=term.trim();setSearchOpen(false);navigate(q?`/search?q=${encodeURIComponent(q)}`:"/search");}}>Tìm nâng cao →</button><button type="button" onClick={()=>setSearchOpen(false)} aria-label="Đóng tìm kiếm"><MaterialIcon name="close"/></button></form>
      <div className={`folio-command-body ${previewHit && result?.length ? "m06-split-cmd" : ""}`} aria-live="polite">
        <div className="min-w-0">
          {searching?<p>Đang tìm kiếm…</p>:searchError?<p role="alert">Chưa tìm được vì lỗi kết nối. Hãy thử lại.</p>:result!==null?(result.length?result.map(h=><button className="folio-command-result" data-selected={previewHit?.entity_id===h.entity_id} type="button" key={h.entity_type+h.entity_id} onMouseEnter={()=>setPreviewHit(h)} onFocus={()=>setPreviewHit(h)} onClick={()=>go(ENTITY_ROUTE[h.entity_type]??"/workspace")}><strong>{h.title}</strong><small>{h.snippet||h.entity_type}</small><MaterialIcon name="arrow" size={16}/></button>):<p>Không có kết quả phù hợp.</p>):<><p className="folio-muted">Mở nhanh</p>{GLOBAL_NAV.map(i=><button className="folio-command-result" type="button" key={i.to} onClick={()=>go(i.to)}><MaterialIcon name={i.icon}/><strong>{i.label}</strong><MaterialIcon name="arrow" size={16}/></button>)}</>}
        </div>
        {previewHit && result && result.length > 0 && (
          <aside className="m06-cmd-preview" aria-label="Xem trước kết quả">
            <span className="font-technical text-[10px] uppercase text-[var(--action-primary)]">{previewHit.entity_type}</span>
            <strong className="text-sm block mt-1">{previewHit.title}</strong>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 mb-3 leading-relaxed">{previewHit.snippet || "Mở nội dung gốc nếu bạn có quyền truy cập."}</p>
            <button type="button" className="ros-btn-primary !text-xs" onClick={() => go(ENTITY_ROUTE[previewHit.entity_type] ?? "/workspace")}>
              Mở nội dung →
            </button>
          </aside>
        )}
      </div>
    </dialog>

    <SlideDrawer
      open={profileOpen}
      onClose={() => setProfileOpen(false)}
      eyebrow="Hồ sơ cá nhân"
      title="Hồ sơ cá nhân"
      description="Đổi nhân vật đại diện hoặc giao diện."
    >
      <div className="space-y-5">
        <div className="flex items-center gap-4 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)]">
          <img src={activeAvatar.src} alt={activeAvatar.label} className="w-14 h-14 object-contain rounded-lg bg-[var(--canvas)] p-1 border border-[var(--border-subtle)]" />
          <div className="min-w-0">
            <strong className="text-base block truncate">{me.data?.full_name || "Nhà nghiên cứu"}</strong>
            <span className="font-technical text-xs text-[var(--text-secondary)] block truncate">{email}</span>
          </div>
        </div>

        <div className="space-y-2">
          <strong className="text-xs uppercase font-technical text-[var(--text-secondary)] block">
            Nhân vật đại diện (Kenney Mini Characters · CC0)
          </strong>
          <div className="grid grid-cols-4 gap-2">
            {CHIBI_AVATARS.map((av) => (
              <button
                key={av.id}
                type="button"
                onClick={() => {
                  setAvatarId(av.id);
                  localStorage.setItem("ros-avatar", av.id);
                }}
                aria-pressed={avatarId === av.id}
                className={`p-2 rounded-lg border flex flex-col items-center gap-1 cursor-pointer ${
                  avatarId === av.id
                    ? "border-[var(--action-primary)] bg-[var(--task-fill)]"
                    : "border-[var(--border-subtle)] bg-[var(--canvas)]"
                }`}
              >
                <img src={av.src} alt={av.label} className="w-10 h-10 object-contain" />
                <span className="font-technical text-[10px]">{av.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-2 justify-between">
          <button
            type="button"
            className="ros-btn-ghost !text-xs"
            onClick={() => setTheme((t) => (t === "soft-matte" ? "dark" : "soft-matte"))}
          >
            Giao diện: {theme === "soft-matte" ? "Soft Matte" : "Dark Matte"}
          </button>
          <button type="button" className="ros-btn-primary !text-xs" onClick={signOut}>
            Đăng xuất
          </button>
        </div>
      </div>
    </SlideDrawer>
  </div>
}
