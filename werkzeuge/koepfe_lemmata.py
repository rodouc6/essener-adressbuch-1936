"""Lemmaköpfe aus „Essener Köpfe“ (Dickhoff 1985) lesen — nur für den Abgleich mit dem Adressbuch (Personen Stufe 3).

Aufruf:  python3 werkzeuge/koepfe_lemmata.py <Pfad zur PDF>  → build/koepfe_lemmata.csv

Die PDF ist ein Scan von Doppelseiten mit Tesseract-Textschicht (OCRmyPDF): je PDF-Seite zwei Buchseiten mit je zwei
Spalten. Die Wörter werden nach ihrer x-Position einer der vier Spalten zugeordnet, zu Zeilen und Absätzen gefügt;
ein Absatz, der mit „Nachname, Vorname(n),“ beginnt und bald ein Geburtszeichen oder eine Jahreszahl trägt, ist ein
Lemmakopf. Gespeichert werden nur Name, Vornamen, Lebensjahre, die Kopfzeile bis zum ersten Punkt nach den Lebensdaten
(Beruf, Titel, Amt) und die gedruckte Buchseite — keine Biographien. Die Ausgabe liegt in build/ (nicht versioniert),
weil sie aus einem urheberrechtlich geschützten Werk stammt; ins Repo kommen nur die geprüften Verweise auf die Seite.

Grenzen: Die OCR verliest Geburts- und Sterbezeichen (*, +) oft; Lemmata, deren Kopf zerrissen ist, fehlen. Die
Buchseite folgt der Regel PDF-Seite p → 2p−10 (links) / 2p−9 (rechts); an den gedruckten Fußzahlen geprüft (S. 1–299,
Abweichungen nur durch Lesefehler der OCR).
"""
from __future__ import annotations

import csv
import html
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SPALTEN = (240, 447, 645)          # erwartete Zwischenräume der vier Spalten (pt, Seitenbreite 871), je Seite nachgesucht
MITTE = 435.5
KOPF = re.compile(r"^(?P<name>[A-ZÄÖÜ][A-Za-zÄÖÜäöüß'\-]+(?:[ -](?:von|van|vom|zu|de|ter|auf|der|den)\b[^,]{0,30})?(?:-[A-ZÄÖÜ][a-zäöüß]+)?)"
                  r",\s+(?P<vorname>[^,*+]{2,60}?),\s*(?P<rest>.*)$", re.S)
JAHR = re.compile(r"(?<!\d)(1[5-9]\d\d)(?!\d)")


