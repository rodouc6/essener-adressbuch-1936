"""Hauskennung (haus_id) je Adresse: Schreibvarianten derselben Hausadresse zu einem Haus zusammenführen (UX-Befund B37).

Die Adress-ID (karte_export.adress_id) hängt am ADRESSSCHLUESSEL und damit an der Schreibung der Straße im Buch.
Dasselbe Haus zerfällt deshalb in mehrere Adressen, wenn das Adressbuch die Straße verschieden schreibt
(„Alfredstr. 48“ in Teil I, „Alfredstraße 48“ in Teil II) oder wenn nur pipeline-interne Vermerke abweichen. Die
Schreibung sagt nichts über das Haus: in Teil I ist sie Satztechnik (beim Zeilenumbruch „Sommerburg= / straße“
ausgeschrieben, sonst „str.“), in Teil II Transkriptionsgewohnheit.

Regel (nur hausgenau verortete Einträge): Gruppe = gleiche (strasse_heute, hausnr, hausnr_zusatz, lat, lon). Eine
Gruppe mit mehreren Adress-IDs wird nur dann ein Haus, wenn alle ihre Adress-IDs sich ausschließlich unterscheiden in
`strasse_roh` mit gleicher Normalform (normiere_strasse_roh) und/oder den internen Vermerken INTERNE_VERMERKE. Passt
nur ein Teil der IDs zusammen, bleibt die ganze Gruppe unverändert (Handprüfung später).

Die Einträge selbst bleiben unverändert (strasse_roh, adress_id); die Zuordnung ist eine Anreicherung.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict

from pipeline.lib.stufen import ADRESSSCHLUESSEL

# Vermerke der Pipeline (Stufe 03), keine Angaben des Buches über das Haus.
INTERNE_VERMERKE = frozenset({"vorort_angenommen", "teilstrecke_abgetrennt", "schreibvariante", "strasse_angeglichen"})
# Felder, in denen alle Adressen eines zusammengeführten Hauses übereinstimmen müssen (strasse_roh nur in der Normalform).
VERGLEICHSFELDER = [f for f in ADRESSSCHLUESSEL if f != "strasse_roh" and f not in INTERNE_VERMERKE]

# Werte der Spalte `regel` in build/haus_zuordnung.csv
ZUSAMMENGEFUEHRT = "zusammengefuehrt"          # nach der Regel ein Haus mit anderen Adress-IDs
GETRENNT_TEILGRUPPE = "getrennt_teilgruppe"    # gleiche Hausadresse und Lage, nur ein Teil der IDs passt zusammen
GETRENNT_ABWEICHUNG = "getrennt_abweichung"    # gleiche Hausadresse und Lage, keine zwei IDs passen zusammen
EINZELN = "einzeln"                            # einzige Adress-ID an Hausadresse und Lage (oder nicht hausgenau)

_STR = re.compile(r"str\.?(?=$|\s|-)")
_TRENNER = re.compile(r"[\s.\-]+")


def normiere_strasse_roh(s: str) -> str:
    """Normalform der Buchschreibung: klein, ß→ss, „str“/„str.“ vor Wortende, Leerzeichen oder Bindestrich → „strasse“,
    dann Leerzeichen, Punkte und Bindestriche entfernt („Haus-Berge-Str.“ = „Haus-Berge-Straße“ = „hausbergestrasse“)."""
    s = (s or "").lower().replace("ß", "ss")
    s = _STR.sub("strasse", s)
    return _TRENNER.sub("", s)


def vergleichsschluessel(e: dict) -> tuple:
    """Zwei Adressen derselben Gruppe sind nach der Regel dasselbe Haus genau dann, wenn dieser Schlüssel gleich ist."""
    return (normiere_strasse_roh(e.get("strasse_roh", "")), *(e.get(f, "") for f in VERGLEICHSFELDER))


def _gruppenschluessel(e: dict) -> tuple:
    return (e.get("strasse_heute", ""), e.get("hausnr", ""), e.get("hausnr_zusatz", ""), e.get("lat", ""), e.get("lon", ""))


def haus_zuordnung(eintraege: list[dict], adress_id) -> list[dict]:
    """Zuordnung adress_id → haus_id mit Regel für alle verorteten Adressen (stufe haus/strasse mit lat/lon).

    `adress_id` ist die Funktion aus karte_export (hier übergeben, damit kein Zirkelimport entsteht).
    haus_id eines zusammengeführten Hauses = die Mitglieds-Adress-ID mit den meisten Einträgen, bei Gleichstand die
    lexikografisch kleinste: so bleibt der Link der Adresse gleich, auf die die meisten Einträge (und damit Treffer und
    geteilte Links) zeigen; die übrigen IDs werden Aliase. Sonst haus_id = adress_id.
    Rückgabe nach adress_id sortiert: dicts mit adress_id, haus_id, regel."""
    vertreter: dict[str, dict] = {}
    zahl: Counter = Counter()
    gruppen: dict[tuple, set[str]] = defaultdict(set)
    for e in eintraege:
        if e.get("stufe") not in ("haus", "strasse") or not e.get("lat") or not e.get("lon"):
            continue
        aid = adress_id(e)
        vertreter.setdefault(aid, e)
        zahl[aid] += 1
        if e["stufe"] == "haus":
            gruppen[_gruppenschluessel(e)].add(aid)
    zuordnung = {aid: (aid, EINZELN) for aid in vertreter}
    for ids in gruppen.values():
        if len(ids) < 2:
            continue
        klassen = Counter(vergleichsschluessel(vertreter[a]) for a in ids)
        if len(klassen) == 1:
            haus = min(ids, key=lambda a: (-zahl[a], a))
            for a in ids:
                zuordnung[a] = (haus, ZUSAMMENGEFUEHRT)
        else:
            regel = GETRENNT_TEILGRUPPE if max(klassen.values()) > 1 else GETRENNT_ABWEICHUNG
            for a in ids:
                zuordnung[a] = (a, regel)
    return [dict(adress_id=a, haus_id=h, regel=r) for a, (h, r) in sorted(zuordnung.items())]


def haus_ids(zuordnung: list[dict]) -> dict[str, str]:
    """adress_id → haus_id aus der Zuordnungstabelle."""
    return {z["adress_id"]: z["haus_id"] for z in zuordnung}


def zaehle(zuordnung: list[dict]) -> dict[str, int]:
    """Kontrollwerte: zusammengeführte Häuser und ihre Adress-IDs, getrennt gebliebene Gruppen je Regel."""
    haeuser: dict[str, set[str]] = defaultdict(set)
    offen: dict[str, Counter] = {GETRENNT_TEILGRUPPE: Counter(), GETRENNT_ABWEICHUNG: Counter()}
    for z in zuordnung:
        if z["regel"] == ZUSAMMENGEFUEHRT:
            haeuser[z["haus_id"]].add(z["adress_id"])
    return dict(haeuser_zusammengefuehrt=len(haeuser), ids_zusammengefuehrt=sum(len(v) for v in haeuser.values()),
                aliase=sum(len(v) - 1 for v in haeuser.values()),
                ids_getrennt_teilgruppe=sum(1 for z in zuordnung if z["regel"] == GETRENNT_TEILGRUPPE),
                ids_getrennt_abweichung=sum(1 for z in zuordnung if z["regel"] == GETRENNT_ABWEICHUNG))
