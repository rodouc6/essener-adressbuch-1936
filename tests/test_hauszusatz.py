"""Zusatz zur Haustabelle: Adresse von 1936, benannte Eigentümer, Buchseiten abgeleiteter Eigentümer."""
from pipeline.lib.hauszusatz import adresse_1936, baue_hauszusatz, belege, belegseiten_nummer, belegseiten_spannen
from pipeline.lib.karte_export import gruppiere


def a(historisch, strasse, nr="1", **k):
    return dict(historisch=historisch, strasse_heute=strasse, hausnr=nr, **k)


def test_abkuerzung_vorort_und_schreibungen_sind_keine_abweichung():
    assert adresse_1936(a("Dechenstr. 10", "Dechenstraße", "10")) == ""
    assert adresse_1936(a("Bochumer Str. 408, Steele", "Bochumer Straße", "408")) == ""
    assert adresse_1936(a("Hubertstr. 311 / Hubertstraße 311, Kray", "Hubertstraße", "311")) == ""
    assert adresse_1936(a("Überruhrstr. 5", "Ueberruhrstraße", "5")) == ""


def test_abweichende_adresse_ohne_vorort_und_ausgeschrieben():
    assert adresse_1936(a("Boelckestr. 94, Schonnebeck", "Gareisstraße", "94")) == "Boelckestr. 94"
    assert adresse_1936(a("Von-Epp-Str. 66 / Von-Epp-Straße 66 / von-Epp-Straße 66, Schonnebeck", "Matthias-Erzberger-Straße", "66")) == "Von-Epp-Straße 66"
    assert adresse_1936(a("Marktstr. 3", "Marktstraße", "5")) == "Marktstr. 3"            # andere Nummer ist eine Abweichung
    assert adresse_1936(a("Flachsmarkt 1", "", "")) == ""                                 # ohne heutige Straße: steht schon da


def test_belege_nur_vollstaendig_und_nach_seite_geordnet():
    spannen = {"s": [dict(text="Hermannstr. 50–60 · Gew. Viktoria", buchseite="II-150"), dict(text="Im Heimgarten 2–9 · Krupp", buchseite="II-20"),
                     dict(text="Im Heimgarten 1–7 · Krupp", buchseite="II-9")]}
    punkte = {"x": dict(besitz_quelle="spanne", besitz_spanne="Hermannstr. 50–60 · Gew. Viktoria", historisch="x"),
              "y": dict(besitz_quelle="spanne", besitz_spanne="Im Heimgarten 2–9 · Krupp | Im Heimgarten 1–7 · Krupp", historisch="y"),
              "z": dict(besitz_quelle="spanne", besitz_spanne="Im Heimgarten 2–9 · Krupp | Fehlt 1–3 · N.", historisch="z"),
              "n": dict(besitz_quelle="nummer", besitz_spanne="Baumstr. 4 · Meier | Müller", historisch="Baumstraße 4"),
              "q": dict(besitz_quelle="eintrag", besitz_spanne="", historisch="Baumstr. 4")}
    haeuser = {"q": [dict(teil="II", seite="II-3", kategorie="privatperson"), dict(teil="I", seite="I-9")]}
    b = belege(punkte, belegseiten_spannen(spannen), belegseiten_nummer(punkte, haeuser))
    assert b == {"Hermannstr. 50–60 · Gew. Viktoria": ["II-150"], "Im Heimgarten 2–9 · Krupp | Im Heimgarten 1–7 · Krupp": ["II-9", "II-20"], "Baumstr. 4 · Meier | Müller": ["II-3"]}


def test_eigentuemer_mit_haeusern_als_abstaende():
    punkte = {i: a(f"A {i}", "A", i) for i in "abc"}
    z = baue_hauszusatz(["a", "b", "c"], punkte, [["krupp", "Krupp", 2, "industrie"], ["leer", "Leer", 1, "bergbau"]],
                        {"kr": {"Krupp": [["a", 1], ["c", 1], ["unverortet", 1]]}, "le": {"Leer": [["unverortet", 1]]}}, {})
    assert z["eigentuemer"] == [["Krupp", "industrie", [0, 2]]] and z["n"] == 3 and z["adresse_1936"] == {}


def _eintrag(i, strasse, teil="I", vorort="", firma="", **k):
    return dict(dict(id=str(i), page=f"{teil}-1", teil=teil, stufe="haus", lat="51.45", lon="7.01", strasse_roh=strasse, strasse_norm=strasse.lower(),
                     hausnr="5", hausnr_zusatz="", hausnr_bis="", Vorort=vorort, strasse_heute="", schl_nr="", stadtteil="Kray", herkunft="stadtplan_1935",
                     lastname="Meier", firstname="Karl", Firmenname=firma), **k)


def test_verschwundene_strassen_uebernehmen_keinen_eigentuemer_aus_fremden_strassen():
    haeuser = gruppiere([_eintrag(1, "Karlstraße"), _eintrag(2, "Kaiserstraße", "II"), _eintrag(3, "Karlstraße", "II", "Kray")], [])
    je = {h["historisch"]: h for h in haeuser.values()}
    assert je["Karlstraße 5"]["besitz"] == "ungeprueft" and je["Karlstraße 5"]["besitz_quelle"] == ""
    # dieselbe verschwundene Straße in anderer Schreibung gilt weiter als dasselbe Haus
    haeuser = gruppiere([_eintrag(1, "Karlstraße"), _eintrag(2, "Karlstr.", "II", strasse_norm="karlstraße")], [])
    je = {h["historisch"]: h for h in haeuser.values()}
    assert je["Karlstraße 5"]["besitz"] == "privatperson" and je["Karlstraße 5"]["besitz_quelle"] == "nummer"
