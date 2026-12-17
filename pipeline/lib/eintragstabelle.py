"""Eintragstabelle für die Auswertung (site/auswertung.html): alle Einträge der verorteten Häuser mit ihren Merkmalen.

Die Karte mit Mehrfachauswahl rechnet auf der Haustabelle (haustabelle.py) und beantwortet „Häuser, in denen es mindestens
einen … gibt“. Die Auswertung rechnet je Eintrag („Arbeiter UND im Bergbau“ meint dieselbe Person) und braucht dafür jeden
Eintrag mit seinen Merkmalen. Beide Tabellen folgen denselben Zählregeln (pipeline/lib/ebenen.py, zaehlfelder); summiert man
die Eintragstabelle je Haus, kommen die Zählspalten der Haustabelle heraus. `vergleiche_mit_haustabelle` prüft genau das.

  eintraege.json  Zahl der Einträge und Häuser, je Spalte Name, Breite in Bytes und Werteliste
  eintraege.bin   die Spalten hintereinander, zuerst die zwei Bytes breiten: `je_haus` (Einträge je Haus, in der Reihenfolge
                  der Häuser von haeuser.json), dann je Merkmal die Nummer des Werts je Eintrag (0 = ohne Angabe)

Die Einträge stehen in der Reihenfolge der Häuser der Haustabelle; zu welchem Haus ein Eintrag gehört, ergibt `je_haus`.

Regeln je Merkmal:
  stellung, hgruppe   nur Einwohnerverzeichnis (Teil I); ohne geprüften Beruf „unbestimmt“ bzw. „ungeprueft“, damit der Nenner
                      sichtbar bleibt. Eigentümerzeilen (Teil II) mit Berufsangabe zählen nicht: dieselbe Person steht oft
                      auch als Einwohner im Buch.
  bergbau, beruf      nur Teil I mit geprüftem Beruf (Bergbau-Gruppe der Norm aus kuratierung/merkmale/bergbau.csv)
  branche, rubrik     nur Branchenverzeichnis (Teil III). Gezählt werden Betriebe: steht derselbe Betrieb im selben Haus
                      mehrfach in einer Branche (bzw. Rubrik), zählt nur seine erste Zeile (Spalte `zaehlt`, Bit 1 Branche,
                      Bit 2 Rubrik). Die Zeile behält ihren Wert, damit Filter über Branche und Rubrik zusammen greifen.
  stand               wie im Buch vermerkt, alle Teile
  pruef               wie die Zuordnung zustande kam: Stellung (I), Besitzklasse (II), Branche (III)

Eigenständig aufrufbar, um ein vorhandenes Datenpaket zu ergänzen:  python3 -m pipeline.lib.eintragstabelle [site/daten]
"""
from __future__ import annotations

import csv
import json
import sys
from array import array
from pathlib import Path

from pipeline.lib.berufe import falte_form
from pipeline.lib.gewerbe import rubrik_von

VERSION = 1
MERKMALE = ["teil", "stellung", "hgruppe", "bergbau", "branche", "stand", "pruef", "beruf", "rubrik"]
ZAEHLT_BRANCHE, ZAEHLT_RUBRIK = 1, 2
# Haustabelle: Merkmal → gleichnamige Zählspalten; `branche` wird mit dem Gewicht `zaehlt` summiert.
GEMEINSAM = ["teil", "stellung", "hgruppe", "bergbau", "branche"]


def merkmale_des_eintrags(e: dict, bergbau: dict[str, str]) -> dict[str, str]:
    """Werte eines Eintrags im Format der Hausscherben (eintrag_kurz). Leerer Text = ohne Angabe."""
    t = e["teil"]
    einwohner, gewerbe = t == "I", t == "III"
    norm = (e.get("beruf_norm") or "") if einwohner else ""
    return {
        "teil": t,
        "stellung": (e.get("stellung") or "unbestimmt") if einwohner else "",
        "hgruppe": (e.get("gruppe") or "ungeprueft") if einwohner else "",
        "bergbau": bergbau.get(norm, "") if norm else "",
        "branche": (e.get("gewerbe_gruppe") or "") if gewerbe else "",
        "stand": e.get("stand") or "",
        "pruef": (e.get("stellung_quelle") if einwohner else e.get("pruefung") if t == "II" else e.get("gewerbe_quelle")) or "",
        "beruf": norm,
        "rubrik": (e.get("rubrik") or "") if gewerbe else "",
    }


