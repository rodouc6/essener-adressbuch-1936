"""Rechnet die Erwartungswerte der Prüfszenarien (werkzeuge/pruefszenarien.json) unabhängig von der Anwendung nach.

    python3 werkzeuge/pruefszenarien_zahlen.py            → Zahlen als JSON auf die Standardausgabe
    python3 werkzeuge/pruefszenarien_zahlen.py --pruefe   → vergleicht mit den Zahlen in pruefszenarien.json

Gelesen werden nur die Hausdateien des Datenpakets (site/daten/adressen/*.json: Angaben zum Haus;
site/daten/haus/*.json: die Einträge je Haus). Die Tabellen, mit denen Karte, Auswertung und Vergleich im
Browser rechnen (haeuser.bin, eintraege.bin), bleiben außen vor: Stimmt eine Zahl hier mit der Anzeige
überein, haben zwei verschiedene Wege dasselbe ergeben.

Zählregeln wie in der Anwendung (Überarbeitungsliste, Entscheidung vom 14.12.2026):
Stellung zählt nur Einwohner (Teil I); ohne Angabe = „unbestimmt“; Anteile ohne die Unbestimmten.
"""
from __future__ import annotations

import collections
import glob
import json
import pathlib
import sys

WURZEL = pathlib.Path(__file__).resolve().parents[1]
DATEN = WURZEL / "site" / "daten"


def lade() -> tuple[dict, dict]:
    haeuser, eintraege = {}, {}
    for f in sorted(glob.glob(str(DATEN / "adressen" / "*.json"))):
        haeuser.update(json.loads(pathlib.Path(f).read_text(encoding="utf-8")))
    for f in sorted(glob.glob(str(DATEN / "haus" / "*.json"))):
        # Zeichenketten sind Verweise zusammengeführter Adressen auf ihr Haus, keine Einträge.
        eintraege.update({k: v for k, v in json.loads(pathlib.Path(f).read_text(encoding="utf-8")).items() if isinstance(v, list)})
    return haeuser, eintraege


def anteil(n: int, von: int) -> float | None:
    return round(100 * n / von, 1) if von else None


def stellung(e: dict) -> str:
    return e["stellung"] or "unbestimmt"


def verteilung(einwohner: list) -> dict:
    """Stellung der Einwohner: Zahl, Zahl mit bestimmter Angabe, Arbeiter, Anteile ohne die Unbestimmten."""
    c = collections.Counter(stellung(e) for _, e in einwohner)
    gueltig = sum(c.values()) - c["unbestimmt"]
    return {"einwohner": sum(c.values()), "bestimmt": gueltig, "unbestimmt": c["unbestimmt"],
            **{k: [c[k], anteil(c[k], gueltig)] for k in ("arbeiter", "angestellte", "beamte", "selbstaendige", "ohne_erwerb")}}


