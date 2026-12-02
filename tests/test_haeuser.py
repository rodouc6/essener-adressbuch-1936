"""Hauskennung: Schreibvarianten derselben Hausadresse zu einem Haus (UX-Befund B37)."""
from pipeline.lib.haeuser import (EINZELN, GETRENNT_ABWEICHUNG, GETRENNT_TEILGRUPPE, ZUSAMMENGEFUEHRT, haus_ids,
                                  haus_zuordnung, normiere_strasse_roh, zaehle)
from pipeline.lib.karte_export import adress_id
from pipeline.lib.stufen import ADRESSSCHLUESSEL


def _v(**k):
    """Hausgenau verorteter Eintrag (Alfredstraße 48) mit allen Schlüsselfeldern."""
    z = {f: "" for f in ADRESSSCHLUESSEL}
    z.update(strasse_heute="Alfredstraße", hausnr="48", strasse_roh="Alfredstr.", herkunft="heutig", parse_status="ok",
             zeitlich_abweichend="nein", mehrdeutig="nein", teilstrecke_abgetrennt="nein", vorort_angenommen="nein",
             nummer_unsicher="nein", schreibvariante="nein", strasse_angeglichen="nein",
             lat="51.437584", lon="7.002702", stufe="haus", teil="I", id="1")
    z.update(k)
    return z


def _regeln(eintraege):
    return {z["adress_id"]: (z["haus_id"], z["regel"]) for z in haus_zuordnung(eintraege, adress_id)}


def test_normalform_der_strassenschreibung():
    assert normiere_strasse_roh("Alfredstr.") == normiere_strasse_roh("Alfredstraße") == "alfredstrasse"
    assert normiere_strasse_roh("Haus-Berge-Str.") == normiere_strasse_roh("Haus-Berge-Straße") == "hausbergestrasse"
    assert normiere_strasse_roh("Str. der SA") == normiere_strasse_roh("Straße der SA")
    assert normiere_strasse_roh("Ostr.-Weg") == "ostrasseweg"      # „str.“ vor Bindestrich
    # „str“ mitten im Wort bleibt („Strunk“), verschiedene Namen bleiben verschieden
    assert normiere_strasse_roh("Strunkstr.") == "strunkstrasse"
    assert normiere_strasse_roh("Distelbeckhof") != normiere_strasse_roh("Distelbeckshof")


def test_schreibvariante_wird_ein_haus():
    a = [_v(id="1", strasse_roh="Alfredstr."), _v(id="2", strasse_roh="Alfredstr."), _v(id="3", strasse_roh="Alfredstraße", teil="II")]
    r = _regeln(a)
    kurz, lang = adress_id(a[0]), adress_id(a[2])
    assert kurz != lang
    # haus_id = Adresse mit den meisten Einträgen (Alfredstr.: 2), unabhängig von der Reihenfolge
    assert r[kurz] == r[lang] == (kurz, ZUSAMMENGEFUEHRT)
    assert _regeln(list(reversed(a)))[lang] == (kurz, ZUSAMMENGEFUEHRT)


def test_gleichstand_nimmt_kleinste_id():
    a = [_v(id="1", strasse_roh="Alfredstr."), _v(id="2", strasse_roh="Alfredstraße")]
    r = _regeln(a)
    klein = min(adress_id(a[0]), adress_id(a[1]))
    assert {h for h, _ in r.values()} == {klein}


def test_interne_vermerke_hindern_nicht():
    a = [_v(id="1", strasse_roh="Glückaufstr."), _v(id="2", strasse_roh="Glückaufstr.", vorort_angenommen="ja"),
         _v(id="3", strasse_roh="Glückaufstraße", teilstrecke_abgetrennt="ja", schreibvariante="ja", strasse_angeglichen="ja")]
    r = _regeln(a)
    assert len({adress_id(e) for e in a}) == 3
    assert len({h for h, _ in r.values()}) == 1 and {g for _, g in r.values()} == {ZUSAMMENGEFUEHRT}


def test_anderer_vorort_bleibt_getrennt():
    a = [_v(id="1", strasse_roh="Vogtei", Vorort="Heidhausen"), _v(id="2", strasse_roh="Vogtei", Vorort="Werden")]
    r = _regeln(a)
    assert {adress_id(e): r[adress_id(e)] for e in a} == {adress_id(e): (adress_id(e), GETRENNT_ABWEICHUNG) for e in a}


def test_anderer_name_oder_vermerk_bleibt_getrennt():
    for b in (dict(strasse_roh="Alfredsweg"), dict(herkunft="konkordanz"), dict(nummer_unsicher="ja"), dict(stadtteil="Rüttenscheid")):
        a = [_v(id="1"), _v(id="2", **b)]
        r = _regeln(a)
        assert all(h == aid and g == GETRENNT_ABWEICHUNG for aid, (h, g) in r.items()), b


def test_teilgruppe_bleibt_ganz_unveraendert():
    a = [_v(id="1", strasse_roh="Alfredstr."), _v(id="2", strasse_roh="Alfredstraße"), _v(id="3", strasse_roh="Alfredstraße", Vorort="Rüttenscheid")]
    r = _regeln(a)
    assert all(h == aid and g == GETRENNT_TEILGRUPPE for aid, (h, g) in r.items())


def test_andere_lage_oder_nummer_ist_eigene_gruppe():
    a = [_v(id="1"), _v(id="2", strasse_roh="Alfredstraße", lat="51.5"), _v(id="3", strasse_roh="Alfredstraße", hausnr_zusatz="a")]
    assert {g for _, g in _regeln(a).values()} == {EINZELN}


def test_nur_hausgenau_und_verortet():
    a = [_v(id="1", stufe="strasse"), _v(id="2", strasse_roh="Alfredstraße", stufe="strasse"),
         _v(id="3", stufe="offen", lat="", lon="")]
    r = _regeln(a)
    assert len(r) == 2 and {g for _, g in r.values()} == {EINZELN}


def test_zaehle_und_haus_ids():
    a = [_v(id="1"), _v(id="2", strasse_roh="Alfredstraße"), _v(id="3", hausnr="50"), _v(id="4", hausnr="50", Vorort="Werden")]
    z = haus_zuordnung(a, adress_id)
    k = zaehle(z)
    assert k["haeuser_zusammengefuehrt"] == 1 and k["ids_zusammengefuehrt"] == 2 and k["aliase"] == 1
    assert k["ids_getrennt_abweichung"] == 2 and k["ids_getrennt_teilgruppe"] == 0
    m = haus_ids(z)
    assert m[adress_id(a[0])] == m[adress_id(a[1])] and m[adress_id(a[2])] == adress_id(a[2])
