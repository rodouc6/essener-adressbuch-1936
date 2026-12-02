import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from pipeline.lib.perspektiven import fuelle_themenfarben, kapitel_index, lade_kapitel, pruefe_kapitel, pruefe_themenfarben, themen_farben

GUT = {"id": "wohneigentum", "reihenfolge": 1, "titel": "Wohneigentum 1936", "untertitel": "privat, industriell, genossenschaftlich, städtisch, kirchlich",
       "freigegeben": False, "einleitung": "Lorem ipsum.", "quellen": ["Teil II"], "grenzen": "Geprüft sind {besitz_geprueft} Adressen.",
       "datenbasis": "{besitz_geprueft} von {adressen} Adressen mit Besitzklasse.", "datenbasis_schritt": "besitz",
       "ausschluss": "ohne Eigentümerangabe oder Eigentümer nicht zugeordnet",
       "schritte": [{"id": "anteile", "text": "Lorem.", "beschreibung": "Balken der acht Klassen.", "hervorheben": [],
                     "ansicht": {"daten": "besitz", "ebene": "stadtteil", "form": "balken", "gruppen": [{"name": "Privat", "aus": ["privatperson"], "farbe": "#e69f00"}],
                                 "kaufleute": "unbestimmt", "unsicher": False, "mass": "anteil", "bezug": "Privat", "min_n": 200, "filter": {}, "karte": None}}]}


def test_gueltiges_kapitel():
    assert pruefe_kapitel(GUT) == []


def test_fehler_werden_benannt():
    k = json.loads(json.dumps(GUT))
    k["schritte"][0]["ansicht"]["daten"] = "geld"; k["schritte"][0]["ansicht"]["bezug"] = "Fremd"; del k["titel"]
    k["schritte"].append({"id": "anteile", "text": "", "beschreibung": "", "hervorheben": [], "ansicht": dict(GUT["schritte"][0]["ansicht"], mass="dichte")})
    f = pruefe_kapitel(k)
    assert any("titel" in x for x in f) and any("daten" in x for x in f) and any("bezug" in x for x in f)
    assert any("doppelt" in x for x in f) and any("dichte" in x for x in f)


def test_lade_und_index(tmp_path):
    (tmp_path / "b.json").write_text(json.dumps(dict(GUT, id="b", reihenfolge=2)), encoding="utf-8")
    (tmp_path / "a.json").write_text(json.dumps(GUT), encoding="utf-8")
    ks = lade_kapitel(tmp_path)
    assert [k["id"] for k in ks] == ["wohneigentum", "b"]
    assert kapitel_index(ks)[0] == {"id": "wohneigentum", "titel": "Wohneigentum 1936", "untertitel": GUT["untertitel"], "freigegeben": False, "reihenfolge": 1}


def test_echte_kapitel_sind_gueltig():
    W = pathlib.Path(__file__).resolve().parents[1]
    farben = themen_farben(W / "kuratierung" / "themen")
    for k in lade_kapitel(W / "kuratierung" / "perspektiven"):
        assert pruefe_kapitel(k) == [], k["id"]
        assert pruefe_themenfarben(k, farben) == [], k["id"]


def test_themenfarben_kommen_aus_den_kartenthemen():
    """Dieselbe Klasse hat auf Karte und Schlaglichtern dieselbe Farbe: Gruppen aus Themenklassen tragen die
    Farbe der Themendatei (Nachtrag zu B18/B31)."""
    W = pathlib.Path(__file__).resolve().parents[1]
    farben = themen_farben(W / "kuratierung" / "themen")
    assert set(farben) == {"stellung", "besitz", "bergbau"}
    gesehen = 0
    for k in lade_kapitel(W / "kuratierung" / "perspektiven"):
        for s in k["schritte"]:
            a = s["ansicht"]
            for g in a.get("gruppen") if isinstance(a.get("gruppen"), list) else []:
                if a["daten"] in farben and len(g["aus"]) == 1 and g["aus"][0] in farben[a["daten"]]:
                    assert g["farbe"] == farben[a["daten"]][g["aus"][0]], (k["id"], s["id"], g["name"])
                    gesehen += 1
    assert gesehen >= 20
    kaufleute = next(g for k in lade_kapitel(W / "kuratierung" / "perspektiven") if k["id"] == "stellung"
                     for g in k["schritte"][0]["ansicht"]["gruppen"] if g["aus"] == ["kaufleute"])
    assert kaufleute["farbe"] == farben["stellung"]["kaufleute"] == "#111827"


