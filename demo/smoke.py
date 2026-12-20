"""Point SUITE_DEMO_URL at a static demo, never at the private pilot."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
url = os.environ.get("SUITE_DEMO_URL", "http://127.0.0.1:18805/apps/suite-soporte/")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"), args=["--no-sandbox"])
    for width in (390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 850})
        errors, requests = [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: requests.append(req.url))
        assert page.goto(url, wait_until="networkidle").ok
        expect(page.get_by_role("heading", name="Suite de Soporte", exact=True)).to_be_visible()
        expect(page.locator(".module-menu a")).to_have_count(3)
        expect(page.locator("#resolver")).to_have_count(0)
        expect(page.locator(".module-menu a").nth(2)).to_have_attribute("href", "./resolucion/")
        page.get_by_role("link", name="Recorrido guiado", exact=True).click()
        page.get_by_role("button", name="Consultar N1").first.click()
        expect(page.get_by_role("link", name="Ver ficha y fuente · VPN_809")).to_have_attribute("href", "../procedimientos/#VPN_809")
        for i in range(1,5):
            page.get_by_role("button", name=f"Aprobar N1-0{i}").click()
        assert page.locator("#patterns article").count() == 2
        vpn=page.locator("#patterns article").filter(has_text="VPN")
        vpn.get_by_role("button", name="Consultar L2").click()
        expect(vpn.get_by_text("Ver ficha y fuente · L2_SCOPE")).to_be_visible()
        vpn.get_by_label("Motivo de la decisión").select_option("change")
        vpn.get_by_role("button", name="Confirmar incidente").click()
        printing=page.locator("#patterns article").filter(has_text="Impresión")
        printing.get_by_label("Motivo de la decisión").select_option("separate")
        printing.get_by_role("button", name="Descartar patrón").click()
        expect(page.locator("#decisions")).to_contain_text("VPN · Confirmado")
        expect(page.locator("#decisions")).to_contain_text("Impresión · Descartado")
        page.locator("#tickets summary").first.click()
        expect(page.locator("#tickets details").first).to_contain_text("Radar · confirmado")
        page.get_by_role("button", name="Reiniciar simulación").click()
        expect(page.locator("#count")).to_have_text("0")
        page.get_by_role("link", name="Procedimientos", exact=True).click()
        expect(page.locator("#kb-status")).to_have_text("14 procedimientos")
        page.get_by_role("searchbox").fill("0x800CCC0F")
        expect(page.locator("#kb-status")).to_have_text("1 procedimiento")
        expect(page.locator("#MAIL_NETWORK")).to_be_visible()
        assert page.goto(url + "#resolver").ok
        page.wait_for_url("**/resolucion/")
        resolver = page.locator("#resolver")
        resolver.get_by_role("button", name="Diagnosticar caso").click()
        expect(resolver.get_by_text("Pendiente de aprobación", exact=True)).to_be_visible()
        expect(resolver.get_by_role("button", name="Cerrar caso verificado")).to_have_count(0)
        resolver.get_by_role("button", name="Aprobar cambio simulado").click()
        resolver.get_by_role("button", name="Verificar servicio").click()
        resolver.get_by_role("button", name="Cerrar caso verificado").click()
        expect(resolver.get_by_text("Caso resuelto", exact=True)).to_be_visible()
        resolver.get_by_label("Escenario").select_option("print")
        resolver.get_by_label("Simular verificación fallida").check()
        resolver.get_by_role("button", name="Diagnosticar caso").click()
        resolver.get_by_role("button", name="Aprobar cambio simulado").click()
        resolver.get_by_role("button", name="Verificar servicio").click()
        expect(resolver.get_by_text("Escalado · cambio revertido", exact=True)).to_be_visible()
        expect(resolver.get_by_role("button", name="Cerrar caso verificado")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert all(urlparse(req).netloc==urlparse(url).netloc and '/api/' not in req for req in requests), requests
        assert not errors, errors
        print(f"PASS: {width}px · flujo completo, sin llamadas externas")
        page.close()
    if home := os.getenv("PORTFOLIO_URL"):
        page = browser.new_page()
        for suffix in ("", "apps/"):
            assert page.goto(home+suffix,wait_until="domcontentloaded").ok
            expect(page.locator('a[href="/apps/suite-soporte/"]').first).to_be_attached(timeout=15000)
            print(f"PASS: ficha enlazada en /{suffix}")
    browser.close()
