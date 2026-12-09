# Perspektiven — Kapitel-Schema

Stand 2026-09-27: Vier Kapitel angelegt (0 Die Datenbasis; Wohneigentum; Soziale Stellung; Gewerbe und
Versorgung), alle mit `freigegeben: false` — die Texte sind Entwürfe zur Handprüfung, keins ist freigegeben.
Nach außen heißt die Seite „Schlaglichter“ (`site/schlaglichter.html`); die Codenamen bleiben `perspektiven`.

Die Scrollytelling-Seite „Perspektiven" (Spec §6.2) besteht aus Kapiteln. Jedes Kapitel ist eine JSON-Datei
unter `kuratierung/perspektiven/<id>.json`, die der Projektleiter von Hand pflegt (mit LLM-Vorschlag,
Handprüfung — wie bei den anderen Kuratierungstabellen). `pipeline/lib/perspektiven.py` prüft, lädt und
exportiert diese Kapitel; `pipeline/06_karte_export.py` ruft das bei jedem Lauf auf.

## Schema

Pflichtfelder eines Kapitels (`PFLICHT` in `pipeline/lib/perspektiven.py`):

| Feld | Typ | Bedeutung |
| --- | --- | --- |
| `id` | str | Dateiname ohne `.json`, zugleich URL-Baustein |
| `reihenfolge` | int | Sortierung im Index und auf der Seite |
| `titel` | str | Kapitelüberschrift |
| `untertitel` | str | Kurzzeile unter dem Titel |
| `freigegeben` | bool | siehe „Freigabe" unten |
| `einleitung` | str | einleitender Fließtext vor dem ersten Schritt |
| `schritte` | list[dict] | die Scrollama-Schritte, siehe unten |
| `grenzen` | str | Fließtext zu Reichweite und Lücken der Daten, mit Platzhaltern (siehe unten) |
| `datenbasis` | str | Unterzeile unter dem Titel mit Platzhaltern; Pflicht (nicht leer) für Fachkapitel, leer in Kapitel 0 |
| `datenbasis_schritt` | str | Schritt-id in Kapitel 0, auf die „Datenbasis ›“ verweist (Anker `#s-datenbasis-<id>`); Link nur, wenn Kapitel 0 sichtbar ist |
| `ausschluss` | str | Text für das graue Segment (Legende, Hover, Detailkasten), z. B. „ohne Eigentümerangabe oder Eigentümer nicht zugeordnet“ |
| `quellen` | list[str] | Quellenangaben, am Kapitelende angezeigt |

Jeder Schritt in `schritte` (`PFLICHT_SCHRITT`):

| Feld | Typ | Bedeutung |
| --- | --- | --- |
| `id` | str | eindeutig innerhalb des Kapitels (Kurzform `wie:<id>` verweist darauf) |
| `text` | str | der Scrollama-Text neben/über der Ansicht |
| `beschreibung` | str | Alt-Text / Beschreibung der Ansicht für Redaktion und Barrierefreiheit |
| `hervorheben` | list[str] | Namen (Stadtteile, Eigentümer, …), die die Ansicht optisch hervorhebt |
| `ansicht` | dict | siehe unten |

Jede `ansicht` (`PFLICHT_ANSICHT`) trägt dieselben Felder wie die Ansicht-Definition der Karte (Global
Constraints der Spec), mit einer Erweiterung in `form`:

| Feld | erlaubte Werte | Bedeutung |
| --- | --- | --- |
| `daten` | `stellung, gruppe, niveau, besitz, gewerbe` | welche Kuratierung die Ansicht einfärbt |
| `ebene` | `adresse, strasse, stadtteil, hex, eigentuemer` | Aggregationsebene (`eigentuemer`: siehe unten) |
| `form` | `karte, stadtteilkarte, bubbles, balken, multiples, rangliste` | Darstellungsform |
| `gruppen` | list[dict] oder `"wie:<schritt-id>"` | siehe „Gruppen und die Kurzform `wie:`" |
| `kaufleute` | `unbestimmt, angestellte, selbstaendige` | Kaufleute-Filter wie in der Karte |
| `unsicher` | bool | unsichere Zuordnungen mit anzeigen? |
| `mass` | `anteil, dominant, mischung, dichte` | Kennzahl je Einheit |
| `bezug` | str | bei `mass anteil`/`dichte`: Name der Bezugsgruppe (muss in `gruppen` vorkommen) |
| `min_n` | int ≥ 0 | Mindestzahl der Nennungen je Einheit (bei `mass: "dichte"`: der Teil-I-Einträge der Einheit), sonst grau/ausgeblendet |
| `filter` | dict | zusätzliche Einschränkung, z. B. `{"top": 15}` bei Ranglisten |
| `karte` | dict oder `null` | Kartenausschnitt, falls die Ansicht einen eigenen braucht |

