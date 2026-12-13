"""Banco sintético: no accede a proveedores ni a los sitios publicados."""
from pathlib import Path
import json, os, sys
from statistics import median
from time import perf_counter
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
before, after=(Path(a).resolve() for a in sys.argv[1:3])
N1=[
 {"id":"VPN-ambigua","preset":"vpn","notes":"Desde esta mañana no puedo entrar en la VPN; reinicié y sigue igual","site":"","missing":["Sede","Alcance"],"evidence":["reinicié"],"not_evidence":[]},
 {"id":"correo","preset":"mail","notes":"Outlook no sincroniza. Sede: Centro. También afecta a mis compañeros.","site":"Centro","missing":["Código de error"],"evidence":["Centro"],"not_evidence":[]},
 {"id":"impresora","preset":"printer","notes":"No puedo imprimir. No he reiniciado. Sede: Norte","site":"Norte","missing":["Alcance"],"evidence":["No puedo imprimir"],"not_evidence":["Comprobación:"]},
 {"id":"sede-negada","preset":"vpn","notes":"No estoy en Madrid. VPN no conecta. ¿Has reiniciado?","site":"","missing":["Sede","Alcance"],"evidence":["VPN"],"not_evidence":["Comprobación:","Sede indicada"]},
 {"id":"mezcla","preset":"mail","notes":"Outlook y la VPN fallan. Zaragoza funciona. No pude reiniciar.","site":"","missing":["Sede","Alcance"],"evidence":["Outlook","VPN"],"not_evidence":["Comprobación:","Sede indicada"]},
]
L2=[
 ("VPN base","vpn","10","3",(4,0,4,2)),
 ("Correo base","mail","10","3",(4,0,4,2)),
 ("VPN ventana corta","vpn","5","3",(3,0,3,1)),
 ("VPN umbral alto","vpn","20","5",(0,0,4,2)),
 ("Correo ventana corta","mail","5","2",(3,0,4,2)),
]
def process(page,root,new):
 page.unroute_all()
 def req(route):
  url=urlparse(route.request.url)
  assert url.hostname=='manuelalvarez.dev'
  f=root/url.path.lstrip('/')
  if f.is_dir(): f=f/'index.html'
  route.fulfill(path=f) if f.is_file() else route.fulfill(status=404)
 page.route('**/*',req)
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 calls=[]
 for case in N1:
  page.goto('https://manuelalvarez.dev/apps/linea-cero/')
  t=perf_counter()
  page.locator('#case').select_option('notes' if new else case['preset'])
  if new:page.locator('#notes').fill(case['notes'])
  page.locator('#generate').click()
  if not new:
   # La versión anterior no tiene entrada asistida: un operador tendría que sustituir
   # los datos del preset. El script los transcribe explícitamente, no simula juicio humano.
   page.locator('#subject').fill('Prueba · '+case['id'])
   page.locator('#steps').fill(case['notes'])
   page.locator('#missing').fill(' · '.join(case['missing']))
  expect(page.locator('#steps')).to_have_value(case['notes'])
  expect(page.locator('#save')).to_be_disabled()
  if new:
   expect(page.locator('#site')).to_have_value(case['site'])
   evidence=page.locator('#evidence').inner_text()
   assert all(x in evidence for x in case['evidence']),evidence
   assert not any(x in evidence for x in case['not_evidence']),evidence
   missing=page.locator('#missing').input_value()
   assert all(x in missing for x in case['missing']),missing
  page.locator('#approve').check()
  page.locator('#save').click()
  expect(page.locator('#queue')).to_contain_text('DEMO-001')
  if new: expect(page.locator('#queue')).to_contain_text('Incompleto')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  calls.append({'id':case['id'],'asistido':new,'ediciones_manuales_de_borrador':0 if new else 3,'ms_del_script':round((perf_counter()-t)*1000)})
 rows=[]
 for name,scenario,window,min_count,expected in L2:
  page.goto('https://manuelalvarez.dev/apps/radar-l2/')
  t=perf_counter()
  page.locator('#scenario').select_option(scenario)
  page.locator('#window').select_option(window)
  page.locator('#min').select_option(min_count)
  if not new:page.locator('#analyze').click()
  values=tuple(int(page.locator('#'+k).inner_text().split('/')[0]) for k in ('contextRelated','contextFalse','simpleRelated','simpleFalse'))
  assert values==expected,(name,values,expected)
  if new:assert page.locator('#tickets li').count()==6
  rows.append({'id':name,'contexto_aciertos':values[0],'contexto_fp':values[1],'simple_aciertos':values[2],'simple_fp':values[3],'clic_adicional_analizar':0 if new else 1,'ms_del_script':round((perf_counter()-t)*1000)})
 assert not errors,errors
 return {'n1':calls,'radar':rows,'mediana_ms_script_n1':median(x['ms_del_script'] for x in calls),'mediana_ms_script_radar':median(x['ms_del_script'] for x in rows)}
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'),args=['--no-sandbox'])
 def trial(root,new):
  page=browser.new_page(viewport={'width':375,'height':812},reduced_motion='reduce')
  try:return process(page,root,new)
  finally:page.close()
 result={'navegador':browser.version,'ancho_px':375,'advertencia':'Tiempos de automatización local, no del operador. Cinco notas sintéticas y cinco configuraciones sobre dos datasets fijos. No se hicieron llamadas de IA.', 'base':trial(before,False),'candidata':trial(after,True)}
 print(json.dumps(result,ensure_ascii=False,indent=2))
