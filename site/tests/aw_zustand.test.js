import test from "node:test";
import assert from "node:assert/strict";
import { lies, schreibe, leer, bereinige, ausKarte } from "../js/aw_zustand.js";
import { leer as kartenLeer } from "../js/neu_zustand.js";

test("leere Adresse: Stadtteilflächen, Verteilung, nichts gewählt", () => {
  assert.deepEqual(lies(""), leer());
  assert.equal(schreibe(leer()), "");
  assert.equal(leer().form, "stadtteile");
});

test("Lesen und Schreiben ergeben denselben Zustand", () => {
  const z = lies("?stadtteil=Katernberg|Steele&verortung=haus&gruppe=B21&beruf=Bergmann&rubrik=B%C3%A4cker&pruef=hand&form=hex&farbe=besitz&reiter=stadtteile&ohne=Name: Krupp");
  assert.deepEqual(z.wahl.stadtteil, ["Katernberg", "Steele"]);
  assert.deepEqual(z.wahl.stufe, ["haus"]); assert.deepEqual(z.wahl.hgruppe, ["B21"]); assert.deepEqual(z.wahl.rubrik, ["Bäcker"]);
  assert.equal(z.form, "hex"); assert.equal(z.farbe, "besitz"); assert.equal(z.reiter, "stadtteile"); assert.deepEqual(z.ohne, ["Name: Krupp"]);
  assert.deepEqual(lies(schreibe(z)), z);
  assert.match(schreibe(z), /stadtteil=Katernberg\|Steele/);
  assert.equal(lies("?form=torte&farbe=hgruppe&reiter=x").form, "stadtteile");
});

test("unbekannte Werte fallen weg und werden gemeldet", () => {
  const z = lies("?stadtteil=Katernberg|Atlantis&beruf=Bergmann/-frau");
  const werte = { stadtteil: ["", "Katernberg"], beruf: ["", "Bergmann"] };
  assert.deepEqual(bereinige(z, (m) => werte[m.k] || [""]), ["Stadtteil: Atlantis", "Beruf: Bergmann/-frau"]);
  assert.deepEqual(z.wahl.stadtteil, ["Katernberg"]); assert.deepEqual(z.wahl.beruf, []);
});

test("Übergabe aus der Karte: gemeinsame Merkmale, Beruf und Rubrik als Filter, der Rest als Hinweis", () => {
  const k = kartenLeer();
  k.wahl.stadtteil = ["Katernberg"]; k.wahl.hgruppe = ["B21", "B24"]; k.wahl.stellung = ["arbeiter"]; k.farbe = "stellung";
  const marken = [{ art: "rub", wert: "Bäcker", text: "Bäcker" }, { art: "norm", wert: "B 21112-100", text: "Bergmann" }, { art: "person", wert: "Krupp", text: "Krupp" },
    { art: "strasse", wert: "Grendplatz (Steele)", text: "Grendplatz (Steele)" }, { art: "eig", wert: "Fried. Krupp AG", text: "Fried. Krupp AG" }];
  const z = lies(ausKarte(k, marken));
  assert.deepEqual(z.wahl.stadtteil, ["Katernberg"]); assert.deepEqual(z.wahl.hgruppe, ["B21", "B24"]); assert.deepEqual(z.wahl.stellung, ["arbeiter"]);
  assert.deepEqual(z.wahl.rubrik, ["Bäcker"]); assert.deepEqual(z.wahl.beruf, ["Bergmann"]);
  assert.deepEqual(z.ohne, ["Name: Krupp", "Straße: Grendplatz (Steele)"]);
  assert.deepEqual(z.wahl.besitz, ["Fried. Krupp AG"]);                          // gesuchter Eigentümer geht als Filter mit
  k.wahl.besitz = ["bergbau"];                                                   // schon nach Eigentümern gefiltert: melden statt umdeuten
  const y = lies(ausKarte(k, marken)); assert.deepEqual(y.wahl.besitz, ["bergbau"]); assert.ok(y.ohne.includes("Eigentümer: Fried. Krupp AG"));
  k.wahl.besitz = [];
  assert.equal(z.farbe, "stellung");
  // Einfärbung der Karte, die die Auswertung nicht kennt (Suche, Berufsgruppe), fällt auf den Standard
  k.farbe = "suche";
  assert.equal(lies(ausKarte(k, [])).farbe, "stellung");
  assert.equal(ausKarte(kartenLeer(), []), "");
});
