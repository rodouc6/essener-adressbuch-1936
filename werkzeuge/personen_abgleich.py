"""Personen Stufe 3: Lemmata aus „Essener Köpfe“ und Wikidata-Personen mit Essen-Bezug gegen das Adressbuch abgleichen.

Aufruf:  python3 werkzeuge/personen_abgleich.py   → build/personen_abgleich.csv

Eingaben (alle in build/, nicht versioniert): eintraege.csv (Stufe 05), koepfe_lemmata.csv (werkzeuge/koepfe_lemmata.py),
wikidata_essen.csv (werkzeuge/wikidata_essen_laden.py).

Je Person der Quelle die Einträge mit gleichem Nachnamen und verträglichem Vornamen (Abkürzung als Anfang eines der
Vornamen der Quelle; Titel wie „Dr.“ zählen nicht als Vorname). Beleg = gemeinsames Berufs-, Titel- oder Amtswort
(s. gemeinsame(); Quelle: bei den Köpfen der Teil der Kopfzeile nach den Lebensdaten, bei Wikidata Beschreibung
und Berufe) oder gemeinsamer Doktortitel. Stufe:
  sicher         genau ein verträglicher Einwohnereintrag (Teil I) in ganz Essen, mit Beleg; Nachname nicht H–J
  wahrscheinlich ein Eintrag mit Beleg, aber weitere verträgliche Namensgleiche oder Nachname H–J (Lücke in Teil I),
                 oder nur Teil II/III
  moeglich       verträgliche Namensgleiche ohne Beleg
Nur „sicher“ wird ohne Vorlage übernommen; alles andere geht in die Prüfung.
"""
from __future__ import annotations

import csv
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

W = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(W))
from pipeline.lib.personen import vornamen_vertraeglich  # noqa: E402

TITEL = {"dr", "prof", "professor", "med", "jur", "phil", "rer", "pol", "nat", "theol", "dipl", "ing", "h", "c", "e",
         "hc", "eh", "techn", "oec", "vet", "dent", "mont", "geh", "rat", "a", "d", "et", "sc"}
STOPP = {"essen", "friedhof", "ostfriedhof", "südwestfriedhof", "parkfriedhof", "nordfriedhof", "ohne", "sohn", "tochter",
         "deutscher", "deutsche", "abgeordneter", "mitglied", "unbekannt", "jetzt", "bzw", "sowie", "und", "der", "des",
         "person", "politiker", "politikerin", "ehrenbürger", "ehrenbürgerin"}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFC", s or "").lower().replace("ß", "ss").replace("-", " ")
    s = re.sub(r"\bvon\b", "v", s); s = re.sub(r"\bund\b", "u", s)
    return " ".join(re.sub(r"[^a-zäöü ]", " ", s).split())


def nachnamen_varianten(n: str) -> set[str]:
    """OCR-Varianten der Köpfe: „ii“ für „ü“, „Cari“ für „Carl“ (nur für Nachnamen „ii“)."""
    a = norm(n)
    return {a, a.replace("ii", "ü")}


def ohne_titel(vorname: str) -> str:
    teile = [t for t in re.split(r"[\s,]+", vorname or "") if t and t.rstrip(".").lower() not in TITEL]
    return " ".join(teile)


def vornamen_quelle(v: str) -> list[str]:
    v = re.sub(r"[()]", " ", (v or "").replace("Cari", "Carl"))
    return [t for t in re.split(r"[\s,|]+", v) if t and t[0].isupper()]


def passt(ab_vorname: str, quelle: list[str]) -> bool:
    """Jeder Bestandteil des Adressbuch-Vornamens passt zu einem Vornamen der Quelle (Rufname kann jeder sein)."""
    teile = ohne_titel(ab_vorname).replace("-", " ").split()
    return bool(teile) and bool(quelle) and all(any(vornamen_vertraeglich(t, q) for q in quelle) for t in teile)


def woerter(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-zäöüß]{4,}", (text or "").lower()) if t not in STOPP}


def gemeinsame(a: set[str], b: set[str]) -> list[str]:
    """Wörter beider Seiten, bei denen das kürzere (ab vier Buchstaben) Anfang des längeren ist oder die mindestens sieben
    Anfangsbuchstaben teilen: „Verl.“ ~ „Verlagsbuchhändler“, „Bürgermstr.“ ~ „Bürgermeister“, aber „Monteur“ ≁
    „Montanindustrie“, „Reichsb.“ ≁ „Reichstagsabgeordneter“."""
    out = set()
    for x in a:
        for y in b:
            n = 0
            while n < min(len(x), len(y)) and x[n] == y[n]:
                n += 1
            if n >= 7 or (n == min(len(x), len(y)) and n >= 4):
                out.add(x if len(x) <= len(y) else y)
    return sorted(out)


