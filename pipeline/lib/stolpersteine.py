"""Stolpersteine auf der Karte (Entscheidung 2026-12-10): zwei getrennte Ebenen.

1. Haus mit Stolperstein — der Stein liegt heute vor dieser Adresse (kuratierung/stolpersteine.csv, aus den
   Wikipedia-Listen, werkzeuge/stolpersteine_laden.py). Zuordnung nach fester Regel: heutiger Straßenname und
   Hausnummer samt Zusatz gleich der heutigen Adresse des Hauses von 1936. Wie die Karte selbst nimmt das an, dass die
   Hausnummer seit 1936 gleich geblieben ist. Steine ohne Hausnummer (Kreuzungen, Plätze) bekommen kein Haus. Trägt
   dieselbe heutige Adresse mehrere Häuser der Karte, gilt: dieselbe Straße von 1936 nur anders geschrieben
   („Logenstraße 24“/„Logenstr. 24“) → der Stein gehört zu allen; verschiedene Straßen von 1936 („Bochumer Str. 25,
   Steele“/„Berliner Straße 25, Steele“) → ohne Haus (mehrdeutig).
   Die Inschrift sagt, was der Ort war (HIER WOHNTE, HIER LERNTE …); ein Stein heißt nicht, dass die Person 1936 dort
   wohnte — er liegt am letzten frei gewählten Wohn-, Lern- oder Arbeitsort.
2. Person im Adressbuch — nur von Hand bestätigte Paare Stein ⇄ Eintrag (kuratierung/stolpersteine_personen.csv,
   Status geprueft; werkzeuge/stolpersteine.html). Vorschläge und Abgelehnte gehen nicht auf die Seite.
"""
from __future__ import annotations

import re
from collections import defaultdict

PERSONEN_STATUS = ("vorschlag", "geprueft", "abgelehnt")
PERSONEN_FELDER = ["stein_id", "eintrag_id", "status", "regel", "vornamen_treffer", "adressbuch_text", "anmerkung",
                   "bearbeiter", "datum"]


def strassen_schluessel(s: str) -> str:
    """„Von-Seeckt-Straße“, „Von Seeckt Str.“ → „vonseecktstr“."""
    s = (s or "").lower().replace("ß", "ss")
    s = re.sub(r"[\s\-.]", "", s)
    return s.replace("strasse", "str")


def hausnummern(t: str) -> list[tuple[int, str]]:
    """Hausnummer eines Steins → [(Nummer, Zusatz)]. „12“, „12a“, „12 B“ → eine; ein Bereich „8-10“/„8–10“ → beide
    Enden und die Nummern dazwischen derselben Straßenseite; leer → []."""
    t = (t or "").replace("–", "-").strip()
    m = re.fullmatch(r"(\d+)\s*([a-zA-Z]?)\s*-\s*(\d+)\s*([a-zA-Z]?)", t)
    if m:
        a, b = int(m.group(1)), int(m.group(3))
        if a < b <= a + 30:
            schritt = 2 if (b - a) % 2 == 0 else 1
            return [(n, "") for n in range(a, b + 1, schritt)]
    m = re.fullmatch(r"(\d+)\s*([a-zA-Z]?)", t)
    return [(int(m.group(1)), m.group(2).lower())] if m else []


def alte_strasse(historisch: str) -> str:
    """Historische Adresse ohne Hausnummer als Vergleichsschlüssel: „Logenstr. 24“ = „Logenstraße 24“,
    „Bochumer Str. 6, Steele“ ≠ „Bochumer Str. 6“."""
    h = re.sub(r"\s\d+\s*[a-zA-Z]?\s*(?=,|$)", "", historisch or "")
    return strassen_schluessel(h)


def ordne_haeuser(steine: list[dict], adressen: dict[str, dict]) -> tuple[dict[str, list[str]], dict[str, str]]:
    """→ ({stein_id: [Haus-IDs]}, {stein_id: Grund, warum kein Haus}). Ein Bereich kann mehrere Häuser treffen."""
    index: dict[tuple[str, int, str], list[str]] = defaultdict(list)
    for aid, a in adressen.items():
        nr = str(a.get("hausnr") or "")
        if a.get("strasse_heute") and nr.isdigit():
            index[(strassen_schluessel(a["strasse_heute"]), int(nr), str(a.get("hausnr_zusatz") or "").lower())].append(aid)
    treffer: dict[str, list[str]] = {}
    ohne: dict[str, str] = {}
    for s in steine:
        nummern = hausnummern(s.get("hausnr", ""))
        if not nummern:
            ohne[s["stein_id"]] = "ohne Hausnummer"
            continue
        strasse = strassen_schluessel(s.get("strasse_heute", ""))
        haeuser: list[str] = []
        mehrdeutig = False
        for n, z in nummern:
            kand = index.get((strasse, n, z), [])
            if len({alte_strasse(adressen[aid].get("historisch", "")) for aid in kand}) > 1:
                mehrdeutig = True
                continue
            haeuser += [aid for aid in kand if aid not in haeuser]
        if mehrdeutig and not haeuser:
            ohne[s["stein_id"]] = "heutige Adresse entspricht verschiedenen Straßen von 1936"
        elif haeuser:
            treffer[s["stein_id"]] = haeuser
        else:
            ohne[s["stein_id"]] = "Adresse nicht im Adressbuch"
    return treffer, ohne


