import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entpacke, adressRang } from "../js/neu_haustabelle.js";
import { MERKMALE, merkmal, wertText, wertFarbe, mitGruppenfarben, EINFAERBEN, MAX_GRUPPEN, GRAU, GLEICHSTAND, BRANCHE_FARBE } from "../js/neu_merkmale.js";
import { rechne, summen, punkte, uebrige, plaetze, nachAdresse, bereinige } from "../js/neu_auswahl.js";
import { FARBEN } from "../js/konfig.js";
import { punktArt, punktSatz, restZeile } from "../js/neu_leiste.js";

// Fünf Häuser. Spalten je Haus in der Reihenfolge der Kennungen a … e.
//   a Katernberg  2 Bergleute (Arbeiter), Industrie
//   b Katernberg  1 Bergmann, 1 Metallarbeiter, 1 Bäckerei, Privatperson
//   c Steele      1 Beamter (Metall), 1 Bäckerei, 1 Bau, Privatperson
//   d Steele      nur Eigentümerzeile, Stadt
//   e ohne Stadtteil, 1 Angestellte ohne geprüfte Gruppe
function tabelle() {
  const spalten = { teil: ["I", "II", "III"], stellung: ["arbeiter", "angestellte", "beamte"], hgruppe: ["B21", "B24", "ungeprueft"],
    branche: ["bau", "lebensmittel"], bergbau: ["leitung", "aufsicht", "belegschaft"] };
  const werte = {
    teil: [[2, 2, 1, 0, 1], [1, 1, 1, 1, 0], [0, 1, 2, 0, 0]],
    stellung: [[2, 2, 0, 0, 0], [0, 0, 0, 0, 1], [0, 0, 1, 0, 0]],
    hgruppe: [[2, 1, 0, 0, 0], [0, 1, 1, 0, 0], [0, 0, 0, 0, 1]],
    branche: [[0, 0, 1, 0, 0], [0, 1, 1, 0, 0]],
    bergbau: [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [1, 1, 0, 0, 0]],
  };
  const roh = Uint8Array.from(Object.keys(spalten).flatMap((k) => werte[k].flat()));
  const meta = { n: 5, id: ["a", "b", "c", "d", "e"], adresse: ["Hermannstraße 10", "Hermannstraße 9", "Grendplatz 3", "Grendplatz 1", "Aweg 2"],
    lng: [7010000, 7010000, 7020000, 7030000, 7040000], lat: [51500000, 51500000, 51450000, 51460000, 51470000], grad: 1e6, spalten,
    codes: { stadtteil: { werte: ["", "Katernberg", "Steele"], nr: [1, 1, 2, 2, 0] }, besitz: { werte: ["", "industrie", "privatperson", "stadt_staat"], nr: [1, 2, 2, 3, 0] },
      stufe: { werte: ["", "haus", "strasse"], nr: [2, 2, 1, 1, 1] }, stellung: { werte: ["", "arbeiter", "beamte", "gemischt", "ungeprueft"], nr: [1, 1, 2, 4, 3] } } };
  return entpacke(meta, roh.buffer);
}
const T = tabelle();
const haeuser = (R) => [...R.treffer].map((h) => T.id[h]).join("");
const zahlen = (R, k) => Object.fromEntries((T.code[k] || T.zahl[k]).werte.map((w, c) => [w || "leer", R.zahl[k][c]]));

test("Haustabelle: Spalten, Koordinaten, Orte und Reihenfolge der Adressen", () => {
  assert.equal(T.n, 5);
  assert.deepEqual([...T.zahl.teil.sp[0]], [2, 2, 1, 0, 1]);
  assert.deepEqual([...T.zahl.bergbau.sp[2]], [1, 1, 0, 0, 0]);
  assert.equal(T.lng[2], 7.02);
  assert.equal(T.nrVon.get("d"), 3);
  assert.equal(T.ort[0], T.ort[1]);                       // a und b liegen auf demselben Kartenpunkt
  assert.deepEqual(T.amOrt[T.ort[0]], [0, 1]);
  assert.deepEqual(T.amOrt[T.ort[2]], [2]);
  // Aweg 2, Grendplatz 1, Grendplatz 3, Hermannstraße 9, Hermannstraße 10 (Hausnummern als Zahlen)
  assert.deepEqual([...nachAdresse(T, [0, 1, 2, 3, 4])].map((h) => T.id[h]).join(""), "edcba");
  assert.deepEqual([...adressRang(["B 10", "B 9", "A 1"])], [2, 1, 0]);
});

