"""Local-only UI smoke test for the UX branch. Build apps/web first; needs Playwright Chromium.
Uses native in-browser sandbox with synthetic data. No actual login or remote requests.
"""
from pathlib import Path
from urllib.parse import urlparse
import mimetypes
import os
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / 'apps/web/dist'
OUT = Path(os.environ.get('ROS_SCREENSHOT_DIR', '/tmp/researchos-ux-screens'))
OUT.mkdir(parents=True, exist_ok=True)
ORIGIN = 'http://researchos.test'
ROUTES = ['/', '/projects', '/library', '/workspace', '/tasks', '/calendar', '/notifications', '/search', '/observatory']

def intercept(route):
    url = urlparse(route.request.url)
    if url.netloc != 'researchos.test':
        route.abort()
        return
    path = DIST / url.path.lstrip('/')
    if not path.is_file():
        path = DIST / 'index.html'
    route.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')

with sync_playwright() as playwright:
    args = {'headless': True}
    if os.environ.get('ROS_CHROMIUM_PATH'):
        args['executable_path'] = os.environ['ROS_CHROMIUM_PATH']
    browser = playwright.chromium.launch(**args)
    for theme in ['soft-matte', 'dark']:
        for name, size in [('desktop', (1440, 900)), ('mobile', (390, 844))]:
            context = browser.new_context(viewport=dict(zip(['width','height'],size)), reduced_motion='reduce')
            context.route('**/*', intercept)
            context.add_init_script(f"localStorage.setItem('ros-local-sandbox-enabled','1'); localStorage.setItem('ros-theme','{theme}');")
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            for route in ROUTES:
                page.goto(ORIGIN + route)
                page.locator('main#researchos-content').wait_for()
                page.wait_for_timeout(500)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (name, route, 'page overflow')
                assert page.locator('.ros-global-rail').is_visible()
                if name == 'mobile' and route in ['/projects', '/library', '/workspace']:
                    toggle = page.locator('.ros-mobile-nav-toggle')
                    assert toggle.is_visible()
                    toggle.click()
                    assert toggle.get_attribute('aria-expanded') == 'true'
                    toggle.click()
                    assert toggle.get_attribute('aria-expanded') == 'false'
                page.screenshot(path=str(OUT / f'{theme}-{name}-{route.strip("/") or "home"}.png'))
            page.goto(ORIGIN + '/tasks')
            page.get_by_role('button', name='Nhiệm vụ mới').click()
            dialog = page.get_by_role('dialog')
            dialog.wait_for()
            for _ in range(12):
                page.keyboard.press('Tab')
                assert dialog.evaluate('(e) => e.contains(document.activeElement)')
            page.keyboard.press('Escape')
            assert not dialog.is_visible()
            assert page.get_by_role('button', name='Nhiệm vụ mới').evaluate('(e)=>e===document.activeElement')
            page.keyboard.press('Control+k')
            page.get_by_role('dialog', name='Tìm kiếm nhanh').wait_for()
            page.keyboard.press('Escape')
            assert not page.get_by_role('dialog', name='Tìm kiếm nhanh').is_visible()
            assert not errors, errors
            context.close()
    browser.close()
print('PASS: all 9 routes, desktop/mobile, two themes, mobile disclosure, task drawer tab/Escape, search shortcut.')
