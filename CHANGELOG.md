# Änderungen

Was sich an Webanwendung und Daten geändert hat, in Alltagssprache. Neueste Einträge oben. Jeder Abschnitt
nennt den Datenstand, der mit der Veröffentlichung online ging. Ältere Änderungen stehen in der Git-Geschichte.

Abschnitte: **Neu** (neue Funktionen), **Geändert** (sichtbar anders als vorher), **Daten** (Zählungen oder
Zuordnungen haben sich geändert — wichtig für alle, die mit den Zahlen arbeiten), **Behoben**.

## Unveröffentlicht

### Neu
- „Über das Projekt“ erklärt die Spalten der CSV-Dateien und verweist auf die offene Transkription und die Tabellen des Projekts;
  der Verweis steht auch neben den Download-Knöpfen.
- Suche auf Karte und Startseite: Stadtteile und die 18 Zechen mit belegtem Betrieb 1936 stehen in den Vorschlägen. Ein Stadtteil
  setzt den Filter, eine Zeche fährt die Karte hin und zeigt die Betriebsjahre. Heißt eine Person im Buch genauso („Altendorf“),
  sucht Enter weiter die Person.
- Karte und Auswertung: An der Eigentümerklasse „Bergbau“ steht, dass Häuser von Montankonzernen wie den Vereinigten Stahlwerken
  unter „Industrie“ geführt werden. Die Zuordnung selbst ist unverändert.

### Geändert
- Karte: Wer sucht oder filtert, sieht aus der Nähe (etwa ab Stadtteilgröße) auch die übrigen Häuser, klein und grau. Ein Klick öffnet
  sie. Auch im heruntergeladenen Bild stehen sie mit Legende; in den Blättern je Stadtteil nicht.
- Auswertung: Haben weniger als die Hälfte der Personen eine bestimmbare Angabe oder gibt es weniger als 50 Angaben, steht das über
  den Anteilen, und die Balken sind blasser. Beispiel Witwen: 79,7 % Selbständige beruhen auf 543 von 17.651 Personen. Der Hinweis
  steht auch in der CSV.

### Behoben
- Auswertung: In den Feldern Stadtteil, Verortung und Eigentümer stand „Zahl = Einträge“; gezählt sind Häuser.

## 2026-12-17 (Datenstand 2026-12-17)

Die Karte ist neu gebaut: ein Filtermodell mit Mehrfachauswahl statt Themen, dazu Auswertung und Vergleich als eigene Seiten.
Alte Links öffnen die neue Karte. Nicht übernommen sind der Filter nach Genauigkeit der Verortung und der Schalter „Vorschläge
ausblenden“ (beides bietet die Auswertung) sowie das Fenster mit Einträgen direkt am Punkt.

### Neu
- Schlaglichter: Die Verweise im Kapitel „Soziale Stellung“ öffnen die Auswertung mit denselben Zahlen, das Bild der vier Stadtteile
  die neue Karte. Bei Eigentum und Gewerbe entfallen die Verweise zur Karte, weil die Auswertung dafür kein gleiches Maß hat.
  Alte Links auf solche Flächenansichten zeigen einen Hinweis.
- Neue Karte: Eine Adresse mit Hausnummer („Schützenbahn 56“) führt direkt zum Haus, unter dem heutigen Straßennamen oder dem von
  1936. Liegt sie an mehreren Stellen, stehen nur diese zur Wahl, nicht mehr jeder Stadtteil mit einer Straße dieses Namens.
- Neue Karte: Die Zurück-Taste des Browsers nimmt jeden Schritt einzeln zurück (Stadtteil, Filter, Färbung, Suche, Haus). Ist ein
  Ausklappfeld offen, schließt sie zuerst das Feld, die Auswahl bleibt.
- Neue Karte am Handy: Beim Tippen ins Suchfeld fährt das Blatt hoch, nach der Wahl gibt es die Karte wieder frei.
- Neue Karte: Ein Klick auf ein Zechenzeichen öffnet die Zeche, auch wenn ein Haus daneben liegt.
- Karte und Auswertung: Über 5.000 Einträgen enthält die CSV nur die Häuser. Das sagt jetzt ein Hinweis, und die Datei heißt so.
- Neue Karte und Auswertung: Beim Eigentümer des Hauses lassen sich neben den Klassen auch 284 benannte Eigentümer wählen, allein
  oder zusammen mit einer Klasse („Bergbau“ und „Vereinigte Stahlwerke AG“). Die Auswahl geht von der Karte in die Auswertung mit.
- Auswertung: Jede Zeile zeigt einen Vergleichswert, zuerst die ganze Stadt, auf Wunsch eine gemerkte Auswahl; beide Werte stehen
  auch in der CSV. Die Tabelle der Stadtteile nennt Anteile schon ab 50 Angaben, grau mit „kleine Grundlage“.
- Neue Karte: Vorschläge und Trefferliste nennen zuerst die Adresse von 1936, die heutige als Zusatz. Enter nimmt den einzigen
  Vorschlag, wenn keine Person so heißt. Die Lücke H–J steht als Kasten über den Treffern, mit Link zu den fehlenden Seiten.
