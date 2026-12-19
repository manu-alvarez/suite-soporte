"""Run against the loopback pilot without API keys."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":390,"height":844})
    assert page.goto(os.getenv("SUITE_URL","http://127.0.0.1:18787/")).ok
    lab=page.locator("#lab")
    expect(lab.get_by_text("Modo reglas:",exact=False)).to_be_visible()
    lab.get_by_role("button",name="Pedir plan").click()
    expect(lab.get_by_text("Plan pendiente de aprobación. · Reglas")).to_be_visible()
    lab.get_by_role("button",name="Aprobar cambio del simulador").click()
    lab.get_by_role("button",name="Comprobar el resultado").click()
    lab.get_by_role("button",name="Cerrar caso verificado").click()
    expect(lab.get_by_text("Caso resuelto. · Reglas")).to_be_visible()
    lab.get_by_label("Escenario").select_option("print")
    lab.get_by_label("Simular verificación fallida").check()
    lab.get_by_role("button",name="Pedir plan").click()
    lab.get_by_role("button",name="Aprobar cambio del simulador").click()
    lab.get_by_role("button",name="Comprobar el resultado").click()
    expect(lab.get_by_text("Escalado; cambio revertido. · Reglas")).to_be_visible()
    expect(lab.get_by_role("button",name="Cerrar caso verificado")).to_have_count(0)
    print("PASS: plan local, aprobación, cierre, verificación fallida y escalado")
    browser.close()
