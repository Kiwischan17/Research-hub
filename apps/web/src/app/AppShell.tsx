import { FormEvent, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { SearchHit, researchApi } from "../shared/api/client";
import { supabase } from "../shared/api/supabase";
import { MaterialIcon, MaterialIconName } from "../shared/ui/MaterialIcon";

const NAV: { to: string; code: string; label: string; icon: MaterialIconName }[] = [
  { to:"/", code:"M00", label:"Tổng quan", icon:"home" },
  { to:"/library", code:"M01", label:"Thư viện", icon:"library" },
  { to:"/workspace", code:"M02", label:"Tài nguyên", icon:"workspace" },
  { to:"/tasks", code:"M03", label:"Nhiệm vụ", icon:"tasks" },
  { to:"/calendar", code:"M04", label:"Lịch họp", icon:"calendar" },
  { to:"/notifications", code:"M05", label:"Hộp thư", icon:"notifications" },
];
const ENTITY_ROUTE: Record<string,string> = {paper:"/library",library_entry:"/library",resource:"/workspace",issue:"/workspace",task:"/tasks",event:"/calendar"};

export function AppShell() {
  const location = useLocation(), navigate = useNavigate(), queryClient = useQueryClient();
  const [email,setEmail] = useState<string|null>(null);
  const [searchOpen,setSearchOpen] = useState(false);
  const [term,setTerm] = useState("");
  const [result,setResult] = useState<SearchHit[]|null>(null);
  const [searchError,setSearchError] = useState(false);
  const [searching,setSearching] = useState(false);
  const [signOutError,setSignOutError] = useState(false);
  const request=useRef(0), dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null), trigger=useRef<HTMLButtonElement>(null);
  const health=useQuery({queryKey:["api-health"],queryFn:researchApi.health,retry:false});
  useEffect(()=>{
    document.documentElement.dataset.theme="light";
    delete document.documentElement.dataset.atmosphere;
  },[]);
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
    const listener=(e:KeyboardEvent)=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setSearchOpen(x=>!x);} };
    window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);
  },[]);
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
  const home=location.pathname==="/";
  const initials = email ? email.slice(0,2).toUpperCase() : "RS";
  return <div className="linq-app-shell">
    <header className="linq-app-header">
      <div className="linq-app-left">
        <Link className="linq-app-brand" to="/">
          <svg width="18" height="16" viewBox="0 0 18 16" fill="none" aria-hidden="true">
            <path d="M9 1.5L16.5 14.5H1.5L9 1.5Z" stroke="#1E293B" strokeWidth="1.6" strokeLinejoin="round"/>
            <path d="M9 6L12.5 12.5H5.5L9 6Z" fill="#2A28AD"/>
          </svg>
          <span>RESEARCHOS</span>
        </Link>

        <nav className="linq-app-nav" aria-label="Chuyển phân hệ">
          {NAV.map(i=><Link to={i.to} key={i.to} className="linq-app-nav-link" data-active={i.to===location.pathname}>{i.label}</Link>)}
        </nav>
      </div>

      <div className="linq-app-tools">
        <button type="button" ref={trigger} className="linq-icon-btn" onClick={()=>setSearchOpen(true)} title="Tìm kiếm nhanh (Ctrl + K)" aria-label="Tìm kiếm nhanh">
          <MaterialIcon name="search" size={16}/>
        </button>
        <span className="linq-status-dot" role="status" data-connected={health.isSuccess} title={health.isSuccess?"API đã kết nối":"API mất kết nối"}/>
        <Link to="/notifications" className="linq-icon-btn" title="Hộp thư thông báo" aria-label="Hộp thư thông báo">
          <MaterialIcon name="notifications" size={16}/>
        </Link>
        {email
          ? <button className="linq-avatar-btn" type="button" onClick={signOut} title={`${email} — Bấm để đăng xuất`}>{initials}</button>
          : <Link className="linq-login-pill" to="/login">Đăng nhập</Link>}
      </div>
    </header>
    {signOutError&&<p className="folio-global-error" role="alert">Chưa đăng xuất được. Hãy thử lại.</p>}
    <main className="linq-app-main" data-home={home}><Outlet/></main>
    <dialog ref={dialog} className="folio-command" onCancel={e=>{e.preventDefault();setSearchOpen(false)}} onClick={e=>{if(e.target===dialog.current)setSearchOpen(false)}}>
      <form onSubmit={submit} className="folio-command-search"><MaterialIcon name="search"/><input ref={input} aria-label="Từ khóa tìm kiếm" placeholder="Tìm tài liệu, đề tài, nhiệm vụ…" value={term} onChange={e=>setTerm(e.target.value)}/><button type="button" onClick={()=>setSearchOpen(false)} aria-label="Đóng tìm kiếm"><MaterialIcon name="close"/></button></form>
      <div className="folio-command-body" aria-live="polite">
        {searching?<p>Đang tìm kiếm…</p>:searchError?<p role="alert">Chưa tìm được vì lỗi kết nối. Hãy thử lại.</p>:result!==null?(result.length?result.map(h=><button className="folio-command-result" type="button" key={h.entity_type+h.entity_id} onClick={()=>go(ENTITY_ROUTE[h.entity_type]??"/workspace")}><strong>{h.title}</strong><small>{h.snippet||h.entity_type}</small><MaterialIcon name="arrow" size={16}/></button>):<p>Không có kết quả phù hợp.</p>):<><p className="folio-muted">Mở nhanh</p>{NAV.map(i=><button className="folio-command-result" type="button" key={i.to} onClick={()=>go(i.to)}><MaterialIcon name={i.icon}/><strong>{i.label}</strong><MaterialIcon name="arrow" size={16}/></button>)}</>}
      </div>
    </dialog>
  </div>
}
