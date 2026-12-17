"""Messung zur Zählregel (2026-12-14): Eigentümerzeilen (Teil II) mit geprüftem Beruf – wie viele doppeln einen
Einwohner (Teil I)? Liest nur das Datenpaket unter site/daten, ändert nichts. Aufruf aus dem Projektordner:
    PYTHONPATH=. python3 werkzeuge/messe_eigentuemer_doppelt.py
Grenze: In Teil II steht der Vorname meist nur als Anfangsbuchstabe; der stadtweite Abgleich ist deshalb eine
Schätzung, kein Nachweis."""
import json, sys, random
from pathlib import Path
from collections import Counter, defaultdict
from pipeline.lib.eintragstabelle import aus_paket
from pipeline.lib.personen import vornamen_vertraeglich

h = aus_paket(Path("site/daten"))
teil_i = defaultdict(list)          # nachname -> Teil-I-Einträge
ids_i = {}
for hid, es in h.items():
    for e in es:
        if e["teil"] == "I" and e["name"].strip():
            teil_i[e["name"].strip().lower()].append((hid, e))
            ids_i[e["id"]] = e
anz_i = sum(len(v) for v in teil_i.values())
print("Teil I mit Namen:", anz_i)

II = [(hid, e) for hid, es in h.items() for e in es if e["teil"] == "II" and e["beruf_norm"]]
print("Teil II mit geprüftem Beruf:", len(II))

klassen = Counter()
bsp = defaultdict(list)
luecke = Counter()
je_gruppe = defaultdict(Counter)
schon_verknuepft = 0
for hid, e in II:
    verkn = [p for p in e.get("person", []) if p["id"] in ids_i]
    if verkn:
        k = "1 verknüpft (Regel A, selbes Haus)"
    elif e["wohnort"]:
        k = "2 auswärtiger Wohnort angegeben"
    else:
        nn = e["name"].strip().lower()
        gleich = teil_i.get(nn, [])
        kand = [(h2, x) for h2, x in gleich if vornamen_vertraeglich(x["vorname"], e["vorname"])]
        kb = [(h2, x) for h2, x in kand if x["beruf_norm"] == e["beruf_norm"]]
        im_haus = [x for h2, x in kand if h2 == hid]
        if not e["vorname"].strip():
            k = "7 ohne Vornamen, nicht prüfbar"
        elif len(kb) == 1:
            k = "3 stadtweit genau ein Einwohner: Name, Vorname verträglich, gleicher Beruf"
            if kb[0][1].get("person"):
                schon_verknuepft += 1
        elif len(kb) > 1:
            k = "4 stadtweit mehrere solche Einwohner"
        elif kand:
            k = "5 Name und Vorname passen, Beruf anders"
        else:
            k = "6 kein passender Einwohner"
            if nn[:1] in "hij":
                luecke["H–J"] += 1
        if im_haus and not k.startswith("7"):
            luecke["Namensgleicher im selben Haus (offener Fall)"] += 1
    klassen[k] += 1
    je_gruppe[e["gruppe"]][k[0]] += 1
    if len(bsp[k]) < 400:
        bsp[k].append((hid, e))

for k in sorted(klassen):
    print(f"{klassen[k]:6d}  {k}")
print("Summe", sum(klassen.values()))
print("Nebenzahlen:", dict(luecke), "| Klasse 3, Einwohner schon mit anderer Zeile verknüpft:", schon_verknuepft)
print("Bergbau B21 je Klasse:", dict(sorted(je_gruppe["B21"].items())))
# Vornamen-Form in Teil II: wie oft nur ein Anfangsbuchstabe?
kurz = sum(1 for _, e in II if len(e["vorname"].strip().rstrip(".")) == 1)
print("Vorname nur ein Buchstabe:", kurz, "von", len(II))
random.seed(7)
for k in sorted(bsp):
    if k[0] in "356":
        print("\n", k)
        for hid, e in random.sample(bsp[k], 5):
            print("   ", e["seite"], e["name"], e["vorname"], "|", e["beruf"], "→", e["beruf_norm"], "| Haus", hid)
