"""Stufe 06: Datenpaket der Karte aus build/eintraege.csv (Spec docs/superpowers/specs/2026-09-21-basiskarte-design.md §5)."""
from __future__ import annotations

import hashlib
import json
import math
import re
import subprocess
import tempfile
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from pipeline.lib.bergbau import GRUPPEN as BB_GRUPPEN, NAMEN as BB_NAMEN, RANG as BB_RANG, lade_bergbau, pruefe_gegen_berufe, rang_gruppe
from pipeline.lib.berufe import lade_kuratierung as lade_berufe, zuordnung as berufszuordnung
from pipeline.lib.ebenen import EBENEN, aggregiere, hex_polygon, hex_zelle, zaehlfelder
from pipeline.lib.eigentuemer import KATEGORIEN as BESITZ_KATEGORIEN, hausnummernspanne, identitaet_sicher, lade_kuratierung, mit_stadtteil, person_nach_regel, schreibweise_von
from pipeline.lib.gewerbe import gewerbe_quelle, betriebsschluessel, gewerbe_export, lade_gewerbe, rubrik_von
from pipeline.lib.gruppen import fehlende_bezeichnungen, hauptgruppe, lade_hauptgruppen
from pipeline.lib.eintragstabelle import schreibe_eintragstabelle
from pipeline.lib.haustabelle import schreibe_haustabelle
from pipeline.lib.hauszusatz import baue_hauszusatz, belege, belegseiten_nummer, belegseiten_spannen, schreibe_hauszusatz
from pipeline.lib.io import schreib_csv
from pipeline.lib.layout import beeswarm, packe_gruppen, packe_kreise, radius
from pipeline.lib.merkmale import Regel, merkmale_fuer
from pipeline.lib.personen import OFFEN_FELDER, normdaten_export, verknuepfe_alle
from pipeline.lib.perspektiven import (kapitel_index, lade_kapitel, pruefe_datenbasis_bezug, pruefe_kapitel, pruefe_kennzahlen_bezug,
                                      pruefe_punkte_bezug, pruefe_themenfarben, themen_farben)
from pipeline.lib.stadtteile import Stadtteile
from pipeline.lib.stellung import STELLUNGEN, UNBESTIMMT
from pipeline.lib.stolpersteine import stolpersteine_paket
from pipeline.lib.stufen import ADRESSSCHLUESSEL

