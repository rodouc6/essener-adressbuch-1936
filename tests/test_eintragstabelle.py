"""Eintragstabelle für die Auswertung: Regeln je Merkmal, Betriebszählung und Gleichstand mit der Haustabelle."""
import json

import pytest

from pipeline.lib.eintragstabelle import (ZAEHLT_BRANCHE, ZAEHLT_RUBRIK, aus_paket, baue_eintragstabelle, lies_spalten,
                                          merkmale_des_eintrags, schreibe_eintragstabelle, vergleiche_mit_haustabelle)
from pipeline.lib.haustabelle import baue_haustabelle

BERGBAU = {"Bergmann": "belegschaft", "Steiger": "aufsicht"}


def _haeuser():
    return {
        "aa": [dict(id="1", teil="I", beruf_norm="Bergmann", stellung="arbeiter", stellung_quelle="hand", gruppe="B21"),
               dict(id="2", teil="I", stand="Witwe/verwitwet"),                                    # ohne geprüften Beruf
               dict(id="3", teil="II", stellung="selbstaendige", gruppe="B62", pruefung="regel")],  # Eigentümer mit Beruf: zählt nicht
        "bb": [dict(id="4", teil="III", firma="Wilh. Bürken, Bäcker", rubrik="Bäcker", gewerbe_gruppe="lebensmittel", gewerbe_quelle="hand"),
               dict(id="5", teil="III", firma="Wilh. Bürken, Konditorei", rubrik="Konditorei", gewerbe_gruppe="lebensmittel", gewerbe_quelle="claude"),
               dict(id="6", teil="III", firma="Karl Stein, Bäcker", rubrik="Bäcker", gewerbe_gruppe="lebensmittel")],
    }


def _adressen():
    """Punkteigenschaften wie in den Adressscherben, gezählt nach den Regeln von zaehlfelder."""
    return {
        "aa": dict(id="aa", lat=51.5, lon=7.0, stufe="haus", stadtteil="Katernberg", strasse_heute="Hermannstraße", hausnr="1", historisch="Hermannstr. 1",
                   besitz="privatperson", stellung="arbeiter", n_I=2, n_II=1, n_st_arbeiter=1, n_st_unbestimmt=1, n_gr_B21=1, n_gr_ungeprueft=1, n_bb_belegschaft=1),
        "bb": dict(id="bb", lat=51.45, lon=7.02, stufe="haus", stadtteil="Steele", strasse_heute="Grendplatz", hausnr="3", historisch="Grendplatz 3",
                   besitz="", stellung="ungeprueft", n_III=3, n_gw_lebensmittel=2),
    }


def test_regeln_je_merkmal():
    h = _haeuser()
    assert merkmale_des_eintrags(h["aa"][0], BERGBAU) == dict(teil="I", stellung="arbeiter", hgruppe="B21", bergbau="belegschaft", branche="",
                                                             stand="", pruef="hand", beruf="Bergmann", rubrik="")
    ohne = merkmale_des_eintrags(h["aa"][1], BERGBAU)
    assert (ohne["stellung"], ohne["hgruppe"], ohne["bergbau"], ohne["beruf"], ohne["stand"]) == ("unbestimmt", "ungeprueft", "", "", "Witwe/verwitwet")
    eig = merkmale_des_eintrags(h["aa"][2], BERGBAU)
    assert (eig["stellung"], eig["hgruppe"], eig["pruef"]) == ("", "", "regel")       # Teil II zählt bei Stellung und Gruppe nicht
    gew = merkmale_des_eintrags(h["bb"][0], BERGBAU)
    assert (gew["branche"], gew["rubrik"], gew["pruef"], gew["stellung"]) == ("lebensmittel", "Bäcker", "hand", "")


def test_spalten_reihenfolge_und_je_haus():
    meta, roh = baue_eintragstabelle(_haeuser(), ["aa", "bb"], BERGBAU)
    assert meta["n"] == 6 and meta["haeuser"] == 2
    assert [s["k"] for s in meta["spalten"]][0] == "je_haus" and meta["spalten"][0]["bytes"] == 2
    sp = lies_spalten(meta, roh)
    assert sp["je_haus"] == [3, 3]
    werte = {s["k"]: s.get("werte") for s in meta["spalten"]}
    assert [werte["teil"][c] for c in sp["teil"]] == ["I", "I", "II", "III", "III", "III"]
    assert [werte["stellung"][c] for c in sp["stellung"]] == ["arbeiter", "unbestimmt", "", "", "", ""]
    assert werte["teil"] == ["", "I", "II", "III"]              # feste Reihenfolge, 0 = ohne Angabe