- Neue Karte, Hausansicht: Jeder Eintrag zeigt zuerst, was im Buch steht, darunter abgesetzt die Einordnung des Projekts. Eigentümer
  aus Hausnummernspannen haben einen eigenen Abschnitt mit Herkunft und Buchseite. Ein Info-Zeichen erklärt „hausgenau verortet“.
- Bildblätter (je Stadtteil und Vergleich) sind ohne die Webseite verständlich: Hinweisblock mit Zählweise, Lücken, Anteil
  nicht bestimmbarer Angaben, heutigen Grenzen und Zitierweise; Schrift auf A4 mindestens 8 Punkt; feste Auflösung. Der
  Vergleich nennt die drei höchsten und niedrigsten Stadtteile und zeigt die Richtung auch mit Plus und Minus.
- Neue Karte, Auswertung, Vergleich: „eingetragene Personen“ statt „Einwohner“, wo Einträge gezählt sind.
- Merkliste: Eine als CSV gesicherte Liste lässt sich wieder einlesen, auch auf einem anderen Gerät. Vorhandene Einträge
  bleiben, nur Fehlendes kommt dazu. Einträge der Karte nennen jetzt ihren Ausschnitt („Ausschnitt: Steele“).
- Neue Karte, „Als Bild“ bei zwei bis vier gewählten Stadtteilen: je Stadtteil ein Kartenfeld im gleichen Maßstab, darunter die
  Anteile der Stellungen (oder der gewählten Berufsgruppen) als Balken mit einem Strich für die ganze Stadt.
- Vergleich: Flächenkarten zeigen als Vorgabe den Anteil „im Vergleich zur Stadt“ (halb so viel, etwa gleich, doppelt so viel),
  mit dem Stadtwert über jeder Karte. Klassen „je Karte“ und „gemeinsam“ bleiben wählbar.
- Neue Karte: Kuchen je Kartenpunkt. Nah herangezoomt zeigt jedes Haus, wer dort verzeichnet ist: ein Stück je eingetragener
  Person in der Farbe ihrer Stellung (oder Berufsgruppe, Rang im Bergbau); sind Werte gewählt, ist der Rest hellgrau. Häuser an
  derselben Stelle werden zusammengezählt, mit dem Zusatz „genaue Lage unbekannt“, wo nur die Straße feststeht. Ein Info-Zeichen
  auf der Karte erklärt, wen das Adressbuch nennt und wer fehlt.
- Neue Karte: Die Färbung folgt der Auswahl schon ab dem ersten gewählten Wert; gleiche Auswahl ergibt immer das gleiche Bild.
  Eine von Hand gewählte Färbung hat Vorrang und steht im Link. Sind zwei Werte (oder Suchen) im Haus gleich häufig, bleibt der
  Punkt weiß, auch in der Punktkarte der Auswertung; vorher gewann der erste Wert der Liste.
- Neue Karte: „Straße entlang“ in der Hausansicht. Unter dem Kopf des Hauses führen zwei Knöpfe zum vorigen und nächsten
  Haus derselben Straße (nach Hausnummer, innerhalb des Stadtteils), dazwischen steht der Platz in der Straße.
- Neue Karte: Hilfe bei null Treffern. Enter sucht einen Personennamen; findet sich keiner, bietet die Meldung an, was sonst
  zur Eingabe passt (Straße mit Hausnummer, Rubrik, Beruf, Eigentümer, Firma), dazu ähnliche Schreibweisen und bei mehreren
  Wörtern jedes Wort als Nachnamen. Der Hinweis auf die Lücke H–J entfällt, wenn die Eingabe erkennbar etwas anderes meint.
- Vergleich (`vergleich.html`, noch nicht verlinkt): zwei bis vier gemerkte Auswahlen als Ebenen. In der Merkliste
  ankreuzen und „vergleichen“. „Punkte übereinander“ zeigt die Häuser aller Ebenen in einer Karte, jede Ebene in ihrer
  Farbe; ein Haus in mehreren Ebenen trägt ineinandergesetzte Kreise, links steht, wie viele Häuser sich überschneiden.
  „Flächen nebeneinander“ zeigt je Ebene eine Flächenkarte (Stadtteile oder Sechsecke); die Karten bewegen sich gemeinsam,
  die Farbklassen gelten je Karte oder für alle gemeinsam. Ebenen lassen sich ausblenden und entfernen, der Vergleich
  lässt sich merken und als Bild laden. Der Link enthält alle Ebenen.
- Neue Karte: Ein unbekannter Wert in der Adresse (anderer Datenstand, Tippfehler) wird gemeldet und nicht mehr als Marke
  gezeigt, die nichts filtert.
- Merkliste auf der neuen Karte und in der Auswertung: „Merken“ legt die Auswahl, die gerade zu sehen ist, mit Namen und
  Notiz ab; „Öffnen“ holt sie zurück. Die Liste liegt nur im Browser auf dem eigenen Gerät, ohne Konto. Zum Aufbewahren
  und Weitergeben lässt sie sich als CSV laden, jede Zeile enthält den Link zur Auswahl.