_UMLAUTE = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss", "Ä": "ae", "Ö": "oe", "Ü": "ue"})
_NICHT_ZEICHEN = re.compile(r"[^a-z0-9 ]+")
_ETAGEN = {"erdg.": 0, "erdg": 0, "parterre.": 0, "parterre": 0, "i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5}
ETAGE_OHNE = 99
NIVEAUS_REIHE = ["helfer", "fachlich", "spezialist", "hochkomplex", "aufsicht", "fuehrung", "keins"]


def adress_id(eintrag: dict) -> str:
    """Stabile Adress-ID: SHA-1 über den ADRESSSCHLUESSEL, 12 Hex-Zeichen."""
    roh = "\x1f".join(eintrag.get(f, "") for f in ADRESSSCHLUESSEL)
    return hashlib.sha1(roh.encode("utf-8")).hexdigest()[:12]


def scherbe(aid: str) -> str:
    return aid[:2]


def falte(text: str) -> str:
    """Suchschlüssel: klein, Umlaute aufgelöst, Akzente entfernt, nur a–z, 0–9 und Leerzeichen."""
    t = (text or "").translate(_UMLAUTE).lower()
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode("ascii")
    t = _NICHT_ZEICHEN.sub(" ", t)
    return " ".join(t.split())


def praefix2(text: str) -> str:
    """Scherbenname des Suchindex: die ersten zwei Zeichen des gefalteten Schlüssels, `_` wenn leer."""
    k = falte(text).replace(" ", "")
    return k[:2] if k else "_"


def etagen_rang(lage: str) -> int:
    return _ETAGEN.get((lage or "").strip().lower(), ETAGE_OHNE)


def sortiere_eintraege(eintraege: list[dict]) -> list[dict]:
    """Etage laut Buch zuerst (Erdg., I, II …), Einträge ohne Etage danach; innerhalb alphabetisch."""
    return sorted(eintraege, key=lambda e: (etagen_rang(e.get("lage", "")), falte(e.get("lastname", "")),
                                            falte(e.get("firstname", "")), e.get("id", "")))


VERORTET = {"haus", "strasse"}
FLAGS = ["nummer_unsicher", "zeitlich_abweichend", "mehrdeutig"]


def _historisch(e: dict) -> str:
    """Buchschreibung der Adresse: Straße, Hausnummer (mit Zusatz), Vorort."""
    nr = (e.get("hausnr", "") + (e.get("hausnr_zusatz", "") or "")).strip()
    kopf = " ".join(x for x in (e.get("strasse_roh", ""), nr) if x)
    return f"{kopf}, {e['Vorort']}" if e.get("Vorort") else kopf


def _schreibungen(eintraege: list[dict]) -> list[str]:
    """Verschiedene Buchschreibungen (_historisch) der Einträge eines Hauses, häufigste zuerst, bei Gleichstand alphabetisch."""
    n = Counter(_historisch(e) for e in eintraege)
    return sorted(n, key=lambda s: (-n[s], s))


def historisch_zusammen(schreibungen: list[str], vorort: str = "") -> str:
    """Buchschreibung eines Hauses mit mehreren Schreibungen (B37): „Alfredstr. 48 / Alfredstraße 48“; ein gemeinsamer
    Vorort steht einmal am Ende („Hauptstr. 5 / Hauptstraße 5, Kray“)."""
    if vorort and all(s.endswith(f", {vorort}") for s in schreibungen):
        return " / ".join(s[: -len(vorort) - 2] for s in schreibungen) + f", {vorort}"
    return " / ".join(schreibungen)


def _stufe(e: dict) -> str:
    return "stadtplan" if e.get("herkunft") == "stadtplan_1935" else e["stufe"]


def _besitz(eintraege: list[dict]) -> tuple[str, str]:
    """(Besitzklasse, Prüfung) aus den eigenen Teil-II-Zeilen: Kategorie | gemischt | ungeprueft und
    hand | regel | "" — `regel`, wenn alle beteiligten Zeilen nur über die Regel Person → Privatperson
    klassifiziert sind (person_nach_regel), damit die Seite diesen Anteil ausweisen kann."""
    zeilen = [e for e in eintraege if e.get("teil") == "II" and e.get("_kategorie")]
    kats = {e["_kategorie"] for e in zeilen}
    if not kats:
        return "ungeprueft", ""
    return (kats.pop() if len(kats) == 1 else "gemischt"), ("regel" if all(e.get("_pruefung") == "regel" for e in zeilen) else "hand")


def _kuratiert(e: dict, eigentuemer: dict[str, dict]) -> dict | None:
    """Geprüfte Kuratierungszeile zu einem Teil-II-Eintrag: zuerst die stadtteilgenaue Schreibweise
    („… ‹Katernberg›“), sonst die einfache; nur mit geprueft=ja und Kategorie."""
    s, _ = schreibweise_von(e)
    z = eigentuemer.get(mit_stadtteil(s, e)) or eigentuemer.get(s)
    return z if z and z.get("geprueft") == "ja" and z.get("kategorie") else None


def _zuordnung(e: dict, eigentuemer: dict[str, dict]) -> dict | None:
    """Eigentümerzuordnung eines Teil-II-Eintrags: Handprüfung (Kuratierungszeile) vor Regel
    (Person → Privatperson, ohne Namen und Identität); None, wenn keines greift."""
    z = _kuratiert(e, eigentuemer)
    if z:
        return dict(eigentuemer=z["eigentuemer"], kategorie=z["kategorie"], identitaet=identitaet_sicher(z), pruefung="hand")
    if person_nach_regel(e):
        return dict(eigentuemer="", kategorie="privatperson", identitaet=False, pruefung="regel")
    return None


def _strassenschluessel(e: dict) -> str:
    """Woran zwei Einträge als dieselbe Straße gelten. Verschwundene Straßen (nur am Stadtplan 1935 verortet) haben weder Schlüssel
    noch heutigen Namen; dort zählen normalisierter Name und Vorort. Vorher war der Schlüssel leer und damit für alle diese Straßen
    gleich: 196 Häuser bekamen Eigentümer gleicher Hausnummern aus fremden Straßen (behoben 2026-12-17)."""
    s = (e.get("schl_nr") or e.get("strasse_heute") or "").strip()
    if s or not (e.get("strasse_norm") or "").strip():
        return s
    return f"1935:{e['strasse_norm'].strip()}|{(e.get('Vorort') or '').strip()}"


def hausnummernspannen(eintraege: list[dict], eigentuemer: dict[str, dict]) -> dict[str, list[dict]]:
    """Teil-II-Zeilen mit Hausnummernspanne je Straße. Das Adressbuch (Teil II, Straßen- und Häuserverzeichnis) druckt einen Eigentümer vieler
    aufeinanderfolgender Häuser einmal am Anfang der Straßenseite („2—84 E. Frau-Margarete-Krupp-Stiftung“,
    Faksimile II-335); die Häuser dazwischen folgen nur mit Bewohnern. Gleiche Parität von Anfang und Ende
    heißt eine Straßenseite (2—84: nur gerade), sonst gelten alle Nummern dazwischen (2—9). Nur geprüfte
    Eigentümer; auch nicht verortete Zeilen zählen, der Treffer läuft über Straße und Nummer."""
    spannen: dict[str, list[dict]] = defaultdict(list)
    for e in eintraege:
        spanne = hausnummernspanne(e) if e.get("teil") == "II" else None
        strasse = _strassenschluessel(e)
        z = _zuordnung(e, eigentuemer) if spanne and strasse else None
        if not z:
            continue
        von, bis, seite = spanne
        text = f"{_historisch(dict(e, hausnr=f'{von}–{e['hausnr_bis']}', hausnr_zusatz=''))} · {schreibweise_von(e)[0]}"
        spannen[strasse].append(dict(z, von=von, bis=bis, seite=seite, text=text, buchseite=e.get("page") or ""))
    return dict(spannen)


def _hat_teil_ii(a: dict) -> bool:
    return any(e.get("teil") == "II" for e in a["eintraege"])


def _uebernimm_besitz(a: dict, treffer: list[dict], quelle: str) -> None:
    """Klasse aus fremden Belegen (Spanne oder gleiche Hausnummer): verschiedene Kategorien → gemischt; der
    Eigentümername wird nur übernommen, wenn alle Belege denselben identifizierten Eigentümer nennen."""
    kats = {t["kategorie"] for t in treffer}
    namen = {t["eigentuemer"] for t in treffer}
    a["besitz"] = kats.pop() if len(kats) == 1 else "gemischt"
    a["besitz_quelle"] = quelle
    a["besitz_pruefung"] = "regel" if all(t.get("pruefung") == "regel" for t in treffer) else "hand"
    a["besitz_spanne"] = " | ".join(t["text"] for t in treffer)
    a["besitz_eigentuemer"] = namen.pop() if len(namen) == 1 and a["besitz"] != "gemischt" and all(t["identitaet"] for t in treffer) else ""


def hausnummern_mit_besitz(adressen: dict[str, dict]) -> dict[tuple[str, str, str], list[dict]]:
    """(Straße, Nummer, Zusatz) → Belege der Adressobjekte mit eigener geprüfter Teil-II-Zeile. Dieselbe
    Hausnummer wird zu mehreren Adressobjekten, wenn Teil I und Teil II die Straße verschieden schreiben
    („Baumstr.“/„Baumstraße“, Vorort): die Teil-II-Zeile gilt trotzdem für dasselbe Haus."""
    nummern: dict[tuple[str, str, str], list[dict]] = defaultdict(list)
    for a in adressen.values():
        if a["besitz"] == "ungeprueft" or not _hat_teil_ii(a) or not a["eintraege"]:
            continue
        zeilen = [e for e in a["eintraege"] if e.get("teil") == "II" and e.get("_kategorie")]
        namen = {e["_eigentuemer"] for e in zeilen}
        nummern[(_strassenschluessel(a["eintraege"][0]), a["hausnr"], a["hausnr_zusatz"])].append(dict(
            kategorie=a["besitz"], eigentuemer=namen.pop() if len(namen) == 1 else "", pruefung=a["besitz_pruefung"],
            identitaet=all(e.get("_identitaet") for e in zeilen),
            text=f"{a['historisch']} · {' | '.join(sorted({schreibweise_von(e)[0] for e in zeilen}))}"))
    return dict(nummern)


def _besitz_aus_nummer(a: dict, nummern: dict[tuple[str, str, str], list[dict]]) -> None:
    """Besitzklasse einer Adresse ohne eigenen Teil-II-Eintrag von einem anderen Adressobjekt derselben
    Straße, Nummer und desselben Zusatzes."""
    if _hat_teil_ii(a) or not a["eintraege"]:
        return
    strasse = _strassenschluessel(a["eintraege"][0])
    treffer = nummern.get((strasse, a["hausnr"], a["hausnr_zusatz"])) if strasse else None
    if treffer:
        _uebernimm_besitz(a, treffer, "nummer")


def _besitz_aus_spanne(a: dict, spannen: dict[str, list[dict]]) -> None:
    """Besitzklasse einer Adresse ohne eigenen Teil-II-Eintrag aus den Spannen ihrer Straße. Ein eigener
    Eintrag gewinnt immer — auch ein ungeprüfter, denn er ist die genauere Angabe; ebenso die Zeile eines
    anderen Adressobjekts derselben Nummer (_besitz_aus_nummer). Verschiedene Kategorien in überlappenden
    Spannen → gemischt."""
    if _hat_teil_ii(a) or a["besitz"] != "ungeprueft" or not (a.get("hausnr") or "").isdigit():
        return
    n = int(a["hausnr"])
    strasse = _strassenschluessel(a["eintraege"][0]) if a["eintraege"] else ""
    treffer = [s for s in spannen.get(strasse, []) if s["von"] <= n <= s["bis"] and s["seite"] in (None, n % 2)]
    if treffer:
        _uebernimm_besitz(a, treffer, "spanne")


def gruppiere(eintraege: list[dict], regeln: list[Regel], eigentuemer: dict[str, dict] | None = None,
             berufe: dict[str, dict] | None = None, ohdab: dict[str, dict] | None = None,
             gewerbe: dict[str, dict] | None = None, stadtteile: "Stadtteile | None" = None,
             bergbau: dict[str, str] | None = None, haus_ids: dict[str, str] | None = None) -> dict[str, dict]:
    """Verortete Einträge je Adresse bündeln; Einträge sortiert, Merkmale, (Teil II) geprüfter Eigentümer,
    Berufszuordnung (mit OhdAB-Hauptgruppe als `gruppe`, Spec §5.2) und Gewerbezuordnung (Teil III) angehängt; `besitz` je Adresse =
    Kategorie | gemischt | ungeprueft (Spec §6.1), `niveau`/`n_niveau` je Adresse aus den Berufszuordnungen
    (Spec §6.2). `stadtteil` ist der Polygontreffer aus `stadtteile.zuordnen` (heutige Grenzen), sonst der
    bisherige Straßen-Stadtteil; `stadtteil_quelle` sagt, welcher Fall zutraf (Spec §5.4a).

    `haus_ids` (adress_id → haus_id, pipeline.lib.haeuser, B37): Adressen mit derselben haus_id werden ein Haus mit
    dieser ID; fehlt eine Adresse darin, ist haus_id = adress_id. Hat ein Haus danach mehrere Buchschreibungen, nennt
    `historisch` alle (historisch_zusammen) und jeder Eintrag trägt seine eigene in `_schreibung`."""
    adressen: dict[str, dict] = {}
    haus_ids = haus_ids or {}
    eigentuemer = eigentuemer or {}
    berufe = berufe or {}
    ohdab = ohdab or {}
    for e in eintraege:
        if e.get("stufe") not in VERORTET or not e.get("lat") or not e.get("lon"):
            continue
        aid = adress_id(e)
        aid = haus_ids.get(aid, aid)
        a = adressen.get(aid)
        if a is None:
            strassen_st = e.get("stadtteil", "") or e.get("Vorort", "")
            poly = stadtteile.zuordnen(float(e["lat"]), float(e["lon"])) if stadtteile else None
            a = adressen[aid] = dict(id=aid, lat=float(e["lat"]), lon=float(e["lon"]), stufe=_stufe(e),
                                    stadtteil=poly or strassen_st, stadtteil_quelle="polygon" if poly else ("strasse" if strassen_st else ""),
                                    strasse_heute=e.get("strasse_heute", ""), hausnr=e.get("hausnr", ""),
                                    hausnr_zusatz=e.get("hausnr_zusatz", ""), historisch=_historisch(e),
                                    nummer_unsicher=e.get("nummer_unsicher", "nein"), eintraege=[])
        kanon, kat, sicher, pruefung = "", "", False, ""
        if e.get("teil") == "II":
            z = _zuordnung(e, eigentuemer)
            if z:
                kanon, kat, sicher, pruefung = z["eigentuemer"], z["kategorie"], z["identitaet"], z["pruefung"]
        beruf = berufszuordnung(e, berufe, ohdab) if berufe and e.get("teil") in ("I", "II") else None
        if beruf:
            beruf["gruppe"] = hauptgruppe(beruf["gattung_id"])
        if beruf and bergbau and bergbau.get(beruf["beruf"]):
            beruf["bergbau"] = bergbau[beruf["beruf"]]      # Spec Bergbau §2.3
        gew = None
        if e.get("teil") == "III" and e.get("Firmenname"):
            firma, rubrik = rubrik_von(e["Firmenname"])
            if rubrik:
                gz = (gewerbe or {}).get(rubrik)
                g, art = gewerbe_export(gz)
                gew = dict(rubrik=rubrik, firma=firma, gruppe=g, art=art, quelle=gewerbe_quelle(gz), schluessel=betriebsschluessel(e))
        # _identitaet: nur identifizierte Eigentümer kommen in Suchindex und Liste; die Kategorie gilt immer.
        e = dict(e, _merkmale=merkmale_fuer(e, regeln), _eigentuemer=kanon, _kategorie=kat, _identitaet=sicher, _pruefung=pruefung,
                _beruf=beruf, _gewerbe=gew)
        a["eintraege"].append(e)
    for a in adressen.values():
        a["eintraege"] = sortiere_eintraege(a["eintraege"])
        schreibungen = _schreibungen(a["eintraege"])
        if len(schreibungen) > 1:      # zusammengeführtes Haus (B37): jede Schreibung bleibt sichtbar
            a["historisch"] = historisch_zusammen(schreibungen, a["eintraege"][0].get("Vorort", ""))
            for e in a["eintraege"]:
                e["_schreibung"] = _historisch(e)
        a["besitz"], a["besitz_pruefung"] = _besitz(a["eintraege"])
        a["besitz_quelle"] = "eintrag" if a["besitz"] != "ungeprueft" else ""
        a["besitz_spanne"] = ""
        a["besitz_eigentuemer"] = ""
        a["niveau"], a["n_niveau"] = _niveau(a["eintraege"])
        a["stellung"], a["n_stellung"] = _stellung(a["eintraege"])
    # Zweiter Durchgang für Adressen ohne eigene Teil-II-Zeile, in dieser Rangfolge: die Zeile eines anderen
    # Adressobjekts derselben Hausnummer, dann Hausnummernspannen („2—84 E. …“) der Straße. besitz_quelle
    # sagt je Adresse, woher die Klasse kommt: eintrag | nummer | spanne | "" (ungeprüft).
    nummern = hausnummern_mit_besitz(adressen)
    spannen = hausnummernspannen(eintraege, eigentuemer)
    for a in adressen.values():
        _besitz_aus_nummer(a, nummern)
        _besitz_aus_spanne(a, spannen)
    return adressen


def _niveau(eintraege: list[dict]) -> tuple[str, dict[str, int]]:
    """Punktattribut je Adresse (Spec §6.2): nur Teil I; eine Stufe mit mehr als der Hälfte der geprüften
    Einträge → Stufe; sonst gemischt; nur unsicher → unsicher; nichts geprüft → ungeprueft. Zählung je
    Stufe für TP5."""
    n: dict[str, int] = defaultdict(int)
    for e in eintraege:
        if e.get("teil") == "I" and e.get("_beruf"):
            n[e["_beruf"]["niveau"]] += 1
    gesamt = sum(n.values())
    if not gesamt:
        return "ungeprueft", {}
    stufen = {k: v for k, v in n.items() if k != "unsicher"}
    if not stufen:
        return "unsicher", dict(n)
    beste, anzahl = max(stufen.items(), key=lambda x: x[1])
    return (beste if anzahl * 2 > gesamt else "gemischt"), dict(n)


def _stellung(eintraege: list[dict]) -> tuple[str, dict[str, int]]:
    """Punktattribut je Adresse (Spec Themenbaum §4): nur Teil I mit geprüftem Beruf; Vorschläge der Automatik
    zählen wie Handentscheidungen; eine Klasse mit mehr als der Hälfte → Klasse; sonst gemischt; nichts
    geprüft → ungeprueft."""
    n: dict[str, int] = defaultdict(int)
    for e in eintraege:
        if e.get("teil") == "I" and e.get("_beruf"):
            n[e["_beruf"].get("stellung") or UNBESTIMMT] += 1
    gesamt = sum(n.values())
    if not gesamt:
        return "ungeprueft", {}
    beste, anzahl = max(n.items(), key=lambda x: x[1])
    return (beste if anzahl * 2 > gesamt else "gemischt"), dict(n)


def _stellung_vorschlaege(a: dict) -> int:
    """Teil-I-Einträge mit geprüftem Beruf, deren Stellung ein Vorschlag der Automatik ist — sie zählen in _stellung mit.
    > 0 heißt: die Farbe des Hauses im Thema Berufe beruht zum Teil auf Vorschlägen (B35)."""
    return sum(1 for e in a["eintraege"] if e.get("teil") == "I" and e.get("_beruf") and e["_beruf"].get("stellung_quelle") == "vorschlag")


def punkt_feature(a: dict) -> dict:
    p = dict(id=a["id"], stufe=a["stufe"], stadtteil=a["stadtteil"], strasse_heute=a["strasse_heute"],
             hausnr=a["hausnr"] + (a["hausnr_zusatz"] or ""), historisch=a["historisch"],
             nummer_unsicher=a["nummer_unsicher"], besitz=a.get("besitz", "ungeprueft"),
             besitz_quelle=a.get("besitz_quelle", ""), besitz_spanne=a.get("besitz_spanne", ""), besitz_pruefung=a.get("besitz_pruefung", ""),
             niveau=a.get("niveau", "ungeprueft"), stellung=a.get("stellung", "ungeprueft"), n_I=0, n_II=0, n_III=0)
    merkmale: dict[str, int] = defaultdict(int)
    for e in a["eintraege"]:
        for m in e["_merkmale"]:
            merkmale[m] += 1
    p.update({f"m_{m}": n for m, n in sorted(merkmale.items())})
    z = zaehlfelder(a)
    p.update(z)
    bb = rang_gruppe(z)
    if bb:
        p["bergbau"] = bb        # höchste Bergbau-Gruppe im Haus (Thema auf der Karte, Spec §5)
    vorschlag = _stellung_vorschlaege(a)
    if vorschlag:
        p["n_stellung_vorschlag"] = vorschlag   # Schalter „Vorschläge ausblenden“ im Thema Berufe (B35)
    if a.get("_stolpersteine"):
        p["m_stolperstein"] = a["_stolpersteine"]   # Thema Stolpersteine (pipeline.lib.stolpersteine): Steine je Haus
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [a["lon"], a["lat"]]},
            "properties": p}


def eintrag_kurz(e: dict, merkmale: list[str], person: list[dict] | None = None, normdaten: dict | None = None) -> dict:
    b = e.get("_beruf") or {}
    g = e.get("_gewerbe") or {}
    return dict(id=e["id"], teil=e["teil"], seite=e.get("page", ""), name=e.get("lastname", ""),
                vorname=e.get("firstname", ""), beruf=e.get("Beruf o. ä.", ""), etage=e.get("lage", ""),
                stand=e.get("Familienstand", ""), bezug_vorname=e.get("Vorname Bezugsperson", ""),
                bezug_beruf=e.get("Beruf Bezugsperson", ""), firma=e.get("Firmenname", ""),
                eigentuemer=e.get("Eigentümer", ""), verwalter=e.get("Verwalter", ""),
                wohnort=e.get("abweichender Wohnort", ""), eigentuemer_kanon=e.get("_eigentuemer", ""),
                kategorie=e.get("_kategorie", ""), pruefung=e.get("_pruefung", ""), beruf_norm=b.get("beruf", ""), ohdab=b.get("ohdab", ""),
                niveau=b.get("niveau", ""), status=b.get("status", ""), gattung=b.get("gattung", ""),
                stellung=b.get("stellung", ""), stellung_quelle=b.get("stellung_quelle", ""), gruppe=b.get("gruppe", ""), rubrik=g.get("rubrik", ""),
                gewerbe_gruppe=g.get("gruppe", ""), gewerbe_art=g.get("art", ""), gewerbe_quelle=g.get("quelle", ""),
                flags=[f for f in FLAGS if e.get(f) == "ja"], merkmale=list(merkmale),
                # Buchschreibung des Eintrags, nur in Häusern mit mehreren Schreibungen (B37)
                **({"schreibung": e["_schreibung"]} if e.get("_schreibung") else {}),
                # Dieselbe Person in anderen Einträgen des Hauses (Personen Stufe 1, pipeline.lib.personen): {id, regel}
                **({"person": person} if person else {}),
                # Verweise und Lebensdaten aus „Essener Köpfe“/Wikidata (Personen Stufe 3, kuratierung/personen_normdaten.csv)
                **({"normdaten": normdaten} if normdaten else {}))


