import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'))
    base=os.environ.get('SUITE_URL','http://127.0.0.1:18787')
    page=browser.new_page(viewport={'width':375,'height':812},is_mobile=True,has_touch=True)
    failures=[]
    page.on('pageerror',lambda e: failures.append(str(e)))
    page.goto(base)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    form=page.locator('#ticket')
    for alias in ['PC-01','PC-02']:
        form.get_by_label('Título').fill('VPN no conecta '+alias)
        form.get_by_label('Notas').fill('Incidencia sintética para probar el paso de N1 a L2.')
        form.get_by_label('Sede').select_option('north')
        form.get_by_label('Síntoma').select_option('timeout')
        form.get_by_label('Puesto (alias)').fill(alias)
        form.get_by_role('button',name='Consultar copiloto N1').click()
        expect(page.locator('#n1-advice')).to_contain_text('kb:VPN_CODE')
        form.get_by_label('He revisado').check()
        form.get_by_role('button',name='Aprobar y guardar').click()
        expect(page.get_by_role('status')).to_contain_text('Ticket guardado')
        expect(page.locator('#tickets')).to_contain_text('VPN no conecta '+alias)
    page.reload()
    expect(page.locator('#radar-list')).to_contain_text('2 puestos')
    page.get_by_role('button',name='Consultar copiloto L2').click()
    expect(page.locator('#radar-list')).to_contain_text('kb:L2_SCOPE')
    page.get_by_label('Motivo de la decisión').fill('Dos puestos notificados con coincidencia de sede y síntoma.')
    page.get_by_role('button',name='Confirmar incidente').click()
    expect(page.locator('#decisions')).to_contain_text('Confirmado')
    page.reload()
    expect(page.locator('#decisions')).to_contain_text('Confirmado')
    row=page.locator('#tickets details').first
    row.locator('summary').click()
    row.get_by_role('button',name='Ver historial').click()
    expect(row).to_contain_text('Dos puestos notificados')
    assert not failures, failures
    browser.close()