def doktor(text: str) -> bool:
    return bool(re.search(r"\bDr\b\.?|\bDr\.", text or ""))


def quellen() -> list[dict]:
    out = []
    for r in csv.DictReader(open(W / "build" / "koepfe_lemmata.csv", encoding="utf-8")):
        if int(r["geboren"]) > 1916 or (r["gestorben"] and int(r["gestorben"]) < 1936):
            continue
        kopf = r["kopf"]
        beruf = kopf.split(";", 1)[1] if ";" in kopf else kopf
        out.append(dict(quelle="koepfe", schluessel=f'S. {r["buchseite"]}: {r["name"]}, {r["vorname"]}',
                        nachnamen=nachnamen_varianten(r["name"]), vornamen=vornamen_quelle(r["vorname"]),
                        jahre=f'{r["geboren"]}–{r["gestorben"]}', beleg_text=beruf, doktor=doktor(kopf),
                        seite=r["buchseite"], name=f'{r["name"]}, {r["vorname"]}'))
    for r in csv.DictReader(open(W / "build" / "wikidata_essen.csv", encoding="utf-8")):
        label = r["pLabel"]
        nn = {norm(x) for x in r["nachnamen"].split("|") if x} or {norm(label.split()[-1])}
        vn = vornamen_quelle(r["vornamen"]) or vornamen_quelle(" ".join(label.split()[:-1]))
        text = f'{r["pDescription"]} {r["berufe"].replace("|", " ")}'
        out.append(dict(quelle="wikidata", schluessel=r["qid"], nachnamen=nn, vornamen=vn,
                        jahre=f'{r["geb"]}–{r["tod"]}', beleg_text=text, doktor=False, seite="",
                        name=label, artikel=r["artikel"], gnd=r["gnd"]))
    return out


def main():
    ab = defaultdict(list)
    for e in csv.DictReader(open(W / "build" / "eintraege.csv", encoding="utf-8")):
        if e["lastname"]:
            ab[norm(e["lastname"])].append(e)
    zeilen = []
    for q in quellen():
        kand = [e for n in q["nachnamen"] for e in ab.get(n, []) if passt(e["firstname"], q["vornamen"])]
        if not kand:
            continue
        qw = woerter(q["beleg_text"])
        def beleg(e):
            titel = " ".join(x for x in re.split(r"[\s,]+", e["firstname"]) if x.rstrip(".").lower() in TITEL)   # Vorname zählt nicht
            t = " ".join([titel, e["Beruf o. ä."], e["Firmenname"]])
            gemeinsam = gemeinsame(qw, woerter(t)) + (["Dr."] if q["doktor"] and doktor(t) else [])
            return gemeinsam
        teil_i = [e for e in kand if e["teil"] == "I"]
        mit = [e for e in kand if beleg(e)]
        hj = any(n[:1] in "hij" for n in q["nachnamen"])
        if len(teil_i) == 1 and beleg(teil_i[0]) and not hj:
            stufe = "sicher"
        elif mit:
            stufe = "wahrscheinlich"
        else:
            stufe = "moeglich"
        for e in kand:
            zeilen.append(dict(stufe=stufe, quelle=q["quelle"], schluessel=q["schluessel"], name_quelle=q["name"],
                               jahre=q["jahre"], beleg_quelle=q["beleg_text"][:160], artikel=q.get("artikel", ""),
                               gnd=q.get("gnd", ""), seite_koepfe=q["seite"], eintrag_id=e["id"], teil=e["teil"],
                               seite_ab=e["page"], name_ab=f'{e["lastname"]}, {e["firstname"]}',
                               beruf_ab=e["Beruf o. ä."] or e["Firmenname"], adresse_ab=e["Adresse"],
                               beleg=" ".join(beleg(e)), kandidaten_n=len(kand), teil_i_n=len(teil_i)))
    ziel = W / "build" / "personen_abgleich.csv"
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(zeilen[0]), lineterminator="\n")
        w.writeheader(); w.writerows(zeilen)
    print(f"{len(zeilen)} Zeilen → {ziel}", file=sys.stderr)


if __name__ == "__main__":
    main()
