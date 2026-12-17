"""Haustabelle für die Karte mit Mehrfachauswahl (site/karte.html): alle Häuser mit ihren Zählfeldern in zwei Dateien.

Die Karte rechnet Auswahl, Zahlen je Wert und Kartenpunkte im Browser auf dieser Tabelle; dafür braucht sie von jedem Haus
dieselben Merkmale und Zählfelder, die auch in den Adressscherben (daten/adressen/<xx>.json) stehen, aber alle auf einmal.

  haeuser.json  Kennungen, Adressen, Koordinaten; je Merkmal mit einem Wert je Haus (Stadtteil, Eigentümerklasse, Stufe der
                Verortung, Stellung der Mehrheit) die Werteliste und eine Nummer je Haus; die Wertelisten der Zählspalten
  haeuser.bin   je Wert einer Zählspalte ein Byte je Haus, in der Reihenfolge von haeuser.json["spalten"]

Zählregeln: die der Zählfelder (pipeline/lib/ebenen.py, zaehlfelder). Stellung, Berufsgruppe und Bergbau zählen Einträge des
Einwohnerverzeichnisses (Teil I), Branche zählt jeden Betrieb des Branchenverzeichnisses (Teil III) einmal je Branche.

Eigenständig aufrufbar, um ein vorhandenes Datenpaket zu ergänzen, ohne den ganzen Export zu wiederholen:
    python3 -m pipeline.lib.haustabelle [site/daten]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from pipeline.lib.bergbau import RANG as BB_RANG
from pipeline.lib.stellung import STELLUNGEN

VERSION = 1
# Koordinaten als ganze Zahlen (Grad mal eine Million, wie der Kurzindex mit sechs Nachkommastellen).
GRAD = 1_000_000
TEILE = ["I", "II", "III"]
# Zählspalten: Merkmal → (Vorsilbe des Zählfelds, feste Reihenfolge bekannter Werte). Weitere Werte aus den Daten folgen sortiert.
ZAEHLSPALTEN = {
    "teil": ("n_", TEILE),
    "stellung": ("n_st_", list(STELLUNGEN)),
    "hgruppe": ("n_gr_", []),
    "branche": ("n_gw_", []),
    "bergbau": ("n_bb_", list(BB_RANG)),
}
# Merkmale mit genau einem Wert je Haus. Nummer 0 ist der leere Wert. `stellung` ist die Klasse des Hauses aus dem Thema Berufe
# (Stellung der Mehrheit der Bewohner mit geprüftem Beruf, sonst „gemischt“, ohne geprüften Beruf „ungeprueft“): Die Karte färbt
# danach, solange keine einzelne Stellung gewählt ist, und zeigt so dasselbe Bild wie das Thema der bisherigen Karte.
CODES = ["stadtteil", "besitz", "stufe", "stellung"]


def heutige_adresse(a: dict) -> str:
    """Anzeigename wie in der Hausansicht (site/js/popup.js, heutigeAdresse), ohne den Stadtteil: der steht als Merkmal daneben."""
    if not a.get("strasse_heute"):
        return f"{a.get('historisch') or ''} (Stadtplan 1935)"
    return f"{a['strasse_heute']} {a.get('hausnr') or ''}".strip()


def _werte(adressen: dict[str, dict], merkmal: str) -> list[str]:
    vorsilbe, fest = ZAEHLSPALTEN[merkmal]
    if merkmal == "teil":
        return list(fest)
    # n_st_ ist auch Anfang von n_stellung_hand/_vorschlag: nur Felder, deren Rest ein Wert der Stellung ist, zählen dort.
    gefunden = {k[len(vorsilbe):] for a in adressen.values() for k in a if k.startswith(vorsilbe)}
    if merkmal == "stellung":
        gefunden &= set(STELLUNGEN)
    return [w for w in fest if w in gefunden] + sorted(gefunden - set(fest))


def baue_haustabelle(adressen: dict[str, dict]) -> tuple[dict, bytes]:
    """`adressen`: Adress-ID → Punkteigenschaften wie in den Adressscherben (mit lat, lon und den Zählfeldern n_…).
    Gibt (Inhalt von haeuser.json, Inhalt von haeuser.bin) zurück. Häuser ohne Koordinate fehlen: die Karte kann sie nicht zeigen.
    Ein Zählwert über 255 passt nicht in ein Byte und wird nicht gekappt, sondern gemeldet (ValueError)."""
    ids = sorted(i for i, a in adressen.items() if a.get("lat") is not None and a.get("lon") is not None)
    spalten = {m: _werte(adressen, m) for m in ZAEHLSPALTEN}
    roh = bytearray()
    for merkmal, werte in spalten.items():
        vorsilbe = ZAEHLSPALTEN[merkmal][0]
        for w in werte:
            for i in ids:
                v = adressen[i].get(vorsilbe + w) or 0
                if not 0 <= v <= 255:
                    raise ValueError(f"Haustabelle: {vorsilbe}{w} = {v} bei Adresse {i} passt nicht in ein Byte")
                roh.append(v)
    codes = {}
    for k in CODES:
        werte = [""] + sorted({adressen[i].get(k) or "" for i in ids} - {""})
        nr = {w: n for n, w in enumerate(werte)}
        codes[k] = {"werte": werte, "nr": [nr[adressen[i].get(k) or ""] for i in ids]}
    meta = {
        "version": VERSION, "n": len(ids), "id": ids, "adresse": [heutige_adresse(adressen[i]) for i in ids],
        "lng": [round(adressen[i]["lon"] * GRAD) for i in ids], "lat": [round(adressen[i]["lat"] * GRAD) for i in ids],
        "grad": GRAD, "codes": codes, "spalten": spalten,
    }
    return meta, bytes(roh)


def schreibe_haustabelle(ausgabe: Path, adressen: dict[str, dict]) -> dict:
    """Schreibt haeuser.json und haeuser.bin nach `ausgabe` und gibt Kennzahlen der Tabelle zurück."""
    meta, roh = baue_haustabelle(adressen)
    ausgabe = Path(ausgabe)
    ausgabe.mkdir(parents=True, exist_ok=True)
    (ausgabe / "haeuser.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ausgabe / "haeuser.bin").write_bytes(roh)
    return {"haeuser": meta["n"], "zaehlspalten": sum(len(w) for w in meta["spalten"].values()), "bytes_bin": len(roh)}


def aus_paket(daten: Path) -> dict[str, dict]:
    """Adressen aus den Adressscherben eines vorhandenen Datenpakets (daten/adressen/<xx>.json)."""
    adressen: dict[str, dict] = {}
    for f in sorted((Path(daten) / "adressen").glob("*.json")):
        adressen.update(json.loads(f.read_text(encoding="utf-8")))
    return adressen


if __name__ == "__main__":
    ziel = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "site" / "daten"
    print(json.dumps(schreibe_haustabelle(ziel, aus_paket(ziel)), ensure_ascii=False))