def baue_scherben(adressen: dict[str, dict], haus_ids: dict[str, str] | None = None,
                  personen: dict[str, dict[str, list[dict]]] | None = None,
                  normdaten: dict[str, dict] | None = None) -> dict[str, dict[str, list[dict] | str]]:
    """Hausscherben: Scherbe → Haus-ID → Einträge. Dazu je Adress-ID, die in einem zusammengeführten Haus aufgegangen ist
    (haus_ids, B37), ein Alias in der Scherbe der alten ID: alte ID → Haus-ID (ein String statt einer Liste), damit alte
    Links (karte.html?id=…) das Haus weiter öffnen."""
    scherben: dict[str, dict[str, list[dict] | str]] = defaultdict(dict)
    for aid, a in adressen.items():
        v = (personen or {}).get(aid, {})
        nd = normdaten or {}
        scherben[scherbe(aid)][aid] = [eintrag_kurz(e, e["_merkmale"], v.get(e["id"]), nd.get(e["id"])) for e in a["eintraege"]]
    for alt, neu in sorted((haus_ids or {}).items()):
        if alt != neu and neu in adressen:
            assert alt not in scherben[scherbe(alt)], f"Alias {alt} überdeckt ein Haus"
            scherben[scherbe(alt)][alt] = neu
    return dict(scherben)


def baue_adressscherben(adressen: dict[str, dict]) -> dict[str, dict[str, dict]]:
    """Adressscherben: Scherbe (die ersten zwei Zeichen der Adress-ID) → Adress-ID → Punkteigenschaften
    (wie punkt_feature(), aber ohne Umweg über GeoJSON) plus lat/lon — als Fallback, wenn eine Adresse
    nicht in den gerade geladenen Kartenkacheln liegt (Task 13-Review)."""
    scherben: dict[str, dict[str, dict]] = defaultdict(dict)
    for aid, a in adressen.items():
        p = dict(punkt_feature(a)["properties"], lat=a["lat"], lon=a["lon"])
        scherben[scherbe(aid)][aid] = p
    return dict(scherben)


def baue_adressen_kurz(adressen: dict[str, dict]) -> dict[str, dict[str, list]]:
    """Kurzindex für Trefferlisten (Spec Eigentümer-Vergleich §2): Datei = die ersten zwei Zeichen der Adress-ID
    (wie die übrigen Scherben; 256 Dateien statt 16, B64), je Adresse [lon, lat, stufe, stadtteil, strasse_heute,
    hausnr, historisch] — sieben Werte, keine Zählfelder. Ersetzt die Kachelabfrage und die fetten Adressscherben
    beim Aufbau der Liste; eine Liste mit wenigen Häusern lädt so nur wenige kleine Dateien."""
    kurz: dict[str, dict[str, list]] = defaultdict(dict)
    for aid, a in adressen.items():
        kurz[scherbe(aid)][aid] = [round(a["lon"], 6), round(a["lat"], 6), a["stufe"], a.get("stadtteil") or "",
                                   a.get("strasse_heute") or "", (a.get("hausnr") or "") + (a.get("hausnr_zusatz") or ""),
                                   a.get("historisch") or ""]
    return dict(kurz)


def baue_namen_orte(adressen: dict[str, dict]) -> dict[str, dict[str, list]]:
    """Orte zur Personensuche (B64): je Scherbe des Namenindex (praefix2(Nachname)) die Adressen ihrer Zeilen mit
    [lon, lat, stufe, stadtteil] — genug für Trefferliste, Kartenpunkte und Einpassen. Eine Personensuche lädt so nur
    die Ortsscherbe ihres Namensanfangs statt des ganzen Kurzindex (bei „Müller“ vorher alle 16 Dateien)."""
    orte: dict[str, dict[str, list]] = defaultdict(dict)
    for a in adressen.values():
        wert = [round(a["lon"], 6), round(a["lat"], 6), a["stufe"], a.get("stadtteil") or ""]
        for e in a["eintraege"]:
            nach = e.get("lastname", "")
            if nach:
                orte[praefix2(nach)][a["id"]] = wert
    return dict(orte)


def baue_stapel(adressen: dict[str, dict]) -> list[list[list]]:
    """Adressen ohne verortbare Hausnummer (straßengenau, Stadtplan 1935), die sich einen Kartenpunkt teilen (B16):
    je Punkt (gleiche Stufe und Koordinate) mit mindestens zwei Adressen eine Liste [Adress-ID, Einträge im Haus].
    Das Popup eines solchen Punktes nennt daraus die Zahl der Adressen und öffnet ihre Liste. Nur Anzeige: die Adressen
    bleiben getrennt, nichts wird zusammengelegt."""
    punkte: dict[tuple, list[list]] = defaultdict(list)
    for aid, a in sorted(adressen.items()):
        if a["stufe"] != "haus":
            punkte[(a["stufe"], a["lon"], a["lat"])].append([aid, len(a["eintraege"])])
    return [ids for _, ids in sorted(punkte.items()) if len(ids) > 1]


def anzeige_adresse(a: dict) -> str:
    """Adresse zur Anzeige: heutige Straße, Nummer, Stadtteil; bei Stadtplan die historische Schreibung."""
    if a["stufe"] == "stadtplan" or not a["strasse_heute"]:
        return f"{a['historisch']} (Stadtplan 1935)"
    nr = a["hausnr"] + (a["hausnr_zusatz"] or "")
    kopf = f"{a['strasse_heute']} {nr}".strip()
    return f"{kopf}, {a['stadtteil']}" if a["stadtteil"] else kopf


def baue_namensindex(adressen: dict[str, dict]) -> dict[str, list[list]]:
    """Namenindex: Scherbe (praefix2(Nachname)) → Zeilen mit Schlüssel, Name, Vorname, Beruf, Adresse, IDs."""
    idx: dict[str, list[list]] = defaultdict(list)
    for a in adressen.values():
        anz = anzeige_adresse(a)
        for e in a["eintraege"]:
            nach = e.get("lastname", "")
            if not nach:
                continue
            k = falte(f"{nach} {e.get('firstname', '')}")
            idx[praefix2(nach)].append([k, nach, e.get("firstname", ""), e.get("Beruf o. ä.", ""), anz,
                                        e["id"], a["id"], e["teil"]])
    return {s: sorted(z) for s, z in idx.items()}


def baue_firmenindex(adressen: dict[str, dict]) -> dict[str, list[list]]:
    """Firmenindex: Scherbe (praefix2(Firmenname)) → Zeilen mit Schlüssel, Name, Adresse, IDs."""
    idx: dict[str, list[list]] = defaultdict(list)
    for a in adressen.values():
        anz = anzeige_adresse(a)
        for e in a["eintraege"]:
            firma = e.get("Firmenname", "")
            if firma:
                idx[praefix2(firma)].append([falte(firma), firma, anz, e["id"], a["id"]])
    return {s: sorted(z) for s, z in idx.items()}


def _strassengruppen(adressen: dict[str, dict]) -> dict[tuple, dict]:
    """Adressen je (Name, Art, Ort) bündeln (heute + 1936); gemeinsame Grundlage für Index und Scherben."""
    gruppen: dict[tuple, dict] = {}
    for a in adressen.values():
        n = len(a["eintraege"])
        ort = a["stadtteil"]
        paare = [(a["strasse_heute"], "heute", ort)] if a["strasse_heute"] else []
        # 1936: jede Buchschreibung des Hauses (zusammengeführte Häuser, B37, stehen unter jeder ihrer Schreibungen)
        for roh, vorort in dict.fromkeys((e.get("strasse_roh", ""), e.get("Vorort", "")) for e in a["eintraege"]):
            if roh:
                paare.append((roh, "1936", vorort or ort))
        for name, art, o in paare:
            g = gruppen.setdefault((name, art, o), dict(schluessel=falte(name), name=name, art=art, ort=o,
                                                        zeilen=0, adressen=[], heute=Counter()))
            g["zeilen"] += n
            g["adressen"].append((a["id"], n))
            if art == "1936" and a["strasse_heute"]:
                g["heute"][a["strasse_heute"]] += 1
    return gruppen


def _heutige_namen(g: dict, n: int = 3) -> list[str]:
    """Heutige Straßennamen einer 1936er Gruppe, häufigste zuerst (B10: „Wasserstr. → heute Rahmbruchsweg“)."""
    return [name for name, _ in sorted(g["heute"].items(), key=lambda x: (-x[1], x[0]))[:n]]


def baue_strassenindex(adressen: dict[str, dict]) -> list[dict]:
    """Straßenindex: je (Name, Art, Ort) ein dict mit Schlüssel, Name, Art, Ort, Zeilenanzahl, Adressanzahl; bei Namen von
    1936 zusätzlich "heute": die heutigen Namen der Adressen (höchstens drei, häufigste zuerst), sofern bekannt."""
    gruppen = _strassengruppen(adressen)
    def eintrag(g):
        e = {"schluessel": g["schluessel"], "name": g["name"], "art": g["art"], "ort": g["ort"],
             "zeilen": g["zeilen"], "adressen_n": len(g["adressen"])}
        if g["art"] == "1936" and g["heute"]:
            e["heute"] = _heutige_namen(g)
        return e
    return sorted((eintrag(g) for g in gruppen.values()), key=lambda g: (g["schluessel"], g["art"], g["ort"]))


def baue_strassenscherben(adressen: dict[str, dict]) -> dict[str, dict[str, list[list]]]:
    """Straßenscherben: Scherbe (praefix2(Name)) → "Name|Art|Ort" → nach ID sortierte Paare [Adress-ID, Einträge im Haus].
    Die Zahl je Haus zeigt die Straßenliste je Zeile (Nachtrag zu B12); ihre Summe ist "zeilen" im Straßenindex."""
    gruppen = _strassengruppen(adressen)
    scherben: dict[str, dict[str, list[list]]] = defaultdict(dict)
    for g in gruppen.values():
        scherben[praefix2(g["name"])][f"{g['name']}|{g['art']}|{g['ort']}"] = [[aid, n] for aid, n in sorted(g["adressen"])]
    return dict(scherben)


def baue_berufsindex(adressen: dict[str, dict]) -> tuple[list[list], dict[str, dict[str, list[list]]]]:
    """Berufsindex (Rohtext, nur ungeprüfte Schreibweisen — geprüfte erscheinen im Normindex, Spec §6.4):
    (Liste [Schlüssel, Schreibung, Zeilen], Scherbe → Schreibung → [[Adress-ID, Zähler]])."""
    zaehler: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for a in adressen.values():
        for e in a["eintraege"]:
            b = e.get("Beruf o. ä.", "")
            if b and not e.get("_beruf"):
                zaehler[b][a["id"]] += 1
    liste = sorted([[falte(b), b, sum(z.values())] for b, z in zaehler.items()])
    scherben: dict[str, dict[str, list[list]]] = defaultdict(dict)
    for b, z in zaehler.items():
        scherben[praefix2(b)][b] = sorted([[aid, n] for aid, n in z.items()])
    return liste, dict(scherben)


