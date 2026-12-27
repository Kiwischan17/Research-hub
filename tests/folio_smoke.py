"""Browser-only fixtures. No real network, auth or writes; build apps/web first; intercepts requests from the browser."""
from playwright.sync_api import sync_playwright
from datetime import datetime,timedelta,timezone
from pathlib import Path
import json, os, mimetypes
from urllib.parse import urlparse
out=Path(__file__).parent/"screens";out.mkdir(exist_ok=True)
dist=Path(__file__).parent.parent/"apps/web/dist"
def serve(route):
 path=dist/urlparse(route.request.url).path.lstrip("/")
 if not path.is_file():path=dist/"index.html"
 route.fulfill(status=200,path=str(path),content_type=mimetypes.guess_type(path)[0] or "application/octet-stream")
today=datetime.now(timezone.utc)
def iso(h):return today.replace(hour=h,minute=0,second=0,microsecond=0).isoformat()
projects=[
dict(id="p1",title="Bản đồ nhu cầu thư viện",slug="library-demand",workspace_id="w1",description="Mô hình phân bổ không gian học tập.",status="active",my_role="lead"),
dict(id="p2",title="Dữ liệu môi trường đô thị",slug="urban-environment",workspace_id="w1",description="Phân tích chỉ số môi trường theo khu vực.",status="active",my_role="member"),
dict(id="p3",title="Mô hình học tập",slug="learning-model",workspace_id=None,description="Nghiên cứu phương pháp học.",status="active",my_role="lead")]
workspace=[dict(id="w1",name="Nhóm mô hình ứng dụng",slug="applied-models",description="",my_role="owner")]
def handler(route):
 req=route.request
 p=req.url.split("/api/v1")[-1]
 headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS"}
 if req.method=="OPTIONS":route.fulfill(status=204,headers=headers);return
 if p=="/health":d={"status":"ok","service":"test","version":"fixture"}
 elif p=="/me":d={"id":"u1","email":"demo@example.test","full_name":"Minh","avatar_url":None,"is_system_admin":False}
 elif p.startswith("/workspaces"):d=workspace
 elif p.startswith("/projects?"):d=projects if "standalone" not in p else [projects[2]]
 elif p=="/projects":d=projects
 elif p.endswith("/members"):d=[dict(user_id="u1",email="demo@example.test",full_name="Minh",role="lead"),dict(user_id="u2",email="mentor@example.test",full_name="Người hướng dẫn",role="supervisor")]
 elif p.endswith("/tasks"):d=[dict(id="t1",project_id="p1",milestone_id=None,source_comment_id=None,title="Kiểm tra dữ liệu và biến giải thích",description=None,status="in_progress",priority="high",size="M",assignee_id="u1",due_at=iso(12),is_overdue=False)] if "/p1/" in p else []
 elif p.endswith("/events"):d=[dict(id="e1",project_id="p2",title="Trao đổi mô hình với nhóm",event_type="meeting",start_at=iso(15),end_at=iso(16),location=None,meeting_url=None)] if "/p2/" in p else []
 elif p.startswith("/notifications"):d=[dict(id="n1",project_id="p1",category="update",event_type="review",title="Phản hồi mới",body=None,target_type=None,target_id=None,read_at=None,resolved_at=None,created_at=today.isoformat())]
 elif p.startswith("/search"):
  if "error" in p:route.fulfill(status=500,headers=headers,json={"detail":"Fixture error"});return
  d=[dict(entity_type="task",entity_id="t1",project_id="p1",title="Kiểm tra dữ liệu",snippet="Mẫu kiểm thử",score=1)]
 else:d=[]
 route.fulfill(status=200,headers=headers,json=d)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
 for size,name in [({"width":1440,"height":900},"desktop"),({"width":390,"height":844},"mobile")]:
  c=browser.new_context(viewport=size,device_scale_factor=1,reduced_motion="reduce")
  c.route("http://researchos.test/**",serve);c.route("http://localhost:8000/api/v1/**",handler)
  pg=c.new_page();errors=[];pg.on("pageerror",lambda e:errors.append(str(e)))
  pg.goto("http://researchos.test/login");pg.locator("h2").wait_for();pg.evaluate("document.fonts.ready");pg.screenshot(path=str(out/f"login-{name}.png"),full_page=True)
  pg.get_by_label("Mật khẩu").fill("test");pg.get_by_role("button",name="Hiện").click();assert pg.locator("input[autocomplete=current-password]").get_attribute("type")=="text"
  pg.goto("http://researchos.test/");pg.get_by_text("Bản đồ nhu cầu thư viện",exact=True).first.wait_for();pg.evaluate("document.fonts.ready");pg.wait_for_timeout(550)
  pg.screenshot(path=str(out/f"space-{name}.png"),full_page=True)
  assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),"horizontal overflow "+name
  pg.get_by_role("button",name="Bản đồ nhu cầu thư viện",exact=False).first.click()
  pg.get_by_text("Người hướng dẫn",exact=True).wait_for()
  pg.get_by_role("button",name="Nhóm mới").click();pg.get_by_role("dialog",name="Tạo nhóm / Phòng thí nghiệm").wait_for();pg.keyboard.press("Escape")
  pg.get_by_role("button",name="Chọn bầu không khí").click();pg.get_by_role("button",name="Deep Focus").click();assert pg.locator("html").get_attribute("data-theme")=="dark"
  pg.get_by_role("button",name="Chọn bầu không khí").click();pg.get_by_role("button",name="Silent Minimal").click()
  pg.keyboard.press("Control+k");pg.get_by_label("Từ khóa tìm kiếm").fill("error");pg.get_by_text("Chưa tìm được vì lỗi kết nối. Hãy thử lại.").wait_for();pg.get_by_label("Từ khóa tìm kiếm").fill("dữ liệu");pg.get_by_text("Kiểm tra dữ liệu",exact=True).wait_for();pg.keyboard.press("Escape")
  pg.get_by_role("navigation",name="Điều hướng chính").get_by_role("link",name="Nhiệm vụ").click();pg.wait_for_timeout(400);assert pg.url.endswith("/tasks")
  assert not errors,errors
  pg.screenshot(path=str(out/f"work-{name}.png"),full_page=True)
  c.close()
 # no API fixtures: error state distinguishes from empty.
 c=browser.new_context(viewport={"width":1440,"height":900});c.route("http://researchos.test/**",serve);pg=c.new_page();pg.route("http://localhost:8000/api/v1/**",lambda r:r.abort());pg.goto("http://researchos.test/");pg.get_by_text("Chưa tải được đề tài.").wait_for(timeout=20000);pg.screenshot(path=str(out/"offline-desktop.png"),full_page=True);c.close()
 browser.close()
 print("PASS: desktop/mobile, login visibility, projected data, selection/drawer, atmosphere, search error/recovery, navigation, offline state")
