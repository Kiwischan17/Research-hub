from playwright.sync_api import sync_playwright
from pathlib import Path
p=Path('review')
with sync_playwright() as pw:
 browser=pw.chromium.launch(args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
 errors=[];failed=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('requestfailed',lambda r:failed.append(r.url))
 page.goto('http://127.0.0.1:4179/',wait_until='networkidle');page.evaluate('document.fonts.ready')
 page.screenshot(path=str(p/'login-desktop.png'),full_page=True)
 assert page.locator('img').evaluate('(i)=>i.complete&&i.naturalWidth>0')
 assert page.evaluate("document.fonts.check('600 48px Cormorant Garamond','Một câu hỏi')")
 page.get_by_role('button',name='Hiện mật khẩu').click()
 assert page.locator('#password').get_attribute('type')=='text'
 page.get_by_role('button',name='Vào không gian').click()
 page.wait_for_selector('.edition');page.wait_for_timeout(550);page.screenshot(path=str(p/'myspace-desktop.png'),full_page=True)
 assert page.evaluate("document.fonts.check('400 14px Be Vietnam Pro','Việc cần làm')")
 page.get_by_role('button',name='Hoàn thành Rà soát dữ liệu quan sát').click()
 assert page.get_by_text('2 việc chưa hoàn thành').is_visible()
 page.get_by_role('button',name='Hoàn tác Rà soát dữ liệu quan sát').click()
 page.get_by_role('button',name='Hôm nay',exact=True).click()
 assert page.locator('.task-row').count()==1
 page.get_by_role('button',name='Tất cả',exact=True).click()
 assert page.locator('.task-row').count()==3
 page.get_by_role('button',name='Tìm trong không gian').click()
 page.get_by_role('textbox',name='Tìm kiếm').fill('PCA')
 assert page.locator('.search-results button').count()==1
 page.keyboard.press('Escape')
 assert not page.locator('dialog').is_visible()
 for label in ['Tập trung','Ấm áp','Tối giản','Sáng tạo']:
  page.get_by_role('button',name='Bầu không khí và tài khoản').click();page.get_by_role('button',name=label,exact=True).click()
 assert page.locator('.edition-art').is_visible()
 page.get_by_role('button',name='Thông báo',exact=True).click();assert page.get_by_text('Một phản hồi mới từ nhóm nghiên cứu.').is_visible();page.keyboard.press('Escape')
 print('desktop: login, reveal password, navigation, task toggle/filter, dialog/search, atmosphere, notification PASS; fonts loaded:',page.evaluate("Array.from(document.fonts).filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight)"))
 for w,h in [(390,844),(768,1024)]:
  m=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
  m.on('pageerror',lambda e:errors.append(str(e)))
  m.goto('http://127.0.0.1:4179/',wait_until='networkidle');m.evaluate('document.fonts.ready')
  assert m.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'login overflow {w}'
  if w==390:m.screenshot(path=str(p/'login-mobile.png'),full_page=True)
  m.get_by_role('button',name='Vào không gian').click();m.wait_for_selector('.edition')
  assert m.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'space overflow {w}'
  assert m.locator('.edition-art img').evaluate("(el)=>getComputedStyle(el).animationName==='none'")
  if w==390:m.screenshot(path=str(p/'myspace-mobile.png'),full_page=True)
  print(f'{w}x{h}: no horizontal overflow, reduced motion PASS')
 print('page errors',errors,'failed network',failed)
 assert not errors and not failed
 browser.close()