test("Haustabelle: falsche Länge der Bytes wird gemeldet", () => {
  assert.throws(() => entpacke({ n: 2, id: ["a", "b"], adresse: ["", ""], lng: [1, 2], lat: [1, 2], spalten: { teil: ["I"] }, codes: {} }, new Uint8Array(3).buffer), /erwartet sind 2/);
});

test("ohne Auswahl: alle Häuser, Zahl je Wert = Häuser mit diesem Wert", () => {
  const R = rechne(T, MERKMALE, {}, []);
  assert.equal(haeuser(R), "abcde");
  assert.deepEqual(zahlen(R, "stadtteil"), { leer: 1, Katernberg: 2, Steele: 2 });
  assert.deepEqual(zahlen(R, "teil"), { I: 4, II: 4, III: 2 });
  assert.deepEqual(zahlen(R, "hgruppe"), { B21: 2, B24: 2, ungeprueft: 1 });
  assert.deepEqual(summen(T, MERKMALE, {}, [], R), { eintraege: 13, sucheTreffer: 0, einwohner: null, personMerkmal: null, zweiPersonenmerkmale: false });
});

test("innerhalb eines Merkmals ODER, zwischen Merkmalen UND", () => {
  assert.equal(haeuser(rechne(T, MERKMALE, { stadtteil: ["Katernberg", "Steele"] })), "abcd");
  assert.equal(haeuser(rechne(T, MERKMALE, { hgruppe: ["B21", "B24"] })), "abc");
  assert.equal(haeuser(rechne(T, MERKMALE, { stadtteil: ["Steele"], hgruppe: ["B21", "B24"] })), "c");
  assert.equal(haeuser(rechne(T, MERKMALE, { stadtteil: ["Steele"], hgruppe: ["B21"] })), "");
  assert.equal(haeuser(rechne(T, MERKMALE, { teil: ["III"], besitz: ["privatperson"] })), "bc");
});

test("Zahl je Wert lässt die Wahl im eigenen Merkmal außer Acht, alle anderen gelten", () => {
  const R = rechne(T, MERKMALE, { stadtteil: ["Katernberg"], hgruppe: ["B21"] });
  assert.equal(haeuser(R), "ab");
  // Stadtteil: gezählt unter „Berufsgruppe B21“, die eigene Wahl Katernberg zählt nicht mit
  assert.deepEqual(zahlen(R, "stadtteil"), { leer: 0, Katernberg: 2, Steele: 0 });
  // Berufsgruppe: gezählt unter „Katernberg“; B24 kommt dort in einem Haus vor
  assert.deepEqual(zahlen(R, "hgruppe"), { B21: 2, B24: 1, ungeprueft: 0 });
  // Merkmal ohne eigene Wahl: nur die Häuser der Auswahl
  assert.deepEqual(zahlen(R, "branche"), { bau: 0, lebensmittel: 1 });
});

test("Einwohner der gewählten Werte nur bei genau einem Personenmerkmal", () => {
  let w = { hgruppe: ["B21", "B24"] }, R = rechne(T, MERKMALE, w);
  let s = summen(T, MERKMALE, w, [], R);
  assert.equal(s.einwohner, 5);                           // a: 2, b: 1 + 1, c: 1
  assert.equal(s.personMerkmal.k, "hgruppe");
  w = { hgruppe: ["B21"], stellung: ["arbeiter"] }; R = rechne(T, MERKMALE, w); s = summen(T, MERKMALE, w, [], R);
  assert.equal(s.einwohner, null);
  assert.equal(s.zweiPersonenmerkmale, true);
  w = { teil: ["III"] }; R = rechne(T, MERKMALE, w); s = summen(T, MERKMALE, w, [], R);
  assert.equal(s.eintraege, 3);                           // nur die Einträge des gewählten Buchteils: b 1, c 2
});

