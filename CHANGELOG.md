# Änderungen

Was sich an Webanwendung und Daten geändert hat, in Alltagssprache. Neueste Einträge oben. Jeder Abschnitt
nennt den Datenstand, der mit der Veröffentlichung online ging. Ältere Änderungen stehen in der Git-Geschichte.

Abschnitte: **Neu** (neue Funktionen), **Geändert** (sichtbar anders als vorher), **Daten** (Zählungen oder
Zuordnungen haben sich geändert — wichtig für alle, die mit den Zahlen arbeiten), **Behoben**.

## Unveröffentlicht

### Neu
- Karte: Ladeanzeige für den Stadtplan 1935. Der Server der Stadt Essen antwortet langsam; solange Kartenteile
  unterwegs sind, dreht sich eine kleine Marke am Knopf „1935“, und beim Einschalten steht über der Karte
  „Stadtplan 1935 wird geladen“.
- Schlaglichter: Kapitel „Werkswohnungen 1936“ (vorerst nur in der Vorschau): Karte aller Häuser von Industrie-
  und Bergbaugesellschaften nach Unternehmen, Bewohner je Unternehmen nach sozialer Stellung und nach Berufsgruppe,
  im Vergleich zu Häusern von Privatleuten und Genossenschaften. Methode und Grenzen: `docs/werkswohnungen.md`.
- Startseite: Einträge erscheinen als ruhig ein- und ausblendende Kärtchen auf dem Stadtplan (Einwohner blau,
  Gewerbe orange); Knopf „Bewegung anhalten“.
- Startseite: kurze Einleitung mit drei Fragen; Datenstand in der Fußzeile.
- Hausansicht: „Dieselbe Person“ verbindet Einträge eines Hauses über die Buchteile, wenn feste Regeln sie
  eindeutig belegen — der Eigentümer, der im eigenen Haus wohnt (Teil II ⇄ Teil I), und das Gewerbe des Bewohners
  im selben Haus (Teil III ⇄ Teil I). Unsichere Fälle bleiben unverbunden. Regeln: `docs/pipeline.md`.
- Hausansicht: Bei 162 Einträgen stehen Lebensdaten und Verweise auf „Essener Köpfe“ (Seitenzahl), Wikipedia,
  Wikidata und GND — 56 nach fester Regel eindeutig, 106 nach Prüfung des Artikels durch Hilfsagenten und Handprüfung.
- Karte (vorerst nur als Vorschau unter `karte.html?thema=stolpersteine`): Thema „Stolpersteine“ — Häuser, vor denen
  heute ein Stolperstein liegt (309 von 467 Steinen an 142 Häusern, Zuordnung über die heutige Adresse), mit Inschrift
  in der Hausansicht; Personen im Adressbuch nur nach Handprüfung. Quelle: Wikipedia-Listen, CC BY-SA 4.0.

### Geändert
- Neue Adresse der Seite: <https://rodouniklis.github.io/essener-adressbuch-1936/> (das GitHub-Konto wurde umbenannt). Die alte
  Adresse unter rodouc6.github.io führt ins Leere; alle eigenen Verweise und das Vorschaubild nennen die neue.
- Karte: Wer einen einzelnen Eintrag öffnet (Kärtchen der Startseite, Suchvorschlag, Name im Informationsfenster,
  „Dieselbe Person“, geteilter Link), sieht ihn in der Farbe seines Teils hervorgehoben — in der Hausansicht mit
  Kennzeile („Gewerbe · gewählt“), auf der Karte als Ring und als kleines Kärtchen am Punkt; ein Klick darauf öffnet das
  volle Informationsfenster, in dem der Eintrag vorn steht. Am Handy nur Ring und Hausansicht. Die Hervorhebung bleibt
  beim Wechsel der Reiter erhalten und war vorher für alle Teile blau.
- Über das Projekt: Vergleich mit den Volkszählungen 1933 (654.461 Einwohner) und 1939 (666.743): rund 28–29
  Einträge im Einwohnerverzeichnis je 100 Einwohner, mit der H–J-Lücke etwa 32 — nur für die ganze Stadt,
  Stadtteilzahlen fehlen.
- Favicon auf allen Seiten: ein aufgeschlagenes Adressbuch, links eine Seite in Spalten wie im Original, rechts der
  Stadtplan mit drei Punkten in den Farben der Buchteile; im Tab freistehend mit dunklem Rand, auf dem
  Handy-Startbildschirm auf dunklem Grund. Dasselbe Zeichen oben in der README und im Vorschaubild für
  geteilte Links auf Website und Repo (`site/bilder/vorschaubild.png`, erzeugt mit `werkzeuge/favicon_bauen.py`);
  alle Seiten außer dem Impressum haben dafür Vorschau-Angaben (Bild, Titel, Kurzbeschreibung).
- Android: eigenes Symbol beim Ablegen der Seite auf dem Startbildschirm (192/512 px, auch in der zuschneidbaren
  Fassung für runde und eckige Symbolformen), über `site/manifest.webmanifest`.
- Startseite: Kennzahlen, Kacheln und Lücken-Hinweis auf dunklem statt hellem Glas, Schrift heller; alle Texte
  erreichen jetzt das Kontrastmaß 4,5:1 (WCAG AA) auch über hellen Stellen des Stadtplans.

### Daten
- Eigentümer an 208 Häusern verschwundener Straßen berichtigt: Straßen, die es heute nicht mehr gibt, galten alle als dieselbe;
  deshalb übernahmen 196 Häuser Eigentümer gleicher Hausnummern aus fremden Straßen (seit 2026-09-26). Bei 136 Häusern ändert
  sich die Eigentümerklasse, z. B. Bergbau 4.908 → 4.913 Häuser.
- Neue Auswertungsebene „je Hauseigentümer“ (`site/daten/ebenen/eigentuemer.json`).
- Personen, Stufe 1: 7.967 Eigentümerzeilen und 6.803 Gewerbezeilen mit einem Einwohnereintrag verknüpft (Feld `person` in den Hausdateien).
- Startseite: 210 Beispieleinträge, räumlich gestreut im Ausschnitt des Stadtplans (`startseite.json`).
### Behoben
- Karte: Der Vermerk „Work in progress · Datenstand“ liegt am Desktop nicht mehr über der letzten Zeile der Seitenleiste.
- Suche: Personen ohne Vornamen im Adressbuch stehen am Ende der Trefferliste (bei „Schmitz“ standen vorher 47 Zeilen ohne
  Vornamen und Beruf vor allen anderen).
- Karte: Die offene Hausansicht verschwand, sobald man den Stadtplan 1935, die Zechen, die Grundkarte, einen Buchteil
  oder ein Thema umschaltete. Sie bleibt jetzt stehen (bei Buchteil und Thema neu gezeichnet, ohne dass die Karte springt).

