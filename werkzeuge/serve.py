"""Kleiner Server für Kontrollkarte und Prüfwerkzeug.

    python3 werkzeuge/serve.py [port]   → http://localhost:8765/werkzeuge/pruefung.html

Liefert das Projektverzeichnis statisch aus und nimmt entgegen:

- POST /speichern/stichprobe_<name>.csv — die geprüfte Stichprobe als JSON ({"zeilen": [...]}).
  Geschrieben wird docs/stichprobe_<name>.csv mit den Spalten aus werkzeuge/stichprobe.py;
  `urteil` muss leer oder aus dem Vokabular von docs/stichprobe.md sein, sonst 400.
- POST /kuratierung/strassen_1935.csv — eine Zeile ({"zeile": {...}}) für die Punkte vom
  Stadtplan 1935; ersetzt eine vorhandene Zeile mit gleichem (strasse_roh_norm, vorort).
- POST /kuratierung/strassen_zuordnung.csv — eine Zeile für die Straßenzuordnung; ersetzt eine
  vorhandene Zeile mit gleichem (strasse_roh_norm, vorort, hausnr_von, hausnr_bis). Mit
  {"loesche_stadtplan": true} wird die Stadtplan-Zeile desselben Schlüssels entfernt.
  Mit {"loeschen": true} entfernt jeder der beiden Endpunkte die Zeile mit dem Schlüssel der
  übergebenen Zeile (Rücknahme einer Sichtung; Zeilen mit Hausnummernbereich nie).
- POST /kuratierung/eigentuemer.csv — mehrere Zeilen ({"zeilen": [...]}) der Eigentümer-Kuratierung;
  ersetzt nach Schlüssel `schreibweise`, setzt bearbeiter=christos und datum. 400 bei unbekannter
  Kategorie, leerem eigentuemer, geprueft ∉ {ja, leer}, unbekannter Schreibweise oder geprueft=ja
  ohne Kategorie.
- POST /kuratierung/berufe.csv — mehrere Zeilen ({"zeilen": [...]}) der Berufs-Kuratierung; ersetzt
  nach Schlüssel `schreibweise`, setzt bearbeiter=christos und datum. 400 bei unbekannter
  Schreibweise, unbekannter ohdab_id, unbekanntem Status, niveau_unsicher/geprueft ∉ {ja, leer},
  geprueft=ja ohne ohdab_id oder Beruf, unbekannter Stellung (Vokabular aus
  pipeline.lib.stellung.STELLUNGEN), stellung_geprueft ∉ {ja, leer} oder stellung_geprueft=ja
  ohne Stellung.
- POST /kuratierung/berufe_abkuerzungen.csv — eine Zeile ({"zeile": {kurz,lang,status,beleg}}) für
  den Abkürzungskatalog; 400 bei fehlendem kurz/lang oder unbekanntem Status, 409 bei vorhandenem
  kurz.
- POST /kuratierung/gewerbe.csv — mehrere Zeilen ({"zeilen": [...]}) des generischen
  Zuordnungswerkzeugs (werkzeuge/zuordnung.html); ersetzt nach Schlüssel `rubrik`, setzt
  bearbeiter=christos und datum. (gruppen.csv entfiel 2026-09-25: Berufsgruppen = OhdAB-Hauptgruppen.) 400 bei unbekanntem Schlüssel, unbekanntem
  Vokabular (gruppe/art), geprueft ∉ {ja, leer} oder geprueft=ja mit leerem Feld.
- POST /speichern/ux_entscheidungen.csv — eine Zeile ({"zeile": {befund, ids, titel, bereich,
  schweregrad, entscheidung, notiz, commit}}) aus der Sichtung der UI/UX-Befunde
  (werkzeuge/ux_befunde.html); ersetzt nach Schlüssel `befund`, legt docs/ux_entscheidungen.csv bei
  Bedarf an, setzt bearbeiter=christos und datum. 400 bei unbekannter Befundnummer oder Entscheidung.
- POST /speichern/pruefszenarien.csv — eine Zeile ({"zeile": {punkt, wer, art, titel, urteil, notiz}}) aus dem Durchspielen
  der Prüfszenarien (werkzeuge/pruefszenarien.html); ersetzt nach Schlüssel (`punkt`, `wer`), legt
  docs/pruefszenarien_ergebnisse.csv bei Bedarf an, setzt datum. 400 bei unbekanntem Punkt (S01 … oder S01.F1 …),
  unbekanntem `wer` (christos, claude), unbekannter Art oder einem Urteil außerhalb des Vokabulars der Art.
- POST /kuratierung/personen_normdaten.csv — eine Zeile ({"zeile": {eintrag_id, status, anmerkung}}) aus der Prüfung
  der Personenverweise (werkzeuge/personen.html); ändert nur Status und Anmerkung einer vorhandenen Zeile, setzt
  bearbeiter=christos und datum. 400 bei Status außerhalb von geprueft/abgelehnt/vorschlag („sicher“ vergibt nur die
  Regel), 404 bei unbekannter Eintrags-ID.
- POST /kuratierung/stolpersteine_personen.csv — eine Zeile ({"zeile": {stein_id, eintrag_id, status, anmerkung}}) aus
  der Prüfung Stolperstein ⇄ Adressbucheintrag (werkzeuge/stolpersteine.html); ändert nur Status und Anmerkung des
  vorhandenen Paars, setzt bearbeiter=christos und datum. 400 bei Status außerhalb von vorschlag/geprueft/abgelehnt,
  404 bei unbekanntem Paar.
- Alle Anfragen: 403, wenn der Host-Kopf nicht localhost/127.0.0.1 ist; POST zusätzlich nur mit Content-Type
  application/json und lokaler oder fehlender Origin (Schutz gegen fremde Webseiten im selben Browser).
- GET /reverse?lat=&lon= — Reverse-Geocoding über das lokale Nominatim (NOMINATIM_URL),
  liefert dessen JSON-Antwort weiter (Stadtteil-Vorschlag im Sichtungswerkzeug).
- GET mit Range-Header — Teilstücke für PMTiles (site/daten/adressen.pmtiles).
"""
from __future__ import annotations

