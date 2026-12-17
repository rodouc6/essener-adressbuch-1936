"""Zusatz zur Haustabelle (haeuser_zusatz.json) für die neue Karte und die Auswertung, Entscheidungen Christos 2026-12-14:

  adresse_1936   Adresse des Adressbuchs, wo sie von der heutigen abweicht (S01.F1). „Str.“ statt „Straße“, ein angehängter
                 Vorort und mehrere Schreibungen desselben Namens sind keine Abweichung.
  eigentuemer    die benannten Eigentümer mit ihren Häusern (S06.F1, S06.F3), aus dem Eigentümerindex der Suche
  belege         Buchseite zu jeder Fundstelle, aus der ein Haus seinen Eigentümer nur ableitet: Hausnummernspanne oder gleiche
                 Hausnummer in anderer Schreibung (S02.F2). Ist die Seite nicht eindeutig zu finden, fehlt der Eintrag.

Häuser stehen als Nummer ihrer Zeile in haeuser.json. Eigenständig aufrufbar, um ein vorhandenes Datenpaket zu ergänzen:
    python3 -m pipeline.lib.hauszusatz [site/daten] [build/eintraege.csv]
"""
from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

VERSION = 1
DATEI = "haeuser_zusatz.json"


def _kern(text: str) -> str:
    """Schreibung auf das gekürzt, was zwei Adressen unterscheidet: Kleinbuchstaben ohne Umlaute, „Str.“ = „Straße“, „Pl.“ = „Platz“."""
    t = text.lower()
    for a, b in (("ß", "ss"), ("ä", "ae"), ("ö", "oe"), ("ü", "ue")):
        t = t.replace(a, b)
    t = re.sub(r"str(asse|\.)?(?![a-z])", "str", t)
    t = re.sub(r"pl(atz|\.)(?![a-z])", "platz", t)
    return re.sub(r"[^a-z0-9]", "", t)


def adresse_1936(a: dict) -> str:
    """Adresse des Buchs ohne Vorort, wenn sie von der heutigen abweicht, sonst "". Mehrere Schreibungen eines Hauses (B37,
    „Hauptstr. 5 / Hauptstraße 5, Kray“): je Name die ausgeschriebene; weicht nur ein Teil ab, stehen nur die abweichenden."""
    if not a.get("strasse_heute") or not a.get("historisch"):
        return ""                                   # ohne heutige Straße steht die Buchadresse schon als Anzeigename da
    teile = a["historisch"].split(" / ")
    teile[-1] = re.sub(r", [^,]*$", "", teile[-1])
    heute = _kern(f"{a['strasse_heute']} {a.get('hausnr') or ''}")
    je_name: dict[str, str] = {}
    for t in teile:
        t = re.sub(r", [^,]*$", "", t).strip()
        k = _kern(t)
        if k == heute:
            continue
        if k not in je_name or len(t) > len(je_name[k]):
            je_name[k] = t
    return " / ".join(je_name.values())


def belegseiten_spannen(spannen: dict[str, list[dict]]) -> dict[str, set[str]]:
    """Fundstellentext → Buchseiten, aus hausnummernspannen() (karte_export.py; jede Spanne trägt `buchseite`)."""
    aus: dict[str, set[str]] = defaultdict(set)
    for liste in spannen.values():
        for s in liste:
            if s.get("buchseite"):
                aus[s["text"]].add(s["buchseite"])
    return aus


def belegseiten_nummer(punkte: dict[str, dict], haeuser: dict[str, list[dict]]) -> dict[str, set[str]]:
    """Buchadresse → Seiten der Teil-II-Zeilen dieses Hauses: Fundstelle „gleiche Hausnummer, andere Schreibung“."""
    aus: dict[str, set[str]] = defaultdict(set)
    for aid, a in punkte.items():
        for e in haeuser.get(aid) or []:
            if e.get("teil") == "II" and e.get("seite") and (e.get("kategorie") or e.get("eigentuemer_kanon")):
                aus[a["historisch"]].add(e["seite"])
    return aus


