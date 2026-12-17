import test from "node:test";
import assert from "node:assert/strict";
import { hausVorschlaege, hatNummer } from "../js/neu_haustabelle.js";
import { vorschlaegeHtml } from "../js/neu_leiste.js";
import { nurHaeuser } from "../js/exportcsv.js";

// 0 und 1: dieselbe Adresse zweimal an einer Stelle; 2: heutiger Name; 3: hieß 1936 wie 2 heute; 4: zwei Schreibungen von 1936
const T = () => ({ n: 5, adresse: ["Steeler Straße 513", "Steeler Straße 513", "Kirchstraße 5", "Matthias-Erzberger-Straße 5", "Wesselswerth 15 a"],
  alt: new Map([[3, "Kirchstr. 5"], [4, "Bismarckstr. 15a / Bismarckstraße 15a"]]), ort: [0, 0, 1, 2, 3], code: { stadtteil: { werte: ["", "Steele", "Kray", "Werden"], nr: [1, 1, 2, 3, 3] } } });

test("Adresse mit Hausnummer: eine Stelle ergibt einen Vorschlag, auch bei mehreren Adressdatensätzen", () => {
  const v = hausVorschlaege(T(), "steeler str. 513");
  assert.equal(v.length, 1);
  assert.deepEqual([v[0].art, v[0].h, v[0].n, v[0].text], ["haus", 0, 2, "Steeler Straße 513"]);
});
test("heutiger Name und Name von 1936 an verschiedenen Orten: beide zur Wahl, keiner still gewählt", () => {
  const v = hausVorschlaege(T(), "Kirchstraße 5");
  assert.deepEqual(v.map((x) => x.h), [2, 3]);
  assert.match(v[1].untertitel, /Werden · heute Matthias-Erzberger-Straße/);
});
test("Schreibungen von 1936 und Leerzeichen vor dem Buchstaben", () => {
  assert.deepEqual(hausVorschlaege(T(), "Bismarckstraße 15 A").map((x) => x.h), [4]);
  assert.deepEqual(hausVorschlaege(T(), "Wesselswerth 15a").map((x) => x.h), [4]);
});
test("ohne Hausnummer, mit anderer Nummer oder nur mit einem Teil der Nummer: kein Haus", () => {
  for (const q of ["Kirchstraße", "Kirchstraße 51", "Steeler Straße 51", "5", ""]) assert.deepEqual(hausVorschlaege(T(), q), [], q);
});
test("Vorschlagsliste: Häuser zuerst, ohne „+“", () => {
  const leer = { personen: [], strassen: [], firmen: [], berufe: [], eigentuemer: [], rubriken: [] };
  const { html, liste } = vorschlaegeHtml({ ...leer, haeuser: hausVorschlaege(T(), "Kirchstraße 5") }, "Kirchstraße 5");
  assert.equal(liste.length, 2);
  assert.match(html, /Häuser/); assert.doesNotMatch(html, /data-vorschlag-plus/);
});
test("nurHaeuser erkennt die Häuserliste an der Kopfzeile", () => {
  assert.equal(nurHaeuser("\uFEFFadress_id,adresse_heute\r\n"), true);
  assert.equal(nurHaeuser("\uFEFFeintrag_id;teil\r\n"), false);
});
test("hatNummer: unter dem Namen von 1936 zählt die Nummer von 1936, unter dem heutigen die heutige", () => {
  const t = T(); t.alt.set(2, "Dorfstr. 9");
  assert.equal(hatNummer(t, 2, "5", "1936"), false);
  assert.equal(hatNummer(t, 2, "9", "1936"), true);
  assert.equal(hatNummer(t, 2, "5", "heute"), true);
  assert.equal(hatNummer(t, 4, "15 A", "1936"), true);
});
test("Vorschlagsliste für Screenreader: Gruppen mit Namen, jede Option mit eigener id und ohne Tab-Halt", () => {
  const v = { art: "rubrik", name: "Bäcker", text: "Bäcker", untertitel: "3 Betriebe" };
  const { html } = vorschlaegeHtml({ gesamt_personen: 2, personen: [], strassen: [], firmen: [], berufe: [], eigentuemer: [], rubriken: [v, v], gesamt_rubriken: 2 }, "Bäck");
  const ids = [...html.matchAll(/role="option" id="([^"]+)" aria-selected="false" tabindex="-1"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["vs-alle", "vs-0", "vs-plus-0", "vs-1", "vs-plus-1"]);
  assert.equal((html.match(/<button/g) || []).length, ids.length);
  assert.match(html, /role="group" aria-label="Rubriken"/);
});