import datetime
import json
import os
import pathlib
import re
import sys
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import requests

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from pipeline.lib.berufe import FELDER_KURATIERUNG as FELDER_BERUFE, STATUS as STATUS_BERUFE, lade_ohdab
from pipeline.lib.berufe import lade_kuratierung as lade_berufe
from pipeline.lib.eigentuemer import FELDER_KURATIERUNG, IDENTITAETEN, KATEGORIEN, lade_kuratierung
from pipeline.lib.gewerbe import ARTEN, FELDER_GEWERBE, lade_gewerbe, GRUPPEN
from pipeline.lib.io import lies_csv, projektwurzel, schreib_csv
from pipeline.lib.personen import NORMDATEN_FELDER, NORMDATEN_STATUS
from pipeline.lib.stolpersteine import PERSONEN_FELDER as STEIN_FELDER, PERSONEN_STATUS as STEIN_STATUS
from pipeline.lib.stellung import STELLUNGEN

FELDER = ["stufe", "strasse_roh", "hausnr", "hausnr_zusatz", "stadtteil", "strasse_heute",
          "display_name", "lat", "lon", "urteil", "bemerkung", "gruppe"]
URTEILE = {"", "richtig", "falsche_strasse", "falsche_nummer", "falscher_stadtteil", "unklar"}
_ZIEL = re.compile(r"^/speichern/(stichprobe_[A-Za-z0-9_-]+\.csv)$")
_KURATIERUNG = re.compile(r"^/kuratierung/(strassen_1935|strassen_zuordnung)\.csv$")
# Sichtung der UI/UX-Befunde (werkzeuge/ux_befunde.html): B01–B85 Hauptbefunde, K01… Hinweise.
UX_FELDER = ["befund", "ids", "titel", "bereich", "schweregrad", "entscheidung", "notiz", "bearbeiter", "datum", "commit"]
UX_ENTSCHEIDUNGEN = {"", "umsetzen", "später", "ablehnen", "datenfrage"}
UX_BEFUND = re.compile(r"[BK]\d{2}")
# Durchspielen der Prüfszenarien (werkzeuge/pruefszenarien.html): Urteil je Szenario (S01) und je Entscheidungsfrage (S01.F1).
PS_FELDER = ["punkt", "wer", "art", "titel", "urteil", "notiz", "datum"]
PS_PUNKT = re.compile(r"S\d{2}(\.F\d{1,2})?")
PS_WER = {"christos", "claude"}
PS_URTEILE = {"szenario": {"", "geht", "umweg", "geht_nicht", "fehler"}, "frage": {"", "passt", "aendern", "offen"}}

