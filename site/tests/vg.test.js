import test from "node:test";
import assert from "node:assert/strict";
import { lies, schreibe, leer, ebeneAus, mitEbene, nurAuswahl, ohneEbene, MAX_EBENEN } from "../js/vg_zustand.js";
import { ueberlagere, ringe, quintile, klasse, gemeinsameGrenzen, stadtAnteil, stadtMoeglich, STADT_GRENZEN } from "../js/vg_rechnen.js";
import { auswahlFuer } from "../js/neu_marken.js";

test("leere Adresse: keine Ebenen, Punkte übereinander", () => {
  assert.deepEqual(lies(""), leer());
  assert.equal(schreibe(leer()), "");
});

test("Ebene ohne Darstellung: Ausschnitt, Einfärbung, Form und Reiter fallen weg", () => {
  assert.equal(nurAuswahl("karte", "?stadtteil=Katernberg&stellung=arbeiter|beamte&farbe=stellung&z=13.07&c=7.02,51.5&plan=0.6&id=abc123"), "stadtteil=Katernberg&stellung=arbeiter|beamte");
  assert.equal(nurAuswahl("karte", "s=rub:Bäcker&farbe=suche"), "s=rub:B%C3%A4cker");
  assert.equal(nurAuswahl("auswertung", "stadtteil=Katernberg&stellung=arbeiter&form=hex&reiter=stadtteile&ohne=Name: Krupp"), "stadtteil=Katernberg&stellung=arbeiter");
  assert.equal(ebeneAus("fremd", "a=1", "x"), null);
});

test("Lesen und Schreiben ergeben denselben Zustand, auch mit Sonderzeichen in Auswahl und Namen", () => {
  let ebenen = [];
  ebenen = mitEbene(ebenen, ebeneAus("karte", "stadtteil=Katernberg|Altenessen-Nord&stellung=arbeiter&z=12", "Arbeiter im Norden & mehr"));
  ebenen = mitEbene(ebenen, ebeneAus("auswertung", "stellung=beamte&form=hex", "Beamte = wo?"));
  ebenen = mitEbene(ebenen, ebeneAus("karte", "s=strasse:Grendplatz (Steele) [1936]|rub:Bäcker", "Grendplatz"));
  const z = { ...leer(), ebenen, form: "flaechen", feld: "hex", skala: "gemeinsam", aus: [1] };
  const wieder = lies("?" + schreibe(z));
  assert.deepEqual(wieder, z);
  assert.equal(wieder.ebenen[2].q, nurAuswahl("karte", "s=strasse:Grendplatz (Steele) [1936]|rub:Bäcker"));
});

test("höchstens vier Ebenen, dieselbe Auswahl nur einmal, Fremdes fällt weg", () => {
  const p = new URLSearchParams();
  for (let i = 0; i < 6; i++) { p.append("e", `a:stellung=arbeiter&stadtteil=S${i}`); p.append("n", `S${i}`); }
  p.append("e", "x:kaputt"); p.append("e", "a:stellung=arbeiter&stadtteil=S0");
  const z = lies(p.toString());
  assert.equal(z.ebenen.length, MAX_EBENEN);
  assert.deepEqual(z.ebenen.map((e) => e.name), ["S0", "S1", "S2", "S3"]);
  const doppelt = lies("e=k:stadtteil=Steele&n=A&e=k:stadtteil=Steele%26z=14&n=B");
  assert.equal(doppelt.ebenen.length, 1, "gleiche Auswahl mit anderem Ausschnitt ist dieselbe Ebene");
});

test("ausgeblendete Ebenen: nur gültige Nummern; Herausnehmen rückt nach", () => {
  const z = lies("e=k:stadtteil=A&n=A&e=k:stadtteil=B&n=B&e=k:stadtteil=C&n=C&aus=3,9,x,1");
  assert.deepEqual(z.aus, [0, 2]);
  const ohne = ohneEbene(z, 1);
  assert.deepEqual(ohne.ebenen.map((e) => e.name), ["A", "C"]);
  assert.deepEqual(ohne.aus, [0, 1]);
  assert.deepEqual(ohneEbene(z, 0).aus, [1]);
});

test("Überlagerung: Häuser je Ebene, gemeinsam und allein", () => {
  const u = ueberlagere(8, [[0, 1, 2, 3], [2, 3, 4], [3, 7]]);
  assert.deepEqual(u.jeEbene, [4, 3, 2]);
  assert.equal(u.gesamt, 6);
  assert.equal(u.mehrfach, 2);
  assert.deepEqual(u.nur, [2, 1, 1]);
  assert.deepEqual(u.paare, [{ a: 0, b: 1, n: 2 }, { a: 0, b: 2, n: 1 }, { a: 1, b: 2, n: 1 }]);
  assert.deepEqual([...u.maske], [1, 1, 3, 7, 2, 0, 0, 4]);
});