def test_fuelle_und_pruefe_themenfarben():
    farben = {"besitz": {"privatperson": "#d97706", "sonstige": "#6b7280", "gemischt": "#ffffff"}}
    k = json.loads(json.dumps(GUT))
    a = k["schritte"][0]["ansicht"]
    a["gruppen"] = [{"name": "Privat", "aus": ["privatperson"]}, {"name": "Sonstige", "aus": ["sonstige", "gemischt"]},
                    {"name": "übrige", "aus": ["privatperson", "sonstige"], "farbe": "#c8c8c8"}, {"name": "Firma X", "aus": ["firma_x"]}]
    fuelle_themenfarben(k, farben)
    assert [g.get("farbe") for g in a["gruppen"]] == ["#d97706", "#6b7280", "#c8c8c8", None]   # Leitklasse; Zusammenfassung bleibt
    assert any("unvollständig" in x for x in pruefe_kapitel(k))       # Gruppe ohne Themenklasse braucht eigene Farbe
    assert pruefe_themenfarben(k, farben) == []
    a["gruppen"][0]["farbe"] = "#E69F00"
    f = pruefe_themenfarben(k, farben)
    assert len(f) == 1 and "Privat" in f[0] and "#d97706" in f[0]
    a["gruppen"][0]["farbe"] = "#D97706"                               # Groß-/Kleinschreibung zählt nicht
    assert pruefe_themenfarben(k, farben) == []


def test_lade_kapitel_setzt_farben_auch_in_wie(tmp_path):
    (tmp_path / "themen").mkdir(); (tmp_path / "perspektiven").mkdir()
    (tmp_path / "themen" / "besitz.json").write_text(json.dumps({"id": "besitz", "farbe": {"art": "kategorien", "feld": "besitz", "werte": {"privatperson": "#D97706"}}}), encoding="utf-8")
    k = json.loads(json.dumps(GUT))
    k["schritte"][0]["ansicht"]["gruppen"] = [{"name": "Privat", "aus": ["privatperson"]}]
    k["schritte"].append({"id": "b", "text": "", "beschreibung": "", "hervorheben": [], "ansicht": dict(k["schritte"][0]["ansicht"], gruppen="wie:anteile")})
    (tmp_path / "perspektiven" / "k.json").write_text(json.dumps(k), encoding="utf-8")
    geladen = lade_kapitel(tmp_path / "perspektiven")[0]                  # Nachbarordner themen/
    assert [s["ansicht"]["gruppen"][0]["farbe"] for s in geladen["schritte"]] == ["#d97706", "#d97706"]


def test_gruppen_wie_wird_aufgeloest(tmp_path):
    k = json.loads(json.dumps(GUT))
    k["schritte"].append({"id": "anteile2", "text": "Lorem.", "beschreibung": "", "hervorheben": [],
                           "ansicht": dict(GUT["schritte"][0]["ansicht"], gruppen="wie:anteile")})
    (tmp_path / "k.json").write_text(json.dumps(k), encoding="utf-8")
    geladen = lade_kapitel(tmp_path)[0]
    aufgeloest = geladen["schritte"][1]["ansicht"]["gruppen"]
    assert aufgeloest == GUT["schritte"][0]["ansicht"]["gruppen"]
    assert pruefe_kapitel(geladen) == []


def test_gruppen_wie_unbekannte_id_wirft():
    k = json.loads(json.dumps(GUT))
    k["schritte"][0]["ansicht"]["gruppen"] = "wie:nichtvorhanden"
    import pytest
    with pytest.raises(KeyError):
        from pipeline.lib.perspektiven import _loese_gruppen_auf
        _loese_gruppen_auf(k)


TRICHTER = {"daten": "kennzahlen", "form": "trichter",
            "stufen": [{"name": "Zeilen", "aus": "eintraege", "farbe": "#94a3b8"},
                       {"name": "verortet", "aus": "verortet", "farbe": "#1d4ed8",
                        "segmente": [{"name": "hausgenau", "aus": "stufe_haus", "farbe": "#1d4ed8"},
                                     {"name": "per Regel", "aus": "stufe_strasse", "farbe": "#60a5fa", "muster": "schraffur"}]}],
            "erklaerungen": {"verortet": "Zeilen mit Punkt auf der Karte."}}
KAP0 = {"id": "datenbasis", "reihenfolge": 0, "titel": "Die Datenbasis", "untertitel": "Vom Buch zur Karte", "freigegeben": False,
        "einleitung": "x", "quellen": [], "grenzen": "y", "datenbasis": "", "datenbasis_schritt": "", "ausschluss": "",
        "schritte": [{"id": "weg", "text": "t", "beschreibung": "b", "hervorheben": [], "ansicht": TRICHTER}]}


def test_trichter_ansicht_gueltig():
    from pipeline.lib.perspektiven import pruefe_ansicht
    assert pruefe_ansicht(TRICHTER, "S") == []
    assert pruefe_kapitel(KAP0) == []          # Kapitel 0 braucht keine datenbasis/ausschluss-Texte