`form: "stadtteilkarte"` ist in den Kapiteln der Name für `form: "karte"` mit `ebene: "stadtteil"` als
eigenständiges Perspektiven-SVG (nicht die interaktive MapLibre-Karte der Basiskarte) — deshalb führt das
Schema `stadtteilkarte` zusätzlich zu `karte` als eigenen Wert. `mass: "dichte"` ist nur mit
`daten: "gewerbe"` zulässig (Dichte ergibt nur bei Gewerbebetrieben je Fläche/Adresse einen Sinn); jede
andere Kombination meldet `pruefe_kapitel` als Fehler.

`pruefe_kapitel(k) -> list[str]` gibt eine Liste von Fehlertexten zurück (leer = gültiges Kapitel): fehlende
Pflichtfelder, unbekannte Werte in `daten/ebene/form/mass/kaufleute`, doppelte Schritt- oder Gruppennamen,
unvollständige Gruppen (`name`, `aus`, `farbe` fehlen), `bezug`, der keine der `gruppen` ist, `min_n` das
keine ganze Zahl ≥ 0 ist, und die `mass dichte`/`daten gewerbe`-Kopplung.

## Gruppen und die Kurzform `wie:`

Eine Gruppe ist `{"name": str, "aus": list[str], "farbe": str}` — `aus` sind die Rohwerte der jeweiligen
Kuratierung (z. B. bei `daten: "besitz"` die Kategorien aus `kuratierung/eigentuemer.csv`), `farbe` ein
Hex-Farbwert. Wiederholt ein Schritt dieselben Gruppen wie ein vorheriger (z. B. die Bubbles- und die
Rangliste-Ansicht dieselben Besitzklassen wie die Anteile-Ansicht), spart `"gruppen": "wie:<schritt-id>"`
die Wiederholung. `lade_kapitel` löst das beim Laden auf: Es kopiert die Gruppenliste des Schritts mit
dieser `id` (tiefe Kopie, damit spätere Änderungen der einen Ansicht die andere nicht mitverändern) und
ersetzt damit die Kurzform. Verweist `wie:` auf eine nicht vorhandene Schritt-`id`, bricht das Laden mit
einem `KeyError` ab — das ist bewusst laut, statt eine leere Gruppenliste zu erfinden. `pruefe_kapitel` prüft
erst nach dieser Auflösung, sieht also nur noch echte Gruppenlisten.

## Farben der Themenklassen kommen von der Karte

Bei `daten` `stellung`, `besitz` und `bergbau` gibt es dieselben Klassen auch als Kartenthema
(`kuratierung/themen/berufe.json`, `besitz.json`, `bergbau.json`, Farbfeld `farbe.feld` = Datenkern). Damit eine
Klasse auf Karte und Schlaglichtern dieselbe Farbe hat, lässt eine Gruppe aus Themenklassen `farbe` weg:
`lade_kapitel` setzt die Kartenfarbe ihrer ersten Klasse (`aus[0]`) ein (`fuelle_themenfarben`), z. B.
`{"name": "Kaufleute (Stellung unbestimmt)", "aus": ["kaufleute"]}` → `#111827`. Eine Palette ändert man
deshalb nur in der Themendatei. Eigene Farben tragen nur Zusammenfassungen mehrerer Klassen („Bürgertum“,
„übrige bestimmte“, „Zechen und Werke“) und Gruppen, die keine Themenklasse sind (Bergbaugesellschaften,
Branchen). Nennt eine Gruppe aus genau einer Themenklasse doch eine abweichende Farbe, bricht der Export ab
(`pruefe_themenfarben`).

## Ebene `eigentuemer` (Kapitel Werkswohnungen, 2026-12-09)

