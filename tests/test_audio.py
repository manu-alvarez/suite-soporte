from pathlib import Path
import os,sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
root=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'), args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844})
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 def serve(r):
  u=urlparse(r.request.url)
  assert u.hostname=='manuelalvarez.dev'
  f=root/u.path.lstrip('/')
  if f.is_dir():f=f/'index.html'
  r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 page.route('**/*',serve)
 page.add_init_script('''
 window.played=0;
 window.webkitAudioContext=class{
   constructor(){this.state='suspended';this.currentTime=0;this.destination={}}
   async resume(){this.state='running'}
   createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},addEventListener(){},start(){window.played++},stop(){}}}
   createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
 };
 Object.defineProperty(window,'AudioContext',{value:undefined});
 ''')
 def notes(n):
  expect.poll(lambda:page.evaluate('played')).to_equal(n) if hasattr(expect,'poll') else page.wait_for_function('(n) => window.played === n',arg=n,timeout=1600)
  page.wait_for_timeout(145)
  assert page.evaluate('played')==n
 page.goto('https://manuelalvarez.dev/apps/linea-cero/')
 sound=page.get_by_role('button',name='Sonido')
 expect(sound).to_have_attribute('aria-pressed','false')
 page.locator('#generate').click()
 notes(0)
 sound.click()
 expect(sound).to_have_attribute('aria-pressed','true')
 notes(1)
 page.locator('#case').select_option('mail')
 notes(2)
 page.locator('#generate').click()
 notes(3)
 page.locator('#approve').check()
 notes(4)
 page.locator('#save').click()
 notes(5)
 page.goto('https://manuelalvarez.dev/apps/radar-l2/')
 expect(sound).to_have_attribute('aria-pressed','true')
 notes(0)
 page.locator('#analyze').click()
 notes(1)
 page.locator('#window').select_option('5')
 notes(2)
 sound.click()
 expect(sound).to_have_attribute('aria-pressed','false')
 page.locator('#reset').click()
 notes(2)
 assert not errors,errors
 print('Audio: silencio inicial, muestra al activar, botones, desplegables, guardado sin duplicar, continuidad entre apps y silencio al desactivar.')
