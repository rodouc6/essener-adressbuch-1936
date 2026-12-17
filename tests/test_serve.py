import csv
import json
import os
import threading
import time
import urllib.request
import urllib.error
from http.server import ThreadingHTTPServer

import pytest

from werkzeuge.serve import Handler, FELDER

KOPF = ["stufe", "strasse_roh", "hausnr", "hausnr_zusatz", "stadtteil", "strasse_heute",
        "display_name", "lat", "lon", "urteil", "bemerkung", "gruppe"]


KOPF_1935 = "strasse_roh_norm,vorort,befund,lat,lon,name_im_plan,stadtteil,bemerkung,bearbeiter,datum"
KOPF_ZUORDNUNG = "strasse_roh_norm,vorort,strasse_heute,schl_nr,hausnr_von,hausnr_bis,nummer_unsicher,beleg,bearbeiter,datum"
KOPF_EIGENTUEMER = "schreibweise,art,eigentuemer,kategorie,geprueft,bearbeiter,datum,hinweis,identitaet"
KOPF_BERUFE = "schreibweise,nennungen,beruf,status,ohdab_id,niveau_unsicher,geprueft,vorschlag_grund,bearbeiter,datum,hinweis"
KOPF_OHDAB = "ohdab_id,qid,norm,maennlich,weiblich,niveau,gattung_id,gattung"
KOPF_BERUFE_ABK = "kurz,lang,status,beleg,bearbeiter,datum"
KOPF_GEWERBE = "rubrik,betriebe,gruppe,art,geprueft,bearbeiter,datum,hinweis"


@pytest.fixture
def server(tmp_path):
    (tmp_path / "docs").mkdir()
    (tmp_path / "kuratierung").mkdir()
    (tmp_path / "kuratierung" / "strassen_1935.csv").write_text(KOPF_1935 + "\n", encoding="utf-8")
    (tmp_path / "kuratierung" / "strassen_zuordnung.csv").write_text(
        KOPF_ZUORDNUNG + "\n" + 'x,Kray,Y,00001,1,9,nein,"Bereich, bleibt",T,2026-09-15\n', encoding="utf-8")
    (tmp_path / "kuratierung" / "eigentuemer.csv").write_text(
        KOPF_EIGENTUEMER + "\nStadt Essen,koerperschaft,Stadt Essen,stadt_staat,,eigentuemer_cluster,2026-09-22,,\n"
        "Fried. Krupp A.G.,koerperschaft,Fried. Krupp AG,,,eigentuemer_cluster,2026-09-22,,\n"
        "Fried. Krupp AG.,koerperschaft,Fried. Krupp AG,,,eigentuemer_cluster,2026-09-22,,\n", encoding="utf-8")
    (tmp_path / "kuratierung" / "berufe.csv").write_text(
        KOPF_BERUFE + "\n"
        "Bergm.,9,Bergmann,,B 21112-100,,,exakt,berufe_vorschlag,2026-09-23,\n"
        "Lehrer,3,Lehrer,,B 84124-120,,,exakt,berufe_vorschlag,2026-09-23,\n", encoding="utf-8")
    (tmp_path / "kuratierung" / "ohdab.csv").write_text(
        KOPF_OHDAB + "\n"
        "B 21112-100,Q123,Bergmann/-frau,Bergmann,Bergfrau,Fachliche Tätigkeiten,G1,Bergbau\n"
        "B 84124-120,Q456,Lehrer/in,Lehrer,Lehrerin,Fachliche Tätigkeiten,G2,Bildung\n", encoding="utf-8")
    (tmp_path / "kuratierung" / "berufe_abkuerzungen.csv").write_text(
        KOPF_BERUFE_ABK + "\nBergm.,Bergmann,,üblich,Claude,2026-09-23\n", encoding="utf-8")
    (tmp_path / "kuratierung" / "gewerbe.csv").write_text(
        KOPF_GEWERBE + "\nBäcker,536,lebensmittel,handwerk,,gewerbe_vorschlag,2026-09-26,\n", encoding="utf-8")
    ziel = tmp_path / "docs" / "stichprobe_7.csv"
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=KOPF, lineterminator="\n")
        w.writeheader()
        w.writerow(dict.fromkeys(KOPF, "") | {"stufe": "haus", "hausnr": "1", "lat": "51.4", "lon": "7.0"})
    Handler.wurzel = tmp_path
    Handler._ohdab_ids = None   # Cache aus einem vorigen Test (anderes tmp_path) nicht wiederverwenden
    Handler._ohdab_mtime = None
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{srv.server_address[1]}", ziel
    srv.shutdown()
    srv.server_close()