`site/daten/ebenen/eigentuemer.json` (`aggregiere(adressen, "eigentuemer")` in `pipeline/lib/ebenen.py`) trägt je
geprüftem, identifiziertem Eigentümer die Zählfelder aller seiner Häuser — eigene Teil-II-Zeile mit Identität oder
Hausnummernspanne, dieselbe Regel wie der Eigentümerindex (`eigentuemer_von`). Dazu je Besitzklasse eine
Vergleichseinheit `klasse:<kategorie>` über alle Häuser der Klasse. Ein Haus mit zwei Eigentümern zählt bei beiden.
Eigentümer haben keine Lage: `pruefe_kapitel` lässt die Ebene nur mit `form` `balken` oder `rangliste` zu und
verlangt `filter.einheiten` (Liste der Eigentümernamen bzw. `klasse:…`) oder `filter.top`.

Filterfelder dazu: `einheiten` (Auswahl nach id, auch auf anderen Ebenen nutzbar), `namen` (Kurznamen für die
Beschriftung, `{id: "Krupp"}`), bei der Punktkarte im Zustand `haeuser` außerdem `besitz` (Besitzklassen der
gezeigten Häuser; ohne Angabe nur `bergbau`, wie im Bergbau-Kapitel). „Auf der Karte öffnen“ führt bei dieser Ebene in
den Vergleich der ersten fünf Eigentümer; der Detailkasten verlinkt einen einzelnen Eigentümer ebenso.

## Trichter-Ansicht (`daten: "kennzahlen"`, `form: "trichter"`)

Kapitel 0 „Die Datenbasis“ zeichnet keine Ebenen, sondern Kennzahlen aus `site/daten/kennzahlen.json`.
Die Ansicht trägt statt `gruppen` eine Liste `stufen`, jede mit `name`, `aus` (Schlüssel in kennzahlen.json),
`farbe`, optional `segmente` (gleiche Felder, keine weitere Verschachtelung), `muster: "schraffur"` für
Anteile, die nicht von Hand geprüft sind, und `ohne_anteil: true` für Stufen, die keine Teilmenge der ersten
sind (Adressen gegenüber Zeilen: nur die Zahl, kein „x von y“); `erklaerungen` ordnet Schlüsseln den Text des
Detailkastens zu. Jede Stufe und jedes Segment ist eine Einheit (`data-id` = `aus`), auch eine Stufe mit
Segmenten (als blasser Grund darunter); `aus` muss deshalb je Ansicht eindeutig sein.
`daten: kennzahlen` ist nur mit `form: trichter` zulässig und umgekehrt; `ebene`, `mass`, `bezug`, `min_n`,
`kaufleute`, `unsicher`, `filter`, `karte` entfallen. `pruefe_ansicht` prüft Struktur und Namen; ob jeder
`aus`-Schlüssel existiert, prüft der Export (`pruefe_kennzahlen_bezug`) und bricht sonst mit `ValueError` ab;
ebenso muss `datenbasis_schritt` jedes Fachkapitels eine Schritt-id von Kapitel 0 sein (`pruefe_datenbasis_bezug`).
Die Form (`site/js/formen/trichter.js`) zeichnet Stufen als Balken untereinander, Breite proportional zur
ersten Stufe, Beschriftung „x von y (z %)“; Segmente teilen ihre Stufe und sind auf deren Breite begrenzt.
Fehlt eine Kennzahl (alter Export), zeigt die Stufe „—“. Trichter-Schritte haben keinen Karten- und
Werkstattlink. Absolute Kennzahlen dafür: `eintraege`, `eintraege_I/II/III`, `stufe_haus/strasse/stadtplan/offen`,
`besitz_hand`, `teil_i_n`, `beruf_geprueft_n`, `stellung_hand_n/vorschlag_n/unbestimmt_n`, `betriebe_n`,
`stellung_bestimmt_n`, `gewerbe_hand_n/claude_n/regel_n`. Die Balkenform schraffiert bei `daten: besitz` den
Regel-Anteil der Privatpersonen (Person ohne Firmenname → Privatperson) mit demselben Muster. Prüfblatt für die
Zahlen der Kapiteltexte: `python3 werkzeuge/perspektiven_zahlen.py` — **vor jeder Freigabe erneut laufen lassen**,
denn die in Prosa genannten Zahlen („über siebzig Prozent“, „fast viertausend“) veralten beim nächsten
Pipelinelauf lautlos.