def pruefe_personen(zeilen: list[dict], stein_ids: set[str]) -> None:
    for z in zeilen:
        if z.get("status") not in PERSONEN_STATUS:
            raise ValueError(f"stolpersteine_personen.csv: unbekannter Status {z.get('status')!r} bei {z.get('stein_id')}")
        if z.get("stein_id") not in stein_ids:
            raise ValueError(f"stolpersteine_personen.csv: Stein {z.get('stein_id')!r} nicht in stolpersteine.csv")
    paare = [(z["stein_id"], z["eintrag_id"]) for z in zeilen]
    doppelt = {p for p in paare if paare.count(p) > 1}
    if doppelt:
        raise ValueError(f"stolpersteine_personen.csv: Paar doppelt: {sorted(doppelt)}")


def stein_kurz(s: dict) -> dict:
    """Was die Hausansicht zeigt: Name, Geburtsname, Geburt, Inschrift im Wortlaut, Adresse heute, Verlegedatum, Quelle."""
    aus = dict(name=" ".join(x for x in (s.get("vornamen", ""), s.get("nachname", "")) if x),
               inschrift=s.get("inschrift", ""), adresse=s.get("adresse_heute", ""), url=s.get("quelle_url", ""))
    for k, f in (("geburtsname", "geburtsname"), ("geboren", "geboren"), ("verlegt", "verlegedatum")):
        if s.get(f):
            aus[k] = s[f]
    return aus


def stolpersteine_paket(steine: list[dict], personen: list[dict], adressen: dict[str, dict]) -> tuple[dict, dict[str, int], dict]:
    """→ (Inhalt von site/daten/stolpersteine.json, {Haus-ID: Zahl der Steine}, Kennzahlen).
    Haus-Zahl: Steine vor dem Haus plus Steine bestätigter Personen, die in diesem Haus eingetragen sind (je Stein
    einmal) — darauf filtert das Thema „Stolpersteine“ (Merkmal m_stolperstein)."""
    steine = [s for s in steine if s.get("nachname")]          # Sammelstein ohne Person (Theaterplatz) bleibt außen vor
    ids = {s["stein_id"] for s in steine}
    pruefe_personen(personen, ids)
    haeuser_je_stein, ohne = ordne_haeuser(steine, adressen)
    haus_von_eintrag = {e["id"]: aid for aid, a in adressen.items() for e in a.get("eintraege", [])}
    je_haus: dict[str, list[str]] = defaultdict(list)
    for sid, haeuser in haeuser_je_stein.items():
        for aid in haeuser:
            je_haus[aid].append(sid)
    je_eintrag: dict[str, list[str]] = defaultdict(list)
    for z in personen:
        if z["status"] != "geprueft":
            continue
        if z["eintrag_id"] not in haus_von_eintrag:
            raise ValueError(f"stolpersteine_personen.csv: Eintrag {z['eintrag_id']!r} nicht im Adressbuch")
        je_eintrag[z["eintrag_id"]].append(z["stein_id"])
    zahl: dict[str, set[str]] = defaultdict(set)
    for aid, sids in je_haus.items():
        zahl[aid].update(sids)
    for eid, sids in je_eintrag.items():
        zahl[haus_von_eintrag[eid]].update(sids)
    inhalt = dict(steine={s["stein_id"]: stein_kurz(s) for s in steine},
                  haeuser={aid: sorted(v) for aid, v in sorted(je_haus.items())},
                  eintraege={eid: sorted(v) for eid, v in sorted(je_eintrag.items())})
    kennzahlen = dict(stolpersteine_n=len(steine), stolpersteine_am_haus=len(haeuser_je_stein),
                      stolpersteine_haeuser=len(zahl), stolpersteine_personen=sum(len(v) for v in je_eintrag.values()),
                      stolpersteine_ohne_haus=dict(sorted(_zaehle(ohne.values()).items())))
    return inhalt, {aid: len(v) for aid, v in zahl.items()}, kennzahlen


def _zaehle(werte) -> dict[str, int]:
    n: dict[str, int] = defaultdict(int)
    for w in werte:
        n[w] += 1
    return n
