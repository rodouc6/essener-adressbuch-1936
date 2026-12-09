"""Personen über die drei Teile, Stufe 1 (Notizen 2026-12-04, Freigabe Christos 2026-12-09): Einträge desselben
Hauses, die nach festen Regeln dieselbe Person sind. Nur was die Regeln eindeutig belegen, wird verknüpft; alle
anderen Namensgleichen gehen als offene Fälle in eine Liste für die spätere Handprüfung (Stufe 2) und bleiben auf
der Seite unverbunden.

Regel A — Eigentümer wohnt im eigenen Haus: Teil-II-Zeile einer Privatperson ⇄ Teil-I-Eintrag im selben Haus mit
gleichem Nachnamen, verträglichem Vornamen und eigener Eigentümermarke; genau ein verträglicher Kandidat im Haus.
Regel B — Gewerbe der Person im selben Haus: Teil-III-Zeile ⇄ Teil-I-Eintrag mit gleichem Nachnamen, verträglichem
Vornamen und gleichem Berufswort (erste vier Buchstaben); genau ein verträglicher Kandidat im Haus.

Was die Regeln nicht erfassen: Personen, die nicht im eigenen Haus wohnen; Vornamen, die in einem Teil fehlen oder
nur als Witwen-/Ehefrauenangabe stehen; die Lücke H–J im Einwohnerverzeichnis.
"""
from __future__ import annotations

import re
from collections import defaultdict

# Wörter der Gewerbezeilen, die nichts über den Beruf sagen (Regel B).
STOPPWOERTER = {"und", "für", "herren", "damen", "verschiedene", "handlung", "geschäft", "gesch", "gegr", "inhaber",
                "fabrik", "sowie", "aller", "großhandlung", "kleinhandlung"}

REGELN = {
    "A": "gleicher Name im selben Haus, Eigentümermarke im Einwohnerverzeichnis, einziger passender Eintrag",
    "B": "gleicher Name im selben Haus, gleiches Berufswort, einziger passender Eintrag",
}


def _teile(vorname: str) -> list[str]:
    return [t for t in re.split(r"[\s,\-]+", (vorname or "").replace(".", ". ")) if t.rstrip(".")]


def vornamen_vertraeglich(a: str, b: str) -> bool:
    """Gleiche Zahl Bestandteile; je Bestandteil gleich oder als Abkürzung (mit Punkt) Anfang des anderen:
    „H.“ ~ „Herm.“ ~ „Hermann“, „Wilh.“ ≁ „Willi“. Fehlt ein Vorname, ist nichts verträglich."""
    A, B = _teile(a), _teile(b)
    if not A or not B or len(A) != len(B):
        return False
    for x, y in zip(A, B):
        xa, ya = x.endswith("."), y.endswith(".")
        x0, y0 = x.rstrip(".").lower(), y.rstrip(".").lower()
        if xa and ya:
            ok = x0.startswith(y0) or y0.startswith(x0)
        elif xa:
            ok = y0.startswith(x0)
        elif ya:
            ok = x0.startswith(y0)
        else:
            ok = x0 == y0
        if not ok:
            return False
    return True


def berufswoerter(text: str, ohne: str = "") -> set[str]:
    """Erste vier Buchstaben der Wörter ab vier Buchstaben, ohne Stoppwörter und ohne die Wörter aus `ohne`
    (Name und Vorname der Person, die in Firmenzeilen mitstehen)."""
    weg = {t[:4] for t in re.findall(r"[a-zäöüß]{4,}", ohne.lower())}
    return {t[:4] for t in re.findall(r"[a-zäöüß]{4,}", (text or "").lower()) if t not in STOPPWOERTER} - weg


def _nachname(e: dict) -> str:
    return (e.get("lastname") or "").strip().lower()


