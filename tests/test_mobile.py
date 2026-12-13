from pathlib import Path
import os,sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
root=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'), args=['--no-sandbox'])
 page=b.new_page(viewport={'width':375,'height':812},reduced_motion='reduce')
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 def serve(route):
  f=root/urlparse(route.request.url).path.lstrip('/')
  if f.is_dir(): f=f/'index.html'
  route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)
 page.route('https://manuelalvarez.dev/**',serve)
 def check_fit():
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.goto('https://manuelalvarez.dev/apps/radar-l2/')
 context=page.locator('[data-method=context]').bounding_box()
 simple=page.locator('[data-method=simple]').bounding_box()
 assert abs(context['y']-simple['y'])<=1 and context['x']<simple['x'], 'Los dos métodos todavía no están alineados en móvil'
 expect(page.locator('#contextRelated')).to_have_text('4/4')
 expect(page.locator('#simpleFalse')).to_have_text('2')
 assert page.locator('.topbar').bounding_box()['height']<=113
 check_fit()
 for width in (320,390,430,768,1440):
  page.set_viewport_size({'width':width,'height':812})
  check_fit()
 page.set_viewport_size({'width':375,'height':812})
 page.locator('#scenario').select_option('handoff')
 expect(page.locator('#contextFalse')).to_have_text('N/D')
 check_fit()
 page.goto('https://manuelalvarez.dev/apps/linea-cero/')
 page.locator('#case').select_option('notes')
 page.get_by_role('button',name='Cargar ejemplo ambiguo').click()
 page.locator('#generate').click()
 expect(page.locator('#review .panel-index')).to_have_text('02')
 expect(page.locator('#draft-stage')).to_have_text('Pendiente de revisión')
 page.locator('#approve').check()
 page.locator('#subject').fill('Revisión de VPN')
 expect(page.locator('#save')).to_be_disabled()
 check_fit()
 page.screenshot(path='/tmp/mobile-linea-2.png')
 page.goto('https://manuelalvarez.dev/apps/radar-l2/')
 page.locator('.comparison').scroll_into_view_if_needed()
 page.screenshot(path='/tmp/mobile-radar-2.png')
 assert not errors,errors
 print('Comparativa en paralelo a 375 px; sin desbordamientos a 320/375/390/430/768/1440 px; revisión y aprobaciones intactas.')
