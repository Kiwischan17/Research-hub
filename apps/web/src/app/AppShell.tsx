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
const ATMOSPHERES = [
  { id:"silent", name:"Silent Minimal", color:"#F6FBFA" },
  { id:"energy", name:"Creative Energy", color:"#2A28AD" },
  { id:"focus", name:"Deep Focus", color:"#151525" },
  { id:"cozy", name:"Cozy Research", color:"#FBF09E" },
] as const;

export function AppShell() {
  const location = useLocation(), navigate = useNavigate(), queryClient = useQueryClient();
  const [email,setEmail] = useState<string|null>(null);
  const [atmosphere,setAtmosphere] = useState<string>(()=>{const a=localStorage.getItem("ros-atmosphere");return ATMOSPHERES.some(x=>x.id===a)?a!:"silent";});
  const [showAtmosphere,setShowAtmosphere] = useState(false);
  const [searchOpen,setSearchOpen] = useState(false);
  const [term,setTerm] = useState("");
  const [result,setResult] = useState<SearchHit[]|null>(null);
  const [searchError,setSearchError] = useState(false);
  const [searching,setSearching] = useState(false);
  const [signOutError,setSignOutError] = useState(false);
  const request=useRef(0), dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null), trigger=useRef<HTMLButtonElement>(null);
  const health=useQuery({queryKey:["api-health"],queryFn:researchApi.health,retry:false});
  useEffect(()=>{
    document.documentElement.dataset.atmosphere=atmosphere;
    document.documentElement.dataset.theme=atmosphere==="focus"?"dark":"light";
    localStorage.setItem("ros-atmosphere",atmosphere);
  },[atmosphere]);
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
    const listener=(e:KeyboardEvent)=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setSearchOpen(x=>!x);} if(e.key==="Escape")setShowAtmosphere(false);};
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
  const home=location.pathname==="/", current=NAV.find(i=>i.to===location.pathname);
  return <div className="ros-app-bezel">
    <header className="ros-bezel-header">
      <div className="ros-bezel-left">
        <Link className="ros-bezel-brand" to="/">
          <span className="ros-bezel-badge" aria-hidden="true">R</span>
          <span className="font-display">ResearchOS</span>
        </Link>
        <span className="ros-bezel-divider">/</span>
        <span className="ros-bezel-section">{home?"Không gian Nghiên cứu":current?.label}</span>
      </div>

      <nav className="ros-bezel-pills" aria-label="Chuyển phân hệ">
        {NAV.map(i=><Link to={i.to} key={i.to} className="ros-bezel-pill" data-active={i.to===location.pathname}><span>{i.label}</span></Link>)}
      </nav>

      <div className="ros-bezel-tools">
        <button type="button" ref={trigger} className="ros-bezel-search" onClick={()=>setSearchOpen(true)} title="Tìm kiếm nhanh (Ctrl + K)">
          <MaterialIcon name="search" size={16}/>
          <span className="hidden xl:inline">Tìm nhanh</span>
          <kbd>Ctrl K</kbd>
        </button>
        <span className="ros-bezel-dot" role="status" data-connected={health.isSuccess} title={health.isSuccess?"API đã kết nối":"API mất kết nối"}/>
        <div className="folio-atmosphere-wrap">
          <button type="button" className="ros-bezel-atmo" aria-expanded={showAtmosphere} onClick={()=>setShowAtmosphere(v=>!v)} aria-label="Chọn bầu không khí">
            <span className="folio-atmosphere-swatch" style={{background:ATMOSPHERES.find(x=>x.id===atmosphere)?.color}}/>
          </button>
          {showAtmosphere&&<div className="folio-atmosphere-menu">{ATMOSPHERES.map(a=><button key={a.id} type="button" aria-pressed={a.id===atmosphere} onClick={()=>{setAtmosphere(a.id);setShowAtmosphere(false)}}><i style={{background:a.color}}/>{a.name}{a.id===atmosphere&&<MaterialIcon name="check" size={16}/>}</button>)}</div>}
        </div>
        {email?<button className="ros-bezel-auth" type="button" onClick={signOut} title={email}>Thoát</button>:<Link className="ros-bezel-auth" to="/login">Đăng nhập</Link>}
      </div>
    </header>
    {signOutError&&<p className="folio-global-error" role="alert">Chưa đăng xuất được. Hãy thử lại.</p>}
    <main className="ros-bezel-sheet"><Outlet/></main>
    <dialog ref={dialog} className="folio-command" onCancel={e=>{e.preventDefault();setSearchOpen(false)}} onClick={e=>{if(e.target===dialog.current)setSearchOpen(false)}}>
      <form onSubmit={submit} className="folio-command-search"><MaterialIcon name="search"/><input ref={input} aria-label="Từ khóa tìm kiếm" placeholder="Tìm tài liệu, đề tài, nhiệm vụ…" value={term} onChange={e=>setTerm(e.target.value)}/><button type="button" onClick={()=>setSearchOpen(false)} aria-label="Đóng tìm kiếm"><MaterialIcon name="close"/></button></form>
      <div className="folio-command-body" aria-live="polite">
        {searching?<p>Đang tìm kiếm…</p>:searchError?<p role="alert">Chưa tìm được vì lỗi kết nối. Hãy thử lại.</p>:result!==null?(result.length?result.map(h=><button className="folio-command-result" type="button" key={h.entity_type+h.entity_id} onClick={()=>go(ENTITY_ROUTE[h.entity_type]??"/workspace")}><strong>{h.title}</strong><small>{h.snippet||h.entity_type}</small><MaterialIcon name="arrow" size={16}/></button>):<p>Không có kết quả phù hợp.</p>):<><p className="folio-muted">Mở nhanh</p>{NAV.map(i=><button className="folio-command-result" type="button" key={i.to} onClick={()=>go(i.to)}><MaterialIcon name={i.icon}/><strong>{i.label}</strong><MaterialIcon name="arrow" size={16}/></button>)}</>}
      </div>
    </dialog>
  </div>
}