def baue_berufsnormindex(adressen: dict[str, dict]) -> tuple[list[list], dict[str, dict[str, list[list]]]]:
    """Suchindex nach Normbezeichnung geprüfter Zuordnungen (Spec §6.4): Liste [Schlüssel, Beruf, ohdab_id,
    Nennungen, Schreibweisen, Niveau] nach Nennungen absteigend; Scherbe praefix2(Beruf) → ohdab_id →
    [[Adress-ID, Zähler]]. Label/Schlüssel/Scherbe kommen aus der OhdAB-Normbezeichnung (`norm`), nicht aus
    dem kuratierten `beruf` — sonst hätte dieselbe Zuordnung unter verschiedenen Schreibweisen (mit
    unterschiedlich kuratiertem `beruf`) verschiedene Indexeinträge bekommen können. Nur Teil I (Review
    2026-09-29): Eigentümerzeilen mit Beruf zählen nicht, die Grundgesamtheit der Vergleichsleiste und die Zahl
    an der Pill (Themenliste) meinen dieselben Häuser."""
    zaehler: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    info: dict[str, dict] = {}
    schreibweisen: dict[str, set[str]] = defaultdict(set)
    for a in adressen.values():
        for e in a["eintraege"]:
            b = e.get("_beruf")
            if b and e.get("teil") == "I":
                zaehler[b["ohdab"]][a["id"]] += 1
                info[b["ohdab"]] = b
                schreibweisen[b["ohdab"]].add(e.get("Beruf o. ä.", ""))
    liste = sorted([[falte(info[o]["norm"]), info[o]["norm"], o, sum(z.values()), len(schreibweisen[o]), info[o]["niveau"]] for o, z in zaehler.items()],
                   key=lambda x: (-x[3], x[0]))
    scherben: dict[str, dict[str, list[list]]] = defaultdict(dict)
    for o, z in zaehler.items():
        scherben[praefix2(info[o]["norm"])][o] = sorted([[aid, n] for aid, n in z.items()])
    return liste, dict(scherben)


def baue_rubrikindex(adressen: dict[str, dict]) -> tuple[list[list], dict[str, dict[str, list[list]]]]:
    """Rubrikindex (Teil III, Kartenlink aus den Schlaglichtern 2026-09-29): Liste [Schlüssel, Rubrik, Betriebe, Branche]
    nach Betrieben absteigend, dann Schlüssel; Scherbe praefix2(Rubrik) → Rubrik → [[Adress-ID, Betriebe im Haus]].
    Derselbe Betrieb (betriebsschluessel) zählt je Rubrik nur einmal."""
    betriebe: dict[str, dict[str, set[str]]] = defaultdict(lambda: defaultdict(set))
    gruppe: dict[str, str] = {}
    for a in adressen.values():
        for e in a["eintraege"]:
            g = e.get("_gewerbe")
            if e.get("teil") == "III" and g and g.get("rubrik"):
                betriebe[g["rubrik"]][a["id"]].add(g.get("schluessel") or e.get("id", ""))
                gruppe[g["rubrik"]] = g.get("gruppe", "")
    liste = sorted([[falte(r), r, sum(len(s) for s in je.values()), gruppe[r]] for r, je in betriebe.items()], key=lambda x: (-x[2], x[0]))
    scherben: dict[str, dict[str, list[list]]] = defaultdict(dict)
    for r, je in betriebe.items():
        scherben[praefix2(r)][r] = sorted([[aid, len(s)] for aid, s in je.items()])
    return liste, dict(scherben)


def baue_eigentuemerindex(adressen: dict[str, dict]) -> tuple[list[list], dict[str, dict[str, list[list]]]]:
    """Eigentümerindex (nur geprüfte, Spec §6.4): (Liste [Schlüssel, Name, Häuser, Kategorie] nach Häusern
    absteigend, Scherbe praefix2(Name) → Name → [[Adress-ID, Zähler]]). Trägt derselbe kanonische Name in
    verschiedenen Teil-II-Zeilen verschiedene Kategorien (Kuratierungsstand uneinheitlich), zeigt der
    Index „gemischt“ statt der zuletzt gesehenen Kategorie (F5 — „last wins“ hätte das verschluckt)."""
    zaehler: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    kategorien: dict[str, set[str]] = defaultdict(set)
    for a in adressen.values():
        for e in a["eintraege"]:
            if e.get("_eigentuemer") and e.get("_identitaet"):
                zaehler[e["_eigentuemer"]][a["id"]] += 1
                kategorien[e["_eigentuemer"]].add(e["_kategorie"])
        if a.get("besitz_eigentuemer"):      # Haus aus einer Hausnummernspanne (ohne eigene Teil-II-Zeile)
            zaehler[a["besitz_eigentuemer"]][a["id"]] += 1
            kategorien[a["besitz_eigentuemer"]].add(a["besitz"])
    kategorie = {n: (k.pop() if len(k) == 1 else "gemischt") for n, k in kategorien.items()}
    liste = sorted([[falte(n), n, len(z), kategorie[n]] for n, z in zaehler.items()], key=lambda x: (-x[2], x[0]))
    scherben: dict[str, dict[str, list[list]]] = defaultdict(dict)
    for n, z in zaehler.items():
        scherben[praefix2(n)][n] = sorted([[aid, k] for aid, k in z.items()])
    return liste, dict(scherben)


# Oberkategorien je Thema mit Baum (Spec Themenbaum §6) in fester Reihenfolge; gemischt/ungeprueft stehen daneben.
OBERKATEGORIEN = {
    "besitz": [(k, BESITZ_KATEGORIEN[k]) for k in ("stadt_staat", "bergbau", "industrie", "genossenschaft_siedlung", "kirche_stiftung", "bank_versicherung", "privatperson", "sonstige")],
    "bergbau": [(k, BB_NAMEN[k]) for k in BB_RANG],
    "berufe": [(k, STELLUNGEN[k]) for k in ("arbeiter", "angestellte", "beamte", "selbstaendige", "freie_berufe", "unternehmer", "kaufleute", "ohne_erwerb", "unbestimmt")],
}


def _liste(thema: str, je_kat: dict[str, dict[str, dict]], adressen_je_kat: dict[str, int], gemischt: int, ungeprueft: int,
           handgeprueft_anteil: float | None, farbig_je_kat: dict[str, int]) -> dict:
    """je_kat: Oberkategorie → Schlüssel → dict(schluessel, name, adressen). Einträge nach Häusern absteigend, dann Name.
    adressen = Häuser mit mindestens einem Eintrag der Oberkategorie, farbig = Häuser, die die Karte in ihrer Farbe zeichnet
    (Mehrheit bzw. höchste Gruppe, alle Klassen an) — dieselbe Zählweise wie gemischt/ungeprueft (B33)."""
    ober = []
    for k, name in OBERKATEGORIEN[thema]:
        eintraege = sorted(je_kat.get(k, {}).values(), key=lambda e: (-e["adressen"], e["name"]))
        ober.append(dict(id=k, name=name, adressen=adressen_je_kat.get(k, 0), farbig=farbig_je_kat.get(k, 0), eintraege=eintraege))
    return dict(oberkategorien=ober, gemischt=gemischt, ungeprueft=ungeprueft, handgeprueft_anteil=handgeprueft_anteil)


def _normen_je_kategorie(adressen: dict[str, dict], kategorie_von) -> dict[str, dict[str, dict]]:
    """OhdAB-Schlüssel → (Häuser, Name, Nennungen je Oberkategorie); jeder Schlüssel landet in der Oberkategorie mit
    den meisten Nennungen (Review Focus 5: „Berginvalide“-Bezeichnungen hängen an der Norm Bergmann). kategorie_von(b)
    liefert die Oberkategorie eines Berufsdatensatzes oder None (zählt dann nicht)."""
    haeuser: dict[str, set[str]] = defaultdict(set)
    nennungen: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    namen: dict[str, str] = {}
    for a in adressen.values():
        for e in a["eintraege"]:
            b = e.get("_beruf")
            if e.get("teil") != "I" or not b:
                continue
            k = kategorie_von(b)
            if not k:
                continue
            o = b.get("ohdab")
            if not o:
                continue
            haeuser[o].add(a["id"])
            nennungen[o][k] += 1
            namen[o] = b.get("norm") or o
    je_kat: dict[str, dict[str, dict]] = defaultdict(dict)
    for o, je in nennungen.items():
        k = max(je.items(), key=lambda x: (x[1], x[0]))[0]
        je_kat[k][o] = dict(schluessel=f"norm:{o}", name=namen[o], adressen=len(haeuser[o]))
    return je_kat


def baue_themen_listen(adressen: dict[str, dict]) -> dict[str, dict]:
    """Klapplisten der Themen Besitz, Bergbau, Berufe (Spec Themenbaum §6): Oberkategorie → Einzelbezeichnungen mit
    Schlüssel (eig:<Name> | norm:<ohdab_id>), Name und Häuserzahl; Zahl je Oberkategorie = Häuser, die sie tragen."""
    aus: dict[str, dict] = {}
    # Besitz: Klasse je Adresse (inkl. Spannen), Eigentümer aus dem Eigentümerindex nach Kategorie
    liste, _ = baue_eigentuemerindex(adressen)
    je_kat: dict[str, dict[str, dict]] = defaultdict(dict)
    erlaubt = {k for k, _ in OBERKATEGORIEN["besitz"]}
    for _, name, haeuser, kat in liste:
        if kat not in erlaubt:   # z. B. „gemischt“ (uneinheitliche Kuratierung) — laut statt still verloren (Review 2026-09-29)
            raise ValueError(f"Themenliste Besitz: Eigentümer {name!r} hat Kategorie {kat!r} ohne Oberkategorie — kuratierung/eigentuemer.csv vereinheitlichen")
        je_kat[kat][f"eig:{name}"] = dict(schluessel=f"eig:{name}", name=name, adressen=haeuser)
    # Zahlen nur für Häuser, die das Thema zeigt (Review 2026-09-29): Besitz = Teil-II-Zeile oder belegter Besitz (n_besitz)
    je_klasse: dict[str, int] = defaultdict(int)
    for a in adressen.values():
        if a.get("besitz_quelle") or any(e.get("teil") == "II" for e in a["eintraege"]):
            je_klasse[a.get("besitz", "ungeprueft")] += 1
    # Besitz: ein Wert je Adresse — Häuser mit Klasse = Häuser in ihrer Farbe
    aus["besitz"] = _liste("besitz", je_kat, je_klasse, je_klasse.get("gemischt", 0), je_klasse.get("ungeprueft", 0), None, je_klasse)
    # Bergbau: Häuser je Gruppe = n_bb_<g> > 0; Normen je Gruppe nach den meisten Nennungen
    je_gruppe: dict[str, int] = defaultdict(int)
    hoechste: dict[str, int] = defaultdict(int)      # Farbe auf der Karte: höchste Gruppe im Haus (punkt_feature → bergbau)
    for a in adressen.values():
        z = zaehlfelder(a)
        for g in BB_RANG:
            if z.get(f"n_bb_{g}", 0) > 0:
                je_gruppe[g] += 1
        if rang_gruppe(z):
            hoechste[rang_gruppe(z)] += 1
    aus["bergbau"] = _liste("bergbau", _normen_je_kategorie(adressen, lambda b: b.get("bergbau")), je_gruppe, 0, 0, None, hoechste)
    # Berufe: Häuser je Stellung = mindestens ein geprüfter Bewohner dieser Stellung; Anteil handgeprüft nach Nennungen
    je_st: dict[str, int] = defaultdict(int)
    mehrheit: dict[str, int] = defaultdict(int)      # Farbe auf der Karte: Stellung der Mehrheit (Feld stellung)
    hand = geprueft = 0
    for a in adressen.values():
        klassen = set()
        for e in a["eintraege"]:
            b = e.get("_beruf")
            if e.get("teil") == "I" and b:
                klassen.add(b.get("stellung") or UNBESTIMMT)
                geprueft += 1
                hand += b.get("stellung_quelle") == "hand"
        for k in klassen:
            je_st[k] += 1
        mehrheit[a.get("stellung", "ungeprueft")] += 1
    gemischt = sum(1 for a in adressen.values() if a.get("stellung") == "gemischt")
    # nur Häuser mit Teil-I-Eintrag: die Kacheln des Themas tragen keine anderen (Review 2026-09-29)
    ungeprueft = sum(1 for a in adressen.values() if a.get("stellung", "ungeprueft") == "ungeprueft" and any(e.get("teil") == "I" for e in a["eintraege"]))
    anteil = round(hand / geprueft, 3) if geprueft else None
    aus["berufe"] = _liste("berufe", _normen_je_kategorie(adressen, lambda b: b.get("stellung") or UNBESTIMMT), je_st, gemischt, ungeprueft, anteil, mehrheit)
    # Häuser, die der Schalter „Vorschläge ausblenden“ wegnimmt (B35)
    aus["berufe"]["mit_vorschlag"] = sum(1 for a in adressen.values() if _stellung_vorschlaege(a))
    return aus


