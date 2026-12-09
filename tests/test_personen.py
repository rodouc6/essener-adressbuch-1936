from pipeline.lib.personen import berufswoerter, personen_verweise, verknuepfe_haus, vornamen_vertraeglich


def test_vornamen_abkuerzungen():
    assert vornamen_vertraeglich("H.", "Herm.")
    assert vornamen_vertraeglich("Herm.", "Hermann")
    assert vornamen_vertraeglich("H.", "Hermann")
    assert vornamen_vertraeglich("Dr. rer. pol., W.", "Dr. rer. pol., Wilh.")
    assert vornamen_vertraeglich("Karl-Heinz", "K.-H.")
    assert not vornamen_vertraeglich("Wilh.", "Willi")
    assert not vornamen_vertraeglich("F.", "Kornelia")
    assert not vornamen_vertraeglich("", "Hermann")
    assert not vornamen_vertraeglich("Hermann", "Hermine")
    assert not vornamen_vertraeglich("Karl Heinz", "Karl")


def test_berufswoerter_ohne_name_und_stoppwoerter():
    assert berufswoerter("Handlung, Wein", "Brückel Heinz") == {"wein"}
    assert berufswoerter("Weinhdler.") == {"wein"}
    assert berufswoerter("Herm. Behrendt, Kolonialwr.", "Behrendt Herm.") == {"kolo"}


def _e(id, teil, name, vorname, beruf="", firma="", eig="", kat=""):
    return {"id": id, "teil": teil, "lastname": name, "firstname": vorname, "Beruf o. ä.": beruf,
            "Firmenname": firma, "Eigentümer": eig, "_kategorie": kat}


def test_regel_a_mit_marke():
    haus = [_e("2", "II", "Behrendt", "H.", "Kolonialwrhdlg.", eig="Eigentümer", kat="privatperson"),
            _e("1", "I", "Behrendt", "Herm.", "Kolonialwr.", eig="Eigentümer"),
            _e("3", "I", "Krause", "Willi", "Schlosser")]
    paare, offen = verknuepfe_haus(haus)
    assert paare == [("1", "2", "A")] and offen == []


def test_regel_a_ohne_marke_bleibt_offen():
    haus = [_e("2", "II", "Schleipmann", "E.", "Landw.", eig="Eigentümer", kat="privatperson"),
            _e("1", "I", "Schleipmann", "Ernst", "Landw.")]
    paare, offen = verknuepfe_haus(haus)
    assert paare == [] and offen[0]["grund"] == "Eigentümermarke fehlt"


def test_regel_a_mehrdeutig_bleibt_offen():
    # Lagemann (II-153, I-333): zwei verträgliche Einträge, Marke nur bei einem — nicht sicher.
    haus = [_e("2", "II", "Lagemann", "P.", "Ingenieurbüro", eig="Eigentümer", kat="privatperson"),
            _e("1", "I", "Lagemann", "P.", "Ingenieurbüro"),
            _e("3", "I", "Lagemann", "Paul", "Bankdirekt. a. D.", eig="Eigentümer")]
    paare, offen = verknuepfe_haus(haus)
    assert paare == [] and offen[0]["grund"] == "mehrere passende Einträge"


def test_regel_a_nur_privatpersonen_mit_eigentuemerzeile():
    haus = [_e("2", "II", "Behrendt", "H.", eig="Eigentümer", kat="industrie"),
            _e("4", "II", "Behrendt", "H.", kat="privatperson"),
            _e("1", "I", "Behrendt", "Herm.", eig="Eigentümer")]
    assert verknuepfe_haus(haus) == ([], [])


def test_regel_a_zwei_verschiedene_eigentuemerzeilen_fuer_einen_eintrag():
    haus = [_e("2", "II", "Müller", "H.", eig="Eigentümer", kat="privatperson"),
            _e("4", "II", "Müller", "Herm.", eig="Eigentümer", kat="privatperson"),
            _e("1", "I", "Müller", "Hermann", eig="Eigentümer")]
    paare, offen = verknuepfe_haus(haus)
    assert paare == [] and {o["grund"] for o in offen} == {"mehrere Eigentümerzeilen für einen Eintrag"}


def test_regel_a_gleiche_zeile_unter_zwei_schreibungen():
    haus = [_e("2", "II", "Müller", "H.", eig="Eigentümer", kat="privatperson"),
            _e("4", "II", "Müller", "H.", eig="Eigentümer", kat="privatperson"),
            _e("1", "I", "Müller", "Hermann", eig="Eigentümer")]
    paare, _ = verknuepfe_haus(haus)
    assert sorted(paare) == [("1", "2", "A"), ("1", "4", "A")]


def test_regel_b_berufswort():
    haus = [_e("5", "III", "Marx", "Edmund", firma="Edmund Marx, Schankwirt"),
            _e("1", "I", "Marx", "Edmund", "Schankw.")]
    assert verknuepfe_haus(haus) == ([("1", "5", "B")], [])


def test_regel_b_anderer_beruf_bleibt_offen():
    haus = [_e("5", "III", "Bäcker", "Josef", firma="Josef Bäcker, Friseur"),
            _e("1", "I", "Bäcker", "Jos.", "Dreher")]
    paare, offen = verknuepfe_haus(haus)
    assert paare == [] and offen[0]["grund"] == "Berufswort verschieden"


def test_regel_b_name_zaehlt_nicht_als_berufswort():
    haus = [_e("5", "III", "Weber", "Hans", firma="Hans Weber, Kohlen"),
            _e("1", "I", "Weber", "Hans", "Dreher", firma="Hans Weber")]
    assert verknuepfe_haus(haus)[0] == []


def test_verweise_ueber_den_einwohner():
    v = personen_verweise([("1", "2", "A"), ("1", "5", "B")])
    assert v["1"] == [{"id": "2", "regel": "A"}, {"id": "5", "regel": "B"}]
    assert v["2"] == [{"id": "1", "regel": "A"}, {"id": "5", "regel": "A+B"}]
    assert v["5"] == [{"id": "1", "regel": "B"}, {"id": "2", "regel": "A+B"}]


def test_normdaten_export_nur_sicher_und_geprueft():
    import pytest
    from pipeline.lib.personen import normdaten_export
    z = [dict(eintrag_id="1", status="sicher", koepfe_seite="10", geboren="29. Dezember 1865", wikidata=""),
         dict(eintrag_id="2", status="vorschlag", koepfe_seite="12"),
         dict(eintrag_id="3", status="geprueft", wikidata="Q1"),
         dict(eintrag_id="4", status="abgelehnt", wikidata="Q2")]
    assert normdaten_export(z) == {"1": {"koepfe_seite": "10", "geboren": "29. Dezember 1865"}, "3": {"wikidata": "Q1"}}
    with pytest.raises(ValueError, match="Status"):
        normdaten_export([dict(eintrag_id="5", status="ja")])
    with pytest.raises(ValueError, match="doppelt"):
        normdaten_export([dict(eintrag_id="1", status="sicher"), dict(eintrag_id="1", status="geprueft")])