def _betrieb(e: dict, betriebe: dict | None) -> str:
    """Schlüssel des Betriebs im Haus. Aus dem Export der genaue Schlüssel (betriebe: Eintrag-ID → Schlüssel), sonst die
    Firma ohne Rubrik-Zusatz, gefaltet: innerhalb eines Hauses dasselbe, außer wenn das Buch die Straße desselben Hauses
    verschieden schreibt (ein Fall im Paket vom 2026-12-10)."""
    if betriebe is not None and e.get("id") in betriebe:
        return betriebe[e["id"]]
    return falte_form(rubrik_von(e.get("firma") or "")[0])


def baue_eintragstabelle(haeuser: dict[str, list[dict]], haus_reihenfolge: list[str], bergbau: dict[str, str],
                         betriebe: dict[str, str] | None = None) -> tuple[dict, bytes]:
    """`haeuser`: Haus-ID → Einträge wie in den Hausscherben; `haus_reihenfolge`: Kennungen der Haustabelle (haeuser.json,
    "id"). Gibt (Inhalt von eintraege.json, Inhalt von eintraege.bin) zurück."""
    listen = {k: [""] for k in MERKMALE}
    nummer = {k: {"": 0} for k in MERKMALE}
    listen["teil"], nummer["teil"] = ["", "I", "II", "III"], {"": 0, "I": 1, "II": 2, "III": 3}
    spalten: dict[str, list[int]] = {k: [] for k in MERKMALE}
    zaehlt: list[int] = []
    je_haus: list[int] = []
    for hid in haus_reihenfolge:
        eintraege = haeuser.get(hid) or []
        if len(eintraege) > 65535:
            raise ValueError(f"Eintragstabelle: Haus {hid} hat {len(eintraege)} Einträge, mehr als zwei Bytes fassen")
        je_haus.append(len(eintraege))
        gesehen: set[tuple[str, str, str]] = set()
        for e in eintraege:
            w = merkmale_des_eintrags(e, bergbau)
            for k in MERKMALE:
                if w[k] not in nummer[k]:
                    nummer[k][w[k]] = len(listen[k])
                    listen[k].append(w[k])
                spalten[k].append(nummer[k][w[k]])
            bits = 0
            if w["branche"] or w["rubrik"]:
                b = _betrieb(e, betriebe)
                for art, wert, bit in (("b", w["branche"], ZAEHLT_BRANCHE), ("r", w["rubrik"], ZAEHLT_RUBRIK)):
                    if wert and (art, b, wert) not in gesehen:
                        gesehen.add((art, b, wert))
                        bits |= bit
            zaehlt.append(bits)
    n = len(zaehlt)
    plan = [("je_haus", 2, je_haus, None)]
    for k in MERKMALE:
        plan.append((k, 1 if len(listen[k]) <= 256 else 2, spalten[k], listen[k]))
    plan.append(("zaehlt", 1, zaehlt, None))
    plan.sort(key=lambda p: -p[1])           # zwei Bytes breite Spalten zuerst: dann liegen sie auf geraden Stellen
    roh = bytearray()
    kopf = []
    for name, breite, werte, liste in plan:
        feld = array("H" if breite == 2 else "B", werte)
        if breite == 2 and sys.byteorder != "little":
            feld.byteswap()
        roh += feld.tobytes()
        kopf.append({"k": name, "bytes": breite, "laenge": len(werte), **({"werte": liste} if liste is not None else {})})
    meta = {"version": VERSION, "n": n, "haeuser": len(haus_reihenfolge), "spalten": kopf}
    return meta, bytes(roh)


def lies_spalten(meta: dict, roh: bytes) -> dict[str, list[int]]:
    """Spalten aus eintraege.bin als Listen (für Prüfung und Tests)."""
    aus, ab = {}, 0
    for s in meta["spalten"]:
        feld = array("H" if s["bytes"] == 2 else "B")
        feld.frombytes(roh[ab:ab + s["bytes"] * s["laenge"]])
        if s["bytes"] == 2 and sys.byteorder != "little":
            feld.byteswap()
        aus[s["k"]] = feld.tolist()
        ab += s["bytes"] * s["laenge"]
    if ab != len(roh):
        raise ValueError(f"Eintragstabelle: eintraege.bin hat {len(roh)} Bytes, die Spalten ergeben {ab}")
    return aus