## Platzhalter in `grenzen` und `datenbasis`

Die Texte in `grenzen` (Kapitelende: Reichweite und Lücken der Daten) und `datenbasis` (Unterzeile unter dem
Titel) dürfen folgende Platzhalter enthalten, die die Seite beim Rendern aus `site/daten/kennzahlen.json` einsetzt:

- `{adressen}`, `{besitz_geprueft}`, `{besitz_hand}`, `{besitz_spanne}`, `{besitz_nummer}`, `{besitz_regel}`, `{berufe_geprueft}`,
  `{stellung_geprueft}`, `{stellung_vorschlag}`, `{stellung_unbestimmt}`, `{gewerbe_geprueft}`, `{gewerbe_entschieden}`,
  `{gewerbe_vorschlag}`, `{stadtteil_polygon}`, `{stand}` sowie alle absoluten Kennzahlen der Trichter (`{eintraege}`,
  `{verortet}`, `{stufe_offen}`, `{teil_i_n}`, `{stellung_hand_n}`, `{betriebe_n}`, `{gewerbe_hand_n}` …) — jeweils der
  gleichnamige Wert aus `kennzahlen.json`.
- `{besitz_geprueft_prozent}` und `{besitz_hand_prozent}` — Anteil an `adressen`, auf eine Nachkommastelle gerundet.

Das sind die **einzigen** `_prozent`-Platzhalter (`PROZENT_BASIS` in `site/js/perspektiven_modell.js`); jeder
andere (`{stellung_geprueft_prozent}` …) bleibt ungefüllt im Text stehen, weil die betreffenden Kennzahlen
entweder schon Prozentwerte sind oder einen anderen Nenner als `adressen` haben.

Diese Platzhalter sind bewusst **nicht** Teil von `pruefe_kapitel` — das Schema prüft nur die Struktur, nicht
den Text. Ein Tippfehler in einem Platzhalternamen fällt erst beim Rendern der Seite auf.

## Herkunftspfad im Detailkasten

Seit 2026-09-27 zeigt der Detailkasten, woher eine Zahl kommt (Spec `2026-09-27-herkunftspfad-design.md`).
Daten: `site/daten/herkunft/{stellung,gruppe,niveau,berufe,besitz,eigentuemer,gewerbe,rubriken}.json`
(`baue_herkunft` in `pipeline/lib/karte_export.py`, Grundmenge = verortete Einträge; Häuser je Eigentümer
wie im Eigentümerindex aus eigenen Eigentümerzeilen des Adressbuchs und Übernahmen per Spanne oder gleicher Nummer),
nachgeladen beim ersten Schweben (`Lader.herkunft`). Kontextarten (`kontextVon` in perspektiven.js):
`segment` (Gruppe im Gesamtbalken, Klassen werden summiert), `regel` (schraffierter Teil, `data-id`
`<Gruppe>#regel`), `kreis` (Bubbles: Norm, Eigentümer, Rubrik), `einheit` (kein Pfad; Stadtteile nennen bei
Stellung den von Hand bestimmten Anteil), `ausgeschlossen` (kein Pfad). Schwebend: Kette
Adressbuch › Norm/Eigentümer/Rubrik › Klasse › Gruppe mit Quellmarken (hand grün, vorschlag grau, claude
violett, regel orange; Nenner ist die Zahl der Stufe, Nennungen ohne Quelle als „ohne Quelle“) und drei
häufigsten Schreibweisen (`herkunftPfad`). Klassenbeschriftungen kommen aus `STELLUNG`/`BESITZ`/`GEWERBE_TEXT`
in ansicht.js (keine eigene Kopie). Besitz-Segmente nennen „n identifiziert“ und die Regel-Häuser ohne
Identität; je Norm gilt die Mehrheits-Stellung wie im Layout (`_mehrheit`), Betriebe zählen je Rubrik einmal. Festgestellt zusätzlich
„Woher kommt diese Zahl?“ mit bis zu zehn Zeilen, Link in die Suche (`herkunftLink`, nur Einzelobjekte),
Belegtext (`BELEG`) und bei Eigentümern Faksimile-Link (`herkunftTabelle`). Der Weg zur Karte ist das
Kartensymbol hinter der Zahlenzeile (`herkunftLink`: Norm, Eigentümer, Rubrik in die Suche, Stadtteil auf die
Karte). Festgestellt gewinnt: Schweben über Nachbarn ändert den festgestellten Kasten nicht (`detailZustand`);
Escape schließt ihn. Fehlt die Datei (alter
Export), bleibt der Kasten wie zuvor; die Konsole warnt einmal.

