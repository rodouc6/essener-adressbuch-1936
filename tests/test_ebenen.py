import math, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from pipeline.lib.ebenen import HEX_KANTE, aggregiere, eigentuemer_von, hex_id, hex_polygon, hex_zelle, strassenschluessel, zaehlfelder


def _im_polygon(lon, lat, poly):
    innen = False
    for i in range(len(poly) - 1):
        (x1, y1), (x2, y2) = poly[i], poly[i + 1]
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            innen = not innen
    return innen


def test_hexzelle_enthaelt_punkt_und_ist_eindeutig():
    punkte = [(51.45, 7.01), (51.4501, 7.0101), (51.50, 6.95), (51.40, 7.10), (51.4512345, 7.0123456)]
    for lat, lon in punkte:
        q, r = hex_zelle(lat, lon)
        assert _im_polygon(lon, lat, hex_polygon(q, r)), (lat, lon, q, r)
    assert hex_zelle(51.45, 7.01) == (0, 0) and hex_id(0, 0) == "0_0" and hex_id(-3, 12) == "-3_12"
    poly = hex_polygon(0, 0)
    assert len(poly) == 7 and poly[0] == poly[-1]
    # Kantenlänge ≈ 120 m: Abstand gegenüberliegender Ecken = 2 · Kante
    (x1, y1), (x2, y2) = poly[0], poly[3]
    dy = (y2 - y1) * 111_320; dx = (x2 - x1) * 111_320 * math.cos(math.radians(51.45))
    assert abs(math.hypot(dx, dy) - 2 * HEX_KANTE) < 1.0


def _adresse(i, lat, lon, strasse="Grenzstraße", schl="00464", stadtteil="Katernberg", besitz="ungeprueft", eintraege=()):
    return dict(id=str(i), lat=lat, lon=lon, stadtteil=stadtteil, strasse_heute=strasse, hausnr="1", besitz=besitz,
                eintraege=[dict(teil=t, schl_nr=schl, strasse_roh="Grenzstr.", Vorort=stadtteil, _beruf=b, _gewerbe=g) for t, b, g in eintraege])


def test_zaehlfelder_und_aggregation():
    b1 = dict(niveau="fachlich", stellung="arbeiter", stellung_quelle="hand", gruppe="bergbau")
    b2 = dict(niveau="unsicher", stellung="unbestimmt", gruppe="ungeprueft")
    g1 = dict(gruppe="lebensmittel", art="handwerk", schluessel="a|x|1|")
    a1 = _adresse(1, 51.45, 7.01, besitz="privatperson", eintraege=[("I", b1, None), ("I", b1, None), ("I", b2, None), ("II", None, None), ("III", None, g1), ("III", None, g1)])
    a2 = _adresse(2, 51.4501, 7.0101, besitz="bergbau", eintraege=[("I", b1, None), ("I", None, None)])
    a3 = _adresse(3, 51.40, 7.10, strasse="Heckstraße", schl="01226", stadtteil="Werden", eintraege=[("I", b2, None)])
    z = zaehlfelder(a1)
    assert z == {"n_I": 3, "n_II": 1, "n_III": 2, "n_fachlich": 2, "n_unsicher": 1, "n_st_arbeiter": 2, "n_st_unbestimmt": 1, "n_stellung_hand": 2,
                 "n_gr_bergbau": 2, "n_gr_ungeprueft": 1, "n_gw_lebensmittel": 1, "n_gwa_handwerk": 1, "n_bs_privatperson": 1}
    assert zaehlfelder(a2)["n_st_unbestimmt"] == 1        # Eintrag ohne geprüften Beruf zählt als unbestimmt
    adressen = {a["id"]: a for a in (a1, a2, a3)}
    st = aggregiere(adressen, "strasse")
    assert [s["id"] for s in st] == ["00464", "01226"]
    assert st[0] == {"id": "00464", "name": "Grenzstraße", "stadtteil": "Katernberg", "adressen": 2, "n_I": 5, "n_II": 1, "n_III": 2,
                     "n_fachlich": 3, "n_unsicher": 1, "n_st_arbeiter": 3, "n_st_unbestimmt": 2, "n_stellung_hand": 3, "n_gr_bergbau": 3, "n_gr_ungeprueft": 2,
                     "n_gw_lebensmittel": 1, "n_gwa_handwerk": 1, "n_bs_privatperson": 1, "n_bs_bergbau": 1}
    sd = aggregiere(adressen, "stadtteil")
    assert [s["id"] for s in sd] == ["Katernberg", "Werden"] and sd[0]["lat"] == round((51.45 + 51.4501) / 2, 5) and sd[0]["rang_nord"] == 1 and sd[1]["rang_nord"] == 2
    hx = aggregiere(adressen, "hex")
    assert sum(h["adressen"] for h in hx) == 3 and all(h["id"] == hex_id(*hex_zelle(h["lat"], h["lon"])) for h in hx)
    assert strassenschluessel(_adresse(9, 51.4, 7.0, strasse="", schl="", eintraege=[("I", None, None)])) == ("1936:Grenzstr.|Katernberg", "Grenzstr. (1936)")