def _gewerbetext(e: dict) -> str:
    """Teil III: Firmenzeile ohne den Namensteil vor dem ersten Komma („Herm. Otter, Schankwirt“ → „Schankwirt“)."""
    f = e.get("Firmenname") or ""
    return f.split(",", 1)[1] if "," in f else f


def verknuepfe_haus(eintraege: list[dict]) -> tuple[list[tuple[str, str, str]], list[dict]]:
    """Regeln A und B für die Einträge eines Hauses. Gibt die sicheren Paare (Teil-I-ID, andere ID, Regel) und die
    offenen Fälle (Namensgleiche, die keine Regel eindeutig belegt) zurück."""
    teil_i = [e for e in eintraege if e.get("teil") == "I" and _nachname(e)]
    paare: list[tuple[str, str, str]] = []
    offen: list[dict] = []
    a_je_i: dict[str, list[dict]] = defaultdict(list)
    for q in eintraege:
        teil = q.get("teil")
        if teil == "II" and not (q.get("_kategorie") == "privatperson" and q.get("Eigentümer")):
            continue
        if teil not in ("II", "III") or not _nachname(q):
            continue
        gleich = [e for e in teil_i if _nachname(e) == _nachname(q)]
        if not gleich:
            continue
        kand = [e for e in gleich if vornamen_vertraeglich(e.get("firstname", ""), q.get("firstname", ""))]
        if teil == "II":
            if len(kand) == 1 and kand[0].get("Eigentümer"):
                a_je_i[kand[0]["id"]].append(q)
                continue
            grund = ("Eigentümermarke fehlt" if len(kand) == 1 else "mehrere passende Einträge" if kand
                     else "Vorname fehlt oder passt nicht")
        else:
            if len(kand) == 1:
                ohne = " ".join([q.get("lastname", ""), q.get("firstname", ""), kand[0].get("firstname", "")])
                q_w = berufswoerter(_gewerbetext(q), ohne)
                i_w = berufswoerter(" ".join([kand[0].get("Beruf o. ä.", ""), kand[0].get("Firmenname", "")]), ohne)
                if q_w & i_w:
                    paare.append((kand[0]["id"], q["id"], "B"))
                    continue
                grund = "Berufswort verschieden"
            else:
                grund = "mehrere passende Einträge" if kand else "Vorname fehlt oder passt nicht"
        offen.append(dict(quelle=q, kandidaten=kand or gleich, grund=grund))
    # Regel A rückwärts: Beanspruchen verschiedene Eigentümerzeilen denselben Einwohner, ist keine sicher.
    # Gleich geschriebene Zeilen (dasselbe Haus unter zwei Straßenschreibungen, B37) sind dieselbe Person.
    for iid, qs in a_je_i.items():
        if len({(_nachname(q), (q.get("firstname") or "").strip()) for q in qs}) == 1:
            paare.extend((iid, q["id"], "A") for q in qs)
        else:
            i = next(e for e in teil_i if e["id"] == iid)
            offen.extend(dict(quelle=q, kandidaten=[i], grund="mehrere Eigentümerzeilen für einen Eintrag") for q in qs)
    return paare, offen


def personen_verweise(paare: list[tuple[str, str, str]]) -> dict[str, list[dict]]:
    """Je Eintrag die anderen Einträge derselben Person: direkte Paare mit ihrer Regel; über einen gemeinsamen
    Teil-I-Eintrag verbundene Teil-II- und Teil-III-Zeilen mit beiden Regeln („A+B“)."""
    je_i: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for iid, andere, regel in paare:
        je_i[iid].append((andere, regel))
    verweise: dict[str, list[dict]] = defaultdict(list)
    for iid, liste in je_i.items():
        for andere, regel in liste:
            verweise[iid].append(dict(id=andere, regel=regel))
            verweise[andere].append(dict(id=iid, regel=regel))
            for dritte, regel2 in liste:
                if dritte != andere:
                    verweise[andere].append(dict(id=dritte, regel="+".join(sorted({regel, regel2}))))
    return dict(verweise)


