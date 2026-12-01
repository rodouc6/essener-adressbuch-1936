import test from "node:test";
import assert from "node:assert/strict";
import { zerlegeAdresse, strassenKandidaten, findeHausnummer } from "../js/strassenwahl.js";

const STRASSEN = [
  { schluessel: "aachener strasse", name: "Aachener Straße", art: "1936", ort: "Frohnhausen", zeilen: 40, adressen_n: 26 },
  { schluessel: "aachener strasse", name: "Aachener Straße", art: "heute", ort: "Frohnhausen", zeilen: 225, adressen_n: 55 },
  { schluessel: "muehlenstr", name: "Mühlenstr.", art: "1936", ort: "Werden", zeilen: 10, adressen_n: 6 },
  { schluessel: "muehlenstr", name: "Mühlenstr.", art: "1936", ort: "Steele", zeilen: 50, adressen_n: 22 },
  { schluessel: "grenzstrasse", name: "Grenzstraße", art: "1936", ort: "Katernberg", zeilen: 5, adressen_n: 3 },
  { schluessel: "grenzstrasse", name: "Grenzstraße", art: "1936", ort: "Stoppenberg", zeilen: 9, adressen_n: 4 },
];

test("zerlegeAdresse: Hausnummer und Stadtteil abtrennen (B03)", () => {
  assert.deepEqual(zerlegeAdresse("Alfredstraße 48"), { name: "Alfredstraße", nr: "48", ort: null, voll: "Alfredstraße 48" });
  assert.deepEqual(zerlegeAdresse("Alfredstraße48"), { name: "Alfredstraße", nr: "48", ort: null, voll: "Alfredstraße48" });
  assert.equal(zerlegeAdresse("Alfredstr. 48 a").nr, "48a");
  assert.equal(zerlegeAdresse("Adolf-Hitler-Straße 45").name, "Adolf-Hitler-Straße");
  assert.deepEqual(zerlegeAdresse("Alfredstraße 48 (Rüttenscheid)"), { name: "Alfredstraße", nr: "48", ort: "Rüttenscheid", voll: "Alfredstraße 48" });
  assert.deepEqual(zerlegeAdresse("Grenzstraße (Katernberg)"), { name: "Grenzstraße", nr: null, ort: "Katernberg", voll: "Grenzstraße" });
  assert.equal(zerlegeAdresse("Müller").nr, null);
  assert.equal(zerlegeAdresse("4711").nr, null);   // ohne Namen davor keine Hausnummer
});

test("strassenKandidaten: ein Stadtteil → eine Straße, mehrere → Auswahl, heute vor 1936, str = straße (B10)", () => {
  const k = (q, ort = null) => strassenKandidaten(q, ort, STRASSEN).map((s) => `${s.name}|${s.art}|${s.ort}`);
  assert.deepEqual(k("Aachener Straße"), ["Aachener Straße|heute|Frohnhausen"]);
  assert.deepEqual(k("Aachener Str."), ["Aachener Straße|heute|Frohnhausen"]);           // Kern-Gleichheit
  assert.deepEqual(k("Mühlenstr."), ["Mühlenstr.|1936|Steele", "Mühlenstr.|1936|Werden"]); // nicht still die größere
  assert.deepEqual(k("Grenzstraße", "Katernberg"), ["Grenzstraße|1936|Katernberg"]);
  assert.deepEqual(k("Nichtvorhandenweg"), []); assert.deepEqual(k(""), []);
});

test("findeHausnummer: Treffer über heutige bzw. historische Nummer, sonst nächste Nummern (B03)", () => {
  const pool = [{ name: "Alfredstraße", art: "heute", ort: "Rüttenscheid" }, { name: "Alfredstr.", art: "1936", ort: "Rüttenscheid" }];
  const eig = new Map([
    ["a", { hausnr: "48", historisch: "Alfredstr. 48" }], ["b", { hausnr: "48", historisch: "Alfredstraße 48" }],
    ["c", { hausnr: "44", historisch: "Alfredstr. 44" }], ["d", { hausnr: "52a", historisch: "Alfredstr. 52a" }],
    ["e", { hausnr: "60", historisch: "Alfredstr. 50" }]]);
  assert.deepEqual(findeHausnummer(pool, [["a", "b", "c", "d", "e"], ["a", "c", "d", "e"]], eig, "48"), { treffer: ["a", "b"], naechste: [] });
  // 50: heute nicht vorhanden, 1936 schon (e) → Treffer über die historische Nummer
  assert.deepEqual(findeHausnummer(pool, [["a", "b", "c", "d", "e"], ["a", "c", "d", "e"]], eig, "50").treffer, ["e"]);
  // 49: kein Treffer; nächste aus der heutigen Zählung: 48 (a, erster) und 52a
  assert.deepEqual(findeHausnummer(pool, [["a", "b", "c", "d", "e"], ["a", "c", "d", "e"]], eig, "49"), { treffer: [], naechste: ["a", "d"] });
});

test("sortiereNachHausnummer: natürlich nach Hausnummer, 1936 nach historischer, heute nach heutiger Nummer (B11)", async () => {
  const { sortiereNachHausnummer, hausnrAusAdresse } = await import("../js/strassenwahl.js");
  assert.equal(hausnrAusAdresse("Alfredstr. 48"), "48"); assert.equal(hausnrAusAdresse("Kettwiger Str. 45/47"), "45/47");
  assert.equal(hausnrAusAdresse("Hauptstr. 12a"), "12a"); assert.equal(hausnrAusAdresse("Am Markt"), "");
  const eig = new Map([
    ["a", { strasse_heute: "Alfredstraße", hausnr: "207", historisch: "Alfredstraße 207" }],
    ["b", { strasse_heute: "Alfredstraße", hausnr: "10", historisch: "Alfredstr. 9" }],
    ["c", { strasse_heute: "Alfredstraße", hausnr: "1a", historisch: "Alfredstr. 1a" }],
    ["d", { strasse_heute: "Alfredstraße", hausnr: "2", historisch: "Alfredstr. 2" }],
    ["e", { strasse_heute: "Alfredstraße", hausnr: "1", historisch: "Alfredstr. 1" }],
    ["f", { strasse_heute: "", hausnr: "", historisch: "Alfredstr." }],
  ]);
  assert.deepEqual(sortiereNachHausnummer(["a", "f", "b", "c", "x", "d", "e"], eig, "heute"), ["e", "c", "d", "b", "a", "f", "x"]);
  assert.deepEqual(sortiereNachHausnummer(["a", "b", "c", "d", "e", "f", "x"], eig, "1936"), ["e", "c", "d", "b", "a", "f", "x"]);
});