def baue_stadtteile(adressen: dict[str, dict]) -> list[dict]:
    """Stadtteilindex: je Stadtteil ein dict mit Name, Breitengrad (Mittel), Längengrad (Mittel), Zeilenanzahl."""
    summen: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0, 0])  # lat, lon, adressen, zeilen
    for a in adressen.values():
        if not a["stadtteil"]:
            continue
        s = summen[a["stadtteil"]]
        s[0] += a["lat"]; s[1] += a["lon"]; s[2] += 1; s[3] += len(a["eintraege"])
    return [dict(name=n, lat=round(s[0] / s[2], 5), lon=round(s[1] / s[2], 5), zeilen=s[3])
            for n, s in sorted(summen.items())]


STUFEN = ["haus", "strasse", "stadtplan", "offen"]


def _prozent(z: int, n: int) -> float:
    return round(100 * z / (n or 1), 1)


def baue_kennzahlen(eintraege: list[dict], adressen: dict[str, dict], datum: str) -> dict:
    je_teil: dict[str, int] = defaultdict(int)
    je_stufe: dict[str, int] = defaultdict(int)
    for e in eintraege:
        je_teil[e["teil"]] += 1
        s = _stufe(e) if e.get("stufe") in VERORTET else "offen"
        je_stufe[s] += 1
    n = len(eintraege) or 1
    teil_i = [e for a in adressen.values() for e in a["eintraege"] if e["teil"] == "I"]
    teil_iii = [e for a in adressen.values() for e in a["eintraege"] if e["teil"] == "III" and e.get("_gewerbe")]
    mit_beruf = [e for e in teil_i if e.get("_beruf")]
    st_hand = sum(1 for e in mit_beruf if e["_beruf"].get("stellung_quelle") == "hand" and e["_beruf"]["stellung"] != "unbestimmt")
    st_vorschlag = sum(1 for e in mit_beruf if e["_beruf"].get("stellung_quelle") == "vorschlag" and e["_beruf"]["stellung"] != "unbestimmt")
    st_unbestimmt = sum(1 for e in teil_i if not e.get("_beruf") or e["_beruf"]["stellung"] == "unbestimmt")
    gw_hand = sum(1 for e in teil_iii if e["_gewerbe"].get("quelle") == "hand")
    gw_claude = sum(1 for e in teil_iii if e["_gewerbe"].get("quelle") == "claude")
    gw_regel = sum(1 for e in teil_iii if e["_gewerbe"].get("quelle") == "vorschlag")
    besitz_geprueft = sum(1 for a in adressen.values() if a.get("besitz", "ungeprueft") != "ungeprueft")
    besitz_regel = sum(1 for a in adressen.values() if a.get("besitz_pruefung") == "regel")
    bb = [e for e in teil_i if (e.get("_beruf") or {}).get("bergbau")]
    bb_je = {g: sum(1 for e in bb if e["_beruf"]["bergbau"] == g) for g in BB_GRUPPEN}
    bb_haeuser = [a for a in adressen.values() if a.get("besitz") == "bergbau"]
    def _gesellschaft(a):
        return next((e["_eigentuemer"] for e in a["eintraege"] if e.get("teil") == "II" and e.get("_kategorie") == "bergbau" and e.get("_eigentuemer")),
                    a.get("besitz_eigentuemer") or "")
    bb_namen = [_gesellschaft(a) for a in bb_haeuser]
    return dict(eintraege_je_teil=dict(sorted(je_teil.items())),
                stufen={s: round(100 * je_stufe[s] / n, 1) for s in STUFEN},
                verortet=sum(je_stufe[s] for s in STUFEN[:3]), offen=je_stufe["offen"],
                adressen=len(adressen), stand=datum,
                # absolute Zähler für die Trichter der Schlaglichter (Kapitel 0): Zeilen je Teil und Stufe
                eintraege=len(eintraege), eintraege_I=je_teil["I"], eintraege_II=je_teil["II"], eintraege_III=je_teil["III"],
                stufe_haus=je_stufe["haus"], stufe_strasse=je_stufe["strasse"], stufe_stadtplan=je_stufe["stadtplan"], stufe_offen=je_stufe["offen"],
                besitz_geprueft=besitz_geprueft,
                besitz_spanne=sum(1 for a in adressen.values() if a.get("besitz_quelle") == "spanne"),
                besitz_nummer=sum(1 for a in adressen.values() if a.get("besitz_quelle") == "nummer"),
                besitz_regel=besitz_regel,
                besitz_hand=besitz_geprueft - besitz_regel,
                eigentuemer_geprueft=len({e["_eigentuemer"] for a in adressen.values() for e in a["eintraege"] if e.get("_eigentuemer")}),
                berufe_geprueft=round(100 * len(mit_beruf) / (len(teil_i) or 1), 1),
                berufe_schreibweisen_geprueft=len({e["Beruf o. ä."] for e in teil_i if e.get("_beruf")}),
                # Drei disjunkte Anteile (Summe 100): von Hand bestimmt, Vorschlag bestimmt, unbestimmt (auch
                # nach Handprüfung) oder ohne geprüften Beruf. Handgeprüft-unbestimmt zählte sonst doppelt.
                stellung_geprueft=_prozent(st_hand, len(teil_i)),
                stellung_vorschlag=_prozent(st_vorschlag, len(teil_i)),
                stellung_unbestimmt=_prozent(st_unbestimmt, len(teil_i)),
                teil_i_n=len(teil_i), beruf_geprueft_n=len(mit_beruf),
                stellung_bestimmt_n=st_hand + st_vorschlag, stellung_hand_n=st_hand, stellung_vorschlag_n=st_vorschlag, stellung_unbestimmt_n=st_unbestimmt,
                gewerbe_geprueft=_prozent(gw_hand, len(teil_iii)),
                gewerbe_entschieden=_prozent(gw_claude, len(teil_iii)),
                gewerbe_vorschlag=_prozent(gw_regel, len(teil_iii)),
                betriebe_n=len(teil_iii), gewerbe_hand_n=gw_hand, gewerbe_claude_n=gw_claude, gewerbe_regel_n=gw_regel,
                stadtteil_polygon=_prozent(sum(1 for a in adressen.values() if a.get("stadtteil_quelle") == "polygon"), len(adressen)),
                bergbau_n=len(bb), bergbau_belegschaft_n=bb_je["belegschaft"], bergbau_aufsicht_n=bb_je["aufsicht"],
                bergbau_leitung_n=bb_je["leitung"], bergbau_invaliden_n=bb_je["invaliden"],
                bergbau_haeuser_n=len(bb_haeuser), bergbau_gesellschaften_n=len({n for n in bb_namen if n}),
                bergbau_haeuser_ohne_name_n=sum(1 for n in bb_namen if not n))


TOP_N = 10


def _top(zaehler: dict, n: int = TOP_N) -> list:
    """Die n häufigsten Einträge eines Zählers als Listen [schlüssel…, zahl], absteigend, bei Gleichstand alphabetisch."""
    return [[*k, z] if isinstance(k, tuple) else [k, z] for k, z in sorted(zaehler.items(), key=lambda kv: (-kv[1], kv[0]))[:n]]


def _stellung_klasse(b):
    return b["stellung"] if b else "unbestimmt"


def _mehrheit(zaehler: dict) -> str:
    """Der häufigste Schlüssel eines Zählers, bei Gleichstand der alphabetisch letzte — dieselbe Regel für Layout
    (Farbe des Kreises) und Herkunft (Stellung im Pfad), damit beide dieselbe Stellung je Norm nennen."""
    return max(zaehler.items(), key=lambda kv: (kv[1], kv[0]))[0]


def _sammle_berufe(adressen: dict[str, dict], schluessel) -> dict[str, dict]:
    """Je Wert von `schluessel(_beruf)` (Stellung, Hauptgruppe, Niveau): Schreibweisen, Normen, Nennungen, Quelle, Top-Schreibweisen.
    Einträge ohne geprüften Beruf zählen bei der Stellung als `unbestimmt` (Schreibweise ohne Norm und ohne Quelle)."""
    aus: dict[str, dict] = {}
    for a in adressen.values():
        for e in a["eintraege"]:
            if e.get("teil") != "I":
                continue
            b = e.get("_beruf")
            klasse = schluessel(b) if b else None
            if klasse is None:
                continue
            k = aus.setdefault(klasse, dict(_schreib=defaultdict(int), _normen=set(), _quelle=defaultdict(int), _norm_von={}, _quelle_von={}))
            s = e.get("Beruf o. ä.", "")
            k["_schreib"][s] += 1
            if b:
                k["_normen"].add(b["ohdab"]); k["_norm_von"][s] = b["norm"]
                q = b.get("stellung_quelle", "hand") if schluessel is _stellung_klasse else "hand"
                k["_quelle"][q] += 1; k["_quelle_von"][s] = q
            else:
                k["_norm_von"][s] = ""; k["_quelle_von"][s] = ""
    out = {}
    for klasse, k in aus.items():
        out[klasse] = dict(schreibweisen=len(k["_schreib"]), normen=len(k["_normen"]), nennungen=sum(k["_schreib"].values()),
                           quelle=dict(k["_quelle"]),
                           top=[[s, n, k["_norm_von"][s], k["_quelle_von"][s]] for s, n in _top(k["_schreib"])])
    return out


