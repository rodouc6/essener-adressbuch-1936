import test from "node:test";
import assert from "node:assert/strict";
import { lies, schreibe, leer, gleich, ohneAusschnitt, setzeFarbe, MAX_MARKEN } from "../js/neu_zustand.js";

test("leere Adresse ergibt den leeren Zustand und schreibt nichts", () => {
  assert.deepEqual(lies(""), leer());
  assert.deepEqual(lies("?"), leer());
  assert.equal(schreibe(leer()), "");
});

test("Merkmale mit mehreren Werten, Suchmarken und Einfärbung werden gelesen", () => {
  const z = lies("?stadtteil=Altenessen-Nord|Katernberg&gruppe=B21|B24&teil=I&s=person:Krupp|rub:B%C3%A4cker&farbe=gruppe&id=abc123.77&plan=0.5&zechen=1&z=15.2&c=7.06,51.49&karte=liberty");
  assert.deepEqual(z.wahl.stadtteil, ["Altenessen-Nord", "Katernberg"]);
  assert.deepEqual(z.wahl.hgruppe, ["B21", "B24"]);
  assert.deepEqual(z.wahl.teil, ["I"]);
  assert.deepEqual(z.s, [{ art: "person", wert: "Krupp" }, { art: "rub", wert: "Bäcker" }]);
  assert.equal(z.farbe, "suche");                         // farbe=gruppe gibt es nicht („gruppe“ ist der Parameter des Merkmals); zwei Suchmarken färben nach der Suche
  assert.equal(lies("?farbe=hgruppe").farbe, "hgruppe");
  assert.equal(z.id, "abc123.77");
  assert.equal(z.plan, 0.5); assert.equal(z.zechen, 1); assert.equal(z.z, 15.2); assert.deepEqual(z.c, [7.06, 51.49]); assert.equal(z.karte, "liberty");
});

test("Schreiben und Lesen ergeben denselben Zustand, lesbar ohne Prozentkodierung der Trenner", () => {
  const z = { ...leer(), wahl: { ...leer().wahl, stadtteil: ["Katernberg", "Steele"], hgruppe: ["B21"] }, s: [{ art: "strasse", wert: "Grendplatz (Steele)" }, { art: "eig", wert: "Krupp v. Bohlen u. Halbach" }],
    farbe: "suche", id: "0304641fd1f8", plan: 0.6, zechen: 1, z: 14, c: [7.01, 51.45] };
  const text = schreibe(z);
  assert.match(text, /stadtteil=Katernberg\|Steele/);
  assert.match(text, /s=strasse:Grendplatz/);
  assert.match(text, /c=7\.01,51\.45/);
  assert.deepEqual(lies("?" + text), z);
  assert.ok(gleich(z, lies(text)));
  assert.ok(gleich(ohneAusschnitt(z), { ...z, z: null, c: null }));
});

test("Unsinn in der Adresse fällt weg", () => {
  const z = lies("?s=unfug:x|person:|rub:Bäcker|rub:Bäcker&farbe=kaputt&karte=mond&plan=7&z=abc&c=1,2,3&punkt=<script>&stadtteil=|A||A");
  assert.deepEqual(z.s, [{ art: "rub", wert: "Bäcker" }]);
  assert.equal(z.hand, false); assert.equal(z.farbe, "suche"); assert.equal(z.karte, "positron"); assert.equal(z.plan, 1); assert.equal(z.z, null); assert.equal(z.c, null); assert.equal(z.punkt, "");
  assert.deepEqual(z.wahl.stadtteil, ["A"]);
});

test("höchstens fünf Suchmarken; ab zwei färbt die Karte nach der Suche", () => {
  const z = lies("?s=" + ["a", "b", "c", "d", "e", "f", "g"].map((x) => `person:${x}`).join("|"));
  assert.equal(z.s.length, MAX_MARKEN);
  assert.equal(z.farbe, "suche");
  assert.equal(lies("?s=person:a").farbe, "suche");
  assert.equal(lies("?s=person:a|person:b&farbe=besitz").farbe, "besitz");
});

