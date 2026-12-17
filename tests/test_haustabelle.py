"""Haustabelle für die Karte mit Mehrfachauswahl: Spalten, Wertelisten und Reihenfolge der Bytes."""
import json

import pytest

from pipeline.lib.haustabelle import GRAD, aus_paket, baue_haustabelle, heutige_adresse, schreibe_haustabelle


def _adressen():
    return {
        "bb": dict(id="bb", lat=51.45, lon=7.01, stufe="haus", stadtteil="Steele", strasse_heute="Grendplatz", hausnr="3",
                   historisch="Grendplatz 3", besitz="privatperson", stellung="arbeiter", n_I=2, n_II=1, n_III=0, n_st_arbeiter=2, n_gr_B21=2,
                   n_bb_belegschaft=2, n_stellung_hand=2),
        "aa": dict(id="aa", lat=51.5, lon=7.0, stufe="strasse", stadtteil="Katernberg", strasse_heute="Hermannstraße", hausnr="",
                   historisch="Hermannstr.", besitz="industrie", n_I=1, n_III=3, n_st_beamte=1, n_gr_B72=1, n_gw_lebensmittel=2,
                   n_gw_bau=1),
        "cc": dict(id="cc", lat=51.46, lon=7.02, stufe="stadtplan", stadtteil="", strasse_heute="", hausnr="",
                   historisch="Flachsmarkt 1", besitz="", n_II=1),
        "ohne": dict(id="ohne", lat=None, lon=None, stufe="haus", n_I=5),
    }


def test_haeuser_nach_kennung_geordnet_und_ohne_koordinate_weggelassen():
    meta, _ = baue_haustabelle(_adressen())
    assert meta["id"] == ["aa", "bb", "cc"] and meta["n"] == 3
    assert meta["lng"] == [round(7.0 * GRAD), round(7.01 * GRAD), round(7.02 * GRAD)]
    assert meta["adresse"] == ["Hermannstraße", "Grendplatz 3", "Flachsmarkt 1 (Stadtplan 1935)"]


def test_codes_haben_null_als_leeren_wert():
    meta, _ = baue_haustabelle(_adressen())
    st = meta["codes"]["stadtteil"]
    assert st["werte"] == ["", "Katernberg", "Steele"] and st["nr"] == [1, 2, 0]
    assert meta["codes"]["stufe"]["werte"] == ["", "haus", "stadtplan", "strasse"]
    assert meta["codes"]["besitz"]["nr"] == [1, 2, 0]
    assert meta["codes"]["stellung"]["werte"] == ["", "arbeiter"] and meta["codes"]["stellung"]["nr"] == [0, 1, 0]   # Klasse des Hauses


def test_zaehlspalten_in_fester_reihenfolge_und_bytes_spaltenweise():
    meta, roh = baue_haustabelle(_adressen())
    sp = meta["spalten"]
    assert sp["teil"] == ["I", "II", "III"]
    assert sp["stellung"] == ["arbeiter", "beamte"]            # Reihenfolge der Stellungen, nicht alphabetisch nach Fund
    assert "hand" not in " ".join(sp["stellung"])              # n_stellung_hand ist kein Wert der Stellung
    assert sp["hgruppe"] == ["B21", "B72"] and sp["branche"] == ["bau", "lebensmittel"] and sp["bergbau"] == ["belegschaft"]
    n = meta["n"]
    assert len(roh) == n * sum(len(w) for w in sp.values())
    spalte = lambda nr: list(roh[nr * n:(nr + 1) * n])
    assert spalte(0) == [1, 2, 0]      # n_I je Haus (aa, bb, cc)
    assert spalte(1) == [0, 1, 1]      # n_II
    assert spalte(2) == [3, 0, 0]      # n_III
    assert spalte(3) == [0, 2, 0]      # Arbeiter
    assert spalte(8) == [2, 0, 0]      # Branche Lebensmittel (nach teil 3, stellung 2, hgruppe 2, bau)


def test_wert_ueber_255_wird_gemeldet_statt_gekappt():
    a = _adressen()
    a["bb"]["n_I"] = 300
    with pytest.raises(ValueError, match="n_I = 300"):
        baue_haustabelle(a)


def test_adresse_wie_in_der_hausansicht():
    assert heutige_adresse(dict(strasse_heute="Alfredstraße", hausnr="48")) == "Alfredstraße 48"
    assert heutige_adresse(dict(strasse_heute="", historisch="Flachsmarkt 1")) == "Flachsmarkt 1 (Stadtplan 1935)"


def test_schreiben_und_aus_paket_lesen(tmp_path):
    (tmp_path / "adressen").mkdir()
    (tmp_path / "adressen" / "aa.json").write_text(json.dumps({k: v for k, v in _adressen().items() if k != "ohne"}), encoding="utf-8")
    k = schreibe_haustabelle(tmp_path, aus_paket(tmp_path))
    assert k == {"haeuser": 3, "zaehlspalten": 10, "bytes_bin": 30}
    assert json.loads((tmp_path / "haeuser.json").read_text(encoding="utf-8"))["version"] == 1
    assert (tmp_path / "haeuser.bin").stat().st_size == 30
