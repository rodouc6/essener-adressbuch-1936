import test from "node:test";
import assert from "node:assert/strict";
import { gruppenZuordnung, mehrfachZahl, verteilung, vergleichsleisteHtml } from "../js/vergleich.js";

const G = [
  { schluessel: "eig:Krupp", name: "Krupp", farbe: "#dc2626", adressIds: ["a", "b", "c"], zaehler: new Map([["a", 1], ["b", 2], ["c", 1]]) },
  { schluessel: "eig:Stadt", name: "Stadt", farbe: "#2563eb", adressIds: ["b", "d"], zaehler: new Map([["b", 1], ["d", 1]]) },
  { schluessel: "eig:Stinnes", name: "Stinnes", farbe: "#16a34a", adressIds: ["b"], zaehler: new Map([["b", 1]]) },
];
const EIG = new Map([["a", { stadtteil: "Kray" }], ["b", { stadtteil: "Kray" }], ["c", { stadtteil: "Bochold" }], ["d", { stadtteil: "Kray" }]]);

test("gruppenZuordnung: erste Gruppe gewinnt, mehrfach bei mehr als einer", () => {
  const z = gruppenZuordnung(G);
  assert.deepEqual(z.get("a"), { gruppe: 0, mehrfach: false });
  assert.deepEqual(z.get("b"), { gruppe: 0, mehrfach: true });    // in drei Gruppen
  assert.deepEqual(z.get("d"), { gruppe: 1, mehrfach: false });
  assert.equal(mehrfachZahl(G), 1);
  assert.equal(mehrfachZahl([G[0]]), 0);
});

test("verteilung: Top n Stadtteile nach Einträgen, unbekannt ohne Eintrag im Kurzindex", () => {
  assert.deepEqual(verteilung(G[0].adressIds, G[0].zaehler, EIG), [["Kray", 3], ["Bochold", 1]]);
  assert.deepEqual(verteilung(["x"], new Map([["x", 2]]), EIG), [["unbekannt", 2]]);
  assert.deepEqual(verteilung(G[0].adressIds, G[0].zaehler, EIG, 1), [["Kray", 3]]);
});

test("vergleichsleisteHtml: eine Zeile je Gruppe mit Farbe, Zahlen, Stadtteilen und Entfernen-Knopf; Ring-Hinweis", () => {
  const h = vergleichsleisteHtml(G, EIG);
  assert.match(h, /<div class="vergleich">/);
  assert.match(h, /<span class="gnr" style="background:#dc2626;color:#fff" title="Gruppe 1">1<\/span> <b>Krupp<\/b> <small>3 Häuser · 4 Einträge<\/small>/);   // Gruppennummer (B42)
  assert.match(h, /<small class="orte">meiste Häuser: Kray 2 · Bochold 1<\/small>/);   // Häuser, nicht Einträge (B44)
  assert.match(h, /<button class="weg" data-weg="eig:Krupp" title="Krupp entfernen">×<\/button>/);
  assert.match(h, /1 Haus mit mehreren gewählten Gruppen \(Ring\)/);
  assert.doesNotMatch(vergleichsleisteHtml([G[0]], EIG), /Ring/);
  assert.match(vergleichsleisteHtml([{ ...G[1], adressIds: [], zaehler: new Map() }], EIG), /0 Häuser · 0 Einträge/);
});

import { trefferGeoJson, grundgesamtheitSaetze, ungleichSatz } from "../js/vergleich.js";

test("grundgesamtheitSaetze: je vorhandenem Typ ein Satz; norm nennt Teil I und die Lücke H–J", () => {
  assert.deepEqual(grundgesamtheitSaetze(G), ["Eigentümer: auch Häuser aus Sammelzeilen des Adressbuchs („2–84 E. …“)."]);
  const n = [{ schluessel: "norm:B 1", name: "Bergmann", farbe: "#000", adressIds: ["a"], zaehler: new Map([["a", 1]]) }];
  assert.deepEqual(grundgesamtheitSaetze(n), ["Berufe: Einträge des Einwohnerverzeichnisses mit geprüftem Beruf; fast alle Nachnamen mit H, I und J fehlen dort in der Transkription (Seiten 186–258)."]);
  assert.equal(grundgesamtheitSaetze([...n, G[0]]).length, 2);
  const r = [{ schluessel: "rub:Bäcker", name: "Bäcker", farbe: "#000", adressIds: ["a"], zaehler: new Map([["a", 1]]) }];
  assert.deepEqual(grundgesamtheitSaetze(r), ["Gewerbe: Betriebe des Branchenverzeichnisses (Teil III), ein Punkt je Haus mit Betrieb."]);
});