def baue_herkunft(adressen: dict[str, dict]) -> dict[str, dict]:
    """Herkunftspaket (Spec 2026-09-27 Herkunftspfad §3): je Klasse und je Einzelobjekt, woher die Zahl kommt —
    Schreibweisen des Buches, Normen bzw. kanonische Namen, Quellanteile (Hand/Vorschlag/Regel/Prinzipien).
    Grundmenge sind die verorteten Einträge (Ergebnis von `gruppiere`), nicht die Kuratierungstabellen."""
    stellung = _sammle_berufe(adressen, _stellung_klasse)
    # Stellung: auch Einträge ohne geprüften Beruf, als unbestimmt (Schreibweise ohne Norm, ohne Quelle)
    unbest = stellung.setdefault("unbestimmt", dict(schreibweisen=0, normen=0, nennungen=0, quelle={}, top=[]))
    ohne: dict[str, int] = defaultdict(int)
    for a in adressen.values():
        for e in a["eintraege"]:
            if e.get("teil") == "I" and not e.get("_beruf"):
                ohne[e.get("Beruf o. ä.", "")] += 1
    if ohne:
        schreib = defaultdict(int, {t[0]: t[1] for t in unbest["top"]})
        for s, n in ohne.items(): schreib[s] += n
        vorhanden = {t[0]: (t[2], t[3]) for t in unbest["top"]}
        unbest["schreibweisen"] += len(ohne); unbest["nennungen"] += sum(ohne.values())
        unbest["top"] = [[s, n, *vorhanden.get(s, ("", ""))] for s, n in _top(schreib)]
    for k in stellung.values():
        k["quelle"] = {"hand": k["quelle"].get("hand", 0), "vorschlag": k["quelle"].get("vorschlag", 0)}
    gruppe = _sammle_berufe(adressen, lambda b: b["gruppe"] if b else None)
    niveau = _sammle_berufe(adressen, lambda b: b["niveau"] if b else None)
    for d in (gruppe, niveau):
        for k in d.values(): k["quelle"] = {"hand": k["quelle"].get("hand", 0)}

    berufe: dict[str, dict] = {}
    for a in adressen.values():
        for e in a["eintraege"]:
            b = e.get("_beruf")
            if not b or e.get("teil") != "I":
                continue
            n = berufe.setdefault(b["ohdab"], dict(norm=b["norm"], _schreib=defaultdict(int), _st=defaultdict(int), _quelle=defaultdict(int), _quelle_von={}))
            s = e.get("Beruf o. ä.", ""); q = b.get("stellung_quelle", "hand")
            n["_schreib"][s] += 1; n["_st"][b["stellung"]] += 1; n["_quelle"][q] += 1; n["_quelle_von"][s] = q
    # Stellung je Norm = Mehrheit der Nennungen (wie baue_layouts); die Quelle steht je Schreibweise, denn
    # kuratierung/berufe.csv ordnet je Schreibweise zu — eine Norm kann Hand- und Vorschlagszeilen mischen.
    berufe = {k: dict(norm=v["norm"], nennungen=sum(v["_schreib"].values()), schreibweisen_gesamt=len(v["_schreib"]),
                      schreibweisen=[[s, n, v["_quelle_von"][s]] for s, n in _top(v["_schreib"])], stellung=_mehrheit(v["_st"]),
                      quelle={"hand": v["_quelle"].get("hand", 0), "vorschlag": v["_quelle"].get("vorschlag", 0)})
              for k, v in berufe.items()}

    besitz: dict[str, dict] = {}
    eig: dict[str, dict] = {}
    for a in adressen.values():
        klasse = a.get("besitz", "ungeprueft")
        if klasse == "ungeprueft":
            continue
        k = besitz.setdefault(klasse, dict(_eig=set(), zeilen=0, haeuser=0, quelle={"hand": 0, "regel": 0}, spanne=0, nummer=0, _top=defaultdict(int), _regel=defaultdict(int)))
        k["haeuser"] += 1
        k["quelle"]["regel" if a.get("besitz_pruefung") == "regel" else "hand"] += 1
        if a.get("besitz_quelle") == "spanne": k["spanne"] += 1
        if a.get("besitz_quelle") == "nummer": k["nummer"] += 1
        # Das Haus zählt für jeden identifizierten Eigentümer einmal — wie baue_eigentuemerindex: aus den eigenen
        # Teil-II-Zeilen (dort steht besitz_eigentuemer nicht) oder aus der Übernahme per Spanne / gleicher Nummer.
        neu = lambda kat: dict(_schreib=defaultdict(int), zeilen=0, haeuser=0, spanne=0, nummer=0, kategorie=kat, identitaet=True, seite="")
        kanone: dict[str, str] = {}
        if a.get("besitz_eigentuemer"):
            kanone[a["besitz_eigentuemer"]] = klasse
        for e in a["eintraege"]:
            if e.get("teil") != "II":
                continue
            k["zeilen"] += 1
            s = e.get("Firmenname") or ", ".join(t for t in (e.get("lastname", ""), e.get("firstname", "")) if t)
            if e.get("_pruefung") == "regel":
                k["_regel"][s] += 1
            if e.get("_eigentuemer") and e.get("_identitaet"):
                kanone.setdefault(e["_eigentuemer"], e.get("_kategorie", klasse))
                x = eig.setdefault(e["_eigentuemer"], neu(e.get("_kategorie", klasse)))
                x["zeilen"] += 1; x["_schreib"][s] += 1
                if not x["seite"]: x["seite"] = e.get("page", "")
        for kanon, kat in kanone.items():
            k["_eig"].add(kanon); k["_top"][kanon] += 1
            x = eig.setdefault(kanon, neu(kat))
            x["haeuser"] += 1
            if a.get("besitz_quelle") == "spanne": x["spanne"] += 1
            if a.get("besitz_quelle") == "nummer": x["nummer"] += 1
    besitz = {kl: dict(eigentuemer=len(k["_eig"]), zeilen=k["zeilen"], haeuser=k["haeuser"], quelle=k["quelle"], spanne=k["spanne"], nummer=k["nummer"],
                       top=_top(k["_top"]), **({"regel_beispiele": _top(k["_regel"], 5)} if kl == "privatperson" else {}))
              for kl, k in besitz.items()}
    eigentuemer = {kanon: dict(schreibweisen=_top(x["_schreib"]), schreibweisen_gesamt=len(x["_schreib"]), zeilen=x["zeilen"], haeuser=x["haeuser"],
                               spanne=x["spanne"], nummer=x["nummer"], kategorie=x["kategorie"], identitaet=x["identitaet"], seite=x["seite"])
                   for kanon, x in eig.items()}

    gewerbe: dict[str, dict] = {}
    rubriken: dict[str, dict] = {}
    betriebe: set[tuple[str, str]] = set()
    for a in adressen.values():
        for e in a["eintraege"]:
            g = e.get("_gewerbe")
            if not g or e.get("teil") != "III":
                continue
            if (g["schluessel"], g["rubrik"]) in betriebe:      # je Rubrik zählt ein Betrieb einmal (wie baue_layouts, Ebenen)
                continue
            betriebe.add((g["schluessel"], g["rubrik"]))
            k = gewerbe.setdefault(g["gruppe"], dict(_rub=defaultdict(int), quelle={"hand": 0, "claude": 0, "vorschlag": 0}, _art={}, _quelle={}))
            k["_rub"][g["rubrik"]] += 1
            k["quelle"][g["quelle"]] = k["quelle"].get(g["quelle"], 0) + 1
            k["_art"][g["rubrik"]] = g["art"]; k["_quelle"][g["rubrik"]] = g["quelle"]
            r = rubriken.setdefault(g["rubrik"], dict(betriebe=0, gruppe=g["gruppe"], art=g["art"], quelle=g["quelle"]))
            r["betriebe"] += 1
    gewerbe = {gr: dict(rubriken=len(k["_rub"]), betriebe=sum(k["_rub"].values()), quelle=k["quelle"],
                        top=[[r, n, k["_art"][r], k["_quelle"][r]] for r, n in _top(k["_rub"])])
               for gr, k in gewerbe.items()}
    return dict(stellung=stellung, gruppe=gruppe, niveau=niveau, berufe=berufe, besitz=besitz, eigentuemer=eigentuemer, gewerbe=gewerbe, rubriken=rubriken)


def baue_layouts(adressen: dict[str, dict]) -> dict[str, dict]:
    """Vorberechnete Bubble-Layouts (Spec §5.4): Berufsnormen (Gruppenpackung nach Berufsgruppe + Beeswarm nach Niveau),
    identifizierte Eigentümer (Packung nach Klasse), Gewerberubriken (Packung nach Gruppe). Stellung und Gruppe je Norm =
    Mehrheit über die Einträge (Nennungen), damit ein Item nur eine Farbe trägt; „unbestimmt“ zählt mit."""
    normen: dict[str, dict] = {}
    st: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    eig: dict[str, dict] = {}
    rub: dict[str, dict] = {}
    betriebe: set[tuple[str, str]] = set()
    for a in adressen.values():
        for e in a["eintraege"]:
            b = e.get("_beruf")
            if b and e["teil"] == "I":
                n = normen.setdefault(b["ohdab"], dict(id=b["ohdab"], norm=b["norm"], n=0, niveau=b["niveau"], gruppe=b["gruppe"]))
                n["n"] += 1
                st[b["ohdab"]][b["stellung"]] += 1
            if e.get("_eigentuemer") and e.get("_identitaet"):
                x = eig.setdefault(e["_eigentuemer"], dict(id=e["_eigentuemer"], n=0, gruppe=e["_kategorie"], haeuser=set()))
                x["haeuser"].add(a["id"])
            g = e.get("_gewerbe")
            if g and (g["schluessel"], g["rubrik"]) not in betriebe:      # je Rubrik zählt ein Betrieb einmal
                betriebe.add((g["schluessel"], g["rubrik"]))
                r = rub.setdefault(g["rubrik"], dict(id=g["rubrik"], n=0, gruppe=g["gruppe"], art=g["art"]))
                r["n"] += 1
        if a.get("besitz_eigentuemer"):      # Haus aus einer Hausnummernspanne zählt zur Fläche des Eigentümers
            x = eig.setdefault(a["besitz_eigentuemer"], dict(id=a["besitz_eigentuemer"], n=0, gruppe=a["besitz"], haeuser=set()))
            x["haeuser"].add(a["id"])
    for x in eig.values():
        x["n"] = len(x.pop("haeuser"))
    for n in normen.values():
        n["stellung"] = _mehrheit(st[n["id"]])

    def layout(kreise: list[dict]) -> dict:
        kreise = sorted(kreise, key=lambda k: (-k["n"], k["id"]))
        mx = max((k["n"] for k in kreise), default=0)
        for k in kreise:
            k["r"] = radius(k["n"], mx)
        gepackt, huellen = packe_gruppen(kreise) if kreise else ([], [])
        return dict(kreise=gepackt, gruppen=huellen)

    berufe = layout(list(normen.values()))
    niveaus = [*NIVEAUS_REIHE, "unsicher"]
    bees = {k["id"]: k for k in beeswarm([dict(id=k["id"], r=k["r"], spalte=k["niveau"] if k["niveau"] in niveaus else "keins")
                                          for k in berufe["kreise"]], niveaus)}
    for k in berufe["kreise"]:
        k["niveau_xy"] = dict(x=bees[k["id"]]["x"], y=bees[k["id"]]["y"])
    berufe["niveaus"] = niveaus
    return dict(berufe=berufe, eigentuemer=layout(list(eig.values())), gewerbe=layout(list(rub.values())))


def baue_bergbau_punkte(adressen: dict[str, dict]) -> dict:
    """Kapiteldaten des Bergbau-Kapitels (Spec 2026-09-28 §2.4): je Gruppe ein Kreis je Hexfeld mit Packung
    (gesammelter Zustand) und Lage (verteilter Zustand); dazu alle geprüften Häuser der Klasse Bergbau mit
    ihrer Gesellschaft. Radius ∝ sqrt(n / maxn), ein Maßstab über alle Gruppen (max 9, min 1.2)."""
    from pipeline.lib.bergbau import GRUPPEN as BB, NAMEN
    from pipeline.lib.ebenen import _lonlat, hex_id, hex_mitte, hex_zelle
    je_feld: dict[str, dict[str, int]] = {g: defaultdict(int) for g in BB}
    haeuser: list[dict] = []
    gesellschaften: dict[str, dict] = {}
    for a in adressen.values():
        hid = hex_id(*hex_zelle(a["lat"], a["lon"]))
        for e in a["eintraege"]:
            g = (e.get("_beruf") or {}).get("bergbau") if e.get("teil") == "I" else None
            if g:
                je_feld[g][hid] += 1
        # Häuser der Werkseigentümer (Bergbau und, für das Kapitel Werkswohnungen, Industrie); `kl` = Besitzklasse,
        # die Punktkarte wählt per ansicht.filter.besitz (ohne Angabe: nur Bergbau wie im Bergbau-Kapitel).
        if a.get("besitz") in ("bergbau", "industrie"):
            kl = a["besitz"]
            name = next((e["_eigentuemer"] for e in a["eintraege"] if e.get("teil") == "II" and e.get("_kategorie") == kl and e.get("_eigentuemer")),
                        a.get("besitz_eigentuemer") or "")
            eid = falte(name).replace(" ", "_") if name else "unbekannt"
            haeuser.append(dict(id=a["id"], lon=round(a["lon"], 5), lat=round(a["lat"], 5), eig=eid, kl=kl, stufe=a.get("stufe", "haus")))   # 5 Stellen ≈ 1 m
            if kl != "bergbau":
                continue
            x = gesellschaften.setdefault(eid, dict(id=eid, name=name or "unbekannter Bergbau-Eigentümer", haeuser=0))
            x["haeuser"] += 1
    maxn = max((n for z in je_feld.values() for n in z.values()), default=0)

    def r_von(n: int) -> float:
        return max(1.2, round(9.0 * math.sqrt(n / maxn), 3)) if maxn else 1.2

    hexe: dict[str, list[dict]] = {}
    for g in BB:
        kreise = []
        for hid, n in je_feld[g].items():
            q, r = (int(v) for v in hid.split("_"))
            lon, lat = _lonlat(*hex_mitte(q, r))
            kreise.append(dict(id=hid, lon=lon, lat=lat, n=n, r=r_von(n)))
        kreise.sort(key=lambda k: (-k["n"], k["id"]))
        hexe[g] = packe_kreise(kreise, abstand=0.6) if kreise else []
    gruppen = [dict(id=g, name=NAMEN[g], n=sum(je_feld[g].values()), felder=len(je_feld[g])) for g in BB]
    return dict(gruppen=gruppen, hex=hexe, haeuser=haeuser,
                gesellschaften=sorted(gesellschaften.values(), key=lambda x: (-x["haeuser"], x["id"])), maxn=maxn)