test("Überlagerung zählt nur sichtbare Ebenen", () => {
  const u = ueberlagere(8, [[0, 1, 2, 3], [2, 3, 4], [3, 7]], [true, false, true]);
  assert.deepEqual(u.jeEbene, [4, 0, 2]);
  assert.equal(u.gesamt, 5);
  assert.equal(u.mehrfach, 1);
  assert.deepEqual(u.paare, [{ a: 0, b: 2, n: 1 }]);
});

test("Ringe: ein Kreis je Ebene, gleich breite Ringe, innen zuletzt", () => {
  const teile = ringe(Uint8Array.from([1, 0, 3, 7, 4]), 3);
  assert.deepEqual(teile.filter((t) => t.h === 0), [{ h: 0, e: 0, f: 1, rang: 0 }]);
  assert.deepEqual(teile.filter((t) => t.h === 2), [{ h: 2, e: 0, f: 1, rang: 0 }, { h: 2, e: 1, f: 0.5, rang: 1 }]);
  assert.deepEqual(teile.filter((t) => t.h === 3).map((t) => [t.e, Math.round(t.f * 100)]), [[0, 100], [1, 67], [2, 33]]);
  assert.deepEqual(teile.filter((t) => t.h === 4), [{ h: 4, e: 2, f: 1, rang: 0 }]);
  assert.equal(teile.length, 7);
});

test("Quintile und Klassen wie in der Auswertung", () => {
  const g = quintile([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]);
  assert.deepEqual(g, [0.3, 0.5, 0.7, 0.9]);
  assert.deepEqual([0.1, 0.3, 0.31, 0.6, 0.9, 1].map((w) => klasse(w, g)), [0, 0, 1, 2, 3, 4]);
  assert.deepEqual(quintile([]), [0, 0, 0, 0]);
});

test("gemeinsame Grenzen nur über gültige Felder und nur bei gleichem Maß", () => {
  const F = (anteil, felder) => ({ anteil, felder: felder.length, feld: (f) => felder[f] });
  const a = F(true, [{ w: 0.1, k: 0 }, { w: 0.2, k: 1 }, { w: 0.9, k: -1 }]), b = F(true, [{ w: 0.5, k: 2 }, { w: 0.6, k: 3 }, { w: 0.7, k: 4 }]);
  assert.deepEqual(gemeinsameGrenzen([a, b]), quintile([0.1, 0.2, 0.5, 0.6, 0.7]));
  assert.equal(gemeinsameGrenzen([a, F(false, [{ w: 12, k: 0 }])]), null, "Anteil und Zahl lassen sich nicht auf eine Skala legen");
  assert.equal(gemeinsameGrenzen([]), null);
});

test("Suchmarke → Auswahl der Suche", () => {
  assert.deepEqual(auswahlFuer({ art: "strasse", wert: "Grendplatz (Steele) [1936]" }), { art: "strasse", name: "Grendplatz", ort: "Steele", artName: "1936" });
  assert.deepEqual(auswahlFuer({ art: "strasse", wert: "Hermannstraße (Katernberg)" }), { art: "strasse", name: "Hermannstraße", ort: "Katernberg", artName: "heute" });
  assert.equal(auswahlFuer({ art: "strasse", wert: "ohne Ort" }), null);
  assert.deepEqual(auswahlFuer({ art: "rub", wert: "Bäcker" }), { art: "vergleich", schluessel: ["rub:Bäcker"] });
  assert.deepEqual(auswahlFuer({ art: "person", wert: "Krupp" }), { art: "person", q: "Krupp" });
});

test("Vergleich zur Stadt: Anteil der ganzen Stadt ohne Stadtteilfilter, feste Grenzen um 1", () => {
  assert.equal(stadtAnteil({ nHausStadt: [1, 2, 0], bezugStadt: [4, 4, 4] }), 0.25);
  assert.equal(stadtAnteil({ nHausStadt: [0], bezugStadt: [0] }), 0);
  assert.deepEqual([0.2, 0.5, 0.6, 1, 1.25, 1.5, 2, 3.4].map((q) => klasse(q, STADT_GRENZEN)), [0, 0, 1, 2, 2, 3, 3, 4]);
  assert.ok(Math.abs(STADT_GRENZEN[0] * STADT_GRENZEN[3] - 1) < 1e-9 && Math.abs(STADT_GRENZEN[1] * STADT_GRENZEN[2] - 1) < 1e-9);
});
test("Vergleich zur Stadt ist die Vorgabe und geht nur mit Anteilen", () => {
  assert.equal(leer().skala, "stadt"); assert.equal(lies("?skala=eigen").skala, "eigen"); assert.match(schreibe({ ...leer(), skala: "eigen" }), /skala=eigen/);
  assert.equal(stadtMoeglich([{ anteil: true }, { anteil: true }], [0.1, 0.2]), true);
  assert.equal(stadtMoeglich([{ anteil: true }, { anteil: false }], [0.1, 0]), false);
  assert.equal(stadtMoeglich([], []), false);
});