def test_stadtteil_aggregation_verwirft_keine_adresse_ohne_stadtteil():
    b2 = dict(niveau="unsicher", stellung="unbestimmt", gruppe="ungeprueft")
    a1 = _adresse(1, 51.45, 7.01, eintraege=[("I", b2, None)])
    a2 = _adresse(2, 51.40, 7.10, strasse="Heckstraße", schl="01226", stadtteil="Werden", eintraege=[("I", b2, None)])
    a3 = _adresse(3, 51.42, 7.05, stadtteil="", eintraege=[("I", b2, None)])
    adressen = {a["id"]: a for a in (a1, a2, a3)}
    sd = aggregiere(adressen, "stadtteil")
    assert sum(s["adressen"] for s in sd) == len(adressen)
    ohne = next(s for s in sd if s["id"] == "ohne_stadtteil")
    assert ohne["adressen"] == 1 and "rang_nord" not in ohne
    assert all("rang_nord" in s for s in sd if s["id"] != "ohne_stadtteil")


def test_zaehlfelder_bergbau():
    b_berg = dict(niveau="fachlich", stellung="arbeiter", stellung_quelle="hand", gruppe="B21", bergbau="belegschaft")
    b_steig = dict(niveau="aufsicht", stellung="angestellte", stellung_quelle="hand", gruppe="B21", bergbau="aufsicht")
    b_ohne = dict(niveau="fachlich", stellung="arbeiter", stellung_quelle="hand", gruppe="B24")
    a = _adresse(1, 51.45, 7.01, eintraege=[("I", b_berg, None), ("I", b_berg, None), ("I", b_steig, None), ("I", b_ohne, None), ("I", None, None)])
    z = zaehlfelder(a)
    assert z["n_bb_belegschaft"] == 2 and z["n_bb_aufsicht"] == 1
    assert "n_bb_leitung" not in z and z["n_gr_ungeprueft"] == 1       # ungeprüfter Beruf: kein n_bb_, bleibt Ausschluss
    assert sum(1 for k in z if k.startswith("n_bb_")) == 2


def test_zaehlfelder_praesenz_besitz_aus_eintrag_spanne_oder_nummer():
    """n_besitz = 1, wenn der Besitz belegt ist — auch für Häuser aus einer Hausnummernspanne ohne eigene Teil-II-Zeile."""
    spanne = dict(_adresse(9, 51.4, 7.0, besitz="industrie", eintraege=[("I", None, None)]), besitz_quelle="spanne")
    assert zaehlfelder(spanne)["n_besitz"] == 1 and "n_II" not in zaehlfelder(spanne)
    eintrag = dict(_adresse(8, 51.4, 7.0, besitz="bergbau", eintraege=[("II", None, None)]), besitz_quelle="eintrag")
    assert zaehlfelder(eintrag)["n_besitz"] == 1
    assert "n_besitz" not in zaehlfelder(_adresse(7, 51.4, 7.0, eintraege=[("I", None, None)]))


def test_ebene_eigentuemer_je_eigentuemer_und_klasse():
    """Ebene „eigentuemer“ (Kapitel Werkswohnungen): Zählfelder je identifiziertem Eigentümer (eigene Teil-II-Zeile mit
    Identität oder Spanne über besitz_eigentuemer) und je Besitzklasse; ein Haus mit zwei Eigentümern zählt bei beiden."""
    arb = dict(niveau="fachlich", stellung="arbeiter", stellung_quelle="hand", gruppe="B21")
    ang = dict(niveau="fachlich", stellung="angestellte", stellung_quelle="hand", gruppe="B71")
    a1 = _adresse(1, 51.45, 7.01, besitz="industrie", eintraege=[("I", arb, None), ("I", arb, None), ("II", None, None)])
    a1["eintraege"][2].update(_eigentuemer="Fried. Krupp AG", _identitaet=True)
    a2 = _adresse(2, 51.46, 7.02, besitz="industrie", eintraege=[("I", ang, None)])
    a2["besitz_eigentuemer"] = "Fried. Krupp AG"                       # Haus aus einer Hausnummernspanne
    a3 = _adresse(3, 51.47, 7.03, besitz="privatperson", eintraege=[("I", arb, None), ("II", None, None)])
    a3["eintraege"][1].update(_eigentuemer="Müller, Karl", _identitaet=False)   # Person ohne belegte Identität: keine Einheit
    a4 = _adresse(4, 51.48, 7.04, besitz="gemischt", eintraege=[("II", None, None), ("II", None, None)])
    a4["eintraege"][0].update(_eigentuemer="Fried. Krupp AG", _identitaet=True)
    a4["eintraege"][1].update(_eigentuemer="Stadt Essen", _identitaet=True)
    assert eigentuemer_von(a1) == {"Fried. Krupp AG"} and eigentuemer_von(a2) == {"Fried. Krupp AG"} and eigentuemer_von(a3) == set()
    u = {x["id"]: x for x in aggregiere({a["id"]: a for a in (a1, a2, a3, a4)}, "eigentuemer")}
    assert set(u) == {"Fried. Krupp AG", "Stadt Essen", "klasse:industrie", "klasse:privatperson"}
    k = u["Fried. Krupp AG"]
    assert k["name"] == "Fried. Krupp AG" and k["adressen"] == 3 and k["n_I"] == 3 and k["n_st_arbeiter"] == 2 and k["n_st_angestellte"] == 1
    assert k["kategorie"] == "industrie"
    assert u["Stadt Essen"]["adressen"] == 1
    assert u["klasse:privatperson"]["name"] == "Klasse Privatperson" and u["klasse:privatperson"]["n_st_arbeiter"] == 1
    assert u["klasse:industrie"]["adressen"] == 2