def post(url, daten):
    req = urllib.request.Request(url, data=json.dumps(daten).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    return urllib.request.urlopen(req)


def test_get_liefert_statische_datei(server):
    url, ziel = server
    with urllib.request.urlopen(url + "/docs/stichprobe_7.csv") as r:
        assert r.status == 200 and r.read().decode().startswith("stufe,strasse_roh")


def test_post_schreibt_urteile_ohne_spaltenverlust(server):
    url, ziel = server
    zeile = dict.fromkeys(KOPF, "") | {"stufe": "haus", "hausnr": "1", "lat": "51.4", "lon": "7.0",
                                       "urteil": "falsche_nummer", "bemerkung": "Nr. 3 lag hier"}
    with post(url + "/speichern/stichprobe_7.csv", {"zeilen": [zeile]}) as r:
        assert r.status == 200
    with open(ziel, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert list(rows[0].keys()) == KOPF
    assert rows[0]["urteil"] == "falsche_nummer" and rows[0]["bemerkung"] == "Nr. 3 lag hier"
    assert rows[0]["lat"] == "51.4"


def test_post_lehnt_unbekanntes_urteil_ab(server):
    url, ziel = server
    zeile = dict.fromkeys(KOPF, "") | {"urteil": "vielleicht"}
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/speichern/stichprobe_7.csv", {"zeilen": [zeile]})
    assert e.value.code == 400
    assert "stufe,strasse_roh" in ziel.read_text(encoding="utf-8")  # unverändert


def test_post_lehnt_fremden_dateinamen_ab(server):
    url, ziel = server
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/speichern/../pyproject.toml", {"zeilen": []})
    assert e.value.code in (400, 404)


def lies(pfad):
    with open(pfad, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def test_stadtplan_zeile_wird_angefuegt_und_ersetzt(server):
    url, ziel = server
    pfad = ziel.parent.parent / "kuratierung" / "strassen_1935.csv"
    z = {"strasse_roh_norm": "stadtwiese", "vorort": "Kernstadt", "befund": "punkt", "lat": "51.46", "lon": "7.01",
         "name_im_plan": "Stadtwiese", "stadtteil": "Stadtkern", "bemerkung": "", "bearbeiter": "T", "datum": "2026-09-16"}
    with post(url + "/kuratierung/strassen_1935.csv", {"zeile": z}) as r:
        assert r.status == 200
    with post(url + "/kuratierung/strassen_1935.csv", {"zeile": dict(z, lat="51.47", fremd="x")}) as r:
        assert r.status == 200
    rows = lies(pfad)
    assert len(rows) == 1 and rows[0]["lat"] == "51.47" and list(rows[0]) == KOPF_1935.split(",")


def test_stadtplan_lehnt_befund_und_koordinate_ab(server):
    url, ziel = server
    basis = {"strasse_roh_norm": "a", "vorort": "Kernstadt", "bearbeiter": "T", "datum": "2026-09-16"}
    for z in (dict(basis, befund="vielleicht"), dict(basis, befund="punkt", lat="52.5", lon="13.4"),
              dict(basis, befund="punkt", lat="", lon=""), dict(basis, vorort="", befund="nicht_gefunden")):
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/strassen_1935.csv", {"zeile": z})
        assert e.value.code == 400
    with post(url + "/kuratierung/strassen_1935.csv", {"zeile": dict(basis, befund="nicht_gefunden")}) as r:
        assert r.status == 200


def test_zuordnung_wird_angefuegt_und_entfernt_stadtplanzeile(server):
    url, ziel = server
    kur = ziel.parent.parent / "kuratierung"
    (kur / "strassen_1935.csv").write_text(KOPF_1935 + "\nprovinzialstraße,Kernstadt,nicht_gefunden,,,,,,T,2026-09-16\n", encoding="utf-8")
    z = {"strasse_roh_norm": "provinzialstraße", "vorort": "Kernstadt", "strasse_heute": "Gelsenkirchener Straße",
         "schl_nr": "01004", "beleg": "Stadtplan 1935 zeigt den Namen", "bearbeiter": "T", "datum": "2026-09-16"}
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": dict(z, schl_nr="1004")})
    assert e.value.code == 400
    with post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": z, "loesche_stadtplan": True}) as r:
        assert r.status == 200
    rows = lies(kur / "strassen_zuordnung.csv")
    assert [r["strasse_roh_norm"] for r in rows] == ["x", "provinzialstraße"]
    assert rows[0]["beleg"] == "Bereich, bleibt" and rows[1]["hausnr_von"] == ""
    assert lies(kur / "strassen_1935.csv") == []


def test_reverse_proxy(server, monkeypatch):
    url, ziel = server
    import werkzeuge.serve as sv

    class R:
        def raise_for_status(self): pass
        def json(self): return {"address": {"suburb": "Stadtkern"}}

    monkeypatch.setattr(sv.requests, "get", lambda *a, **kw: R())
    with urllib.request.urlopen(url + "/reverse?lat=51.45&lon=7.01") as r:
        assert json.loads(r.read())["address"]["suburb"] == "Stadtkern"
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(url + "/reverse?lat=1&lon=2")
    assert e.value.code == 400


def test_loeschen_nimmt_sichtung_zurueck_aber_keine_bereichszeile(server):
    url, ziel = server
    kur = ziel.parent.parent / "kuratierung"
    z = {"strasse_roh_norm": "kortstraße", "vorort": "Kray", "strasse_heute": "Korthover Weg", "schl_nr": "01792",
         "beleg": "Versehen", "bearbeiter": "T", "datum": "2026-09-17"}
    with post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": z}) as r:
        assert r.status == 200
    with post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": {"strasse_roh_norm": "kortstraße", "vorort": "Kray"}, "loeschen": True}) as r:
        assert r.status == 200
    assert [r["strasse_roh_norm"] for r in lies(kur / "strassen_zuordnung.csv")] == ["x"]
    with pytest.raises(urllib.error.HTTPError) as e:   # Bereichszeile x/Kray 1–9 bleibt
        post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": {"strasse_roh_norm": "x", "vorort": "Kray", "hausnr_von": "1", "hausnr_bis": "9"}, "loeschen": True})
    assert e.value.code == 400
    with pytest.raises(urllib.error.HTTPError) as e:   # ohne Bereich trifft der Schlüssel die Bereichszeile nicht
        post(url + "/kuratierung/strassen_zuordnung.csv", {"zeile": {"strasse_roh_norm": "x", "vorort": "Kray"}, "loeschen": True})
    assert e.value.code == 404 and len(lies(kur / "strassen_zuordnung.csv")) == 1


def test_eigentuemer_post_ersetzt_nach_schluessel(server):
    url, _ = server
    wurzel = Handler.wurzel
    zeilen = [dict(schreibweise="Fried. Krupp A.G.", art="koerperschaft", eigentuemer="Fried. Krupp AG", kategorie="industrie", geprueft="ja", hinweis=""),
              dict(schreibweise="Fried. Krupp AG.", art="koerperschaft", eigentuemer="Fried. Krupp AG", kategorie="industrie", geprueft="", hinweis="Punkt")]
    with post(url + "/kuratierung/eigentuemer.csv", {"zeilen": zeilen}) as r:
        assert r.status == 200 and r.read().decode() == "eigentuemer.csv: 3 Zeilen"
    rows = {z["schreibweise"]: z for z in csv.DictReader(open(wurzel / "kuratierung" / "eigentuemer.csv", encoding="utf-8", newline=""))}
    assert rows["Fried. Krupp A.G."]["bearbeiter"] == "christos" and len(rows["Fried. Krupp A.G."]["datum"]) == 10
    assert rows["Fried. Krupp A.G."]["geprueft"] == "ja" and rows["Stadt Essen"]["eigentuemer"] == "Stadt Essen"
    assert rows["Fried. Krupp AG."]["hinweis"] == "Punkt"


def test_eigentuemer_post_validiert(server):
    url, _ = server
    def fehler(zeile):
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/eigentuemer.csv", {"zeilen": [zeile]})
        return e.value.code, e.value.read().decode()
    basis = dict(schreibweise="Stadt Essen", art="koerperschaft", eigentuemer="Stadt Essen", kategorie="stadt_staat", geprueft="", hinweis="")
    assert fehler({**basis, "kategorie": "adel"}) == (400, "unbekannte Kategorie: adel")
    assert fehler({**basis, "eigentuemer": " "}) == (400, "eigentuemer ist Pflicht")
    assert fehler({**basis, "geprueft": "vielleicht"}) == (400, "geprueft muss ja oder leer sein")
    assert fehler({**basis, "identitaet": "vermutlich"}) == (400, "identitaet muss sicher oder leer sein")
    assert fehler({**basis, "schreibweise": "Gibt es nicht"}) == (400, "unbekannte Schreibweise: Gibt es nicht")
    assert fehler({**basis, "kategorie": "", "geprueft": "ja"}) == (400, "geprueft=ja verlangt eine Kategorie")
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/eigentuemer.csv", {"zeile": basis})
    assert e.value.code == 400


def test_berufe_post_ersetzt_und_setzt_bearbeiter(server):
    url, _ = server
    r = post(url + "/kuratierung/berufe.csv", {"zeilen": [dict(schreibweise="Bergm.", beruf="Bergmann", status="ruhestand", ohdab_id="B 21112-100", niveau_unsicher="", geprueft="ja", hinweis="ok")]})
    assert r.status == 200
    zeilen = lies(Handler.wurzel / "kuratierung" / "berufe.csv")
    z = next(x for x in zeilen if x["schreibweise"] == "Bergm.")
    assert z["geprueft"] == "ja" and z["bearbeiter"] == "christos" and z["datum"] and z["nennungen"] == "9" and z["vorschlag_grund"] == "exakt"


def test_berufe_post_validiert(server):
    url, _ = server
    for zeile, text in [
        (dict(schreibweise="Nix", beruf="x", geprueft=""), "unbekannte Schreibweise"),
        (dict(schreibweise="Bergm.", beruf="Bergmann", ohdab_id="Q 0", geprueft=""), "unbekannte ohdab_id"),
        (dict(schreibweise="Bergm.", beruf="Bergmann", ohdab_id="", geprueft="ja"), "geprueft=ja verlangt eine ohdab_id"),
        (dict(schreibweise="Bergm.", beruf="", ohdab_id="B 21112-100", geprueft="ja"), "geprueft=ja verlangt einen Beruf"),
        (dict(schreibweise="Bergm.", beruf="Bergmann", status="tot", geprueft=""), "unbekannter Status"),
        (dict(schreibweise="Bergm.", beruf="Bergmann", niveau_unsicher="x", geprueft=""), "niveau_unsicher"),
        (dict(schreibweise="Bergm.", beruf="Bergmann", geprueft="nein"), "geprueft"),
    ]:
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/berufe.csv", {"zeilen": [zeile]})
        assert e.value.code == 400 and text in e.value.read().decode(), text


def test_berufe_post_stellung(server):
    url, ziel = server
    wurzel = ziel.parent.parent
    z = dict(schreibweise="Bergm.", beruf="Bergmann", status="", ohdab_id="B 21112-100", niveau_unsicher="", geprueft="ja", hinweis="",
             stellung="arbeiter", stellung_geprueft="ja")
    post(url + "/kuratierung/berufe.csv", {"zeilen": [z]})
    zeilen = {x["schreibweise"]: x for x in csv.DictReader(open(wurzel / "kuratierung" / "berufe.csv", encoding="utf-8"))}
    assert zeilen["Bergm."]["stellung"] == "arbeiter" and zeilen["Bergm."]["stellung_geprueft"] == "ja"
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/berufe.csv", {"zeilen": [dict(z, stellung="adel")]})
    assert e.value.code == 400 and "Stellung" in e.value.read().decode()
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/berufe.csv", {"zeilen": [dict(z, stellung="", stellung_geprueft="ja")]})
    assert e.value.code == 400


def test_berufe_ohdab_cache_erkennt_neuen_schnappschuss(server):
    """Die OhdAB-IDs werden auf der Handler-Klasse zwischengespeichert (Finding 10, nicht bei jedem POST neu
    geladen); ändert sich kuratierung/ohdab.csv (neue mtime), muss der nächste POST trotzdem den neuen
    Schnappschuss sehen — sonst würde eine frisch geladene ID fälschlich als unbekannt abgelehnt."""
    url, _ = server
    Handler._ohdab_ids = None
    Handler._ohdab_mtime = None
    assert post(url + "/kuratierung/berufe.csv", {"zeilen": [dict(schreibweise="Lehrer", beruf="Lehrer", ohdab_id="B 84124-120", geprueft="ja")]}).status == 200
    assert Handler._ohdab_ids == {"B 21112-100", "B 84124-120"}   # Cache gefüllt
    ohdab_pfad = Handler.wurzel / "kuratierung" / "ohdab.csv"
    neu = ohdab_pfad.read_text(encoding="utf-8") + "B 99999-100,Q9,Neu/-e,Neu,Neue,Fachliche Tätigkeiten,G9,Neu\n"
    ohdab_pfad.write_text(neu, encoding="utf-8")
    zukunft = time.time() + 5
    os.utime(ohdab_pfad, (zukunft, zukunft))   # mtime sicher verschieben (manche Dateisysteme runden)
    r = post(url + "/kuratierung/berufe.csv", {"zeilen": [dict(schreibweise="Lehrer", beruf="Neu", ohdab_id="B 99999-100", geprueft="ja")]})
    assert r.status == 200
    assert "B 99999-100" in Handler._ohdab_ids


def test_katalog_post_legt_an_und_lehnt_dublette_ab(server):
    url, _ = server
    assert post(url + "/kuratierung/berufe_abkuerzungen.csv", {"zeile": dict(kurz="Kfm.", lang="Kaufmann", status="", beleg="Werkzeug")}).status == 200
    zeilen = lies(Handler.wurzel / "kuratierung" / "berufe_abkuerzungen.csv")
    assert [z["kurz"] for z in zeilen] == ["Bergm.", "Kfm."] and zeilen[1]["bearbeiter"] == "christos"
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/berufe_abkuerzungen.csv", {"zeile": dict(kurz="Bergm.", lang="Bergarbeiter", status="", beleg="")})
    assert e.value.code == 409
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/berufe_abkuerzungen.csv", {"zeile": dict(kurz="X.", lang="", status="tot", beleg="")})
    assert e.value.code == 400


def test_zuordnung_post_gewerbe(server):
    url, ziel = server
    wurzel = ziel.parent.parent
    with pytest.raises(urllib.error.HTTPError) as e:      # gruppen.csv entfiel 2026-09-25
        post(url + "/kuratierung/gruppen.csv", {"zeilen": [dict(ohdab_id="B 21112-100", gruppe="bergbau", geprueft="ja")]})
    assert e.value.code == 404
    post(url + "/kuratierung/gewerbe.csv", {"zeilen": [dict(rubrik="Bäcker", gruppe="lebensmittel", art="handel", geprueft="ja", hinweis="x")]})
    w = list(csv.DictReader(open(wurzel / "kuratierung" / "gewerbe.csv", encoding="utf-8")))
    assert (w[0]["art"], w[0]["hinweis"], w[0]["betriebe"]) == ("handel", "x", "536")
    for kaputt in (dict(rubrik="Nix", gruppe="handel", art="handel"), dict(rubrik="Bäcker", gruppe="adel", art="handel"), dict(rubrik="Bäcker", gruppe="", art="", geprueft="ja")):
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/gewerbe.csv", {"zeilen": [kaputt]})
        assert e.value.code == 400
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/kuratierung/gewerbe.csv", {"zeilen": [dict(rubrik="Bäcker", gruppe="lebensmittel", art="adel")]})
    assert e.value.code == 400


def test_ux_entscheidung_legt_datei_an_und_ersetzt_nach_befund(server):
    url, _ = server
    ziel = Handler.wurzel / "docs" / "ux_entscheidungen.csv"
    zeile = {"befund": "B59", "ids": "BF-01", "titel": "Tastatur", "bereich": "Barrierefreiheit",
             "schweregrad": "4", "entscheidung": "umsetzen", "notiz": "zuerst, mit Fokus", "commit": ""}
    with post(url + "/speichern/ux_entscheidungen.csv", {"zeile": zeile}) as r:
        assert r.status == 200
    with post(url + "/speichern/ux_entscheidungen.csv", {"zeile": zeile | {"entscheidung": "später"}}) as r:
        assert r.status == 200
    rows = lies(ziel)
    assert len(rows) == 1 and rows[0]["entscheidung"] == "später" and rows[0]["notiz"] == "zuerst, mit Fokus"
    assert rows[0]["bearbeiter"] == "christos" and rows[0]["datum"]
    assert list(rows[0].keys())[0] == "befund"


def test_pruefszenarien_ersetzt_nach_punkt_und_pruefer(server):
    url, _ = server
    ziel = Handler.wurzel / "docs" / "pruefszenarien_ergebnisse.csv"
    zeile = {"punkt": "S08", "wer": "christos", "art": "szenario", "titel": "Bewohner nach Eigentümer", "urteil": "umweg", "notiz": "Stadtwert fehlt"}
    for z in (zeile, zeile | {"urteil": "geht"}, zeile | {"wer": "claude", "urteil": "fehler"},
              {"punkt": "S08.F2", "wer": "christos", "art": "frage", "titel": "Gültige Prozente", "urteil": "passt", "notiz": ""}):
        with post(url + "/speichern/pruefszenarien.csv", {"zeile": z}) as r:
            assert r.status == 200
    rows = lies(ziel)
    assert [(r["punkt"], r["wer"], r["urteil"]) for r in rows] == [("S08", "christos", "geht"), ("S08", "claude", "fehler"), ("S08.F2", "christos", "passt")]
    assert rows[0]["notiz"] == "Stadtwert fehlt" and rows[0]["datum"] and list(rows[0].keys())[0] == "punkt"


@pytest.mark.parametrize("zeile", [{"punkt": "S08", "wer": "christos", "art": "szenario", "urteil": "passt"},
                                   {"punkt": "S08.F1", "wer": "christos", "art": "szenario", "urteil": "geht"},
                                   {"punkt": "S08", "wer": "jemand", "art": "szenario", "urteil": "geht"},
                                   {"punkt": "../x", "wer": "christos", "art": "szenario", "urteil": "geht"},
                                   {"punkt": "S08.F1", "wer": "claude", "art": "frage", "urteil": "geht"}])
def test_pruefszenarien_lehnt_fremdes_ab(server, zeile):
    url, _ = server
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/speichern/pruefszenarien.csv", {"zeile": zeile})
    assert e.value.code == 400
    assert not (Handler.wurzel / "docs" / "pruefszenarien_ergebnisse.csv").exists()


@pytest.mark.parametrize("zeile", [{"befund": "B59", "entscheidung": "vielleicht"},
                                   {"befund": "../x", "entscheidung": "umsetzen"},
                                   {"befund": "B5", "entscheidung": ""}])
def test_ux_entscheidung_lehnt_fremdes_ab(server, zeile):
    url, _ = server
    with pytest.raises(urllib.error.HTTPError) as e:
        post(url + "/speichern/ux_entscheidungen.csv", {"zeile": zeile})
    assert e.value.code == 400
    assert not (Handler.wurzel / "docs" / "ux_entscheidungen.csv").exists()


def test_normdaten_aendert_nur_status_und_anmerkung(server):
    from pipeline.lib.personen import NORMDATEN_FELDER
    url, _ = server
    ziel = Handler.wurzel / "kuratierung" / "personen_normdaten.csv"
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=NORMDATEN_FELDER, lineterminator="\n", restval="")
        w.writeheader()
        w.writerow({"eintrag_id": "7", "status": "vorschlag", "koepfe_seite": "10", "beleg": "Zitat"})
    with post(url + "/kuratierung/personen_normdaten.csv",
              {"zeile": {"eintrag_id": "7", "status": "geprueft", "anmerkung": "passt", "koepfe_seite": "99"}}) as r:
        assert r.status == 200
    rows = lies(ziel)
    assert rows[0]["status"] == "geprueft" and rows[0]["anmerkung"] == "passt" and rows[0]["koepfe_seite"] == "10"
    assert rows[0]["beleg"] == "Zitat" and rows[0]["bearbeiter"] == "christos" and rows[0]["datum"]
    for zeile, code in [({"eintrag_id": "7", "status": "ja"}, 400), ({"eintrag_id": "7", "status": "sicher"}, 400),
                        ({"eintrag_id": "8", "status": "geprueft"}, 404)]:
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/personen_normdaten.csv", {"zeile": zeile})
        assert e.value.code == code


def test_stolpersteine_aendert_nur_status_und_anmerkung_des_paars(server):
    from pipeline.lib.stolpersteine import PERSONEN_FELDER
    url, _ = server
    ziel = Handler.wurzel / "kuratierung" / "stolpersteine_personen.csv"
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=PERSONEN_FELDER, lineterminator="\n", restval="")
        w.writeheader()
        w.writerow({"stein_id": "st1", "eintrag_id": "7", "status": "vorschlag", "regel": "name_und_adresse"})
        w.writerow({"stein_id": "st1", "eintrag_id": "8", "status": "vorschlag", "regel": "name_und_adresse"})
    with post(url + "/kuratierung/stolpersteine_personen.csv",
              {"zeile": {"stein_id": "st1", "eintrag_id": "8", "status": "abgelehnt", "anmerkung": "Vater", "regel": "x"}}) as r:
        assert r.status == 200
    rows = lies(ziel)
    assert rows[0]["status"] == "vorschlag" and rows[1]["status"] == "abgelehnt" and rows[1]["anmerkung"] == "Vater"
    assert rows[1]["regel"] == "name_und_adresse" and rows[1]["bearbeiter"] == "christos" and rows[1]["datum"]
    for zeile, code in [({"stein_id": "st1", "eintrag_id": "7", "status": "sicher"}, 400),
                        ({"stein_id": "st2", "eintrag_id": "7", "status": "geprueft"}, 404)]:
        with pytest.raises(urllib.error.HTTPError) as e:
            post(url + "/kuratierung/stolpersteine_personen.csv", {"zeile": zeile})
        assert e.value.code == code


@pytest.mark.parametrize("kopf", [{"Content-Type": "text/plain"}, {"Content-Type": "application/json", "Origin": "https://example.org"},
                                  {"Content-Type": "application/json", "Host": "boese.example:8765"}])
def test_post_nur_lokal_und_als_json(server, kopf):
    url, _ = server
    ziel = Handler.wurzel / "docs" / "ux_entscheidungen.csv"
    req = urllib.request.Request(url + "/speichern/ux_entscheidungen.csv", method="POST", headers=kopf,
                                 data=json.dumps({"zeile": {"befund": "B59", "entscheidung": "umsetzen"}}).encode())
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(req)
    assert e.value.code == 403 and not ziel.exists()


def test_post_mit_lokaler_origin_geht(server):
    url, _ = server
    req = urllib.request.Request(url + "/speichern/ux_entscheidungen.csv", method="POST",
                                 headers={"Content-Type": "application/json; charset=utf-8", "Origin": "http://localhost:8765"},
                                 data=json.dumps({"zeile": {"befund": "B59", "entscheidung": "umsetzen"}}).encode())
    with urllib.request.urlopen(req) as r:
        assert r.status == 200


def test_get_mit_fremdem_host_abgelehnt(server):
    url, _ = server
    req = urllib.request.Request(url + "/docs/stichprobe_7.csv", headers={"Host": "boese.example"})
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(req)
    assert e.value.code == 403