def test_trichter_fehler():
    from pipeline.lib.perspektiven import pruefe_ansicht
    assert any("nur mit form trichter" in x for x in pruefe_ansicht(dict(TRICHTER, form="balken"), "S"))
    assert any("nur mit form trichter" in x for x in pruefe_ansicht(dict(GUT["schritte"][0]["ansicht"], form="trichter"), "S"))
    assert any("ohne stufen" in x for x in pruefe_ansicht(dict(TRICHTER, stufen=[]), "S"))
    doppelt = json.loads(json.dumps(TRICHTER)); doppelt["stufen"][1]["segmente"][0]["name"] = "Zeilen"
    assert any("doppelt" in x for x in pruefe_ansicht(doppelt, "S"))
    muster = json.loads(json.dumps(TRICHTER)); muster["stufen"][1]["segmente"][1]["muster"] = "punkte"
    assert any("muster" in x for x in pruefe_ansicht(muster, "S"))
    unvoll = json.loads(json.dumps(TRICHTER)); del unvoll["stufen"][0]["aus"]
    assert any("unvollständig" in x for x in pruefe_ansicht(unvoll, "S"))


def test_fachkapitel_braucht_datenbasis_und_ausschluss():
    k = json.loads(json.dumps(GUT)); del k["datenbasis"]; del k["ausschluss"]; del k["datenbasis_schritt"]
    f = pruefe_kapitel(k)
    assert any("datenbasis" in x for x in f) and any("ausschluss" in x for x in f)
    k = json.loads(json.dumps(GUT)); k["datenbasis"] = ""
    assert any("datenbasis" in x for x in pruefe_kapitel(k))         # leer ist bei Fachkapiteln ein Fehler


def test_kennzahlen_bezug():
    from pipeline.lib.perspektiven import pruefe_kennzahlen_bezug, stufen_schluessel
    assert stufen_schluessel(KAP0) == ["eintraege", "verortet", "stufe_haus", "stufe_strasse"]
    assert pruefe_kennzahlen_bezug(KAP0, {"eintraege": 1, "verortet": 1, "stufe_haus": 1, "stufe_strasse": 1}) == []
    f = pruefe_kennzahlen_bezug(KAP0, {"eintraege": 1})
    assert any("verortet" in x for x in f) and any("stufe_haus" in x for x in f)
    assert pruefe_kennzahlen_bezug(GUT, {}) == []                   # keine Trichter → nichts zu prüfen


def test_datenbasis_schritt_muss_in_kapitel_0_existieren():
    from pipeline.lib.perspektiven import pruefe_datenbasis_bezug
    assert pruefe_datenbasis_bezug([KAP0, GUT]) == [f"Kapitel 'wohneigentum': datenbasis_schritt 'besitz' ist kein Schritt von Kapitel 'datenbasis'"]
    k0 = json.loads(json.dumps(KAP0)); k0["schritte"][0]["id"] = "besitz"
    assert pruefe_datenbasis_bezug([k0, GUT]) == []
    assert pruefe_datenbasis_bezug([GUT]) == []          # ohne Kapitel 0 zeigt die Seite keinen Link — kein Fehler


def test_trichter_ohne_anteil_und_aus_doppelt():
    from pipeline.lib.perspektiven import pruefe_ansicht
    a = json.loads(json.dumps(TRICHTER)); a["stufen"][0]["ohne_anteil"] = True
    assert pruefe_ansicht(a, "S") == []
    a["stufen"][0]["ohne_anteil"] = "ja"
    assert any("ohne_anteil" in x for x in pruefe_ansicht(a, "S"))
    d = json.loads(json.dumps(TRICHTER)); d["stufen"].append({"name": "Nochmal", "aus": "eintraege", "farbe": "#000"})
    assert any("aus doppelt" in x for x in pruefe_ansicht(d, "S"))


def test_punktkarte_und_punkte_feld():
    k = json.loads(json.dumps(GUT))
    k["schritte"][0]["ansicht"].update(daten="bergbau", form="punktkarte", punkte={"zustand": "karten", "hervor": ["Privat"]},
                                       gruppen=[{"name": "Privat", "aus": ["belegschaft"], "farbe": "#c2410c"}])
    assert pruefe_kapitel(k) == []
    k["schritte"][0]["ansicht"]["punkte"] = {"zustand": "fliegen", "hervor": "Privat"}
    f = pruefe_kapitel(k)
    assert any("zustand" in x for x in f) and any("hervor" in x for x in f)


def test_pruefe_punkte_bezug_nennt_unbekannte_gesellschaften():
    from pipeline.lib.perspektiven import pruefe_punkte_bezug
    k = json.loads(json.dumps(GUT))
    k["schritte"][0]["ansicht"].update(daten="besitz", ebene="adresse", form="punktkarte", punkte={"zustand": "haeuser", "hervor": []},
                                       gruppen=[{"name": "Stinnes", "aus": ["gewerkschaft_mathias_stinnes"], "farbe": "#e69f00"}, {"name": "X", "aus": ["gibts_nicht"], "farbe": "#000"}])
    punkte = {"gesellschaften": [{"id": "gewerkschaft_mathias_stinnes", "name": "Gewerkschaft Mathias Stinnes", "haeuser": 725}]}
    assert pruefe_punkte_bezug(k, punkte) == ["Kapitel 'wohneigentum', Schritt 'anteile': Gesellschaft 'gibts_nicht' fehlt in bergbau_punkte.json"]
    assert pruefe_punkte_bezug(GUT, punkte) == []