OFFEN_FELDER = ["haus_id", "teil", "eintrag_id", "seite", "name", "vorname", "beruf_oder_firma", "grund", "kandidaten"]


def _kurz(e: dict) -> str:
    return " ".join(x for x in [e.get("page", ""), f'{e.get("lastname", "")}, {e.get("firstname", "")}'.strip(", "),
                                e.get("Beruf o. ä.", "") or e.get("Firmenname", ""), "[Marke]" if e.get("Eigentümer") else ""] if x)


def verknuepfe_alle(adressen: dict[str, dict]) -> tuple[dict[str, dict[str, list[dict]]], dict, list[dict]]:
    """Alle Häuser: Verweise je Haus (Eintrags-ID → andere Einträge derselben Person), Zahlen je Regel und die
    offenen Fälle als Zeilen für build/personen_stufe2.csv."""
    verweise: dict[str, dict[str, list[dict]]] = {}
    zahlen = {"A": 0, "B": 0, "offen": 0}
    zeilen: list[dict] = []
    for hid, a in adressen.items():
        paare, offen = verknuepfe_haus(a["eintraege"])
        for _, _, r in paare:
            zahlen[r] += 1
        if paare:
            verweise[hid] = personen_verweise(paare)
        zahlen["offen"] += len(offen)
        for o in offen:
            q = o["quelle"]
            zeilen.append(dict(haus_id=hid, teil=q.get("teil", ""), eintrag_id=q["id"], seite=q.get("page", ""),
                               name=q.get("lastname", ""), vorname=q.get("firstname", ""),
                               beruf_oder_firma=q.get("Beruf o. ä.", "") or q.get("Firmenname", ""), grund=o["grund"],
                               kandidaten=" | ".join(_kurz(e) for e in o["kandidaten"])))
    return verweise, zahlen, zeilen


# Stufe 3 (kuratierung/personen_normdaten.csv): Verweise auf „Essener Köpfe“ (nur Seitenzahl), Wikidata, GND,
# Wikipedia und Lebensdaten je Einwohnereintrag. Auf die Seite kommen nur Zeilen, die eine Regel sicher belegt
# („sicher“) oder die von Hand bestätigt sind („geprueft“); Vorschläge der Agenten und Abgelehntes bleiben intern.
NORMDATEN_STATUS = ("sicher", "vorschlag", "geprueft", "abgelehnt")
NORMDATEN_FELDER = ["eintrag_id", "status", "name_adressbuch", "seite_adressbuch", "koepfe_seite", "wikidata", "gnd",
                    "wikipedia", "geboren", "geburtsort", "gestorben", "sterbeort", "beruf", "lebensdaten_quelle",
                    "beleg", "anmerkung", "bearbeiter", "datum"]
_NORMDATEN_EXPORT = ["koepfe_seite", "wikidata", "gnd", "wikipedia", "geboren", "geburtsort", "gestorben", "sterbeort",
                     "beruf", "lebensdaten_quelle"]


def normdaten_export(zeilen: list[dict]) -> dict[str, dict]:
    """Eintrags-ID → Felder für die Hausscherben (nur belegte Felder). Unbekannter Status oder doppelte Eintrags-ID
    ist ein Fehler der Kuratierung und bricht den Export ab."""
    out: dict[str, dict] = {}
    for z in zeilen:
        if z.get("status") not in NORMDATEN_STATUS:
            raise ValueError(f"personen_normdaten.csv: unbekannter Status {z.get('status')!r} bei {z.get('eintrag_id')}")
        if z["status"] not in ("sicher", "geprueft"):
            continue
        if z["eintrag_id"] in out:
            raise ValueError(f"personen_normdaten.csv: Eintrag {z['eintrag_id']} doppelt")
        out[z["eintrag_id"]] = {k: z[k] for k in _NORMDATEN_EXPORT if z.get(k)}
    return out