test("Suchmarken: die Suche findet Einträge, die Filter bestimmen die Häuser", () => {
  const krupp = { n: Uint16Array.from([1, 0, 2, 0, 0]) }, baecker = { n: Uint16Array.from([0, 1, 1, 0, 0]) };
  let R = rechne(T, MERKMALE, {}, [krupp]);
  assert.equal(haeuser(R), "ac");
  assert.equal(R.trefferOhneFilter, 3);
  assert.deepEqual(zahlen(R, "stadtteil"), { leer: 0, Katernberg: 1, Steele: 1 });   // Zahlen folgen der Suche
  R = rechne(T, MERKMALE, { stadtteil: ["Steele"] }, [krupp, baecker]);
  assert.equal(haeuser(R), "c");
  assert.deepEqual(R.jeMarke, [1, 1]);
  assert.equal(R.trefferOhneFilter, 5);
  assert.equal(summen(T, MERKMALE, { stadtteil: ["Steele"] }, [krupp, baecker], R).sucheTreffer, 3);
});

test("unbekannte Werte aus einem alten Link fallen weg statt alles auszublenden", () => {
  assert.deepEqual(plaetze(T, merkmal("stadtteil"), ["Katernberg", "Atlantis", ""]), [1]);
  assert.equal(haeuser(rechne(T, MERKMALE, { stadtteil: ["Atlantis"] })), "abcde");
});

test("Punkte: Größe aus den gewählten Buchteilen bzw. den Treffern der Suche", () => {
  let R = rechne(T, MERKMALE, {});
  assert.deepEqual([...punkte(T, MERKMALE, {}, [], R).n], [3, 4, 4, 1, 1]);
  const w = { teil: ["I"] }; R = rechne(T, MERKMALE, w);
  const P = punkte(T, MERKMALE, w, [], R);
  assert.deepEqual([...P.n], [2, 2, 1, 1]);
  assert.ok(P.farbe.every((f) => f === FARBEN.I));        // ein einzelner Buchteil färbt in seiner Farbe
  const m = [{ n: Uint16Array.from([1, 0, 2, 0, 0]) }]; R = rechne(T, MERKMALE, {}, m);
  assert.deepEqual([...punkte(T, MERKMALE, {}, m, R, "suche").n], [1, 2]);
});

test("Punkte: Farbe nach Merkmal mit einem Wert je Haus", () => {
  const R = rechne(T, MERKMALE, {});
  const P = punkte(T, MERKMALE, {}, [], R, "besitz");
  const b = merkmal("besitz");
  assert.deepEqual(P.farbe, [b.farbe.industrie, b.farbe.privatperson, b.farbe.privatperson, b.farbe.stadt_staat, "#c8c8c8"]);
});

test("Punkte: Stellung ohne Wahl färbt nach der Klasse des Hauses, mit Wahl nach dem häufigsten gewählten Wert", () => {
  const st = merkmal("stellung");
  let R = rechne(T, MERKMALE, {});
  assert.deepEqual(punkte(T, MERKMALE, {}, [], R, "stellung").farbe, [st.farbe.arbeiter, st.farbe.arbeiter, st.farbe.beamte, st.farbe.ungeprueft, st.farbe.gemischt]);
  const w = { stellung: ["beamte", "arbeiter"] }; R = rechne(T, MERKMALE, w);
  const P = punkte(T, MERKMALE, w, [], R, "stellung");
  assert.equal(haeuser(R), "abc");
  assert.deepEqual(P.farbe, [st.farbe.arbeiter, st.farbe.arbeiter, st.farbe.beamte]);
  assert.deepEqual([...P.mehrfach], [0, 0, 0]);
});