test("Links der bisherigen Karte werden übersetzt", () => {
  // Thema mit Klassen → Einfärbung und gewählte Werte
  let z = lies("?thema=berufe&klassen=arbeiter,beamte&stadtteil=Katernberg");
  assert.equal(z.farbe, "stellung");
  assert.deepEqual(z.wahl.stellung, ["arbeiter", "beamte"]);
  assert.deepEqual(z.wahl.stadtteil, ["Katernberg"]);
  z = lies("?thema=bergbau");
  assert.equal(z.farbe, "bergbau"); assert.equal(z.zechen, 1); assert.deepEqual(z.wahl.bergbau, []);
  assert.equal(lies("?thema=besitz&klassen=keine").wahl.besitz.length, 0);
  // Buchteile
  assert.deepEqual(lies("?ebene=I,II").wahl.teil, ["I", "II"]);
  assert.deepEqual(lies("?ebene=I,II,III").wahl.teil, []);            // alle drei = keine Einschränkung
  // Vergleich, Beruf und die noch älteren Parameter werden Suchmarken
  z = lies("?vergleich=eig:Krupp|norm:B 21112-100&beruf=Bergm.");
  assert.deepEqual(z.s, [{ art: "beruf", wert: "Bergm." }, { art: "eig", wert: "Krupp" }, { art: "norm", wert: "B 21112-100" }]);
  assert.deepEqual(lies("?eigentuemer=A|B&ohdab=X").s, [{ art: "eig", wert: "A" }, { art: "eig", wert: "B" }, { art: "norm", wert: "X" }]);
  // Freitext: ob Straße oder Name, entscheidet erst die Suche
  assert.deepEqual(lies("?q=Sepeur").alt, { q: "Sepeur" });
  assert.equal(lies("?q=Sepeur&s=person:Krupp").alt, null);
  // Haus-Link bleibt
  assert.equal(lies("?id=0304641fd1f8.123").id, "0304641fd1f8.123");
});

test("Färbung folgt der Auswahl ab dem ersten Wert; gleiche Auswahl, gleiches Bild", () => {
  const f = (q) => lies(q).farbe;
  assert.equal(f("?stadtteil=Katernberg"), "");                                  // nach Stadtteil lässt sich nicht färben
  assert.equal(f("?stellung=arbeiter"), "stellung");
  assert.equal(f("?stellung=arbeiter&besitz=bergbau"), "stellung");               // gleich viele: Reihenfolge der Leiste
  assert.equal(f("?stellung=arbeiter&besitz=bergbau|genossenschaft"), "besitz");  // die meisten gewählten Werte
  assert.equal(f("?s=person:a&stellung=arbeiter"), "stellung");
  assert.equal(f("?s=person:a|person:b&stellung=arbeiter"), "suche");
  assert.equal(schreibe(lies("?stellung=arbeiter&farbe=stellung")), "stellung=arbeiter");
});

test("Färbung von Hand hat Vorrang und steht in der Adresse, auch „einheitlich“", () => {
  const z = lies("?stellung=arbeiter");
  setzeFarbe(z, "");
  assert.equal(schreibe(z), "stellung=arbeiter&farbe=einheitlich");
  const y = lies("?" + schreibe(z));
  assert.equal(y.farbe, ""); assert.equal(y.hand, true);
  setzeFarbe(y, "stellung");                                                      // zurück zur selbsttätigen
  assert.equal(y.hand, false); assert.equal(schreibe(y), "stellung=arbeiter");
  assert.equal(lies("?stadtteil=Katernberg&farbe=stellung").hand, true);
});

test("Links der bisherigen Karte: Kartenpunkt übernommen, weggefallene Einschränkungen genannt", () => {
  assert.equal(lies("?stapel=a:ab8e8db0d1db").punkt, "ab8e8db0d1db");
  assert.deepEqual(lies("?stadtteil=Werden&praez=haus").entfallen, ["nach Genauigkeit der Verortung"]);
  assert.deepEqual(lies("?thema=berufe&vorschlaege=aus").entfallen, ["ohne Vorschläge der Automatik"]);
  assert.deepEqual(lies("?stadtteil=Werden").entfallen, []);
});