def zechen_geojson(zeilen: list[dict]) -> dict:
    """`aktiv_1936` kommt aus dem kuratierten `status_1936` (werkzeuge/zechen_abgleich.py: Wikipedia-Liste,
    Artikel-Infobox und Stadtplan 1935 müssen übereinstimmen); „unklar“ und „stillgelegt“ sind nicht aktiv.
    Zusätzlich muss der Betrieb 1936 belegt sein: Huske-Chronik (`huske_status` = aktiv) oder Handprüfung
    (`status_geprueft` = ja). Fehlt beides, wird `status_1936` als „unsicher“ ausgewiesen und die Zeche
    nicht gezeigt (Precision first).
    Betriebsjahre: die des Artikels, ersatzweise die der Liste; `jahre_widerspruch`, wenn beide bekannt
    sind und abweichen; `jahre_unbekannt`, wenn keine Quelle beide Jahre nennt (Precision first)."""
    features = []
    for z in zeilen:
        if not z.get("lat") or not z.get("lon"):
            continue
        liste = (z.get("betrieb_von") or "", z.get("betrieb_bis") or "")
        artikel = (z.get("artikel_von") or "", z.get("artikel_bis") or "")
        von, bis = artikel if all(artikel) else liste
        jahre_unbekannt = not von or not bis
        jahre_widerspruch = all(artikel) and all(liste) and artikel != liste
        status = z.get("status_1936", "unklar")
        belegt = z.get("huske_status") == "aktiv" or z.get("status_geprueft") == "ja"
        if status == "aktiv" and not belegt:
            status = "unsicher"
        features.append({"type": "Feature",
                         "geometry": {"type": "Point", "coordinates": [float(z["lon"]), float(z["lat"])]},
                         "properties": dict(name=z["name"], stadtteil=z.get("stadtteil", ""),
                                            betrieb_von=von, betrieb_bis=bis,
                                            liste_von=liste[0], liste_bis=liste[1],
                                            plan_1935=z.get("plan_1935", ""),
                                            quelle=z.get("quelle", ""), status_1936=status,
                                            aktiv_1936=status == "aktiv",
                                            jahre_unbekannt=jahre_unbekannt, jahre_widerspruch=jahre_widerspruch)})
    return {"type": "FeatureCollection", "features": features}


def strassen_features(strassen: list[dict], linien: dict[str, list]) -> list[dict]:
    """Nur heutige Straßen (fünfstellige schl_nr) mit OSM-Linie; Feature-id = int(schl_nr) für feature-state."""
    out = []
    for s in strassen:
        if not (len(s["id"]) == 5 and s["id"].isdigit()) or s["name"] not in linien:
            continue
        out.append({"type": "Feature", "id": int(s["id"]), "geometry": {"type": "MultiLineString", "coordinates": linien[s["name"]]},
                    "properties": {"id": s["id"], "name": s["name"], "stadtteil": s.get("stadtteil", "")}})
    return out


