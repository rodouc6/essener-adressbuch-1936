import test from "node:test";
import assert from "node:assert/strict";
import { adressRang } from "../js/neu_haustabelle.js";
import { strassenIndex, strassenlauf, strassenlaufHtml } from "../js/neu_strasse.js";

// Zehn Häuser: Eltingstraße im Nordviertel (durcheinander), eine Eltingstraße in einem anderen Stadtteil, eine andere Straße,
// eine Adresse ohne Nummer, zwei Adressen nach dem Stadtplan 1935, eine einzelne Straße.
const ADRESSEN = ["Eltingstraße 58", "Eltingstraße 9", "Eltingstraße 10a", "Eltingstraße 10", "Eltingstraße 12", "Hermannstraße 60",
  "Sachsenstraße", "Altenhofstr. 5, Katernberg (Stadtplan 1935)", "Altenhofstr. 3, Katernberg (Stadtplan 1935)", "Solostraße 1"];
const T = { n: ADRESSEN.length, adresse: ADRESSEN, rang: adressRang(ADRESSEN),
  code: { stadtteil: { werte: ["", "Nordviertel", "Katernberg"], nr: [1, 1, 1, 1, 2, 2, 1, 2, 2, 1] } } };
const index = strassenIndex(T);

test("Straße entlang: Nachbarn nach Hausnummer, Zahlen vor Buchstaben, nur dieselbe Straße im selben Stadtteil", () => {
  const l = strassenlauf(index, T, 3);                    // Eltingstraße 10
  assert.deepEqual([l.name, l.ort, l.platz, l.anzahl], ["Eltingstraße", "Nordviertel", 2, 4]);
  assert.deepEqual([l.vor, l.nach], [1, 2]);              // Nr. 9 davor, Nr. 10a danach; Nr. 12 liegt in einem anderen Stadtteil
  assert.deepEqual([strassenlauf(index, T, 2).vor, strassenlauf(index, T, 2).nach], [3, 0]);   // 10a: zwischen 10 und 58
});

test("Straße entlang: am Anfang und am Ende der Straße gibt es nur eine Richtung", () => {
  assert.equal(strassenlauf(index, T, 1).vor, -1);
  assert.equal(strassenlauf(index, T, 0).nach, -1);
});

test("Straße entlang: ohne Hausnummer oder als einziges Haus der Straße kein Lauf", () => {
  assert.equal(strassenlauf(index, T, 6), null);          // Sachsenstraße ohne Nummer
  assert.equal(strassenlauf(index, T, 9), null);          // Solostraße 1 allein
  assert.equal(strassenlauf(index, T, 4), null);          // Eltingstraße 12 als einziges Haus in Katernberg
});

test("Straße entlang: Adressen nach dem Stadtplan 1935 laufen unter ihrem Namen von 1936", () => {
  const l = strassenlauf(index, T, 7);
  assert.deepEqual([l.name, l.ort, l.platz, l.anzahl, l.vor, l.nach], ["Altenhofstr.", "Katernberg", 2, 2, 8, -1]);
});

test("Straße entlang als Knöpfe: Nummer des Nachbarhauses, Platz in der Straße, am Ende ein Wort statt eines Knopfs", () => {
  const mitte = strassenlaufHtml(strassenlauf(index, T, 3), T);
  assert.match(mitte, /<nav class="strassenlauf" aria-label="Straße entlang">/);
  assert.match(mitte, /data-haus="1" data-lauf="vor"[^>]*>‹ Nr\. 9<\/button>/);
  assert.match(mitte, /Eltingstraße · Haus 2 von 4 · Nordviertel/);
  assert.match(mitte, /data-haus="2" data-lauf="nach"[^>]*>Nr\. 10a ›<\/button>/);
  const ende = strassenlaufHtml(strassenlauf(index, T, 0), T);
  assert.match(ende, /<span class="ende">Ende<\/span>/);
  assert.equal(strassenlaufHtml(null, T), "");
});
