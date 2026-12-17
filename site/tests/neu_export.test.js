import test from "node:test";
import assert from "node:assert/strict";
import { entpacke } from "../js/neu_haustabelle.js";
import { MERKMALE } from "../js/neu_merkmale.js";
import { rechne } from "../js/neu_auswahl.js";
import { eintragFilter, markePasst, exportMenge, exportName } from "../js/neu_export.js";
import { csvAusTreffern } from "../js/exportcsv.js";

const E = {
  bergmann: { id: 1, teil: "I", name: "Krupp", stellung: "arbeiter", gruppe: "B21", beruf: "Bergm.", ohdab: "B 21112-100" },
  ohneBeruf: { id: 2, teil: "I", name: "Eder" },
  eigentuemer: { id: 3, teil: "II", name: "Strauscheid", eigentuemer_kanon: "Strauscheid, J." },
  baecker: { id: 4, teil: "III", name: "Bürken", rubrik: "Bäcker", gewerbe_gruppe: "lebensmittel" },
};

test("Einträge nach den gewählten Werten: leere Wahl schränkt nicht ein", () => {
  const alle = Object.values(E);
  assert.equal(alle.filter(eintragFilter({})).length, 4);
  assert.deepEqual(alle.filter(eintragFilter({ teil: ["II", "III"] })).map((e) => e.id), [3, 4]);
  // Merkmale der Einwohner gelten nur für Teil I; ohne geprüften Beruf zählt „unbestimmt“ bzw. „ungeprueft“ wie in den Zählfeldern
  assert.deepEqual(alle.filter(eintragFilter({ stellung: ["arbeiter"] })).map((e) => e.id), [1]);
  assert.deepEqual(alle.filter(eintragFilter({ stellung: ["unbestimmt"] })).map((e) => e.id), [2]);
  assert.deepEqual(alle.filter(eintragFilter({ hgruppe: ["B21", "ungeprueft"] })).map((e) => e.id), [1, 2]);
  assert.deepEqual(alle.filter(eintragFilter({ stellung: ["arbeiter"], hgruppe: ["B24"] })).map((e) => e.id), []);   // beides am selben Eintrag
  assert.deepEqual(alle.filter(eintragFilter({ branche: ["lebensmittel"] })).map((e) => e.id), [4]);
  // Bergbau steht nicht je Eintrag: alle Einwohner
  assert.deepEqual(alle.filter(eintragFilter({ bergbau: ["belegschaft"] })).map((e) => e.id), [1, 2]);
  // Stadtteil und Eigentümerklasse sind Merkmale des Hauses
  assert.equal(alle.filter(eintragFilter({ stadtteil: ["Steele"], besitz: ["industrie"] })).length, 4);
});

test("Einträge einer Suchmarke", () => {
  assert.equal(markePasst(E.bergmann, { art: "person", wert: "Krupp", personenIds: new Set(["1"]) }), true);
  assert.equal(markePasst(E.ohneBeruf, { art: "person", wert: "Krupp", personenIds: new Set(["1"]) }), false);
  assert.equal(markePasst(E.baecker, { art: "rub", wert: "Bäcker" }), true);
  assert.equal(markePasst(E.bergmann, { art: "norm", wert: "B 21112-100" }), true);
  assert.equal(markePasst(E.eigentuemer, { art: "eig", wert: "Strauscheid, J." }), true);
  assert.equal(markePasst(E.bergmann, { art: "beruf", wert: "Bergm." }), true);
  assert.equal(markePasst(E.baecker, { art: "strasse", wert: "Grendplatz (Steele)" }), true);
  assert.equal(markePasst(E.baecker, { art: "norm", wert: "B 21112-100" }), false);
});

// Zwei Häuser: a (Katernberg) mit Bergmann und Eder, b (Steele) mit Eigentümer und Bäcker.
function tabelle() {
  const spalten = { teil: ["I", "II", "III"], stellung: ["arbeiter", "unbestimmt"], hgruppe: ["B21", "ungeprueft"], branche: ["lebensmittel"], bergbau: ["belegschaft"] };
  const werte = { teil: [[2, 0], [0, 1], [0, 1]], stellung: [[1, 0], [1, 0]], hgruppe: [[1, 0], [1, 0]], branche: [[0, 1]], bergbau: [[1, 0]] };
  const roh = Uint8Array.from(Object.keys(spalten).flatMap((k) => werte[k].flat()));
  return entpacke({ n: 2, id: ["aa", "bb"], adresse: ["Hermannstraße 1", "Grendplatz 3"], lng: [7010000, 7020000], lat: [51500000, 51450000], grad: 1e6, spalten,
    codes: { stadtteil: { werte: ["", "Katernberg", "Steele"], nr: [1, 2] }, besitz: { werte: ["", "privatperson"], nr: [1, 1] }, stufe: { werte: ["", "haus"], nr: [1, 1] }, stellung: { werte: ["", "arbeiter", "ungeprueft"], nr: [1, 2] } } }, roh.buffer);
}
const T = tabelle();
const lader = { scherbe: async (id) => (id === "aa" ? [E.bergmann, E.ohneBeruf] : [E.eigentuemer, E.baecker]), adresse: async () => null };
const eig = new Map([["aa", { historisch: "Hermannstr. 1", strasse_heute: "Hermannstraße", hausnr: "1", stadtteil: "Katernberg", stufe: "haus" }],
  ["bb", { historisch: "Grendplatz 3", strasse_heute: "Grendplatz", hausnr: "3", stadtteil: "Steele", stufe: "haus" }]]);
