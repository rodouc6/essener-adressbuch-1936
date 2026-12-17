# Werkswohnungen — Methodennotiz zum Schlaglicht-Kapitel

Stand 2026-12-09 (Datenstand des Exports). Kapitel `kuratierung/perspektiven/werkswohnungen.json`, noch
`freigegeben: false` (Vorschau: `schlaglichter.html?vorschau=1#k-werkswohnungen`). Die Texte sind Entwürfe.

## Frage

Wer wohnte 1936 in den Häusern, die Industrie- und Bergbaugesellschaften gehörten, und unterscheiden sich die
Häuser verschiedener Unternehmen darin? (Forschungsfragen 8–12 der Recherche „Forschungsfragen Essen 1936“, Vault.)

## Datengrundlage

- **Häuser:** Adressen der Besitzklassen `industrie` und `bergbau` (`kuratierung/eigentuemer.csv`, von Hand geprüft),
  einschließlich der Häuser, die das Adressbuch dem Eigentümer nur über eine Hausnummernspanne zuordnet
  („2—84 E. …“). Stand: 7.789 Häuser Industrie, 4.913 Bergbau (Datenstand 2026-12-17).
- **Unternehmen:** geprüfte, identifizierte Eigentümer (`eigentuemer_von` in `pipeline/lib/ebenen.py`, gleiche Regel
  wie der Eigentümerindex). Krupp 3.115 Häuser, Vereinigte Stahlwerke 2.257, Hoesch Köln-Neuessen 1.431.
- **Bewohner:** alle Einträge des Einwohnerverzeichnisses (Teil I) unter diesen Adressen; soziale Stellung aus
  `kuratierung/berufe.csv`, Berufsgruppe = OhdAB-Hauptgruppe.
- **Vergleich:** dieselben Zählungen über alle Häuser einer Besitzklasse (`klasse:privatperson`,
  `klasse:genossenschaft_siedlung`).

## Lesart der Balken

Prozente beziehen sich auf die Einträge mit bestimmter Stellung bzw. Berufsgruppe; der graue Rest
(Beruf ungeprüft, Stellung unbestimmt) steht als eigenes Segment daneben. Einheiten mit weniger als 30 solchen
Einträgen bleiben grau (`min_n`). Im Schritt Berufsgruppen liegt die Schwelle bei 20, damit die Actien-Brauerei
(24 Einträge mit bestimmter Berufsgruppe, davon 6 Brauer bzw. Kellermeister) als Beispiel der Lebensmittelbranche
mit drin ist; ihr Balken ist entsprechend unsicher.

## Grenzen

- Eingetragene Personen, nicht Haushalte: Ehefrauen ohne eigenen Eintrag, Kinder, Untermieter und Kostgänger fehlen.
- Lücke H–J im Einwohnerverzeichnis (Seiten 186–258).
- **Eigentümer ≠ Arbeitgeber:** Das Adressbuch nennt keinen Arbeitsplatz. Dass Bewohner beim Hauseigentümer
  arbeiteten, ist naheliegend (Berufe passen zum Werk), aber nicht belegt.
- Die Branche eines Konzerns und die seiner Essener Häuser fallen auseinander: Vereinigte Stahlwerke, Hoesch und
  Mannesmann besaßen in Essen vor allem Zechen und ihre Kolonien.
- OhdAB ordnet Glasbläser dem Kunsthandwerk (B93) zu, nicht „Bergbau, Glas, Keramik“ (B21); das Kapitel zeigt B93
  deshalb als eigene Gruppe.
- Häuser mit zwei Eigentümern zählen bei beiden.

## Nachrechnen

Zahlen der Texte aus `site/daten/ebenen/eigentuemer.json` (Felder `n_I`, `n_st_*`, `n_gr_*`) und
`site/daten/perspektiven/bergbau_punkte.json` (`haeuser[].eig`, `kl`). Vor einer Freigabe neu prüfen: Die Prosa
nennt Zahlen, die beim nächsten Export veralten können.
