"""Personen mit Essen-Bezug aus Wikidata laden (Personen Stufe 3, Abgleich mit dem Adressbuch).

Aufruf:  python3 werkzeuge/wikidata_essen_laden.py   → build/wikidata_essen.csv

Drei Abfragen an query.wikidata.org (nur lesend, allgemeine Kennung als User-Agent):
1. alle Orte innerhalb Essens (P131* Q2066) samt Essen selbst;
2. Menschen (Q5), geboren 1830–1916, mit Geburts-, Sterbe-, Wohn- oder Wirkungsort (P19, P20, P551, P937) dort;
3. je 150 Personen: Name, Beschreibung, Lebensjahre, Geburts- und Sterbedatum mit Genauigkeit (11 = Tag, 10 = Monat,
   9 = Jahr; nur Aussagen höchsten Rangs, wikibase:BestRank — sonst greift SAMPLE auch ungenaue Nebenaussagen), Geburts- und Sterbeort (P19, P20), GND (P227), Artikel der deutschen Wikipedia, Berufe (P106), Vor- und
   Nachnamen (P735, P734).
Behalten werden Personen, die 1936 vermutlich lebten (kein Sterbejahr oder Sterbejahr ab 1936). Wikidata ist eine
offene Datenbank mit Fehlern und Lücken; ein Treffer ist ein Hinweis, kein Beleg — Grundlage des Abgleichs bleibt der
Adressbucheintrag (werkzeuge/personen_abgleich.py).
"""
from __future__ import annotations

import csv
import io
import time
import urllib.parse
import urllib.request
from pathlib import Path

W = Path(__file__).resolve().parent.parent
ENDPUNKT = "https://query.wikidata.org/sparql"
UA = "adressbuch-abgleich/0.1 (research script)"
BEZUG = '(wdt:P19 "Geburtsort") (wdt:P20 "Sterbeort") (wdt:P551 "Wohnort") (wdt:P937 "Wirkungsort")'


def frage(q: str) -> list[dict]:
    daten = urllib.parse.urlencode({"query": q}).encode()
    for versuch in range(5):
        try:
            req = urllib.request.Request(ENDPUNKT, data=daten, headers={"Accept": "text/csv", "User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
        except Exception as fehler:   # 429/502/504 bei Last: warten und wiederholen
            print("Wikidata:", fehler, "— neuer Versuch")
            time.sleep(15 * (versuch + 1))
    raise RuntimeError("Wikidata-Abfrage fehlgeschlagen")


def qid(uri: str) -> str:
    return uri.rsplit("/", 1)[1]


def main():
    orte = [qid(r["ort"]) for r in frage("SELECT DISTINCT ?ort WHERE { ?ort wdt:P131* wd:Q2066 . }")] + ["Q2066"]
    bezug: dict[str, set[str]] = {}
    for i in range(0, len(orte), 300):
        werte = " ".join("wd:" + o for o in orte[i:i + 300])
        for r in frage(f'''SELECT DISTINCT ?p ?bezug WHERE {{ VALUES ?ort {{ {werte} }} VALUES (?prop ?bezug) {{ {BEZUG} }}
                ?p ?prop ?ort . ?p wdt:P31 wd:Q5 . ?p wdt:P569 ?g . FILTER(YEAR(?g) >= 1830 && YEAR(?g) <= 1916) }}'''):
            bezug.setdefault(qid(r["p"]), set()).add(r["bezug"])
        time.sleep(2)
    ids = sorted(bezug)
    zeilen = []
    for i in range(0, len(ids), 150):
        werte = " ".join("wd:" + o for o in ids[i:i + 150])
        for r in frage(f'''SELECT ?p ?pLabel ?pDescription (YEAR(SAMPLE(?gd)) AS ?geb) (YEAR(SAMPLE(?td)) AS ?tod)
              (SAMPLE(?g) AS ?gnd) (SAMPLE(?a) AS ?artikel) (GROUP_CONCAT(DISTINCT ?berufL; separator="|") AS ?berufe)
              (GROUP_CONCAT(DISTINCT ?vnL; separator="|") AS ?vornamen) (GROUP_CONCAT(DISTINCT ?nnL; separator="|") AS ?nachnamen)
              (SAMPLE(?gd) AS ?geburtsdatum) (SAMPLE(?gp) AS ?geburtsgenau) (SAMPLE(?td) AS ?sterbedatum) (SAMPLE(?tp) AS ?sterbegenau)
              (GROUP_CONCAT(DISTINCT ?goL; separator="|") AS ?geburtsort) (GROUP_CONCAT(DISTINCT ?toL; separator="|") AS ?sterbeort)
            WHERE {{ VALUES ?p {{ {werte} }}
              ?p p:P569 ?gs . ?gs a wikibase:BestRank ; psv:P569 [ wikibase:timeValue ?gd ; wikibase:timePrecision ?gp ] .
              OPTIONAL {{ ?p p:P570 ?ts . ?ts a wikibase:BestRank ; psv:P570 [ wikibase:timeValue ?td ; wikibase:timePrecision ?tp ] . }}
              OPTIONAL {{ ?p wdt:P19 ?go . ?go rdfs:label ?goL . FILTER(LANG(?goL)="de") }}
              OPTIONAL {{ ?p wdt:P20 ?to . ?to rdfs:label ?toL . FILTER(LANG(?toL)="de") }}
              OPTIONAL {{ ?p wdt:P227 ?g . }}
              OPTIONAL {{ ?a schema:about ?p ; schema:isPartOf <https://de.wikipedia.org/> . }}
              OPTIONAL {{ ?p wdt:P106 ?b . ?b rdfs:label ?berufL . FILTER(LANG(?berufL)="de") }}
              OPTIONAL {{ ?p wdt:P735 ?vn . ?vn rdfs:label ?vnL . FILTER(LANG(?vnL) IN ("de","mul","en")) }}
              OPTIONAL {{ ?p wdt:P734 ?nn . ?nn rdfs:label ?nnL . FILTER(LANG(?nnL) IN ("de","mul","en")) }}
              SERVICE wikibase:label {{ bd:serviceParam wikibase:language "de,en". }}
            }} GROUP BY ?p ?pLabel ?pDescription'''):
            r["qid"] = qid(r.pop("p"))
            r["bezug"] = "|".join(sorted(bezug[r["qid"]]))
            if not r["tod"] or int(r["tod"]) >= 1936:
                zeilen.append(r)
        time.sleep(2)
    ziel = W / "build" / "wikidata_essen.csv"
    with open(ziel, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["pLabel", "pDescription", "geb", "tod", "gnd", "artikel", "berufe", "vornamen",
                                          "nachnamen", "geburtsdatum", "geburtsgenau", "sterbedatum", "sterbegenau",
                                          "geburtsort", "sterbeort", "qid", "bezug"], lineterminator="\n")
        w.writeheader(); w.writerows(zeilen)
    print(f"{len(bezug)} Personen mit Essen-Bezug, {len(zeilen)} 1936 vermutlich lebend → {ziel}")


if __name__ == "__main__":
    main()
