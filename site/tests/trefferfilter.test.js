import test from "node:test";
import assert from "node:assert/strict";
import { filterAktiv, filterText, adressePasst, gefiltert } from "../js/trefferfilter.js";
import { STANDARD } from "../js/zustand.js";

const Z = (patch = {}) => ({ ...STANDARD, ...patch });
const EIG = new Map([["a", { stufe: "haus", stadtteil: "Bredeney" }], ["b", { stufe: "strasse", stadtteil: "Bredeney" }], ["c", { stufe: "haus", stadtteil: "Kray" }]]);

test("filterAktiv/filterText: Stadtteil und Präzision, Reihenfolge wie die Kästchen", () => {
  assert.equal(filterAktiv(Z()), false); assert.equal(filterText(Z()), "");
  assert.equal(filterText(Z({ stadtteil: "Bredeney" })), "Stadtteil Bredeney");
  assert.equal(filterText(Z({ praez: ["stadtplan", "haus"] })), "Präzision: hausgenau, Stadtplan 1935");
  assert.equal(filterText(Z({ stadtteil: "Kray", praez: ["strasse"] })), "Stadtteil Kray · Präzision: nur Straße");
});

test("adressePasst: wie die Trefferebene der Karte; ohne Kurzindex nur ohne Filter", () => {
  assert.equal(adressePasst(undefined, Z()), true);
  assert.equal(adressePasst(undefined, Z({ stadtteil: "Kray" })), false);
  assert.equal(adressePasst(EIG.get("b"), Z({ stadtteil: "Bredeney", praez: ["haus"] })), false);
  assert.equal(adressePasst(EIG.get("a"), Z({ stadtteil: "Bredeney", praez: ["haus"] })), true);
});

test("gefiltert: ohne Filter dasselbe Objekt; mit Filter Häuser, Zähler, Gruppen mit stadtweiten Zahlen", () => {
  const erg = { adressIds: ["a", "b", "c"], zaehler: new Map([["a", 2], ["b", 1], ["c", 5]]), personen: null, strasse: null,
    gruppen: [{ schluessel: "norm:X", name: "X", adressIds: ["a", "c"], zaehler: new Map([["a", 2], ["c", 5]]) }] };
  assert.equal(gefiltert(erg, EIG, Z()), erg);
  const f = gefiltert(erg, EIG, Z({ stadtteil: "Bredeney" }));
  assert.deepEqual(f.adressIds, ["a", "b"]);
  assert.deepEqual([...f.zaehler], [["a", 2], ["b", 1]]);
  assert.deepEqual(f.filter, { text: "Stadtteil Bredeney", stadtteil: "Bredeney", stadtweit: { haeuser: 3, n: 8 } });
  assert.deepEqual(f.gruppen[0].adressIds, ["a"]);
  assert.deepEqual([f.gruppen[0].stadtweit.haeuser, f.gruppen[0].stadtweit.eintraege], [2, 7]);
  assert.deepEqual(erg.adressIds, ["a", "b", "c"]);   // Original unverändert
});

test("gefiltert: Personen nach ihrer Adresse; Straße mit Zahl je Haus neu summiert, sonst ohne Summe", () => {
  const p = { adressIds: ["a", "c"], zaehler: new Map([["a", 1], ["c", 1]]), personen: [{ adressId: "a" }, { adressId: "c" }] };
  const fp = gefiltert(p, EIG, Z({ stadtteil: "Kray" }));
  assert.deepEqual(fp.personen, [{ adressId: "c" }]); assert.equal(fp.filter.stadtweit.n, 2);
  const s = { adressIds: ["a", "b"], zaehler: new Map([["a", 4], ["b", 6]]), personen: null, strasse: { zeilen: 10, jeHaus: true } };
  assert.equal(gefiltert(s, EIG, Z({ praez: ["haus"] })).strasse.zeilen, 4);
  assert.equal(gefiltert({ ...s, strasse: { zeilen: 10, jeHaus: false } }, EIG, Z({ praez: ["haus"] })).strasse.zeilen, null);
});
