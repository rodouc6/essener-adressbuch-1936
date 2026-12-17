"""Rauchtests der Seite: python3 -m pytest tests/e2e -q -m e2e (braucht playwright + chromium und site/daten)."""
import pathlib, socket, subprocess, sys, time, urllib.request, urllib.error, urllib.parse

import pytest

pytestmark = pytest.mark.e2e
W = pathlib.Path(__file__).resolve().parents[2]


def _freier_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


def _warte_auf_server(url, timeout=10.0):
    ablauf = time.time() + timeout
    letzter_fehler = None
    while time.time() < ablauf:
        try:
            urllib.request.urlopen(url, timeout=1)
            return
        except (urllib.error.URLError, ConnectionError) as e:
            letzter_fehler = e
            time.sleep(0.1)
    raise RuntimeError(f"Server antwortet nicht unter {url}: {letzter_fehler}")


@pytest.fixture(scope="module")
def basis():
    if not (W / "site" / "daten" / "adressen.pmtiles").exists():
        pytest.skip("site/daten fehlt (Stufe 06 nicht gelaufen)")
    port = _freier_port()
    p = subprocess.Popen([sys.executable, str(W / "werkzeuge" / "serve.py"), str(port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    basis_url = f"http://127.0.0.1:{port}/site/"
    try:
        _warte_auf_server(basis_url + "index.html", timeout=15.0)
        yield basis_url
    finally:
        p.terminate()


@pytest.fixture(scope="module")
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


def _seite(browser, breite=1200):
    s = browser.new_page(viewport={"width": breite, "height": 800})
    s.fehler = []
    s.on("pageerror", lambda e: s.fehler.append(str(e)))
    return s


def test_startseite_sucht_und_verlinkt(basis, browser):
    s = _seite(browser)
    s.goto(basis + "index.html")
    s.fill("#suche", "Sep")
    s.wait_for_selector("#vorschlaege .eintrag", timeout=5000)
    assert "PERSONEN" in s.inner_text("#vorschlaege").upper()
    assert s.get_attribute("#vorschlaege .eintrag", "href").startswith("karte.html?")
    assert s.fehler == []


GELADEN = "window.__neu && window.__neu.R"   # ?debug=1 legt Zustand und Karte auf window


def test_kartenseite_zeigt_punkte_und_hausansicht(basis, browser):
    s = _seite(browser)
    s.goto(basis + "karte.html?debug=1&z=15&c=7.045,51.486")
    s.wait_for_function(GELADEN, timeout=20000)
    s.wait_for_function("window.__karte.map.loaded() && window.__karte.map.queryRenderedFeatures({layers:['punkte-haus']}).length > 20", timeout=20000)
    # „Sepan“ (Karlstr. 70, Kray) ist ein Stadtplan-1935-Punkt ohne heutige Straße.
    s.fill("#suche", "Sepan")
    s.wait_for_selector("#vorschlaege [role=option].vwahl", timeout=5000)
    s.click("#vorschlaege .vwahl")
    s.wait_for_selector(".haus-kopf", timeout=8000)
    assert "Stadtplan 1935" in s.inner_text("#inhalt")
    assert "Faksimile" in s.inner_text("#inhalt")
    assert "id=" in s.url
    assert s.fehler == []


def test_alte_links_und_stilwechsel(basis, browser):
    """Links der früheren Karte: ebene, thema und klassen werden übersetzt; der Grundkartenwechsel behält die Punkte."""
    s = _seite(browser)
    s.goto(basis + "karte.html?debug=1&ebene=II&karte=liberty&z=14&c=7.01,51.45")
    s.wait_for_function(GELADEN, timeout=20000)
    assert s.evaluate("__neu.z.wahl.teil") == ["II"]
    s.click("#steuerung [data-feld]")
    s.click("#steuerung [data-karte=positron]")
    s.wait_for_function("window.__karte.map.getLayer('punkte-haus')", timeout=15000)
    assert "karte=liberty" not in s.url
    s.goto(basis + "karte.html?debug=1&thema=berufe&klassen=beamte,angestellte&stadtteil=Werden&praez=haus")
    s.wait_for_function(GELADEN, timeout=20000)
    s.wait_for_selector("#kartenmeldungen [data-meldung=entfallen]")
    assert s.evaluate("__neu.z.wahl.stellung") == ["beamte", "angestellte"]
    assert s.evaluate("__neu.z.wahl.stadtteil") == ["Werden"]
    assert s.fehler == []


def test_startseite_oeffnet_haus_und_stadtteilwahl(basis, browser):
    s = _seite(browser)
    s.goto(basis + "karte.html?q=" + urllib.parse.quote("Schützenbahn 56 (Ostviertel)"))
    s.wait_for_selector(".haus-kopf", timeout=20000)
    assert "Schützenbahn 56" in s.inner_text(".haus-kopf")
    s.goto(basis + "index.html")
    s.goto(basis + "karte.html#stadtteil")
    s.wait_for_selector("#ausklapp-titel", timeout=20000)
    assert "Stadtteil" in s.inner_text("#ausklapp-titel")
    assert s.fehler == []


def test_suche_findet_stadtteil_und_zeche(basis, browser):
    s = _seite(browser)
    s.goto(basis + "karte.html?debug=1")
    s.wait_for_function(GELADEN, timeout=20000)
    s.fill("#suche", "Katernberg"); s.press("#suche", "Enter")
    s.wait_for_function("__neu.z.wahl.stadtteil.join() === 'Katernberg'")
    s.goto(basis + "karte.html?zechen=1&zeche=Zollverein")
    s.wait_for_selector(".popup-rumpf", timeout=20000)
    assert "Zollverein" in s.inner_text(".popup-rumpf")
    assert s.fehler == []


def test_zurueck_nimmt_jeden_schritt_einzeln(basis, browser):
    s = _seite(browser)
    s.goto(basis + "karte.html?debug=1&stadtteil=Werden")
    s.wait_for_function(GELADEN, timeout=20000)
    s.click("#einfaerben [data-farbe=besitz]")
    s.wait_for_function("location.search.includes('farbe=besitz')")
    s.click("[data-merkmal=stellung]")
    s.wait_for_selector("#ausklapp-titel")
    s.go_back()                                                       # schließt nur das Feld
    s.wait_for_function("document.querySelector('#ausklapp').hidden")
    assert "farbe=besitz" in s.url
    s.go_back()
    s.wait_for_function("!location.search.includes('farbe=besitz')")
    assert "stadtteil=Werden" in s.url
    assert s.fehler == []


def test_mobil_sheet(basis, browser):
    s = _seite(browser, breite=390)
    s.goto(basis + "karte.html")                                      # ohne ?debug=1: jede Angabe im Link öffnet das Blatt halb
    s.wait_for_selector(".einstieg", state="attached", timeout=20000)
    assert s.get_attribute("#sidebar", "data-stufe") == "griff"
    s.click("#griff")
    assert s.get_attribute("#sidebar", "data-stufe") == "halb"
    s.click("#suche")                                                 # Vorschläge über der Bildschirmtastatur
    assert s.get_attribute("#sidebar", "data-stufe") == "voll"
    assert s.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert s.fehler == []


def test_auswertung_und_vergleich_laden(basis, browser):
    s = _seite(browser)
    s.goto(basis + "auswertung.html?stellung=arbeiter")
    s.wait_for_selector(".aw-anteil", timeout=20000)
    assert "%" in s.inner_text(".aw-anteil")
    s.goto(basis + "vergleich.html?e=k:bergbau=belegschaft&n=A&e=k:s=rub:Schankwirt&n=B")
    s.wait_for_function("/in beiden/.test(document.querySelector('#leiste').innerText)", timeout=20000)
    assert s.fehler == []


def test_werkzeug_berufe_laedt_und_speichert_nicht_bei_fehler(basis, browser):
    if not (W / "kuratierung" / "berufe.csv").exists():
        pytest.skip("kuratierung/berufe.csv fehlt")
    s = _seite(browser)
    s.goto(basis.replace("/site/", "/werkzeuge/") + "berufe.html")
    s.wait_for_selector("#liste .ez")
    s.evaluate("window.__speicherPfad = '/kuratierung/gibt-es-nicht.csv'")
    s.locator("#liste .ez").first.click()
    s.locator("#hinweis").fill("Probe"); s.locator("#hinweis").dispatch_event("change")
    s.wait_for_selector("#banner.dauerhaft")
    assert "gestoert" in s.locator("body").get_attribute("class")
    assert s.fehler == []
