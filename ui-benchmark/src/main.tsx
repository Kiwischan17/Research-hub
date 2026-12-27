import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/600-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import './style.css';

import icon_skip_next from "@material-design-icons/svg/outlined/skip_next.svg?raw";
import icon_visibility from "@material-design-icons/svg/outlined/visibility.svg?raw";
import icon_visibility_off from "@material-design-icons/svg/outlined/visibility_off.svg?raw";
import icon_arrow_forward from "@material-design-icons/svg/outlined/arrow_forward.svg?raw";
import icon_info from "@material-design-icons/svg/outlined/info.svg?raw";
import icon_home from "@material-design-icons/svg/outlined/home.svg?raw";
import icon_folder_open from "@material-design-icons/svg/outlined/folder_open.svg?raw";
import icon_menu_book from "@material-design-icons/svg/outlined/menu_book.svg?raw";
import icon_checklist from "@material-design-icons/svg/outlined/checklist.svg?raw";
import icon_calendar_month from "@material-design-icons/svg/outlined/calendar_month.svg?raw";
import icon_notifications from "@material-design-icons/svg/outlined/notifications.svg?raw";
import icon_logout from "@material-design-icons/svg/outlined/logout.svg?raw";
import icon_search from "@material-design-icons/svg/outlined/search.svg?raw";
import icon_check from "@material-design-icons/svg/outlined/check.svg?raw";
import icon_play_arrow from "@material-design-icons/svg/outlined/play_arrow.svg?raw";
import icon_article from "@material-design-icons/svg/outlined/article.svg?raw";
import icon_table_chart from "@material-design-icons/svg/outlined/table_chart.svg?raw";
import icon_description from "@material-design-icons/svg/outlined/description.svg?raw";
import icon_arrow_outward from "@material-design-icons/svg/outlined/arrow_outward.svg?raw";
import icon_close from "@material-design-icons/svg/outlined/close.svg?raw";
const assets:Record<string,string>={skip_next:icon_skip_next,visibility:icon_visibility,visibility_off:icon_visibility_off,arrow_forward:icon_arrow_forward,info:icon_info,home:icon_home,folder_open:icon_folder_open,menu_book:icon_menu_book,checklist:icon_checklist,calendar_month:icon_calendar_month,notifications:icon_notifications,logout:icon_logout,search:icon_search,check:icon_check,play_arrow:icon_play_arrow,article:icon_article,table_chart:icon_table_chart,description:icon_description,arrow_outward:icon_arrow_outward,close:icon_close};
function Icon({name,size=21}:{name:string,size?:number}) {
  const raw=assets[name]??'';
  return <span className="icon" style={{width:size,height:size}} aria-hidden="true" dangerouslySetInnerHTML={{__html:raw}}/>;
}
const tasks=[
 {id:1,title:'Rà soát dữ liệu quan sát',project:'Đô thị & môi trường',date:'Hôm nay · 21:00',kind:'today'},
 {id:2,title:'Đọc và ghi chú phương pháp PCA',project:'Nghiên cứu không gian',date:'Ngày mai · 17:00',kind:'next'},
 {id:3,title:'Gửi bản nháp phương pháp',project:'Nghiên cứu không gian',date:'30/12 · 20:00',kind:'next'},
];
const projects=[
 {name:'Nghiên cứu không gian',desc:'Phân tích cấu trúc không gian',color:'mint',detail:'Ghi chú phương pháp PCA',type:'Tài liệu',icon:'article'},
 {name:'Đô thị & môi trường',desc:'Dữ liệu và phân tích xu hướng',color:'pink',detail:'Bảng dữ liệu quan sát',type:'Bảng dữ liệu',icon:'table_chart'},
 {name:'Giáo dục & dữ liệu',desc:'Phương pháp và kết quả sơ bộ',color:'yellow',detail:'Bản nháp phương pháp',type:'Báo cáo',icon:'description'},
];
const nav=[['home','Không gian'],['folder_open','Đề tài'],['menu_book','Thư viện'],['checklist','Nhiệm vụ'],['calendar_month','Lịch'],['notifications','Hộp thư']] as const;
const moods=[['creative','Sáng tạo'],['focus','Tập trung'],['cozy','Ấm áp'],['minimal','Tối giản']] as const;
type Mood=typeof moods[number][0];
type Panel={title:string,body:string,kind?:string};
function App(){
 const [view,setView]=useState<'login'|'space'>(()=>location.hash==='#space'?'space':'login');
 const [mood,setMood]=useState<Mood>('creative');
 const [shown,setShown]=useState(false);
 const [done,setDone]=useState<number[]>([]);
 const [filter,setFilter]=useState<'all'|'today'>('all');
 const [menu,setMenu]=useState(false);
 const [panel,setPanel]=useState<Panel|null>(null);
 const [search,setSearch]=useState('');
 const [searchOpen,setSearchOpen]=useState(false);
 const [animate,setAnimate]=useState(!sessionStorage.getItem('ros-seen'));
 const [notice,setNotice]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const searchRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{location.hash=view==='space'?'space':'login';},[view]);
 useEffect(()=>{const fn=()=>setView(location.hash==='#space'?'space':'login');window.addEventListener('hashchange',fn);return()=>window.removeEventListener('hashchange',fn)},[]);
 useEffect(()=>{if(view==='login'&&animate){let t=window.setTimeout(()=>{setAnimate(false);sessionStorage.setItem('ros-seen','1')},650);return()=>clearTimeout(t)}},[view,animate]);
 useEffect(()=>{if(panel||searchOpen){dialog.current?.showModal();if(searchOpen)searchRef.current?.focus()}else dialog.current?.close()},[panel,searchOpen]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),2800);return()=>clearTimeout(t)},[notice]);
 const skip=()=>{setAnimate(false);sessionStorage.setItem('ros-seen','1')};
 const changeView=(v:'login'|'space')=>{setView(v);setMenu(false);setPanel(null);setSearchOpen(false);window.scrollTo(0,0)};
 const open=(title:string,body:string,kind?:string)=>{setSearchOpen(false);setPanel({title,body,kind});setMenu(false)};
 const close=()=>{setPanel(null);setSearchOpen(false);setSearch('')};
 function selectNav(label:string){if(label==='Không gian'){window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}
 if(label==='Đề tài'){document.getElementById('projects')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}
 if(label==='Nhiệm vụ'){document.getElementById('tasks')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}
 if(label==='Lịch'){document.getElementById('agenda')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}
 if(label==='Thư viện')open('Thư viện','Ba tài liệu minh họa đang được liên kết với đề tài.','library');
 if(label==='Hộp thư')open('Hộp thư','Một phản hồi mới từ nhóm nghiên cứu.','inbox');
 }
 const taskCount=tasks.filter(t=>!done.includes(t.id)).length;
 const searchResults=[...tasks.map(t=>({title:t.title,desc:t.project})),...projects.map(p=>({title:p.name,desc:p.desc}))].filter(x=>x.title.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))||x.desc.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));
 return <div className={'app '+mood}>
 <div className="review-bar"><span><i/> Bản duyệt · Dữ liệu minh họa</span><div className="review-tabs"><button aria-pressed={view==='login'} onClick={()=>changeView('login')}>Login</button><button aria-pressed={view==='space'} onClick={()=>changeView('space')}>My Space</button></div></div>
 {view==='login'? <main className="login">
 <section className={'login-art '+(animate?'unfold':'')}>
 <header className="brand"><span className="wordmark">ResearchOS</span><span className="brand-note">The Poetry of Logic</span></header>
 <div className="art-content">
 <img className="book-art" src="./art/book.webp" alt="Cuốn sách mở thành cầu thang bất khả thi và dải Möbius"/>
 <div className="art-caption"><h1>Mỗi câu hỏi mở ra<br/><em>một thế giới.</em></h1><p>Nơi những ý tưởng gặp nhau và tri thức dần thành hình.</p></div>
 </div><footer className="art-footer">{animate&&<button onClick={skip}>Bỏ qua hiệu ứng <Icon name="skip_next" size={18}/></button>}</footer>
 </section>
 <section className="login-form"><div className="form-wrap"><p className="kicker">Không gian nghiên cứu</p><h2>Chào em trở lại.</h2><p className="muted intro">Đăng nhập để tiếp tục công việc cùng nhóm.</p>
 <form onSubmit={e=>{e.preventDefault();changeView('space')}}>
 <label htmlFor="email">Email</label><input id="email" type="email" readOnly value="demo@example.test" aria-describedby="demo-note"/>
 <label htmlFor="password">Mật khẩu</label><div className="password"><input id="password" readOnly type={shown?'text':'password'} value="demo-only"/><button type="button" aria-label={shown?'Ẩn mật khẩu':'Hiện mật khẩu'} onClick={()=>setShown(!shown)}><Icon name={shown?'visibility_off':'visibility'}/></button></div>
 <button type="submit" className="primary">Vào không gian <Icon name="arrow_forward"/></button>
 <p id="demo-note" className="demo-note"><Icon name="info" size={17}/> Tài khoản mẫu. Không gửi thông tin đăng nhập.</p>
 </form><div className="login-help">Chưa có quyền truy cập? <button className="text-button" onClick={()=>open('Quyền truy cập','Trong sản phẩm thật, người quản lý nhóm sẽ gửi lời mời tham gia. Bản duyệt này không kết nối hệ thống đăng nhập.')}>Liên hệ trưởng nhóm</button></div></div><div className="form-foot">ResearchOS <span>·</span> Bản xem trước giao diện</div></section>
 </main>:
 <div className="workspace">
 <aside className="sidebar"><span className="wordmark">ResearchOS</span><nav aria-label="Điều hướng chính">{nav.map(([icon,label],i)=><button key={label} aria-label={label} className={i===0?'selected':''} onClick={()=>selectNav(label)}><Icon name={icon}/><span>{label}</span>{label==='Hộp thư'&&<span className="nav-count">1</span>}</button>)}</nav><div className="sidebar-bottom"><button onClick={()=>changeView('login')}><Icon name="logout"/><span>Rời bản duyệt</span></button></div></aside>
 <main className="space-main">
 <header className="top"><div className="crumb">Không gian của tôi</div><div className="top-actions"><button className="search-trigger" onClick={()=>{setPanel(null);setSearchOpen(true)}}><Icon name="search"/><span>Tìm trong không gian</span></button><button className="icon-button" aria-label="Thông báo" onClick={()=>selectNav('Hộp thư')}><Icon name="notifications"/><i className="unread"/></button><button className="avatar" aria-label="Bầu không khí và tài khoản" aria-expanded={menu} onClick={()=>setMenu(!menu)}>A</button>{menu&&<div className="mood-menu"><strong>Bầu không khí</strong>{moods.map(([value,label])=><button key={value} aria-pressed={mood===value} onClick={()=>{setMood(value);setMenu(false);setNotice('Đã đổi bầu không khí')}}><i className={'mood-dot '+value}/>{label}{mood===value&&<Icon name="check" size={17}/>}</button>)}<button className="menu-exit" onClick={()=>changeView('login')}>Rời bản duyệt</button></div>}</div></header>
 <div className="edition"><div className="edition-copy"><p className="date"><span>CHỦ NHẬT</span> <span className="date-sep"/> 27.12.2026</p><h1>Chào An,<br/><em>tiếp tục khám phá.</em></h1><p>{taskCount===0?'Mọi việc trong danh sách đã hoàn tất.':<>Hôm nay có <strong>{tasks.filter(t=>t.kind==='today'&&!done.includes(t.id)).length} việc đến hạn.</strong> Mình bắt đầu từ đây nhé.</>}</p><button className="continue" onClick={()=>open(projects[0].detail,'Ghi chú phương pháp và các câu hỏi cần kiểm chứng trong đề tài Nghiên cứu không gian.','resource')}><Icon name="play_arrow" size={20}/> Tiếp tục công việc <Icon name="arrow_forward" size={18}/></button></div><div className="edition-art"><img src="./art/book.webp" alt="Cuốn sách biến thành không gian toán học"/></div></div>
 <div className="work-grid">
 <section id="tasks" className="work-section task-section"><div className="section-head"><div><h2>Việc cần làm</h2><span className="subtext">{taskCount} việc chưa hoàn thành</span></div><div className="seg"><button aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Tất cả</button><button aria-pressed={filter==='today'} onClick={()=>setFilter('today')}>Hôm nay</button></div></div><div className="task-list">{tasks.filter(t=>filter==='all'||t.kind==='today').map(t=><div key={t.id} className={'task-row '+(done.includes(t.id)?'completed':'')}><button className="task-check" aria-label={done.includes(t.id)?'Hoàn tác '+t.title:'Hoàn thành '+t.title} aria-pressed={done.includes(t.id)} onClick={()=>{const isDone=done.includes(t.id);setDone(old=>isDone?old.filter(x=>x!==t.id):[...old,t.id]);setNotice(isDone?'Đã đưa việc trở lại danh sách.':'Đã đánh dấu hoàn thành.')}}>{done.includes(t.id)&&<Icon name="check" size={16}/>}</button><button className="task-name" onClick={()=>open(t.title,t.project+' · '+t.date,'task')}><strong>{t.title}</strong><small>{t.project}</small></button><span className={'due '+(t.kind==='today'?'urgent':'')}>{t.date}</span></div>)}</div></section>
 <section id="agenda" className="work-section agenda"><div className="section-head"><h2>Lịch sắp tới</h2><Icon name="calendar_month"/></div><div className="meeting"><div className="calendar-date"><strong>28</strong><span>THG 12</span></div><div><span className="meeting-time">09:00 – 09:45</span><h3>Họp nhóm nghiên cứu</h3><p>Trao đổi phương pháp</p></div></div><button className="text-button" onClick={()=>open('Họp nhóm nghiên cứu','28/12/2026 · 09:00–09:45. Nội dung: thống nhất phương pháp và phân công bước kế tiếp.','meeting')}>Xem lịch họp <Icon name="arrow_forward" size={17}/></button></section>
 </div>
 <section id="projects" className="project-section"><div className="section-head"><h2>Đề tài của em</h2><span className="subtext">3 đề tài đang tham gia</span></div><div className="project-list">{projects.map(p=><button className="project-row" key={p.name} onClick={()=>open(p.name,p.desc+' · Tài nguyên gần nhất: '+p.detail,'project')}><span className={'project-mark '+p.color}><Icon name={p.icon}/></span><span className="project-title"><strong>{p.name}</strong><small>{p.desc}</small></span><span className="project-resource"><small>Tiếp tục từ</small><strong>{p.detail}</strong></span><Icon name="arrow_outward" size={20}/></button>)}</div></section>
 </main></div>}
 <dialog ref={dialog} onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}><div className="dialog-content"><div className="dialog-header"><h2>{searchOpen?'Tìm kiếm':panel?.title}</h2><button className="icon-button" onClick={close} aria-label="Đóng"><Icon name="close"/></button></div>{searchOpen?<><input ref={searchRef} placeholder="Tìm đề tài hoặc nhiệm vụ" aria-label="Tìm kiếm" value={search} onChange={e=>setSearch(e.target.value)}/><div className="search-results">{searchResults.length?searchResults.map(x=><button key={x.title} onClick={()=>open(x.title,x.desc)}><strong>{x.title}</strong><small>{x.desc}</small></button>):<p>Không tìm thấy kết quả phù hợp.</p>}</div></>:<><p>{panel?.body}</p>{panel?.kind==='library'&&projects.map(p=><button className="dialog-row" key={p.name} onClick={()=>open(p.detail,p.desc)}>{p.detail}<Icon name="arrow_forward" size={18}/></button>)}{panel?.kind==='inbox'&&<p className="message-preview">Nhóm Nghiên cứu không gian: “Mình đã bổ sung ghi chú phương pháp. Nhờ cả nhóm đọc trước buổi họp nhé.”</p>}<p className="subtext">Nội dung minh họa · Chưa kết nối dữ liệu thật.</p><button className="primary" onClick={close}>Quay lại</button></>}</div></dialog>
 <div className="toast" role="status">{notice}</div>
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>);