test("Punkte: Gruppenfarben nach Platz in der Wahl, dunkler Rand bei mehreren gewählten Werten im Haus", () => {
  const w = { hgruppe: ["B24", "B21"] }, R = rechne(T, MERKMALE, w);
  const P = punkte(T, MERKMALE, w, [], R, "hgruppe");
  // a: nur B21 (Platz 2), b: B21 und B24 je einmal → Gleichstand, weiß, c: nur B24
  assert.deepEqual(P.farbe, [FARBEN.gruppen[1], GLEICHSTAND, FARBEN.gruppen[0]]);
  assert.deepEqual([...P.mehrfach], [0, 1, 0]);
  assert.equal(P.gleichstand, 1);
});

test("Punkte: Bergbau färbt nach dem höchsten Rang im Haus, Häuser ohne Wert grau", () => {
  const R = rechne(T, MERKMALE, {});
  const bb = merkmal("bergbau");
  const P = punkte(T, MERKMALE, {}, [], R, "bergbau");
  assert.deepEqual(P.farbe, [bb.farbe.aufsicht, bb.farbe.belegschaft, GRAU, GRAU, GRAU]);   // a: Aufsicht vor Belegschaft
});

test("Punkte: Suchmarken in Gruppenfarben, dunkler Rand bei mehreren im selben Haus", () => {
  const m = [{ n: Uint16Array.from([1, 0, 2, 0, 0]) }, { n: Uint16Array.from([0, 1, 3, 0, 0]) }];
  const R = rechne(T, MERKMALE, {}, m), P = punkte(T, MERKMALE, {}, m, R, "suche");
  assert.equal(haeuser(R), "abc");
  assert.deepEqual(P.farbe, [FARBEN.gruppen[0], FARBEN.gruppen[1], FARBEN.gruppen[1]]);
  assert.deepEqual([...P.mehrfach], [0, 0, 1]);
});

test("Merkmale: Texte, Farben und Gruppenfarben", () => {
  assert.equal(wertText(merkmal("stellung"), "arbeiter"), "Arbeiter");
  assert.equal(wertText(merkmal("hgruppe"), "B21", { B21: { kurz: "Bergbau, Glas, Keramik", bezeichnung: "lang" } }), "Bergbau, Glas, Keramik");
  assert.equal(wertText(merkmal("hgruppe"), "ungeprueft"), "ohne geprüften Beruf");
  assert.equal(wertText(merkmal("stadtteil"), ""), "ohne Angabe");
  assert.equal(wertText(merkmal("bergbau"), "invaliden"), "Berginvaliden");
  assert.equal(mitGruppenfarben(merkmal("hgruppe"), []), true);
  assert.equal(mitGruppenfarben(merkmal("stellung"), ["arbeiter"]), false);
  // Branchen: ein bis fünf gewählte in Gruppenfarben, sonst die feste Palette
  assert.equal(wertFarbe(merkmal("branche"), "bau", []), BRANCHE_FARBE.bau);
  assert.equal(wertFarbe(merkmal("branche"), "bau", ["lebensmittel", "bau"]), FARBEN.gruppen[1]);
  assert.equal(wertFarbe(merkmal("branche"), "bau", ["a", "b", "c", "d", "e", "bau"]), BRANCHE_FARBE.bau);
  // mehr als fünf Gruppen ohne feste Farbe: die sechste bleibt grau
  assert.equal(wertFarbe(merkmal("hgruppe"), "f", ["a", "b", "c", "d", "e", "f"]), GRAU);
  assert.equal(MAX_GRUPPEN, 5);
  assert.deepEqual(EINFAERBEN, ["", "suche", "stellung", "hgruppe", "bergbau", "besitz", "branche"]);
});

