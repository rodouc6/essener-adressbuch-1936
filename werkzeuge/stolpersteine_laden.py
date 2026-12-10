"""Stolpersteine in Essen aus den Wikipedia-Listen laden (Stolperstein-Ebene der Karte).

Aufruf:  python3 werkzeuge/stolpersteine_laden.py [--roh ORDNER] [--ersetzen]
         → kuratierung/stolpersteine.csv (Stand der Listen; ohne --ersetzen wird eine vorhandene Datei nicht
           überschrieben, sondern stolpersteine_neu.csv geschrieben)

Quelle: „Liste der Stolpersteine in Essen – Bezirk I“ bis „– Bezirk IX“ der deutschsprachigen Wikipedia
(Wikitext über action=raw, nur lesend, allgemeine Kennung als User-Agent), Lizenz CC BY-SA 4.0. Der Wikitext wird
unter build/stolpersteine_roh/ abgelegt; mit --roh liest das Werkzeug einen solchen Ordner, statt neu zu laden.

Je Stein eine Zeile: Name (aus dem Sortierschlüssel der Tabelle, sonst aus der Inschrift), Geburtsjahr aus der
Inschrift („JG.“), volles Geburtsdatum nur, wenn es im Begleittext bei diesem Namen steht und das Jahr zur Inschrift
passt; Adresse heute (Adressspalte, sonst aus dem Dateinamen des Bildes — dann vermerkt); Verlegedatum; Inschrift
im Wortlaut. stein_id ist ein Prüfwert aus Name, Geburtsjahr und Adresse und bleibt bei neuem Laden gleich.
Nicht geprüft: ob die Wikipedia-Listen vollständig und aktuell sind.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import html
import re
import urllib.parse
import urllib.request
from pathlib import Path

W = Path(__file__).resolve().parent.parent
UA = "adressbuch-abgleich/0.1 (research script)"
BEZIRKE = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"]
TITEL = "Liste_der_Stolpersteine_in_Essen_–_Bezirk_{}"
FELDER = ["stein_id", "nachname", "nachname_inschrift", "vornamen", "geburtsname", "geboren", "adresse_heute", "strasse_heute", "hausnr",
          "stadtteil", "inschrift", "verlegedatum", "bezirk", "quelle_url", "bearbeitungsnotiz"]
MONATE = {m: i for i, m in enumerate(["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August",
                                      "September", "Oktober", "November", "Dezember"], 1)}
ATTR = re.compile(r'^\s*((?:rowspan|colspan|align|style|data-sort-value|width)\s*=[^|\n]*?)\|(?!\|)', re.S)


def quelle_url(bezirk: str) -> str:
    return "https://de.wikipedia.org/wiki/" + urllib.parse.quote(TITEL.format(bezirk))


def lade_wikitext(bezirk: str) -> str:
    url = "https://de.wikipedia.org/w/index.php?" + urllib.parse.urlencode({"title": TITEL.format(bezirk), "action": "raw"})
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
        return r.read().decode("utf-8")


def saeubere(s: str) -> str:
    """Wikitext einer Zelle → Text: Einzelnachweise, Koordinaten, Bilder, Fettung, Zeilenumbrüche weg; Links → Text."""
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{Coordinate[^}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:Datei|File|Bild):[^\]]*\]\]", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<br\s*/?>", " ", s)
    s = re.sub(r"'''|''", "", s)
    s = re.sub(r"</?big>", "", s)
    s = s.replace("&nbsp;", " ")
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def zellen(zeile: str) -> list[str]:
    aus: list[str] = []
    for ln in zeile.split("\n"):
        if ln.startswith("|") and not ln.startswith("|}"):
            aus.append(ln[1:])
        elif aus:
            aus[-1] += "\n" + ln
    return aus


def datum(zelle: str) -> str | None:
    m = re.search(r"DatumZelle\|([\d-]+)", zelle)
    if m:
        return m.group(1)
    m = re.search(r"(\d{1,2})\.\s*(\w+)\s+(\d{4})", saeubere(zelle))
    if m and m.group(2) in MONATE:
        return f"{m.group(3)}-{MONATE[m.group(2)]:02d}-{int(m.group(1)):02d}"
    return None


def tabellenzeilen(text: str, bezirk: str) -> list[dict]:
    """Rohzeilen einer Bezirksliste: Adresse und Verlegedatum gelten über rowspan für die folgenden Steine weiter."""
    teile = re.split(r"^==+\s*(.*?)\s*==+\s*$", text, flags=re.M)
    abschnitte = [("", teile[0])] + [(teile[i], teile[i + 1]) for i in range(1, len(teile), 2)]
    aus = []
    for titel, rumpf in abschnitte:
        if titel == "Einzelnachweise":
            continue
        adresse = verlegt = None
        for zeile in re.split(r"^\|-[^\n]*$", rumpf, flags=re.M)[1:]:
            zs = zellen(zeile)
            ni = next((k for k, c in enumerate(zs) if "data-sort-value" in c or re.search(r"\bJG\.", c)), None)
            if ni is None:
                continue
            neue_adresse = neues_datum = None
            adresse_leer = False
            for c in zs[:ni]:
                if "DatumZelle" in c or (datum(c) and "Coordinate" not in c and len(saeubere(c)) < 25):
                    neues_datum = datum(c) or neues_datum
                    continue
                t = saeubere(ATTR.sub("", c))
                if t:
                    neue_adresse = t
                else:
                    adresse_leer = True
            if neue_adresse:
                adresse = neue_adresse
            elif adresse_leer:
                adresse = None
            if neues_datum:
                verlegt = neues_datum
            nz = zs[ni]
            m = re.search(r'data-sort-value="([^"|\n]*)', nz)
            aus.append(dict(bezirk=bezirk, stadtteil=titel, sortwert=html.unescape(m.group(1)).strip() if m else "",
                            adresse=adresse, verlegt=verlegt, inschrift=saeubere(ATTR.sub("", nz) if m else nz),
                            begleit=" ".join(c for c in zs[ni + 1:] if "Datei:" not in c), roh=zeile))
    return aus


def adresse_aus_bild(roh: str) -> tuple[str | None, str | None]:
    m = re.search(r"Datei:Stolperstein [^,]*, \d+, ([^,]+), ([^,]+), Essen", roh)
    return (m.group(1), m.group(2)) if m else (None, None)


def stein_id(nachname: str, vornamen: str, jahr: str, adresse: str) -> str:
    return "st" + hashlib.sha1(f"{nachname}|{vornamen}|{jahr}|{adresse}".encode()).hexdigest()[:8]


def stein(z: dict) -> dict:
    notiz = []
    adresse, stadtteil = z["adresse"], z["stadtteil"]
    if not adresse:
        a, s = adresse_aus_bild(z["roh"])
        if a:
            adresse, stadtteil = a, stadtteil or s
            notiz.append("Adresse fehlt in der Tabellenzeile; aus dem Dateinamen des Bildes entnommen")
    sw = z["sortwert"]
    nachname, rest = ([x.strip() for x in sw.split(",", 1)] if "," in sw else ("", sw))
    mv = re.search(r"\s*\bverh\.\s+(.*)$", rest)
    if mv:
        notiz.append("verheiratet: " + mv.group(1))
        rest = rest[:mv.start()].strip()
    geburtsname = ""
    mg = re.search(r"\bgeb\.?\s+(.*)$", rest)
    if mg:
        geburtsname, rest = mg.group(1).strip(), rest[:mg.start()].strip()
    if nachname == "Biema van":
        nachname = "van Biema"
    inschrift = z["inschrift"]
    if not sw:
        mm = re.match(r"HIER \w+ (.*?) JG\.", inschrift)
        name = mm.group(1) if mm else ""
        if "GESTAPO-AKTIONEN" in inschrift:
            notiz.append("Sammelstein ohne Einzelperson")
        else:
            notiz.append("Kein Sortierschlüssel; Name aus der Inschrift: " + name)
            teile = name.title().split()
            nachname, rest = (teile[-1] if teile else ""), " ".join(teile[:-1])
    mj = re.search(r"JG\.?\s*(\d{4})", inschrift)
    jahr = mj.group(1) if mj else ""
    geboren = jahr
    erster = rest.split()[0] if rest.split() else ""
    for mb in re.finditer(r"'''([^']+)'''[^()]{0,80}?\((?:[^()]*?;\s*)?\*(?:&nbsp;|\s)*(\d{1,2}\.(?:&nbsp;|\s)*\w+(?:&nbsp;|\s)*\d{4})", z["begleit"]):
        fett, dt = mb.group(1), re.sub(r"(&nbsp;|\s)+", " ", mb.group(2))
        if jahr and dt.endswith(jahr) and erster.lower() in fett.lower() and nachname[:4].lower() in fett.lower().replace("ß", "ss") + "":
            geboren = dt
            break
    mi = re.match(r"(?:HIER \w+|[A-ZÄÖÜ ]+?)\s+(.*?)\s+(?:GEB\.|JG\.?)", inschrift)
    nn_inschrift = re.sub(r"[\[\]]", "", mi.group(1).split()[-1]) if mi and mi.group(1) else ""
    abweichend = nn_inschrift and nachname and nn_inschrift.lower().replace("ß", "ss") != nachname.lower().replace("ß", "ss")
    ms = re.match(r"^(.*?)\s+(\d.*)$", adresse or "")
    strasse, hausnr = (ms.group(1), ms.group(2).replace(" ", " ").strip()) if ms else (adresse or "", "")
    return dict(stein_id=stein_id(nachname, rest, jahr, adresse or ""), nachname=nachname,
                nachname_inschrift=nn_inschrift if abweichend else "", vornamen=rest,
                geburtsname=geburtsname, geboren=geboren, adresse_heute=adresse or "", strasse_heute=strasse,
                hausnr=hausnr, stadtteil=stadtteil, inschrift=inschrift, verlegedatum=z["verlegt"] or "",
                bezirk=z["bezirk"], quelle_url=quelle_url(z["bezirk"]), bearbeitungsnotiz="; ".join(notiz))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--roh", type=Path, help="Ordner mit b<Bezirk>.txt statt neu zu laden")
    ap.add_argument("--ersetzen", action="store_true", help="kuratierung/stolpersteine.csv überschreiben")
    a = ap.parse_args()
    roh = a.roh or W / "build" / "stolpersteine_roh"
    roh.mkdir(parents=True, exist_ok=True)
    zeilen = []
    for b in BEZIRKE:
        datei = roh / f"b{b}.txt"
        if not a.roh:
            datei.write_text(lade_wikitext(b), encoding="utf-8")
        zeilen += tabellenzeilen(datei.read_text(encoding="utf-8"), b)
    steine = [stein(z) for z in zeilen]
    doppelt = {s["stein_id"] for s in steine if sum(t["stein_id"] == s["stein_id"] for t in steine) > 1}
    if doppelt:
        raise SystemExit(f"stein_id doppelt: {sorted(doppelt)}")
    ziel = W / "kuratierung" / "stolpersteine.csv"
    if ziel.exists() and not a.ersetzen:
        ziel = ziel.with_name("stolpersteine_neu.csv")
    with ziel.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FELDER)
        w.writeheader()
        w.writerows(steine)
    print(f"{len(steine)} Steine → {ziel.relative_to(W)}")


if __name__ == "__main__":
    main()