def test_betriebe_zaehlen_einmal_je_branche_und_rubrik_im_haus():
    meta, roh = baue_eintragstabelle(_haeuser(), ["aa", "bb"], BERGBAU)
    z = lies_spalten(meta, roh)["zaehlt"]
    assert z[:3] == [0, 0, 0]
    assert z[3] == ZAEHLT_BRANCHE | ZAEHLT_RUBRIK                # Bürken, Bäcker: erste Zeile des Betriebs
    assert z[4] == ZAEHLT_RUBRIK                                 # Bürken, Konditorei: neue Rubrik, Branche schon gezählt
    assert z[5] == ZAEHLT_BRANCHE | ZAEHLT_RUBRIK                # anderer Betrieb
    # mit den genauen Schlüsseln des Exports: zwei Schreibungen derselben Firma sind dort zwei Betriebe
    meta, roh = baue_eintragstabelle(_haeuser(), ["aa", "bb"], BERGBAU, betriebe={"4": "buerken|a", "5": "buerken|b", "6": "stein|a"})
    assert lies_spalten(meta, roh)["zaehlt"][4] == ZAEHLT_BRANCHE | ZAEHLT_RUBRIK


def test_haus_ohne_eintraege_und_fehlende_haeuser():
    meta, roh = baue_eintragstabelle(_haeuser(), ["zz", "aa"], BERGBAU)
    assert lies_spalten(meta, roh)["je_haus"] == [0, 3] and meta["n"] == 3


def test_gleichstand_mit_der_haustabelle_und_meldung_bei_abweichung():
    haus_meta, haus_roh = baue_haustabelle(_adressen())
    meta, roh = baue_eintragstabelle(_haeuser(), haus_meta["id"], BERGBAU)
    assert vergleiche_mit_haustabelle(meta, roh, haus_meta, haus_roh) == []
    a = _adressen()
    a["bb"]["n_gw_lebensmittel"] = 3                             # die Haustabelle zählte jede Zeile
    haus_meta, haus_roh = baue_haustabelle(a)
    ab = vergleiche_mit_haustabelle(meta, roh, haus_meta, haus_roh)
    assert len(ab) == 1 and ab[0].startswith("bb branche:")
    a = _adressen()
    a["aa"]["n_st_selbstaendige"] = 1                            # die Haustabelle zählte den Eigentümer mit
    haus_meta, haus_roh = baue_haustabelle(a)
    assert [x.split(":")[0] for x in vergleiche_mit_haustabelle(meta, roh, haus_meta, haus_roh)] == ["aa stellung"]


def test_schreiben_streng_und_nachsichtig(tmp_path):
    from pipeline.lib.haustabelle import schreibe_haustabelle
    a = _adressen()
    a["bb"]["n_gw_lebensmittel"] = 3
    schreibe_haustabelle(tmp_path, a)
    with pytest.raises(ValueError, match="zählen verschieden"):
        schreibe_eintragstabelle(tmp_path, _haeuser(), BERGBAU)
    k = schreibe_eintragstabelle(tmp_path, _haeuser(), BERGBAU, streng=False)
    assert k["eintraege"] == 6 and len(k["abweichungen"]) == 1
    assert json.loads((tmp_path / "eintraege.json").read_text(encoding="utf-8"))["abweichungen"] == k["abweichungen"]
    assert (tmp_path / "eintraege.bin").stat().st_size == k["bytes_bin"]


def test_aus_paket_uebergeht_verweise(tmp_path):
    (tmp_path / "haus").mkdir()
    (tmp_path / "haus" / "aa.json").write_text(json.dumps({"aa": _haeuser()["aa"], "ab": "aa"}), encoding="utf-8")
    assert list(aus_paket(tmp_path)) == ["aa"]