def vergleiche_mit_haustabelle(meta: dict, roh: bytes, haus_meta: dict, haus_roh: bytes) -> list[str]:
    """Summiert die Eintragstabelle je Haus und vergleicht mit den Zählspalten der Haustabelle (Buchteile, Stellung,
    Berufsgruppe, Bergbau, Branche). Gibt je abweichendem Haus und Merkmal eine Zeile zurück; leer = beide Tabellen zählen gleich."""
    sp = lies_spalten(meta, roh)
    werte = {s["k"]: s.get("werte") for s in meta["spalten"]}
    H, n_h = haus_meta["n"], haus_meta["n"]
    if meta["haeuser"] != H:
        return [f"Zahl der Häuser verschieden: Eintragstabelle {meta['haeuser']}, Haustabelle {H}"]
    # Zählspalten der Haustabelle: Merkmal → Wert → Spalte (ein Byte je Haus)
    haus, ab = {}, 0
    for k, liste in haus_meta["spalten"].items():
        haus[k] = {}
        for w in liste:
            haus[k][w] = haus_roh[ab:ab + n_h]
            ab += n_h
    abweichungen = []
    i = 0
    for h in range(H):
        ist = {k: {} for k in GEMEINSAM}
        for _ in range(sp["je_haus"][h]):
            for k in GEMEINSAM:
                w = werte[k][sp[k][i]]
                if w and (k != "branche" or sp["zaehlt"][i] & ZAEHLT_BRANCHE):
                    ist[k][w] = ist[k].get(w, 0) + 1
            i += 1
        for k in GEMEINSAM:
            soll = {w: spalte[h] for w, spalte in haus[k].items() if spalte[h]}
            if ist[k] != soll:
                abweichungen.append(f"{haus_meta['id'][h]} {k}: Eintragstabelle {ist[k]}, Haustabelle {soll}")
    return abweichungen


def schreibe_eintragstabelle(ausgabe: Path, haeuser: dict[str, list[dict]], bergbau: dict[str, str],
                             betriebe: dict[str, str] | None = None, streng: bool = True) -> dict:
    """Schreibt eintraege.json und eintraege.bin nach `ausgabe`; die Haustabelle (haeuser.json, haeuser.bin) muss dort schon
    liegen. `streng`: Abweichungen zur Haustabelle sind ein Fehler (Export); sonst kommen sie in die Kennzahlen zurück."""
    ausgabe = Path(ausgabe)
    haus_meta = json.loads((ausgabe / "haeuser.json").read_text(encoding="utf-8"))
    meta, roh = baue_eintragstabelle(haeuser, haus_meta["id"], bergbau, betriebe)
    abweichungen = vergleiche_mit_haustabelle(meta, roh, haus_meta, (ausgabe / "haeuser.bin").read_bytes())
    if abweichungen and streng:
        raise ValueError("Eintragstabelle und Haustabelle zählen verschieden: " + "; ".join(abweichungen[:5])
                         + (f" … ({len(abweichungen)} Fälle)" if len(abweichungen) > 5 else ""))
    meta["abweichungen"] = abweichungen
    (ausgabe / "eintraege.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ausgabe / "eintraege.bin").write_bytes(roh)
    return {"eintraege": meta["n"], "haeuser": meta["haeuser"], "bytes_bin": len(roh), "abweichungen": abweichungen,
            "werte": {s["k"]: len(s["werte"]) - 1 for s in meta["spalten"] if "werte" in s}}


def aus_paket(daten: Path) -> dict[str, list[dict]]:
    """Einträge je Haus aus den Hausscherben eines vorhandenen Datenpakets; Verweise alter Adress-IDs (Text statt Liste) fallen weg."""
    haeuser: dict[str, list[dict]] = {}
    for f in sorted((Path(daten) / "haus").glob("*.json")):
        for hid, eintraege in json.loads(f.read_text(encoding="utf-8")).items():
            if isinstance(eintraege, list):
                haeuser[hid] = eintraege
    return haeuser


if __name__ == "__main__":
    wurzel = Path(__file__).resolve().parents[2]
    ziel = Path(sys.argv[1]) if len(sys.argv) > 1 else wurzel / "site" / "daten"
    from pipeline.lib.bergbau import lade_bergbau
    with open(wurzel / "kuratierung" / "merkmale" / "bergbau.csv", encoding="utf-8") as f:
        bb = lade_bergbau(list(csv.DictReader(f)))
    # Ohne die genauen Betriebsschlüssel des Exports: Abweichungen melden statt abzubrechen.
    print(json.dumps(schreibe_eintragstabelle(ziel, aus_paket(ziel), bb, streng=False), ensure_ascii=False, indent=1))