def woerter(pdf: Path, seite: int) -> list[tuple[float, float, float, float, str]]:
    with tempfile.NamedTemporaryFile(suffix=".html") as f:
        subprocess.run(["pdftotext", "-f", str(seite), "-l", str(seite), "-bbox", str(pdf), f.name], check=True)
        t = Path(f.name).read_text(encoding="utf-8")
    return [(float(a), float(b), float(c), float(d), html.unescape(w)) for a, b, c, d, w in
            re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', t)]


def grenzen(ws: list[tuple]) -> list[float]:
    """Spaltenzwischenräume dieser Seite: je erwarteter Grenze (±45 pt) die Mitte des Bereichs, den die wenigsten
    Wörter überdecken (Scans liegen nicht immer gleich)."""
    deck = [0] * 900
    for x0, _, x1, _, _ in ws:
        for x in range(int(x0), min(int(x1) + 1, 900)):
            deck[x] += 1
    out = []
    for g in SPALTEN:
        fenster = range(g - 45, g + 46)
        tief = min(deck[x] for x in fenster)
        lauf = [x for x in fenster if deck[x] == tief]
        out.append((lauf[0] + lauf[-1]) / 2)
    return out


def absaetze(ws: list[tuple]) -> list[list[tuple[int, str]]]:
    """Je Spalte Absätze aus Zeilen; Absatzgrenze bei einem Zeilenabstand über dem 1,5-Fachen des üblichen."""
    gr = grenzen(ws)
    je: dict[int, list[tuple]] = {0: [], 1: [], 2: [], 3: []}
    for w in ws:
        je[sum((w[0] + w[2]) / 2 >= g for g in gr)].append(w)
    out = []
    for s in range(4):
        zeilen: list[list[tuple]] = []
        for w in sorted(je[s], key=lambda w: (w[1], w[0])):
            if zeilen and abs(w[1] - zeilen[-1][0][1]) < 4:
                zeilen[-1].append(w)
            else:
                zeilen.append([w])
        if not zeilen:
            continue
        ys = [z[0][1] for z in zeilen]
        abst = sorted(b - a for a, b in zip(ys, ys[1:]))
        ueblich = abst[len(abst) // 2] if abst else 10
        absatz: list[str] = []
        vorher = None
        for z in zeilen:
            text = " ".join(w[4] for w in sorted(z, key=lambda w: w[0]))
            if vorher is not None and z[0][1] - vorher > 1.5 * ueblich and absatz:
                out.append((s, absatz)); absatz = []
            absatz.append(text)
            vorher = z[0][1]
        if absatz:
            out.append((s, absatz))
    return out


def fusszahlen(ws: list[tuple]) -> tuple[int | None, int | None]:
    """Gedruckte Seitenzahlen: reine Zahl im unteren Zehntel, links bzw. rechts der Mitte."""
    if not ws:
        return None, None
    unten = max(w[3] for w in ws)
    l = r = None
    for x0, y0, x1, y1, t in ws:
        if y0 > unten - 40 and re.fullmatch(r"\d{1,3}", t):
            if x0 < MITTE:
                l = int(t)
            else:
                r = int(t)
    return l, r


def zusammen(zeilen: list[str]) -> str:
    t = ""
    for z in zeilen:
        t = t[:-1] + z if t.endswith("-") and z[:1].islower() else (t + " " + z if t else z)
    return t


def kopfzeile(rest: str) -> str:
    """Lebensdaten, Grab und Beruf/Titel/Amt bis zum Satzende vor der Biographie: erster Punkt nach dem Semikolon
    (Beruf folgt auf „; “), dessen Wort länger als eine Abkürzung ist („Dr.“, „Kr.“, „d.“ zählen nicht)."""
    start = rest.find(";")
    for m in re.finditer(r"(\S+)\.(?=\s+[A-ZÄÖÜ(]|\s*$)", rest[max(start, 0):]):
        wort = m.group(1)
        if len(wort) >= 5 and not re.fullmatch(r"(?:[A-Za-zäöü]{1,4}\.)+[A-Za-zäöü]*", wort):
            return rest[: max(start, 0) + m.end()].replace("(ohne Abb.)", "").strip()[:300]
    return rest[:300].strip()


def lemmata(pdf: Path, seiten: range):
    for p in seiten:
        ws = woerter(pdf, p)
        l, r = fusszahlen(ws)
        regel = (2 * p - 10, 2 * p - 9)
        for s, zeilen in absaetze(ws):
            text = zusammen(zeilen)
            m = KOPF.match(text)
            if not m or "siehe" in m.group("vorname") or "siehe" in m.group("rest")[:20]:
                continue
            rest = m.group("rest")
            vorname, geburtsname = m.group("vorname").strip(), ""
            if vorname.startswith("geb.") and "," in rest:   # „Krupp, geb. Freiin von Ende, Margarethe, * …“
                geburtsname, (vorname, rest) = vorname, [x.strip() for x in rest.split(",", 1)]
            jahre = JAHR.findall(rest[:160])
            if not jahre:
                continue
            yield dict(pdf_seite=p, buchseite=regel[0 if s < 2 else 1], spalte=s, name=m.group("name").strip(),
                       vorname=vorname, geburtsname=geburtsname, geboren=jahre[0], gestorben=jahre[1] if len(jahre) > 1 else "",
                       kopf=kopfzeile(rest))


def main():
    pdf = Path(sys.argv[1])
    n = int(subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout.split("Pages:")[1].split()[0])
    ziel = Path(__file__).resolve().parent.parent / "build" / "koepfe_lemmata.csv"
    zeilen = list(lemmata(pdf, range(1, n + 1)))
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(zeilen[0]), lineterminator="\n")
        w.writeheader(); w.writerows(zeilen)
    print(f"{len(zeilen)} Lemmaköpfe → {ziel}", file=sys.stderr)


if __name__ == "__main__":
    main()