def belege(punkte: dict[str, dict], spannen: dict[str, set[str]], nummern: dict[str, set[str]]) -> dict[str, list[str]]:
    """Text in `besitz_spanne` → Buchseiten. Ein Text kann mehrere Fundstellen nennen (getrennt durch „ | “); jede muss sich finden
    lassen, sonst fehlt der Beleg: lieber eine Lücke als eine halbe Angabe."""
    aus: dict[str, list[str]] = {}
    for a in punkte.values():
        text, quelle = a.get("besitz_spanne"), a.get("besitz_quelle")
        if not text or text in aus or quelle not in ("spanne", "nummer"):
            continue
        # Namen können selbst „ | “ enthalten: Eine neue Fundstelle beginnt nur, wo wieder „Adresse · Name“ folgt.
        stellen = re.split(r" \| (?=[^|]* · )", text)
        seiten: set[str] = set()
        for s in stellen:
            gefunden = spannen.get(s) if quelle == "spanne" else nummern.get(s.split(" · ")[0])
            if not gefunden:
                seiten = set()
                break
            seiten |= gefunden
        if seiten:
            aus[text] = sorted(seiten, key=lambda x: [int(z) if z.isdigit() else z for z in re.split(r"(\d+)", x)])
    return aus


def baue_hauszusatz(ids: list[str], punkte: dict[str, dict], eigentuemer_liste: list[list], eigentuemer_scherben: dict[str, dict],
                    belegseiten: dict[str, list[str]]) -> dict:
    """`ids`: Kennungen in der Reihenfolge von haeuser.json; `eigentuemer_liste`/`_scherben`: wie baue_eigentuemerindex()."""
    nr = {aid: h for h, aid in enumerate(ids)}
    alt = {str(h): t for h, aid in enumerate(ids) if (t := adresse_1936(punkte[aid]))}
    je_name = {name: zeilen for s in eigentuemer_scherben.values() for name, zeilen in s.items()}
    eigentuemer = []
    for _, name, _, kategorie in eigentuemer_liste:
        haeuser = sorted(nr[aid] for aid, _ in je_name.get(name, []) if aid in nr)
        if haeuser:
            # Nummern als Abstände: kürzer in der Datei
            eigentuemer.append([name, kategorie, [h - (haeuser[i - 1] if i else 0) for i, h in enumerate(haeuser)]])
    return {"version": VERSION, "n": len(ids), "adresse_1936": alt, "eigentuemer": eigentuemer, "belege": belegseiten}


def schreibe_hauszusatz(ausgabe: Path, zusatz: dict) -> dict:
    (Path(ausgabe) / DATEI).write_text(json.dumps(zusatz, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return {"adressen_abweichend": len(zusatz["adresse_1936"]), "eigentuemer": len(zusatz["eigentuemer"]), "belege": len(zusatz["belege"])}


def aus_paket(daten: Path, eintraege_pfad: Path) -> dict:
    """Zusatz aus einem vorhandenen Datenpaket und den Einträgen der Stufe 04."""
    from pipeline.lib.eigentuemer import lade_kuratierung
    from pipeline.lib.haustabelle import aus_paket as punkte_aus_paket
    from pipeline.lib.io import lies_csv, projektwurzel
    from pipeline.lib.karte_export import hausnummernspannen

    daten = Path(daten)
    lies = lambda p: json.loads(p.read_text(encoding="utf-8"))
    punkte = punkte_aus_paket(daten)
    haeuser: dict[str, list[dict]] = {}
    for f in (daten / "haus").glob("*.json"):
        haeuser.update({k: v for k, v in lies(f).items() if isinstance(v, list)})
    spannen = hausnummernspannen(lies_csv(Path(eintraege_pfad)), lade_kuratierung(lies_csv(projektwurzel() / "kuratierung" / "eigentuemer.csv")))
    seiten = belege(punkte, belegseiten_spannen(spannen), belegseiten_nummer(punkte, haeuser))
    return baue_hauszusatz(lies(daten / "haeuser.json")["id"], punkte, lies(daten / "suche" / "eigentuemer.json"),
                           {f.stem: lies(f) for f in (daten / "suche" / "eigentuemer").glob("*.json")}, seiten)


if __name__ == "__main__":
    wurzel = Path(__file__).resolve().parents[2]
    ziel = Path(sys.argv[1]) if len(sys.argv) > 1 else wurzel / "site" / "daten"
    quelle = Path(sys.argv[2]) if len(sys.argv) > 2 else wurzel / "build" / "eintraege.csv"
    print(json.dumps(schreibe_hauszusatz(ziel, aus_paket(ziel, quelle)), ensure_ascii=False))