# Grober Rahmen um das Stadtgebiet: ein Klick außerhalb ist ein Versehen, kein Beleg.
ESSEN_RAHMEN = ((51.30, 51.58), (6.85, 7.20))
BEFUNDE = {"punkt", "nicht_gefunden"}
SCHLUESSEL_1935 = ("strasse_roh_norm", "vorort")
SCHLUESSEL_ZUORDNUNG = ("strasse_roh_norm", "vorort", "hausnr_von", "hausnr_bis")


def _in_essen(lat: str, lon: str) -> bool:
    try:
        la, lo = float(lat), float(lon)
    except (TypeError, ValueError):
        return False
    return ESSEN_RAHMEN[0][0] <= la <= ESSEN_RAHMEN[0][1] and ESSEN_RAHMEN[1][0] <= lo <= ESSEN_RAHMEN[1][1]


def pruefe_zeile(tabelle: str, z: dict) -> str:
    """Prüft eine Kuratierungszeile; gibt die Fehlermeldung zurück oder "" wenn in Ordnung."""
    if not isinstance(z, dict):
        return "Zeile fehlt"
    if not str(z.get("strasse_roh_norm", "")).strip() or not str(z.get("vorort", "")).strip():
        return "strasse_roh_norm und vorort sind Pflicht"
    if not str(z.get("beleg", z.get("bemerkung", ""))).strip() and tabelle == "strassen_zuordnung":
        return "beleg ist Pflicht"
    if tabelle == "strassen_1935":
        befund = str(z.get("befund", "")).strip()
        if befund not in BEFUNDE:
            return f"unbekannter befund: {befund!r}"
        if befund == "punkt" and not _in_essen(z.get("lat"), z.get("lon")):
            return "Koordinate fehlt oder liegt außerhalb Essens"
    else:
        if not str(z.get("strasse_heute", "")).strip() or not re.fullmatch(r"\d{5}", str(z.get("schl_nr", ""))):
            return "strasse_heute und fünfstellige schl_nr sind Pflicht"
    return ""


def upsert(pfad: pathlib.Path, zeile: dict, schluessel: tuple[str, ...]) -> int:
    """Ersetzt die Zeile mit gleichem Schlüssel oder hängt an; Spalten aus der Kopfzeile. Gibt die Zeilenzahl zurück."""
    zeilen = lies_csv(pfad)
    with open(pfad, encoding="utf-8", newline="") as f:
        felder = f.readline().rstrip("\r\n").split(",")
    k = tuple(str(zeile.get(f, "")).strip() for f in schluessel)
    zeilen = [z for z in zeilen if tuple(z.get(f, "").strip() for f in schluessel) != k]
    zeilen.append({f: str(zeile.get(f, "")).strip() for f in felder})
    schreib_csv(pfad, zeilen, felder)
    return len(zeilen)


def loesche(pfad: pathlib.Path, zeile: dict, schluessel: tuple[str, ...]) -> int:
    """Entfernt alle Zeilen mit dem Schlüssel der übergebenen Zeile. Gibt die Zahl der entfernten zurück."""
    if not pfad.exists():
        return 0
    zeilen = lies_csv(pfad)
    with open(pfad, encoding="utf-8", newline="") as f:
        felder = f.readline().rstrip("\r\n").split(",")
    k = tuple(str(zeile.get(f, "")).strip() for f in schluessel)
    rest = [z for z in zeilen if tuple(z.get(f, "").strip() for f in schluessel) != k]
    if len(rest) != len(zeilen):
        schreib_csv(pfad, rest, felder)
    return len(zeilen) - len(rest)


def pruefe_eigentuemer(z: dict, bekannt: set[str]) -> str:
    if not isinstance(z, dict):
        return "Zeile fehlt"
    s = str(z.get("schreibweise", "")).strip()
    if s not in bekannt:
        return f"unbekannte Schreibweise: {s}"
    if not str(z.get("eigentuemer", "")).strip():
        return "eigentuemer ist Pflicht"
    kat = str(z.get("kategorie", "")).strip()
    if kat and kat not in KATEGORIEN:
        return f"unbekannte Kategorie: {kat}"
    if str(z.get("geprueft", "")).strip() not in ("", "ja"):
        return "geprueft muss ja oder leer sein"
    if str(z.get("identitaet", "")).strip() not in IDENTITAETEN:
        return "identitaet muss sicher oder leer sein"
    if str(z.get("geprueft", "")).strip() == "ja" and not kat:
        return "geprueft=ja verlangt eine Kategorie"
    return ""