test("Merkmale: Bergbau-Gruppen und Farben wie im Thema der bisherigen Karte", () => {
  const thema = JSON.parse(readFileSync(new URL("../../kuratierung/themen/bergbau.json", import.meta.url), "utf-8"));
  const bb = merkmal("bergbau");
  for (const k of thema.schalter.klassen) {
    assert.equal(bb.text[k], thema.schalter.namen[k], k);
    assert.equal(bb.farbe[k], thema.farbe.werte[k], k);
  }
  for (const [n, k] of [["berufe", "stellung"], ["besitz", "besitz"]]) {
    const t = JSON.parse(readFileSync(new URL(`../../kuratierung/themen/${n}.json`, import.meta.url), "utf-8"));
    for (const [w, f] of Object.entries(t.farbe.werte)) assert.equal(merkmal(k).farbe[w], f, `${n}: ${w}`);
  }
});

test("Adressen auf einem Kartenpunkt: die Aussage richtet sich nach der Verortung jeder einzelnen", () => {
  // a und b sind straßengenau, c, d, e hausgenau (Merkmal stufe der Tabelle oben)
  assert.deepEqual(punktArt(T, [0, 1]), { genau: 0, ungenau: 2 });
  assert.match(punktSatz(T, [0, 1]), /nur straßengenau/);
  assert.match(punktSatz(T, [2, 3]), /hausgenau verortet/);
  assert.doesNotMatch(punktSatz(T, [2, 3]), /nur straßengenau/);
  assert.match(punktSatz(T, [0, 2]), /ein Teil ist nur straßengenau/);
});

test("unbekannte Werte fallen aus der Wahl und werden gemeldet", () => {
  const wahl = { stadtteil: ["Katernberg", "Atlantis"], branche: ["nahrung"], stellung: ["arbeiter"] };
  const unbekannt = bereinige(T, MERKMALE, wahl);
  assert.deepEqual(unbekannt, ["Stadtteil: Atlantis", "Branche: nahrung"]);
  assert.deepEqual(wahl.stadtteil, ["Katernberg"]);
  assert.deepEqual(wahl.branche, []);
  assert.deepEqual(wahl.stellung, ["arbeiter"]);
  assert.deepEqual(bereinige(T, MERKMALE, wahl), [], "zweiter Lauf findet nichts mehr");
});

test("Punkte: Gleichstand zweier Suchen ist weiß, eine dritte häufigere hebt ihn auf", () => {
  const m = [[1, 1, 2], [1, 2, 2], [0, 0, 3]].map((n) => ({ n: Uint16Array.from([...n, 0, 0]) }));
  const R = rechne(T, MERKMALE, {}, m), P = punkte(T, MERKMALE, {}, m, R, "suche");
  assert.deepEqual(P.farbe, [GLEICHSTAND, FARBEN.gruppen[1], FARBEN.gruppen[2]]);
  assert.equal(P.gleichstand, 1);
});

test("Übrige Häuser (S13.F1): ein Punkt je Stelle, keiner unter einem Treffer", () => {
  const T = { amOrt: [[0], [1, 2], [3], [4, 5]] , ort: [0, 1, 1, 2, 3, 3] };
  assert.deepEqual(uebrige(T, [1]), [0, 3, 4]);          // an Stelle 1 liegt ein Treffer, also auch kein graues Haus 2
  assert.deepEqual(uebrige(T, [0, 2, 3, 5]), []);
  assert.deepEqual(uebrige(T, []), [0, 1, 3, 4]);
});
test("Legende nennt die grauen Häuser nur, wenn es welche gibt; im Bild nur, wenn sie zu sehen sind", () => {
  const S = (n, mehr = {}) => ({ T: { n: 6 }, R: { treffer: new Array(n) }, ...mehr });
  assert.match(restZeile(S(2)), /übriges Haus des Adressbuchs, nah herangezoomt/);
  assert.equal(restZeile(S(6)), "");
  assert.equal(restZeile(S(2, { restBild: false })), "");
  assert.match(restZeile(S(2, { restBild: true })), /übriges Haus des Adressbuchs<\/div>/);
});