def hex_features(hexe: list[dict]) -> list[dict]:
    out = []
    for h in hexe:
        q, r = (int(x) for x in h["id"].split("_"))
        out.append({"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [hex_polygon(q, r)]}, "properties": {"id": h["id"]}})
    return out


def tippecanoe_befehl(ausgabe: Path, pmtiles: Path) -> list[str]:
    return ["tippecanoe", "-o", str(pmtiles), "--force", "--minimum-zoom=9", "--maximum-zoom=15", "--drop-densest-as-needed",
            "--extend-zooms-if-still-dropping", "--no-feature-limit", "--no-tile-size-limit", "--quiet",
            "-L", f"adressen:{ausgabe / 'adressen.geojson'}", "-L", f"strassen:{ausgabe / 'strassen.geojson'}", "-L", f"hex:{ausgabe / 'hex.geojson'}"]


def _json(pfad: Path, daten) -> None:
    pfad.parent.mkdir(parents=True, exist_ok=True)
    pfad.write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def faksimile_tabelle(zeilen: list[dict]) -> dict[str, int]:
    """Seite (I-333) → Bildnummer im DigiBib-Viewer, aus kuratierung/faksimile_seiten.csv."""
    return {z["seite"]: int(z["bild"]) for z in zeilen if z.get("seite") and z.get("bild")}


def _beispiel(a: dict, e: dict) -> dict:
    """Ein Beispielkärtchen der Startseite: Titel (Person bzw. Firma/Eigentümer) und Zeile (Rolle · Adresse wie im Buch)."""
    k = eintrag_kurz(e, e["_merkmale"])
    # Teil II: Firmenname trägt den Eigentümer (Körperschaft), eigentuemer die Rolle („Eigentümer“/„Verwalter“)
    person = ", ".join(x for x in (k["name"], k["vorname"]) if x)
    titel = (k["firma"] or person) if k["teil"] in ("II", "III") else person
    rolle = (k["eigentuemer"] or "Eigentümer") if k["teil"] == "II" else ", ".join(x for x in (k["beruf"], k["stand"]) if x)
    if k["teil"] == "III" and k["rubrik"]:
        # Gewerbe: das Firmenfeld endet auf „, <Rubrik>“ (wie firmaOhneRubrik in popup.js) — Rubrik als Zeile, nicht doppelt
        suffix = f", {k['rubrik']}"
        titel = (k["firma"][: -len(suffix)] if k["firma"].endswith(suffix) else k["firma"]) or person
        rolle = k["rubrik"]
    return dict(id=a["id"], e=k["id"], teil=k["teil"], lat=a["lat"], lon=a["lon"], titel=titel,
                untertitel=" · ".join(x for x in (rolle, e.get("_schreibung") or a["historisch"]) if x))


def startseite_beispiele(zeilen: list[dict], adressen: dict[str, dict], haus_ids: dict[str, str] | None = None) -> list[dict]:
    """Beispielpunkte der Startseite aus kuratierung/startseite_beispiele.csv (adress_id, eintrag_id):
    nur hausgenau verortete Adressen, Reihenfolge wie in der Tabelle; unbekannte IDs fallen weg
    (Precision first — kein Beispiel ohne belastbaren Punkt). Eine Adress-ID eines zusammengeführten Hauses
    führt über haus_ids zum Haus (B37)."""
    beispiele = []
    haus_ids = haus_ids or {}
    for z in zeilen:
        aid = z.get("adress_id", "")
        a = adressen.get(haus_ids.get(aid, aid))
        if not a or a["stufe"] != "haus":
            continue
        e = next((x for x in a["eintraege"] if x["id"] == z.get("eintrag_id")), None)
        if e is None:
            continue
        beispiele.append(_beispiel(a, e))
    return beispiele


# Ausschnitt des Startbilds site/bilder/startplan-1935-*.{webp,jpg} in EPSG:3857 (xmin, ymin, xmax, ymax);
# derselbe Wert steht als STARTPLAN.bbox3857 in site/js/konfig.js.
STARTPLAN_BBOX = (778322.27, 6701033.35, 782822.27, 6704033.35)


def merkator(lon: float, lat: float) -> tuple[float, float]:
    """WGS84 → Web-Mercator (EPSG:3857), Meter."""
    return lon * 20037508.34 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137


def startseite_auswahl(adressen: dict[str, dict], bbox: tuple[float, float, float, float] = STARTPLAN_BBOX,
                       raster: tuple[int, int] = (16, 10)) -> list[dict]:
    """Räumlich gestreute Beispiele für die Kärtchen der Startseite (Notiz 2026-12-09): nur hausgenau verortete
    Häuser im Planausschnitt; je Rasterfeld höchstens ein Einwohner (Teil I, Beruf von Hand geprüft) und ein
    Betrieb (Teil III mit Firmenname). Die Wahl im Feld ist fest (kleinster SHA-1 der Eintrags-ID), damit jeder
    Export dieselben Beispiele liefert; der Zufall der Reihenfolge entsteht erst im Browser."""
    x0, y0, x1, y1 = bbox
    felder: dict[tuple[int, int, str], tuple[str, dict, dict]] = {}
    for a in adressen.values():
        if a["stufe"] != "haus":
            continue
        x, y = merkator(a["lon"], a["lat"])
        if not (x0 <= x < x1 and y0 <= y < y1):
            continue
        fx, fy = int((x - x0) / (x1 - x0) * raster[0]), int((y1 - y) / (y1 - y0) * raster[1])
        for e in a["eintraege"]:
            b = e.get("_beruf") or {}
            if e["teil"] == "I" and e.get("Beruf o. ä.") and b.get("stellung_quelle") == "hand":
                art = "I"
            elif e["teil"] == "III" and e.get("Firmenname"):
                art = "III"
            else:
                continue
            h = hashlib.sha1(e["id"].encode()).hexdigest()
            if (fx, fy, art) not in felder or h < felder[(fx, fy, art)][0]:
                felder[(fx, fy, art)] = (h, a, e)
    return [_beispiel(a, e) for _, (_, a, e) in sorted(felder.items())]


FELDER_IMMER = ["id", "stufe", "stadtteil", "n_I", "n_II", "n_III"]


def thema_felder(thema: dict) -> list[str]:
    """Felder je Punkt in der Kacheldatei eines Themas (Spec Themenkacheln §2): Filterfelder der Karte,
    Farbfeld bzw. Merkmalsfeld, Schalterfelder — sonst nichts."""
    felder = list(FELDER_IMMER)
    f = thema.get("farbe") or {}
    fi = thema.get("filter") or {}
    if f.get("art") == "kategorien" and f.get("feld"):
        felder.append(f["feld"])
    merkmal = f.get("merkmal") or fi.get("merkmal")
    if merkmal:
        felder.append(f"m_{merkmal}")
    if fi.get("praesenz"):    # Präsenzfeld (Thema Besitz: n_besitz, auch ohne Teil-II-Zeile)
        felder.insert(len(FELDER_IMMER), fi["praesenz"])
    if (thema.get("vorschlag") or {}).get("feld"):    # Schalter „Vorschläge ausblenden“ (B35)
        felder.append(thema["vorschlag"]["feld"])
    s = thema.get("schalter") or {}
    if s.get("praefix"):    # Zähl-Schalter (Bergbau); Feld-Schalter (schalter.feld) brauchen nur das Farbfeld
        felder += [f"{s['praefix']}{k}" for k in s.get("klassen", [])]
    return felder


def thema_adressen(thema: dict, features: list[dict]) -> list[dict]:
    """Adresspunkte, die ein Thema betrifft: Summe der Themen-Ebenen > 0, bei Merkmal m_<merkmal> > 0,
    bei Zähl-Schaltern (praefix) mindestens ein Schalterfeld > 0, bei Feld-Schaltern (feld) Feldwert in den Klassen.
    Ein Präsenzfeld (filter.praesenz > 0) genügt statt der Ebenen-Summe (Spannen-Häuser ohne Teil-II-Zeile)."""
    fi = thema.get("filter") or {}
    ebenen = fi.get("ebenen") or ["I", "II", "III"]
    praesenz = fi.get("praesenz")
    merkmal = (thema.get("farbe") or {}).get("merkmal") or fi.get("merkmal")
    s = thema.get("schalter") or {}
    schalter = [f"{s['praefix']}{k}" for k in s.get("klassen", [])] if s.get("praefix") else []
    feldwerte = set(s.get("klassen", [])) if s.get("feld") else None
    aus = []
    for ft in features:
        p = ft["properties"]
        if sum(p.get(f"n_{e}", 0) or 0 for e in ebenen) <= 0 and not (praesenz and (p.get(praesenz, 0) or 0) > 0):
            continue
        if merkmal and not (p.get(f"m_{merkmal}", 0) or 0) > 0:
            continue
        if schalter and not any((p.get(k, 0) or 0) > 0 for k in schalter):
            continue
        if feldwerte is not None and p.get(s["feld"]) not in feldwerte:
            continue
        aus.append(ft)
    return aus


def thema_geojson(thema: dict, features: list[dict]) -> dict:
    """FeatureCollection der Themenkacheln: nur Treffer-Adressen, nur die Themenfelder. Ein Thema ohne
    Treffer ist ein Fehler — sonst zeigte die Karte still nichts."""
    felder = thema_felder(thema)
    treffer = thema_adressen(thema, features)
    if not treffer:
        raise ValueError(f"Thema '{thema.get('id')}': keine Adresse trägt seine Felder {felder[len(FELDER_IMMER):]}")
    aus = [{"type": "Feature", "geometry": ft["geometry"],
            "properties": {k: ft["properties"][k] for k in felder if k in ft["properties"]}} for ft in treffer]
    return {"type": "FeatureCollection", "features": aus}


def tippecanoe_thema_befehl(geojson: Path, pmtiles: Path) -> list[str]:
    return ["tippecanoe", "-o", str(pmtiles), "--force", "--minimum-zoom=9", "--maximum-zoom=15", "-r1",
            "--no-feature-limit", "--no-tile-size-limit", "--quiet", "-L", f"adressen:{geojson}"]


def schreibe_themen(quelle: Path, ausgabe: Path, features: list[dict] | None = None, kacheln: bool = False) -> list[dict]:
    """Kopiert die Thema-Definitionen aus kuratierung/themen/*.json nach ausgabe/themen/ und schreibt dort
    index.json (id, titel, freigegeben, kacheln). Mit `features` (Adresspunkte aus punkt_feature) und
    `kacheln=True` entsteht je freigegebenem Thema ausgabe/themen/<id>.pmtiles (Spec Themenkacheln §2); das
    GeoJSON dazu ist ein Zwischenstand im Tempverzeichnis."""
    index = []
    for pfad in sorted(Path(quelle).glob("*.json")):
        t = json.loads(pfad.read_text(encoding="utf-8"))
        _json(ausgabe / "themen" / pfad.name, t)
        frei = bool(t.get("freigegeben"))
        mit_kacheln = False
        if frei and features is not None and kacheln:
            # Zwischenstand im Tempverzeichnis: site/daten/ geht mit dem Deploy nach außen, das GeoJSON nicht.
            with tempfile.TemporaryDirectory() as tmp:
                geo = Path(tmp) / f"{t['id']}.geojson"
                _json(geo, thema_geojson(t, features))
                subprocess.run(tippecanoe_thema_befehl(geo, ausgabe / "themen" / f"{t['id']}.pmtiles"), check=True)
            mit_kacheln = True
        index.append(dict(id=t["id"], titel=t.get("titel", ""), freigegeben=frei, kacheln=mit_kacheln))
    _json(ausgabe / "themen" / "index.json", index)
    return index


def schreibe_paket(ausgabe: Path, eintraege: list[dict], regeln: list[Regel], zechen: list[dict],
                   datum: str, kacheln: bool = True, faksimile: list[dict] | None = None,
                   beispiele: list[dict] | None = None, themen: Path | None = None,
                   eigentuemer: list[dict] | None = None, berufe: list[dict] | None = None,
                   ohdab: dict[str, dict] | None = None, hauptgruppen: list[dict] | None = None,
                   gewerbe: list[dict] | None = None, osm_linien: dict | None = None,
                   stadtteile: "Stadtteile | None" = None, perspektiven: Path | None = None,
                   bergbau: list[dict] | None = None, haus_ids: dict[str, str] | None = None,
                   offen_pfad: Path | None = None, personen_normdaten: list[dict] | None = None,
                   stolpersteine: list[dict] | None = None, stolpersteine_personen: list[dict] | None = None) -> dict:
    """Schreibt das komplette Datenpaket nach `ausgabe` (site/daten) und gibt die Kennzahlen zurück.
    `haus_ids`: adress_id → haus_id (pipeline.lib.haeuser, B37); alles, was Häuser bildet oder zählt, rechnet damit."""
    ausgabe = Path(ausgabe)
    hg = lade_hauptgruppen(hauptgruppen or [])
    if ohdab:
        fehlt = fehlende_bezeichnungen(ohdab, hg)
        if fehlt:
            raise ValueError(f"kuratierung/hauptgruppen.csv: Bezeichnung fehlt für {sorted(fehlt)}")
    _json(ausgabe / "hauptgruppen.json", {k: dict(bezeichnung=v["bezeichnung"], kurz=v["kurz"], bereich=v["bereich"]) for k, v in hg.items()})
    _json(ausgabe / "faksimile.json", faksimile_tabelle(faksimile or []))
    bb_tabelle = lade_bergbau(bergbau or [])
    if bb_tabelle and berufe:
        fehlt = pruefe_gegen_berufe(bb_tabelle, berufe)
        if fehlt:
            raise ValueError(f"kuratierung/merkmale/bergbau.csv: Norm nicht in berufe.csv: {fehlt}")
    adressen = gruppiere(eintraege, regeln, lade_kuratierung(eigentuemer or []),
                         berufe=lade_berufe(berufe or []), ohdab=ohdab or {}, gewerbe=lade_gewerbe(gewerbe or []),
                         stadtteile=stadtteile, bergbau=bb_tabelle, haus_ids=haus_ids)
    # Stolpersteine (Entscheidung 2026-12-10): Steine vor dem Haus nach Adresse, Personen nur von Hand bestätigt.
    st_kennzahlen: dict = {}
    if stolpersteine:
        st_inhalt, st_zahl, st_kennzahlen = stolpersteine_paket(stolpersteine, stolpersteine_personen or [], adressen)
        for aid, n in st_zahl.items():
            adressen[aid]["_stolpersteine"] = n
        _json(ausgabe / "stolpersteine.json", st_inhalt)
    # Kuratierte Beispiele zuerst (kuratiert: true), dann die gestreute Auswahl ohne Dubletten (Kärtchen der Startseite).
    kuratiert = [dict(b, kuratiert=True) for b in startseite_beispiele(beispiele or [], adressen, haus_ids)]
    schon = {(b["id"], b["e"]) for b in kuratiert}
    _json(ausgabe / "startseite.json", kuratiert + [b for b in startseite_auswahl(adressen) if (b["id"], b["e"]) not in schon])
    geo = {"type": "FeatureCollection", "features": [punkt_feature(a) for a in adressen.values()]}
    _json(ausgabe / "adressen.geojson", geo)
    if themen is not None:
        schreibe_themen(themen, ausgabe, features=geo["features"], kacheln=kacheln)
    strassen_agg = aggregiere(adressen, "strasse")
    sf = strassen_features(strassen_agg, osm_linien or {})
    _json(ausgabe / "strassen.geojson", {"type": "FeatureCollection", "features": sf})
    _json(ausgabe / "hex.geojson", {"type": "FeatureCollection", "features": hex_features(aggregiere(adressen, "hex"))})
    if stadtteile:
        _json(ausgabe / "stadtteile.geojson", stadtteile.geojson())
    if kacheln:
        subprocess.run(tippecanoe_befehl(ausgabe, ausgabe / "adressen.pmtiles"), check=True)
    # Personen Stufe 1 (Regeln A und B): Verweise in die Hausscherben, offene Fälle für die Handprüfung nach build/.
    personen, personen_n, personen_offen = verknuepfe_alle(adressen)
    if offen_pfad is not None:
        schreib_csv(offen_pfad, personen_offen, OFFEN_FELDER)
    nd = normdaten_export(personen_normdaten or [])
    haus_scherben = baue_scherben(adressen, haus_ids, personen, nd)
    for name, inhalt in haus_scherben.items():
        _json(ausgabe / "haus" / f"{name}.json", inhalt)
    adress_scherben = baue_adressscherben(adressen)
    for name, inhalt in adress_scherben.items():
        _json(ausgabe / "adressen" / f"{name}.json", inhalt)
    # Haustabelle für die Karte mit Mehrfachauswahl (karte.html): dieselben Eigenschaften, alle Häuser in zwei Dateien.
    schreibe_haustabelle(ausgabe, {aid: p for inhalt in adress_scherben.values() for aid, p in inhalt.items()})
    # Eintragstabelle für die Auswertung (auswertung.html): dieselben Einträge wie in den Hausscherben, mit den genauen
    # Betriebsschlüsseln. Zählt sie anders als die Haustabelle, bricht der Export ab (eine Zählregel für Karte und Auswertung).
    schreibe_eintragstabelle(ausgabe, {aid: es for inhalt in haus_scherben.values() for aid, es in inhalt.items() if isinstance(es, list)}, bb_tabelle,
                             betriebe={e["id"]: e["_gewerbe"]["schluessel"] for a in adressen.values() for e in a["eintraege"] if e.get("_gewerbe")})
    for name, inhalt in baue_adressen_kurz(adressen).items():
        _json(ausgabe / "adressen_kurz" / f"{name}.json", inhalt)
    _json(ausgabe / "stapel.json", baue_stapel(adressen))
    for name, zeilen in baue_namensindex(adressen).items():
        _json(ausgabe / "suche" / "namen" / f"{name}.json", zeilen)
    for name, inhalt in baue_namen_orte(adressen).items():
        _json(ausgabe / "suche" / "namen_orte" / f"{name}.json", inhalt)
    for name, zeilen in baue_firmenindex(adressen).items():
        _json(ausgabe / "suche" / "firmen" / f"{name}.json", zeilen)
    _json(ausgabe / "suche" / "strassen.json", baue_strassenindex(adressen))
    for name, inhalt in baue_strassenscherben(adressen).items():
        _json(ausgabe / "suche" / "strassen" / f"{name}.json", inhalt)
    liste, scherben = baue_berufsindex(adressen)
    _json(ausgabe / "suche" / "berufe.json", liste)
    for name, inhalt in scherben.items():
        _json(ausgabe / "suche" / "berufe" / f"{name}.json", inhalt)
    liste, scherben = baue_berufsnormindex(adressen)
    _json(ausgabe / "suche" / "berufe_norm.json", liste)
    for name, inhalt in scherben.items():
        _json(ausgabe / "suche" / "berufe_norm" / f"{name}.json", inhalt)
    liste, scherben = baue_eigentuemerindex(adressen)
    _json(ausgabe / "suche" / "eigentuemer.json", liste)
    for name, inhalt in scherben.items():
        _json(ausgabe / "suche" / "eigentuemer" / f"{name}.json", inhalt)
    # Zusatz zur Haustabelle: Adressen von 1936, benannte Eigentümer je Haus, Buchseiten abgeleiteter Eigentümer.
    punkte_alle = {aid: p for inhalt in adress_scherben.values() for aid, p in inhalt.items()}
    haeuser_alle = {aid: es for inhalt in haus_scherben.values() for aid, es in inhalt.items() if isinstance(es, list)}
    seiten = belege(punkte_alle, belegseiten_spannen(hausnummernspannen(eintraege, lade_kuratierung(eigentuemer or []))),
                    belegseiten_nummer(punkte_alle, haeuser_alle))
    ids = sorted(i for i, p in punkte_alle.items() if p.get("lat") is not None and p.get("lon") is not None)
    schreibe_hauszusatz(ausgabe, baue_hauszusatz(ids, punkte_alle, liste, scherben, seiten))
    liste, scherben = baue_rubrikindex(adressen)
    _json(ausgabe / "suche" / "rubriken.json", liste)
    for name, inhalt in scherben.items():
        _json(ausgabe / "suche" / "rubriken" / f"{name}.json", inhalt)
    _json(ausgabe / "suche" / "stadtteile.json", baue_stadtteile(adressen))
    for name, inhalt in baue_themen_listen(adressen).items():
        _json(ausgabe / "themen" / f"{name}_liste.json", inhalt)
    _json(ausgabe / "zechen.geojson", zechen_geojson(zechen))
    _EBENEN_DATEI = {"strasse": "strassen", "stadtteil": "stadtteile", "hex": "hex", "eigentuemer": "eigentuemer"}
    for ebene in EBENEN:
        _json(ausgabe / "ebenen" / f"{_EBENEN_DATEI[ebene]}.json", aggregiere(adressen, ebene))
    for name, inhalt in baue_layouts(adressen).items():
        _json(ausgabe / "layout" / f"{name}.json", inhalt)
    punkte = baue_bergbau_punkte(adressen)
    _json(ausgabe / "perspektiven" / "bergbau_punkte.json", punkte)
    for name, inhalt in baue_herkunft(adressen).items():
        _json(ausgabe / "herkunft" / f"{name}.json", inhalt)
    kennzahlen = baue_kennzahlen(eintraege, adressen, datum)
    kennzahlen["strassen_mit_linie"] = len(sf)
    # Personen Stufe 1: sichere Paare je Regel (A Eigentümer ⇄ Einwohner, B Gewerbe ⇄ Einwohner), offene Fälle
    kennzahlen.update(personen_a=personen_n["A"], personen_b=personen_n["B"], personen_offen=personen_n["offen"],
                      personen_normdaten=len(nd))
    kennzahlen.update(st_kennzahlen)
    _json(ausgabe / "kennzahlen.json", kennzahlen)
    if perspektiven is not None:
        # Gruppenfarben der Themenklassen kommen aus den Kartenthemen (eine Quelle für Karte und Schlaglichter).
        farben = themen_farben(themen if themen is not None else Path(perspektiven).parent / "themen")
        ks = lade_kapitel(perspektiven, themen)
        for k in ks:
            fehler = (pruefe_kapitel(k) + pruefe_kennzahlen_bezug(k, kennzahlen) + pruefe_punkte_bezug(k, punkte)
                      + pruefe_themenfarben(k, farben))
            if fehler:
                raise ValueError("kuratierung/perspektiven: " + "; ".join(fehler))
        fehler = pruefe_datenbasis_bezug(ks)
        if fehler:
            raise ValueError("kuratierung/perspektiven: " + "; ".join(fehler))
        _json(ausgabe / "perspektiven" / "index.json", kapitel_index(ks))
        for k in ks:
            _json(ausgabe / "perspektiven" / f"{k['id']}.json", k)
    return kennzahlen