def pruefe_berufe(z: dict, bekannt: set[str], ohdab: set[str]) -> str:
    if not isinstance(z, dict):
        return "Zeile fehlt"
    s = str(z.get("schreibweise", "")).strip()
    if s not in bekannt:
        return f"unbekannte Schreibweise: {s}"
    oid = str(z.get("ohdab_id", "")).strip()
    if oid and oid not in ohdab:
        return f"unbekannte ohdab_id: {oid}"
    for st in [x for x in str(z.get("status", "")).split(";") if x.strip()]:
        if st.strip() not in STATUS_BERUFE:
            return f"unbekannter Status: {st}"
    if str(z.get("niveau_unsicher", "")).strip() not in ("", "ja"):
        return "niveau_unsicher muss ja oder leer sein"
    if str(z.get("geprueft", "")).strip() not in ("", "ja"):
        return "geprueft muss ja oder leer sein"
    if str(z.get("geprueft", "")).strip() == "ja" and not oid:
        return "geprueft=ja verlangt eine ohdab_id"
    if str(z.get("geprueft", "")).strip() == "ja" and not str(z.get("beruf", "")).strip():
        return "geprueft=ja verlangt einen Beruf"
    st = str(z.get("stellung", "")).strip()
    if st and st not in STELLUNGEN:
        return f"unbekannte Stellung: {st}"
    if str(z.get("stellung_geprueft", "")).strip() not in ("", "ja"):
        return "stellung_geprueft muss ja oder leer sein"
    if str(z.get("stellung_geprueft", "")).strip() == "ja" and not st:
        return "stellung_geprueft=ja verlangt eine Stellung"
    return ""


ZUORDNUNGEN = {
    "gewerbe": dict(felder=FELDER_GEWERBE, schluessel="rubrik", lade=lade_gewerbe, vokabular={"gruppe": GRUPPEN, "art": ARTEN}),
}


def pruefe_zuordnung(z: dict, bekannt: set[str], schluessel: str, vokabular: dict[str, dict]) -> str:
    if not isinstance(z, dict):
        return "Zeile fehlt"
    k = str(z.get(schluessel, "")).strip()
    if k not in bekannt:
        return f"unbekannter Schlüssel: {k}"
    for feld, vok in vokabular.items():
        w = str(z.get(feld, "")).strip()
        if w and w not in vok:
            return f"unbekannter Wert für {feld}: {w}"
    if str(z.get("geprueft", "")).strip() not in ("", "ja"):
        return "geprueft muss ja oder leer sein"
    if str(z.get("geprueft", "")).strip() == "ja" and any(not str(z.get(f, "")).strip() for f in vokabular):
        return "geprueft=ja verlangt alle Felder"
    return ""


def upsert_viele(pfad: pathlib.Path, zeilen: list[dict], schluessel: str, felder: list[str]) -> int:
    """Ersetzt je Schlüsselwert die vorhandene Zeile an Ort und Stelle (Reihenfolge bleibt), hängt Neues an."""
    alt = lies_csv(pfad)
    index = {z[schluessel].strip(): i for i, z in enumerate(alt)}
    for z in zeilen:
        neu = {f: str(z.get(f, "")).strip() for f in felder}
        k = neu[schluessel]
        if k in index:
            alt[index[k]] = neu
        else:
            index[k] = len(alt); alt.append(neu)
    schreib_csv(pfad, alt, felder)
    return len(alt)


# Schutz des lokalen Servers (Sicherheitsprüfung 2026-12-09): Er lauscht nur auf 127.0.0.1, aber eine fremde Webseite im
# selben Browser könnte ihn ansprechen. Host muss lokal sein (gegen DNS-Rebinding, auch beim Lesen von build/), und
# Schreibzugriffe brauchen JSON und, falls der Browser eine Herkunft (Origin) mitschickt, eine lokale.
LOKAL = {"localhost", "127.0.0.1", "::1"}


def _hostname(wert: str) -> str:
    try:
        return (urllib.parse.urlsplit("//" + wert).hostname or "").lower()
    except ValueError:
        return ""