def rechne() -> dict:
    H, E = lade()
    alle = [(h, e) for h in H for e in E[h]]
    I = [(h, e) for h, e in alle if e["teil"] == "I"]
    III = [(h, e) for h, e in alle if e["teil"] == "III"]
    z: dict = {"stand": json.loads((DATEN / "kennzahlen.json").read_text(encoding="utf-8"))["stand"],
               "haeuser": len(H), "eintraege": len(alle)}

    def name(n):
        x = [(h, e) for h, e in alle if e["name"] == n]
        return {"treffer": len(x), "haeuser": len({h for h, _ in x})}

    def haus(hid):
        c = collections.Counter(e["teil"] for e in E[hid])
        return {"adresse_1936": H[hid]["historisch"], "heute": f'{H[hid]["strasse_heute"]} {H[hid]["hausnr"]}', "stadtteil": H[hid]["stadtteil"],
                "verortung": H[hid]["stufe"], "eintraege": len(E[hid]), "I": c["I"], "II": c["II"], "III": c["III"],
                "besitz": H[hid]["besitz"], "besitz_quelle": H[hid]["besitz_quelle"], "besitz_spanne": H[hid]["besitz_spanne"]}

    # S01 Person finden; S02 eigenes Haus
    z["S01"] = {"wieseler": name("Wieseler"), "haus": haus("00dc2c88cc49"),
                "anton": [[e["teil"], e["seite"], e["beruf"] or e["firma"]] for e in E["00dc2c88cc49"] if e["name"] == "Wieseler"]}
    z["S02"] = {"haus": haus("0a5d5965e79a"), "einwohner": [[e["name"], e["beruf"], e["stellung"]] for e in E["0a5d5965e79a"] if e["teil"] == "I"]}

    # S03 Wirtschaften in Werden (Rubriken des Branchenverzeichnisses)
    def rubrik(r, stadtteil=None):
        x = [(h, e) for h, e in III if e["rubrik"] == r and (stadtteil is None or H[h]["stadtteil"] == stadtteil)]
        return {"betriebe": len(x), "haeuser": len({h for h, _ in x})}, {h for h, _ in x}
    sw, sw_h = rubrik("Schankwirt", "Werden")
    gw, gw_h = rubrik("Gastwirt", "Werden")
    z["S03"] = {"schankwirt_werden": sw, "gastwirt_werden": gw, "zusammen_betriebe": sw["betriebe"] + gw["betriebe"],
                "zusammen_haeuser": len(sw_h | gw_h), "beide_im_haus": len(sw_h & gw_h),
                "stadt_betriebe": rubrik("Schankwirt")[0]["betriebe"] + rubrik("Gastwirt")[0]["betriebe"]}

    # S04, S05 Stadtteile
    def stadtteil(*namen):
        hs = [h for h in H if H[h]["stadtteil"] in namen]
        return {"haeuser": len(hs), "eintraege": sum(len(E[h]) for h in hs), **verteilung([(h, e) for h, e in I if H[h]["stadtteil"] in namen])}
    z["S04"] = {"ruettenscheid": stadtteil("Rüttenscheid")}
    z["S05"] = {"beide": stadtteil("Katernberg", "Bredeney"), "katernberg": stadtteil("Katernberg"), "bredeney": stadtteil("Bredeney"), "stadt": verteilung(I),
                "haeuser_mit_arbeiter": sum(1 for h in H.values() if h["stadtteil"] in ("Katernberg", "Bredeney") and h.get("n_st_arbeiter"))}

    # S06 Eigentümer in Katernberg
    kat = [h for h in H.values() if h["stadtteil"] == "Katernberg"]
    z["S06"] = {"klassen": dict(collections.Counter(h["besitz"] for h in kat).most_common()),
                "industrie_aus_spanne": sum(1 for h in kat if h["besitz"] == "industrie" and h["besitz_quelle"] == "spanne"),
                "haeufigste_spannen": collections.Counter(h["besitz_spanne"] for h in kat if h["besitz"] == "industrie" and h["besitz_spanne"]).most_common(3)}

    # S07 Rang im Bergbau rund um Zollverein
    def bergbau(*namen):
        hs = [h for h in H.values() if h["stadtteil"] in namen]
        return {"haeuser": len(hs), **{k: {"haeuser": sum(1 for h in hs if h.get("n_bb_" + k)), "einwohner": sum(h.get("n_bb_" + k, 0) for h in hs)}
                                        for k in ("leitung", "aufsicht", "belegschaft", "invaliden")}}
    z["S07"] = {"drei": bergbau("Katernberg", "Stoppenberg", "Schonnebeck"), "katernberg": bergbau("Katernberg")}

    # S08 Bewohner nach Eigentümerklasse des Hauses
    z["S08"] = {k: {"haeuser": sum(1 for h in H.values() if h["besitz"] == k), **verteilung([(h, e) for h, e in I if H[h]["besitz"] == k])}
                for k in ("bergbau", "genossenschaft_siedlung", "industrie")}

    # S09 Arbeiteranteil je Stadtteil
    je = collections.defaultdict(list)
    for h, e in I:
        je[H[h]["stadtteil"]].append((h, e))
    reihe = sorted(((s, verteilung(x)) for s, x in je.items()), key=lambda t: -(t[1]["arbeiter"][1] or 0))
    z["S09"] = {"hoch": [[s, v["arbeiter"][0], v["bestimmt"], v["arbeiter"][1]] for s, v in reihe if v["bestimmt"] >= 200][:3],
                "niedrig": [[s, v["arbeiter"][0], v["bestimmt"], v["arbeiter"][1]] for s, v in reihe if v["bestimmt"] >= 200][-3:],
                "unter_200": [[s, v["arbeiter"][0], v["bestimmt"]] for s, v in reihe if v["bestimmt"] < 200]}

    # S10 Witwen
    witwen_alle = [(h, e) for h, e in alle if e["stand"] == "Witwe/verwitwet"]
    witwen = [(h, e) for h, e in witwen_alle if e["teil"] == "I"]
    z["S10"] = {"eintraege": len(witwen_alle), "einwohner": len(witwen), "mit_stand_gesamt": sum(1 for _, e in alle if e["stand"]),
                "anteil_an_standvermerken": anteil(len(witwen_alle), sum(1 for _, e in alle if e["stand"])),
                "anteil_an_einwohnern": anteil(len(witwen), len(I)), "anteil_an_eintraegen": anteil(len(witwen_alle), len(alle)), **verteilung(witwen)}
    # Anteil der Witwen an den Einwohnern je Stadtteil (Mindestzahl 200 im Nenner wie in der Auswertung)
    wj, ej = collections.Counter(H[h]["stadtteil"] for h, _ in witwen), collections.Counter(H[h]["stadtteil"] for h, _ in I)
    z["S10"]["stadtteile_hoch"] = sorted(([s, wj[s], ej[s], anteil(wj[s], ej[s])] for s in ej if ej[s] >= 200), key=lambda r: -r[1] / r[2])[:3]
    z["S10"]["katernberg"] = [wj["Katernberg"], ej["Katernberg"], anteil(wj["Katernberg"], ej["Katernberg"])]

    # S11 Prüfstand „von Hand geprüft“
    hand = {"I": sum(1 for _, e in I if e["stellung_quelle"] == "hand"), "II": sum(1 for _, e in alle if e["teil"] == "II" and e["pruefung"] == "hand"),
            "III": sum(1 for _, e in III if e["gewerbe_quelle"] == "hand")}
    z["S11"] = {**hand, "zusammen": sum(hand.values())}

    # S12 Häuser mit mindestens einem Arbeiter, Angestellten, Beamten (Vergleich als Punkte)
    mit = {k: {h for h, v in H.items() if v.get("n_st_" + k)} for k in ("arbeiter", "angestellte", "beamte")}
    z["S12"] = {**{k: len(v) for k, v in mit.items()}, "arbeiter_angestellte": len(mit["arbeiter"] & mit["angestellte"]),
                "arbeiter_beamte": len(mit["arbeiter"] & mit["beamte"]), "angestellte_beamte": len(mit["angestellte"] & mit["beamte"]),
                "mindestens_eine": len(mit["arbeiter"] | mit["angestellte"] | mit["beamte"])}

    # S13 Schankwirte und Bergleute
    schank = {h for h, e in III if e["rubrik"] == "Schankwirt"}
    beleg = {h for h, v in H.items() if v.get("n_bb_belegschaft")}
    z["S13"] = {"schankwirt_haeuser": len(schank), "belegschaft_haeuser": len(beleg), "beide": len(schank & beleg),
                "treffer_in_beiden": sum(1 for h, e in III if e["rubrik"] == "Schankwirt" and h in beleg)}

    # S14, S15 einzelne Häuser und Straßen
    z["S14"] = {"haus": haus("00f73a93c68e"), "stolpersteine": H["00f73a93c68e"].get("m_stolperstein")}
    flachs = [h for h in H.values() if h["historisch"].startswith("Flachsmarkt") and h["stadtteil"] == "Stadtkern"]
    z["S15"] = {"flachsmarkt": {"adressdatensaetze": len(flachs), "verortung": dict(collections.Counter(h["stufe"] for h in flachs)),
                                "doppelt": sorted(a for a, n in collections.Counter(h["historisch"] for h in flachs).items() if n > 1)},
                "steeler_513": [[h["historisch"], h["stufe"], len(E[h["id"]])] for h in H.values() if h["strasse_heute"] == "Steeler Straße" and h["hausnr"] == "513"]}
    return z


def flach(wert, pfad=""):
    if isinstance(wert, dict):
        for k, v in wert.items():
            yield from flach(v, f"{pfad}.{k}" if pfad else k)
    else:
        yield pfad, wert


def main() -> int:
    z = rechne()
    if "--pruefe" not in sys.argv:
        print(json.dumps(z, ensure_ascii=False, indent=1))
        return 0
    soll = json.loads((WURZEL / "werkzeuge" / "pruefszenarien.json").read_text(encoding="utf-8"))["zahlen"]
    ist = {k: json.loads(json.dumps(v)) for k, v in flach(z)}
    fehler = [(k, v, ist.get(k)) for k, v in flach(soll) if ist.get(k) != v]
    for k, v, i in fehler:
        print(f"weicht ab: {k}: in pruefszenarien.json {v!r}, gerechnet {i!r}")
    print(f"{len(list(flach(soll)))} Zahlen verglichen, {len(fehler)} Abweichungen (Datenstand {z['stand']})")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
