import pytest

from pipeline.lib.stolpersteine import hausnummern, ordne_haeuser, stolpersteine_paket, strassen_schluessel


def adresse(strasse, nr, zusatz="", eintraege=()):
    return dict(strasse_heute=strasse, hausnr=nr, hausnr_zusatz=zusatz, eintraege=[dict(id=e) for e in eintraege])


def stein(sid, strasse, nr, nachname="Katz", vornamen="Leo"):
    return dict(stein_id=sid, nachname=nachname, vornamen=vornamen, strasse_heute=strasse, hausnr=nr,
                adresse_heute=f"{strasse} {nr}".strip(), inschrift="HIER WOHNTE LEO KATZ JG. 1891", quelle_url="u")


def test_strassen_schluessel():
    assert strassen_schluessel("Von-Seeckt-Straße") == strassen_schluessel("Von Seeckt Str.") == "vonseecktstr"


@pytest.mark.parametrize("roh, erwartet", [
    ("12", [(12, "")]), ("12a", [(12, "a")]), ("12 B", [(12, "b")]), ("", []),
    ("8-12", [(8, ""), (10, ""), (12, "")]), ("2–3", [(2, ""), (3, "")]), ("Ecke", []),
])
def test_hausnummern(roh, erwartet):
    assert hausnummern(roh) == erwartet


def test_ordne_haeuser_exakt_mit_zusatz_und_ohne_nummer():
    adressen = {"h12": adresse("Sachsenstraße", "12"), "h12a": adresse("Sachsenstraße", "12", "a")}
    steine = [stein("s1", "Sachsenstraße", "12"), stein("s2", "Sachsenstr.", "12a"), stein("s3", "Sachsenstraße", ""),
              stein("s4", "Sachsenstraße", "14")]
    treffer, ohne = ordne_haeuser(steine, adressen)
    assert treffer == {"s1": ["h12"], "s2": ["h12a"]}
    assert ohne == {"s3": "ohne Hausnummer", "s4": "Adresse nicht im Adressbuch"}


def test_ordne_haeuser_schreibvarianten_alle_verschiedene_strassen_keins():
    adressen = {"a": dict(adresse("Logenstraße", "24"), historisch="Logenstraße 24"),
                "b": dict(adresse("Logenstraße", "24"), historisch="Logenstr. 24"),
                "c": dict(adresse("Bochumer Straße", "25"), historisch="Bochumer Str. 25, Steele"),
                "d": dict(adresse("Bochumer Straße", "25"), historisch="Berliner Straße 25, Steele")}
    treffer, ohne = ordne_haeuser([stein("s1", "Logenstraße", "24"), stein("s2", "Bochumer Straße", "25")], adressen)
    assert treffer == {"s1": ["a", "b"]}
    assert ohne == {"s2": "heutige Adresse entspricht verschiedenen Straßen von 1936"}


def test_alte_strasse():
    from pipeline.lib.stolpersteine import alte_strasse
    assert alte_strasse("Logenstr. 24") == alte_strasse("Logenstraße 24a")
    assert alte_strasse("Bochumer Str. 6, Steele") != alte_strasse("Bochumer Str. 6")


def test_paket_nur_geprueft_und_hauszahl_je_stein_einmal():
    adressen = {"h1": adresse("Weg", "1", eintraege=["e1"]), "h2": adresse("Weg", "3", eintraege=["e2"])}
    steine = [stein("s1", "Weg", "1"), stein("s2", "Weg", ""), dict(stein("s9", "Platz", "1"), nachname="")]
    personen = [dict(stein_id="s1", eintrag_id="e1", status="geprueft"),    # Stein vor dem Haus und Person darin: einmal
                dict(stein_id="s2", eintrag_id="e2", status="geprueft"),    # Stein ohne Hausnummer, Person bestätigt
                dict(stein_id="s1", eintrag_id="e2", status="vorschlag")]   # Vorschlag zählt nicht
    inhalt, zahl, k = stolpersteine_paket(steine, personen, adressen)
    assert zahl == {"h1": 1, "h2": 1}
    assert inhalt["haeuser"] == {"h1": ["s1"]}
    assert inhalt["eintraege"] == {"e1": ["s1"], "e2": ["s2"]}
    assert set(inhalt["steine"]) == {"s1", "s2"}                            # Sammelstein ohne Namen fehlt
    assert inhalt["steine"]["s1"]["name"] == "Leo Katz"
    assert k["stolpersteine_n"] == 2 and k["stolpersteine_personen"] == 2 and k["stolpersteine_haeuser"] == 2


@pytest.mark.parametrize("zeile, meldung", [
    (dict(stein_id="s1", eintrag_id="e1", status="sicher"), "unbekannter Status"),
    (dict(stein_id="sX", eintrag_id="e1", status="vorschlag"), "nicht in stolpersteine.csv"),
    (dict(stein_id="s1", eintrag_id="eX", status="geprueft"), "nicht im Adressbuch"),
])
def test_paket_fehler(zeile, meldung):
    with pytest.raises(ValueError, match=meldung):
        stolpersteine_paket([stein("s1", "Weg", "1")], [zeile], {"h1": adresse("Weg", "1", eintraege=["e1"])})
