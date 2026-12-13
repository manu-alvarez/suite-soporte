from pathlib import Path
import os, sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
root=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':375,'height':812},reduced_motion='reduce')
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 def serve(route):
  f=root/urlparse(route.request.url).path.lstrip('/')
  if f.is_dir(): f=f/'index.html'
  route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)
 page.route('https://manuelalvarez.dev/**',serve)
 page.goto('https://manuelalvarez.dev/apps/radar-l2/')
 expect(page.locator('#contextRelated')).to_have_text('4/4')
 expect(page.locator('#simpleFalse')).to_have_text('2')
 page.get_by_role('button',name='Descartar grupo').click()
 expect(page.locator('#audit')).to_contain_text('Todavía no hay decisiones.',timeout=1000)
 reason=page.get_by_label('Motivo del descarte')
 expect(reason).to_be_focused()
 reason.select_option('evidence')
 page.get_by_role('button',name='Descartar grupo').click()
 expect(page.locator('#audit')).to_contain_text('Datos insuficientes')
 expect(page.locator('#groups')).to_contain_text('Datos insuficientes')
 expect(page.locator('#audit li')).to_have_count(1)
 page.locator('#mode').select_option('simple')
 page.get_by_role('button',name='Confirmar grupo').click()
 expect(page.locator('#audit li')).to_have_count(2)
 page.locator('#mode').select_option('context')
 expect(page.locator('#groups')).to_contain_text('Datos insuficientes')
 expect(page.locator('#audit li')).to_have_count(2)
 page.get_by_role('button',name='Reiniciar demo').click()
 expect(page.locator('#audit')).to_contain_text('Todavía no hay decisiones.')
 expect(page.locator('#contextFalse')).to_have_text('0')
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('Radar: motivo obligatorio, decisión única, confirmación intacta, registro y reset en 375 px.')