def anfrage_erlaubt(headers, schreibend: bool) -> str:
    """Leer, wenn die Anfrage zugelassen ist, sonst der Grund."""
    if _hostname(headers.get("Host", "")) not in LOKAL:
        return "Host nicht lokal"
    if not schreibend:
        return ""
    if not (headers.get("Content-Type", "").split(";")[0].strip().lower() == "application/json"):
        return "Content-Type muss application/json sein"
    origin = headers.get("Origin")
    if origin is not None and _hostname(origin.split("://", 1)[-1]) not in LOKAL:
        return "fremde Herkunft"
    return ""


class Handler(SimpleHTTPRequestHandler):
    wurzel: pathlib.Path = projektwurzel()
    _ohdab_ids: set[str] | None = None
    _ohdab_mtime: float | None = None

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(self.wurzel), **kw)

    def end_headers(self) -> None:
        # Entwicklungsserver: HTML und ES-Module immer neu prüfen — ein gecachtes karte.html mit neuen Modulen
        # ließ die Sidebar beim Start abstürzen (Befund 2026-09-29). Die Auslieferung (Pages) regelt Caching selbst.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _lade_ohdab_ids(self) -> set[str]:
        """OhdAB-IDs auf der Handler-Klasse zwischenspeichern (jeder POST sonst eine erneute Datei); ein
        neuer Schnappschuss (mtime geändert) lädt trotzdem neu."""
        pfad = self.wurzel / "kuratierung" / "ohdab.csv"
        mtime = pfad.stat().st_mtime if pfad.exists() else None
        if Handler._ohdab_ids is None or Handler._ohdab_mtime != mtime:
            Handler._ohdab_ids = set(lade_ohdab(pfad))
            Handler._ohdab_mtime = mtime
        return Handler._ohdab_ids

    def _antwort(self, code: int, text: str) -> None:
        daten = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(daten)))
        self.end_headers()
        self.wfile.write(daten)

    def _json(self, code: int, daten) -> None:
        roh = json.dumps(daten, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(roh)))
        self.end_headers()
        self.wfile.write(roh)

    _RANGE = re.compile(r"^(\d*)-(\d*)$")

    def _range(self, pfad: str, spez: str) -> None:
        """Beantwortet einen Range-Request (pmtiles.js liest Kacheln stückweise)."""
        datei = pathlib.Path(self.translate_path(pfad))
        m = self._RANGE.match(spez)
        if not datei.is_file() or not m or (m.group(1) == "" and m.group(2) == ""):
            return self._antwort(416, "ungültiger Range")
        groesse = datei.stat().st_size
        if m.group(1) == "":                       # bytes=-N → letzte N Bytes
            start, ende = max(groesse - int(m.group(2)), 0), groesse - 1
        else:
            start = int(m.group(1))
            ende = int(m.group(2)) if m.group(2) else groesse - 1
        ende = min(ende, groesse - 1)
        if start > ende:
            return self._antwort(416, "Range außerhalb der Datei")
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(datei)))
        self.send_header("Content-Range", f"bytes {start}-{ende}/{groesse}")
        self.send_header("Content-Length", str(ende - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        with open(datei, "rb") as f:
            f.seek(start)
            self.wfile.write(f.read(ende - start + 1))

    def do_GET(self) -> None:
        grund = anfrage_erlaubt(self.headers, schreibend=False)
        if grund:
            return self._antwort(403, grund)
        url = urllib.parse.urlparse(self.path)
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes=") and url.path != "/reverse":
            return self._range(url.path, rng[6:])
        if url.path != "/reverse":
            return super().do_GET()
        q = urllib.parse.parse_qs(url.query)
        lat, lon = q.get("lat", [""])[0], q.get("lon", [""])[0]
        if not _in_essen(lat, lon):
            return self._antwort(400, "lat/lon fehlen oder liegen außerhalb Essens")
        basis = os.environ.get("NOMINATIM_URL", "http://localhost:8080").rstrip("/")
        try:
            r = requests.get(f"{basis}/reverse", params={"format": "json", "lat": lat, "lon": lon,
                                                         "zoom": "16", "addressdetails": "1"}, timeout=5)
            r.raise_for_status()
            return self._json(200, r.json())
        except (requests.RequestException, ValueError) as e:
            return self._antwort(502, f"Nominatim nicht erreichbar: {e}")

    def do_POST(self) -> None:
        grund = anfrage_erlaubt(self.headers, schreibend=True)
        if grund:
            return self._antwort(403, grund)
        if self.path == "/speichern/ux_entscheidungen.csv":
            return self._ux()
        if self.path == "/speichern/pruefszenarien.csv":
            return self._pruefszenarien()
        if self.path == "/kuratierung/eigentuemer.csv":
            return self._eigentuemer()
        if self.path == "/kuratierung/personen_normdaten.csv":
            return self._normdaten()
        if self.path == "/kuratierung/stolpersteine_personen.csv":
            return self._stolpersteine()
        if self.path == "/kuratierung/berufe.csv":
            return self._berufe()
        if self.path == "/kuratierung/berufe_abkuerzungen.csv":
            return self._berufe_katalog()
        z = re.fullmatch(r"/kuratierung/(gewerbe)\.csv", self.path)
        if z:
            return self._zuordnung(z.group(1))
        k = _KURATIERUNG.match(self.path)
        if k:
            return self._kuratierung(k.group(1))
        m = _ZIEL.match(self.path)
        if not m:
            return self._antwort(404, "unbekanntes Ziel")
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            zeilen = koerper["zeilen"]
            fremd = sorted({z.get("urteil", "") for z in zeilen} - URTEILE)
        except (ValueError, KeyError, TypeError, AttributeError):
            return self._antwort(400, "ungültiger Inhalt")
        if fremd:
            return self._antwort(400, f"unbekanntes Urteil: {', '.join(fremd)}")
        schreib_csv(self.wurzel / "docs" / m.group(1), zeilen, FELDER)
        self._antwort(200, f"{len(zeilen)} Zeilen gespeichert")

    def _kuratierung(self, tabelle: str) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            zeile = koerper["zeile"]
        except (ValueError, KeyError, TypeError):
            return self._antwort(400, "ungültiger Inhalt")
        pfad = self.wurzel / "kuratierung" / f"{tabelle}.csv"
        if not pfad.exists():
            return self._antwort(404, f"{tabelle}.csv fehlt")
        if koerper.get("loeschen"):
            # Rücknahme einer Sichtung: nur Zeilen ohne Hausnummernbereich (die schreibt das Werkzeug nie).
            if str(zeile.get("hausnr_von", "")).strip() or str(zeile.get("hausnr_bis", "")).strip():
                return self._antwort(400, "Bereichszeilen werden nur von Hand gelöscht")
            schl = SCHLUESSEL_1935 if tabelle == "strassen_1935" else SCHLUESSEL_ZUORDNUNG
            weg = loesche(pfad, {**zeile, "hausnr_von": "", "hausnr_bis": ""}, schl)
            return self._antwort(200 if weg else 404, f"{tabelle}.csv: {weg} Zeile(n) entfernt")
        fehler = pruefe_zeile(tabelle, zeile)
        if fehler:
            return self._antwort(400, fehler)
        if tabelle == "strassen_1935":
            n = upsert(pfad, zeile, SCHLUESSEL_1935)
            return self._antwort(200, f"{tabelle}.csv: {n} Zeilen")
        n = upsert(pfad, zeile, SCHLUESSEL_ZUORDNUNG)
        weg = 0
        if koerper.get("loesche_stadtplan"):
            weg = loesche(self.wurzel / "kuratierung" / "strassen_1935.csv", zeile, SCHLUESSEL_1935)
        return self._antwort(200, f"{tabelle}.csv: {n} Zeilen" + (f", {weg} Stadtplan-Zeile(n) entfernt" if weg else ""))

    def _eigentuemer(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            zeilen = koerper["zeilen"]
            assert isinstance(zeilen, list)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        pfad = self.wurzel / "kuratierung" / "eigentuemer.csv"
        if not pfad.exists():
            return self._antwort(404, "eigentuemer.csv fehlt")
        bekannt = set(lade_kuratierung(lies_csv(pfad)))
        for z in zeilen:
            fehler = pruefe_eigentuemer(z, bekannt)
            if fehler:
                return self._antwort(400, fehler)
        heute = datetime.date.today().isoformat()
        n = upsert_viele(pfad, [{**z, "bearbeiter": "christos", "datum": heute} for z in zeilen], "schreibweise", FELDER_KURATIERUNG)
        self._antwort(200, f"eigentuemer.csv: {n} Zeilen")

    def _berufe(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            zeilen = koerper["zeilen"]; assert isinstance(zeilen, list)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        pfad = self.wurzel / "kuratierung" / "berufe.csv"
        if not pfad.exists():
            return self._antwort(404, "berufe.csv fehlt")
        alt = lade_berufe(lies_csv(pfad))
        ohdab = self._lade_ohdab_ids()
        for z in zeilen:
            fehler = pruefe_berufe(z, set(alt), ohdab)
            if fehler:
                return self._antwort(400, fehler)
        heute = datetime.date.today().isoformat()
        # Felder, die das Werkzeug nicht sendet (nennungen, vorschlag_grund), aus der bestehenden Zeile übernehmen.
        voll = [dict(alt[str(z["schreibweise"]).strip()], **{k: str(z.get(k, "")).strip() for k in ("beruf", "status", "ohdab_id", "niveau_unsicher", "geprueft", "hinweis", "stellung", "stellung_geprueft")},
                     bearbeiter="christos", datum=heute) for z in zeilen]
        n = upsert_viele(pfad, voll, "schreibweise", FELDER_BERUFE)
        self._antwort(200, f"berufe.csv: {n} Zeilen")

    def _berufe_katalog(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            z = koerper["zeile"]; kurz = str(z["kurz"]).strip(); lang = str(z.get("lang", "")).strip()
        except (ValueError, KeyError, TypeError, AttributeError):
            return self._antwort(400, "ungültiger Inhalt")
        status = str(z.get("status", "")).strip()
        if not kurz or not lang or (status and status not in STATUS_BERUFE):
            return self._antwort(400, "kurz und lang sind Pflicht; status leer oder aus dem Vokabular")
        pfad = self.wurzel / "kuratierung" / "berufe_abkuerzungen.csv"
        if not pfad.exists():
            return self._antwort(404, "berufe_abkuerzungen.csv fehlt")
        zeilen = lies_csv(pfad)
        if any((x.get("kurz") or "").strip() == kurz for x in zeilen):
            return self._antwort(409, f"{kurz} steht schon im Katalog")
        zeilen.append(dict(kurz=kurz, lang=lang, status=status, beleg=str(z.get("beleg", "")).strip() or "Werkzeug", bearbeiter="christos", datum=datetime.date.today().isoformat()))
        schreib_csv(pfad, zeilen, ["kurz", "lang", "status", "beleg", "bearbeiter", "datum"])
        self._antwort(200, f"berufe_abkuerzungen.csv: {len(zeilen)} Zeilen")

    def _zuordnung(self, tabelle: str) -> None:
        t = ZUORDNUNGEN[tabelle]
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            zeilen = koerper["zeilen"]; assert isinstance(zeilen, list)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        pfad = self.wurzel / "kuratierung" / f"{tabelle}.csv"
        if not pfad.exists():
            return self._antwort(404, f"{tabelle}.csv fehlt")
        alt = t["lade"](lies_csv(pfad))
        for z in zeilen:
            fehler = pruefe_zuordnung(z, set(alt), t["schluessel"], t["vokabular"])
            if fehler:
                return self._antwort(400, fehler)
        heute = datetime.date.today().isoformat()
        voll = [dict(alt[str(z[t["schluessel"]]).strip()], **{k: str(z.get(k, "")).strip() for k in (*t["vokabular"], "geprueft", "hinweis")},
                     bearbeiter="christos", datum=heute) for z in zeilen]
        n = upsert_viele(pfad, voll, t["schluessel"], t["felder"])
        self._antwort(200, f"{tabelle}.csv: {n} Zeilen")

    def _ux(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            z = koerper["zeile"]; assert isinstance(z, dict)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        befund = str(z.get("befund", "")).strip()
        entscheidung = str(z.get("entscheidung", "")).strip()
        if not UX_BEFUND.fullmatch(befund):
            return self._antwort(400, f"unbekannte Befundnummer: {befund!r}")
        if entscheidung not in UX_ENTSCHEIDUNGEN:
            return self._antwort(400, f"unbekannte Entscheidung: {entscheidung!r}")
        pfad = self.wurzel / "docs" / "ux_entscheidungen.csv"
        if not pfad.exists():
            schreib_csv(pfad, [], UX_FELDER)
        n = upsert(pfad, {**z, "bearbeiter": "christos", "datum": datetime.date.today().isoformat()}, ("befund",))
        self._antwort(200, f"ux_entscheidungen.csv: {n} Zeilen")

    def _pruefszenarien(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            z = koerper["zeile"]; assert isinstance(z, dict)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        punkt, wer, art = (str(z.get(f, "")).strip() for f in ("punkt", "wer", "art"))
        urteil = str(z.get("urteil", "")).strip()
        if not PS_PUNKT.fullmatch(punkt):
            return self._antwort(400, f"unbekannter Punkt: {punkt!r}")
        if wer not in PS_WER:
            return self._antwort(400, f"unbekannt, wer prüft: {wer!r}")
        if art not in PS_URTEILE or ("." in punkt) != (art == "frage"):
            return self._antwort(400, f"Art passt nicht zum Punkt: {art!r}")
        if urteil not in PS_URTEILE[art]:
            return self._antwort(400, f"unbekanntes Urteil: {urteil!r}")
        pfad = self.wurzel / "docs" / "pruefszenarien_ergebnisse.csv"
        if not pfad.exists():
            schreib_csv(pfad, [], PS_FELDER)
        n = upsert(pfad, {**z, "datum": datetime.date.today().isoformat()}, ("punkt", "wer"))
        self._antwort(200, f"pruefszenarien_ergebnisse.csv: {n} Zeilen")

    def _normdaten(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            z = koerper["zeile"]; assert isinstance(z, dict)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        status = str(z.get("status", "")).strip()
        if status not in NORMDATEN_STATUS or status == "sicher":   # „sicher“ vergibt nur die Regel, nie das Werkzeug
            return self._antwort(400, f"Status hier nicht erlaubt: {status!r}")
        pfad = self.wurzel / "kuratierung" / "personen_normdaten.csv"
        alt = {r["eintrag_id"]: r for r in lies_csv(pfad)} if pfad.exists() else {}
        eid = str(z.get("eintrag_id", "")).strip()
        if eid not in alt:
            return self._antwort(404, f"unbekannte Eintrags-ID: {eid!r}")
        neu = {**alt[eid], "status": status, "anmerkung": str(z.get("anmerkung", alt[eid].get("anmerkung", ""))).strip(),
               "bearbeiter": "christos", "datum": datetime.date.today().isoformat()}
        n = upsert_viele(pfad, [neu], "eintrag_id", NORMDATEN_FELDER)
        self._antwort(200, f"personen_normdaten.csv: {n} Zeilen")

    def _stolpersteine(self) -> None:
        try:
            koerper = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
            z = koerper["zeile"]; assert isinstance(z, dict)
        except (ValueError, KeyError, TypeError, AssertionError):
            return self._antwort(400, "ungültiger Inhalt")
        status = str(z.get("status", "")).strip()
        if status not in STEIN_STATUS:
            return self._antwort(400, f"Status hier nicht erlaubt: {status!r}")
        pfad = self.wurzel / "kuratierung" / "stolpersteine_personen.csv"
        zeilen = lies_csv(pfad) if pfad.exists() else []
        paar = (str(z.get("stein_id", "")).strip(), str(z.get("eintrag_id", "")).strip())
        i = next((k for k, r in enumerate(zeilen) if (r["stein_id"], r["eintrag_id"]) == paar), None)
        if i is None:
            return self._antwort(404, f"unbekanntes Paar: {paar!r}")
        zeilen[i] = {**{f: zeilen[i].get(f, "") for f in STEIN_FELDER}, "status": status,
                     "anmerkung": str(z.get("anmerkung", zeilen[i].get("anmerkung", ""))).strip(),
                     "bearbeiter": "christos", "datum": datetime.date.today().isoformat()}
        schreib_csv(pfad, zeilen, STEIN_FELDER)
        self._antwort(200, f"stolpersteine_personen.csv: {len(zeilen)} Zeilen")

    def log_message(self, fmt, *args):  # nur Speichervorgänge und Fehler ins Terminal
        if self.command == "POST" or (len(args) > 1 and not str(args[1]).startswith(("2", "3"))):
            super().log_message(fmt, *args)


def main(port: int) -> None:
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"http://localhost:{port}/werkzeuge/pruefung.html  ·  /werkzeuge/sichtung.html  ·  /werkzeuge/eigentuemer.html  ·  "
          "/werkzeuge/zuordnung.html?tabelle=gewerbe  ·  /werkzeuge/ux_befunde.html  ·  /werkzeuge/personen.html  (Strg+C beendet)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 8765)