const namen = (csv) => csv.trim().split("\r\n").slice(1).map((z) => z.split(",")[3]);

test("ohne Suche: Einträge der Häuser der Auswahl, die zu den gewählten Werten passen", async () => {
  let wahl = {}, R = rechne(T, MERKMALE, wahl);
  let m = exportMenge(T, R, wahl, []);
  assert.deepEqual(m.adressIds, ["aa", "bb"]);
  assert.deepEqual([...m.zaehler], [["aa", 2], ["bb", 2]]);
  assert.deepEqual(namen(await csvAusTreffern(m, lader, eig)), ["Krupp", "Eder", "Strauscheid", "Bürken"]);
  wahl = { stellung: ["arbeiter"] }; R = rechne(T, MERKMALE, wahl); m = exportMenge(T, R, wahl, []);
  assert.deepEqual(m.adressIds, ["aa"]);
  assert.deepEqual(namen(await csvAusTreffern(m, lader, eig)), ["Krupp"]);   // nur der Arbeiter, nicht der Mitbewohner
  wahl = { stadtteil: ["Steele"], teil: ["III"] }; R = rechne(T, MERKMALE, wahl); m = exportMenge(T, R, wahl, []);
  assert.deepEqual([...m.zaehler], [["bb", 1]]);
  assert.deepEqual(namen(await csvAusTreffern(m, lader, eig)), ["Bürken"]);
});

test("mit Suche: die Einträge der Suche in den Häusern der Auswahl", async () => {
  const krupp = { art: "person", wert: "Krupp", text: "Krupp", n: Uint16Array.from([1, 0]), personen: [{ eintragId: 1, h: 0 }] };
  const strasse = { art: "strasse", wert: "Grendplatz (Steele)", text: "Grendplatz (Steele)", n: Uint16Array.from([0, 2]), personen: null };
  let R = rechne(T, MERKMALE, {}, [krupp, strasse]), m = exportMenge(T, R, {}, [krupp, strasse]);
  assert.equal(m.gruppen, null);
  assert.deepEqual(namen(await csvAusTreffern(m, lader, eig)), ["Krupp", "Eder", "Strauscheid", "Bürken"].filter((n) => n !== "Eder"));
  // Filter bestimmen die Häuser: mit Steele bleibt nur die Straße
  R = rechne(T, MERKMALE, { stadtteil: ["Steele"] }, [krupp, strasse]); m = exportMenge(T, R, { stadtteil: ["Steele"] }, [krupp, strasse]);
  assert.deepEqual(m.adressIds, ["bb"]);
});

test("nur Vergleichsgruppen (Eigentümer, geprüfter Beruf, Rubrik): je Suchmarke eine Gruppe mit Spalte „gruppe“", async () => {
  const baecker = { art: "rub", wert: "Bäcker", text: "Bäcker", n: Uint16Array.from([0, 1]), personen: null };
  const bergmann = { art: "norm", wert: "B 21112-100", text: "Bergmann", n: Uint16Array.from([1, 0]), personen: null };
  const R = rechne(T, MERKMALE, {}, [baecker, bergmann]), m = exportMenge(T, R, {}, [baecker, bergmann]);
  assert.deepEqual(m.gruppen.map((g) => [g.name, g.schluessel, g.adressIds]), [["Bäcker", "rub:Bäcker", ["bb"]], ["Bergmann", "norm:B 21112-100", ["aa"]]]);
  const csv = await csvAusTreffern(m, lader, eig);
  assert.match(csv.split("\r\n")[0], /gruppe,hinweis$/);
  assert.deepEqual(namen(csv), ["Bürken", "Krupp"]);
});

test("Dateiname aus Suche, gewähltem Wert und Stadtteilen", () => {
  assert.deepEqual(exportName({ stadtteil: ["Steele"], stellung: ["arbeiter"] }, []), { name: "arbeiter", filter: ["Steele"], vergleich: false });
  assert.deepEqual(exportName({ stadtteil: [], stellung: [] }, []), { name: "auswahl", filter: [], vergleich: false });
  assert.deepEqual(exportName({ stadtteil: ["A", "B", "C", "D"] }, [{ text: "Krupp" }, { text: "Thyssen" }]), { name: "Krupp", filter: ["4_Stadtteile"], vergleich: true });
});