## Freigabe (`freigegeben`, `?vorschau=1`)

`freigegeben: false` ist der Normalzustand während der Bearbeitung: Das Kapitel wird exportiert und geprüft
(`pruefe_kapitel` muss auch für unfertige Kapitel leer sein — nur der Text ist Platzhalter, die Struktur
muss stimmen), erscheint aber auf der veröffentlichten Seite **nicht**. Es ist nur sichtbar, wenn die Seite
mit dem Query-Parameter `?vorschau=1` aufgerufen wird — damit kann der Projektleiter ein Kapitel im
Kontext der echten Seite prüfen, ohne es für Besucher freizuschalten. `kapitel_index` liefert `freigegeben`
für jedes Kapitel mit; die Seite entscheidet anhand dieses Felds (und des Query-Parameters), was sie
anzeigt. Kapitel 1 „Wohneigentum 1936" ist mit `freigegeben: false` angelegt, solange die Platzhaltertexte
nicht durch geprüfte Texte ersetzt sind.

## Export

`schreibe_paket(..., perspektiven=<Ordner>)` (Parameter am Ende der Signatur, Default `None` — ohne
Angabe wird nichts exportiert) lädt alle Kapitel aus dem Ordner mit `lade_kapitel`, prüft jedes mit
`pruefe_kapitel` und bricht bei einem ungültigen Kapitel mit `ValueError` ab (Fehlertexte zusammengefasst,
Präfix `kuratierung/perspektiven:`) — ein fehlerhaftes Kapitel darf den Export nicht schweigend
durchrutschen lassen. Bei Erfolg schreibt es:

- `site/daten/perspektiven/index.json` — `kapitel_index(kapitel)`: `id, titel, untertitel, freigegeben,
  reihenfolge`, sortiert wie geladen (nach `reihenfolge`, bei Gleichstand nach `id`).
- `site/daten/perspektiven/<id>.json` — je Kapitel die vollständige, aufgelöste JSON (inklusive der durch
  `wie:` ersetzten Gruppenlisten).

`pipeline/06_karte_export.py` ruft `schreibe_paket(..., perspektiven=W / "kuratierung" / "perspektiven")`
auf und löscht vor dem Export den alten `site/daten/perspektiven`-Ordner (wie bei `haus`, `suche`,
`adressen`, `themen`, `ebenen`, `layout`), damit keine verwaisten Kapiteldateien liegen bleiben.

## Arbeitsablauf für den Projektleiter

1. Kapitel-JSON unter `kuratierung/perspektiven/<id>.json` anlegen oder bearbeiten (LLM-Vorschlag möglich,
   Handprüfung Pflicht — wie bei den anderen Kuratierungstabellen). Neue Kapitel bekommen eine eigene
   `id` und `reihenfolge`.
2. `python3 pipeline/06_karte_export.py` (oder `--ohne-kacheln` für einen schnellen Lauf ohne PMTiles)
   laufen lassen. Ein ungültiges Kapitel bricht den Export mit `ValueError` und den konkreten Fehlern ab.
3. Seite lokal mit `werkzeuge/serve.py` öffnen (nicht `python3 -m http.server` — das kann keine Range-Requests
   für PMTiles) und mit `?vorschau=1` aufrufen, solange `freigegeben: false` ist.
4. Erst wenn Texte und Ansicht geprüft sind: `freigegeben: true` setzen und erneut exportieren.

## Offene Punkte für 5c

- Rangliste der 15 größten Eigentümer (Spec §6.2) braucht eine Layout-Rangliste; in 5b nicht baubar.
  Die Rangliste-Form ordnet nur Einheiten einer Ebene (Straßen, Stadtteile, Hexfelder), keine Einträge
  eines Layouts — der Schritt `rangliste` in `wohneigentum.json` zeigt deshalb vorerst die Stadtteile
  nach Privatbesitz-Anteil.
- `unsicher` wirkt bisher nur bei `daten=niveau`; für `stellung` (Automatik-Vorschläge ausblenden,
  `n_stellung_hand`) in 5c.