test("ungleichSatz: nur wenn größte > 10 × kleinste Gruppe (Gruppen mit 0 Häusern zählen nicht)", () => {
  const g = (n, name) => ({ schluessel: `norm:${name}`, name, farbe: "#000", adressIds: Array.from({ length: n }, (_, i) => `${name}${i}`), zaehler: new Map() });
  assert.equal(ungleichSatz([g(100, "A"), g(20, "B")]), null);
  assert.equal(ungleichSatz([g(1200, "A"), g(100, "B"), g(0, "C")]), "Die Gruppen sind sehr ungleich groß (1.200 gegen 100 Häuser); Punkte zeigen Vorkommen, keine Anteile.");
  assert.equal(ungleichSatz([g(5, "A")]), null);
  assert.match(vergleichsleisteHtml([g(1200, "A"), g(100, "B")], new Map()), /class="zeile klein">Die Gruppen sind sehr ungleich/);
  assert.match(vergleichsleisteHtml(G, EIG), /Sammelzeilen des Adressbuchs/);
});

test("trefferGeoJson: ein Punkt je Treffer mit Koordinaten aus dem Kurzindex, Gruppe/mehrfach/n; ohne Gruppen gruppe -1; fehlende Koordinaten fallen weg", () => {
  const punkte = new Map([["a", { id: "a", lon: 7.0, lat: 51.4, stufe: "haus", stadtteil: "Kray" }], ["b", { id: "b", lon: 7.1, lat: 51.5, stufe: "strasse", stadtteil: "Bochold" }]]);
  const geo = trefferGeoJson(["a", "b", "c"], new Map([["a", 2], ["b", 1], ["c", 1]]), G, punkte);
  assert.equal(geo.type, "FeatureCollection");
  assert.deepEqual(geo.features.map((f) => f.properties), [
    { id: "a", stufe: "haus", stadtteil: "Kray", n: 2, gruppe: 0, mehrfach: false },
    { id: "b", stufe: "strasse", stadtteil: "Bochold", n: 1, gruppe: 0, mehrfach: true }]);
  assert.deepEqual(geo.features[0].geometry, { type: "Point", coordinates: [7.0, 51.4] });
  const ohne = trefferGeoJson(["a"], new Map([["a", 3]]), null, punkte);
  assert.deepEqual(ohne.features[0].properties, { id: "a", stufe: "haus", stadtteil: "Kray", n: 3, gruppe: -1, mehrfach: false });
});

import { haeuserJeStadtteil, zaehlwort } from "../js/vergleich.js";
import { gefiltert } from "../js/trefferfilter.js";
import { STANDARD } from "../js/zustand.js";

test("haeuserJeStadtteil/zaehlwort (B44): Häuser je Stadtteil; Rubriken zählen Betriebe", () => {
  assert.deepEqual(haeuserJeStadtteil(G[0].adressIds, EIG), [["Kray", 2], ["Bochold", 1]]);
  assert.deepEqual(zaehlwort({ schluessel: "rub:Bäcker" }), ["Betrieb", "Betriebe"]);
  assert.deepEqual(zaehlwort({ schluessel: "eig:Krupp" }), ["Eintrag", "Einträge"]);
  assert.match(vergleichsleisteHtml([{ ...G[0], schluessel: "rub:Bäcker" }], EIG), /3 Häuser · 4 Betriebe/);
});

test("vergleichsleisteHtml mit Stadtteilfilter (B30, B44): Zahl des Stadtteils vorn, stadtweite Zahlen und größte Stadtteile dahinter", () => {
  const z = { ...STANDARD, stadtteil: "Bochold" };
  const eigS = new Map([...EIG].map(([k, v]) => [k, { ...v, stufe: "haus" }]));
  const erg = gefiltert({ adressIds: ["a", "b", "c", "d"], zaehler: new Map(), personen: null, gruppen: G }, eigS, z);
  const h = vergleichsleisteHtml(erg.gruppen, eigS, z);
  assert.match(h, /<b>Krupp<\/b> <small>Bochold: 1 Haus · 1 Eintrag<\/small><small class="orte">stadtweit 3 Häuser · 4 Einträge · meiste Häuser: Kray 2 · Bochold 1<\/small>/);
  assert.match(h, /<b>Stadt<\/b> <small>Bochold: 0 Häuser · 0 Einträge<\/small>/);
  const zp = { ...STANDARD, stadtteil: "Kray", praez: ["haus"] };
  const eig2 = new Map([...EIG].map(([k, v]) => [k, { ...v, stufe: "haus" }]));
  const h2 = vergleichsleisteHtml(gefiltert({ adressIds: ["a"], zaehler: new Map(), personen: null, gruppen: [G[0]] }, eig2, zp).gruppen, eig2, zp);
  assert.match(h2, /<small>Kray \(hausgenau\): 2 Häuser · 3 Einträge<\/small>/);
  assert.doesNotMatch(vergleichsleisteHtml(G, EIG, { ...STANDARD }), /stadtweit/);   // ohne Filter wie bisher
});
