"""Misst, wie viele Adressdatensätze der Karte dieselbe heutige Adresse am selben Kartenpunkt haben (Prüfszenario S15.F1).

    python3 werkzeuge/messe_adressen_doppelt.py    → Übersicht; Einzelfälle nach build/adressen_doppelt.csv

Liest nur das Datenpaket (site/daten). Gruppe = gleiche heutige Adresse, gleicher Stadtteil, gleiche Koordinate. Der Fall hängt an
den Buchschreibungen von 1936 in der Gruppe, verglichen in der Normalform von pipeline/lib/haeuser.py („Str.“ = „Straße“):
  1 gleiche Straße, gleicher Vorort                    3 gleiche Straße, verschiedene Vororte
  2 gleiche Straße, Vorort mal genannt, mal nicht      4 gleiche Straße, Nummer verschieden      5 verschiedene Straßennamen
Das Skript ändert nichts und entscheidet nicht, ob es dasselbe Haus ist.
"""
from __future__ import annotations

import collections
import csv
import glob
import json
import pathlib
import re
import sys

WURZEL = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WURZEL))
from pipeline.lib.haeuser import normiere_strasse_roh  # noqa: E402

FAELLE = {1: "gleiche Straße, gleicher Vorort", 2: "gleiche Straße, Vorort mal genannt, mal nicht", 3: "gleiche Straße, verschiedene Vororte",
          4: "gleiche Straße, Nummer verschieden", 5: "verschiedene Straßennamen 1936"}


def zerlege(historisch: str) -> set[tuple[str, str, str]]:
    """Buchadresse(n) eines Datensatzes → {(Straße in Normalform, Nummer, Vorort)}."""
    aus = set()
    for t in (historisch or "").split(" / "):
        adresse, _, vorort = re.sub(r"\s*\(Stadtplan 1935\)", "", t).partition(", ")
        m = re.match(r"(.*?)\s+(\d+\s*[a-z]?.*)$", adresse.strip(), re.I)
        aus.add((normiere_strasse_roh(m[1] if m else adresse), m[2].replace(" ", "").lower() if m else "", vorort.strip()))
    return aus


def fall(schreibungen: list[str]) -> int:
    alle = set().union(*(zerlege(s) for s in schreibungen))
    strassen, nummern, vororte = ({x[i] for x in alle} for i in range(3))
    if len(strassen) > 1:
        return 5
    if len(nummern) > 1:
        return 4
    return 1 if len(vororte) == 1 else 2 if len(vororte - {""}) == 1 else 3


def main() -> None:
    daten = WURZEL / "site" / "daten"
    adr: dict = {}
    for f in sorted(glob.glob(str(daten / "adressen" / "*.json"))):
        adr.update(json.loads(pathlib.Path(f).read_text(encoding="utf-8")))
    m = json.loads((daten / "haeuser.json").read_text(encoding="utf-8"))
    st, sf = m["codes"]["stadtteil"], m["codes"]["stufe"]
    gruppen = collections.defaultdict(list)
    for h in range(m["n"]):
        gruppen[(m["adresse"][h], st["nr"][h], m["lng"][h], m["lat"][h])].append(h)
    zahl, ueber, zeilen = collections.Counter(), collections.Counter(), []
    for (adresse, nr, _, _), hs in gruppen.items():
        if len(hs) < 2:
            continue
        saetze = [adr[m["id"][h]] for h in hs]
        f, stufe = fall([a.get("historisch") for a in saetze]), sf["werte"][sf["nr"][hs[0]]]
        zahl[f, stufe] += 1
        ueber[f, stufe] += len(hs) - 1
        zeilen += [[f, FAELLE[f], adresse, st["werte"][nr], stufe, a.get("historisch", ""), a.get("n_I", 0), a.get("n_II", 0), a.get("n_III", 0), a.get("nummer_unsicher", ""), m["id"][h]]
                   for h, a in zip(hs, saetze)]
    for k in sorted(zahl):
        print(f"Fall {k[0]} {FAELLE[k[0]]} ({k[1]}): {zahl[k]} Adressen, {ueber[k]} überzählig")
    print(f"Zusammen: {sum(zahl.values())} Adressen, {sum(ueber.values())} überzählig von {m['n']} Datensätzen")
    ziel = WURZEL / "build" / "adressen_doppelt.csv"
    with ziel.open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["fall", "fall_text", "adresse_heute", "stadtteil", "stufe", "adresse_1936", "n_einwohner", "n_eigentuemer", "n_gewerbe", "nummer_unsicher", "adress_id"])
        w.writerows(sorted(zeilen, key=lambda z: (z[0], z[2], z[3])))
    print(f"Einzelfälle: {ziel.relative_to(WURZEL)} ({len(zeilen)} Zeilen)")


if __name__ == "__main__":
    main()