- „Als Bild“ auf der neuen Karte und in der Auswertung: das Kartenbild als PNG mit Titel, Auswahl in Worten, Legende,
  Maßstab und Quellenzeile samt Adresse der Auswahl. Der Stadtplan 1935 ist im Bild nicht enthalten, solange nicht
  geklärt ist, ob er in heruntergeladenen Bildern gezeigt werden darf.
- Auswertung (`auswertung.html`, noch nicht verlinkt): zweite Ebene neben der neuen Karte, erreichbar über „Diese Auswahl
  auswerten“. Sie rechnet je Eintrag statt je Haus: Stellung und Berufsgruppe zusammen meinen dieselbe Person. Zu einer
  Auswahl zeigt sie den Anteil mit dem Wert der ganzen Stadt, die Verteilung je Merkmal, eine Flächenkarte der Stadtteile,
  Sechsecke von rund 200 m oder Punkte und eine Tabelle der Stadtteile. Verteilung, Stadtteile und Einträge lassen sich als
  CSV laden. Zusätzliche Merkmale: Verortung, Beruf, Stand, Rubrik, Prüfstand. Wer keine bestimmbare Stellung oder
  Berufsgruppe hat, steht eigens und zählt bei den Anteilen nicht mit.
- Karte, neue Fassung (`karte-neu.html`, noch nicht verlinkt, die bisherige Karte bleibt): ein Filtermodell statt Suche,
  Filter und Themenbaum nebeneinander. Stadtteil, Stellung im Beruf, Berufsgruppe, Rang im Bergbau, Eigentümer des Hauses
  und Branche lassen sich mit mehreren Werten zugleich wählen; die Werte klappen in einer zweiten Spalte aus, die Auswahl
  steht als Marken über der Karte, die Zahlen neben den Werten folgen der Auswahl. Ein Suchergebnis wird zur Suchmarke,
  bis zu fünf stehen nebeneinander und sind der Vergleich. Die Suche findet Einträge, die Filter bestimmen, in welchen
  Häusern. Die Legende steht in der Leiste und schaltet zugleich die Werte. Hausansicht, Stadtplan 1935, Zechen und
  CSV wie bisher; die CSV enthält bei gewählter Stellung, Berufsgruppe oder Branche nur die passenden Einträge.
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
- Auswertung, Merkmal „Stand“: Der Anteil rechnet gegen alle Einträge der Auswahl; „ohne Vermerk“ steht als eigene Zeile
  und zählt mit. Bisher galt er nur unter den Einträgen mit Standvermerk („Witwe/verwitwet“ 75,6 %); jetzt 9,6 % aller
  Einträge, mit Buchteil „Einwohner“ 10,2 % der Einwohner. Die Zahl der Einträge je Wert ist unverändert.
- Neue Auswertungsebene „je Hauseigentümer“ (`site/daten/ebenen/eigentuemer.json`).
- Personen, Stufe 1: 7.967 Eigentümerzeilen und 6.803 Gewerbezeilen mit einem Einwohnereintrag verknüpft (Feld `person` in den Hausdateien).
- Startseite: 210 Beispieleinträge, räumlich gestreut im Ausschnitt des Stadtplans (`startseite.json`).
### Behoben
- Neue Karte: Wenige Häuser (etwa die Treffer einer Namenssuche) sind in der Stadtansicht wieder zu sehen. Bis 200 Häuser sind die Punkte mindestens 6 px groß wie die Suchtreffer der bisherigen Karte, bis 2.000 mindestens 3,5 px; größere Mengen behalten die feinen Punkte.
- Eigentümersuche: Die Vorschläge setzen an jedem Wortanfang des Namens an und nennen die Eigentümer mit den meisten Häusern
  zuerst. „Krupp“ bietet jetzt die Fried. Krupp AG (3.112 Häuser) an; bisher erschienen nur Namen, die mit „Krupp“ beginnen.
  Gilt für die neue und die bisherige Karte. Zahlen in den Vorschlägen haben den Tausenderpunkt.
- Vorschläge der Suche: Personen ohne Vornamen stehen am Ende, wie in der Trefferliste.
- Auswertung und Vergleich: Felder ohne Anteil (zu wenige im Nenner) sind auf der Karte schraffiert wie in der Legende;
  bisher waren sie hellgrau durchscheinend und von Feldern ohne Häuser nicht zu unterscheiden.
- Karte: Der Vermerk „Work in progress · Datenstand“ liegt am Desktop nicht mehr über der letzten Zeile der Seitenleiste.
- Suche: Personen ohne Vornamen im Adressbuch stehen am Ende der Trefferliste (bei „Schmitz“ standen vorher 47 Zeilen ohne
  Vornamen und Beruf vor allen anderen).
- Karte: Die offene Hausansicht verschwand, sobald man den Stadtplan 1935, die Zechen, die Grundkarte, einen Buchteil
  oder ein Thema umschaltete. Sie bleibt jetzt stehen (bei Buchteil und Thema neu gezeichnet, ohne dass die Karte springt).
