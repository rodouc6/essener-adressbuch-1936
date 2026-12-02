import test from "node:test";
import assert from "node:assert/strict";
import { csvZeile, csvAusTreffern, eintragPasst, ohneZeileHinweis, dateiTeil, dateiname, idText } from "../js/exportcsv.js";
import { Lader } from "../js/daten.js";

const DATEIEN = {
  "daten/haus/a1.json": { a1: [
    { id: "1", teil: "I", seite: "I-551", name: "Sepeur", vorname: "Wilh.", beruf: "Bergm.", ohdab: "B 21112-100", stellung: "arbeiter", stellung_quelle: "vorschlag", etage: "", stand: "", flags: [], merkmale: [] },
    { id: "2", teil: "II", seite: "II-1", name: "Zeche \"Z\"", vorname: "", beruf: "", eigentuemer_kanon: "Krupp", etage: "", stand: "", flags: ["nummer_unsicher"], merkmale: [] },
    { id: "3", teil: "I", seite: "I-552", name: "Schmitz", vorname: "Anna", beruf: "Näherin", ohdab: "", etage: "", stand: "", flags: [], merkmale: [] },
    { id: "4", teil: "III", seite: "III-039", name: "Schäfer", vorname: "W.", beruf: "", firma: "W. Schäfer, Maler", rubrik: "Maler", etage: "", stand: "", flags: [], merkmale: [] } ] },
  "daten/haus/a2.json": { a2: [
    { id: "5", teil: "I", seite: "I-600", name: "Kurz", vorname: "Karl", beruf: "Schlosser", ohdab: "B 2", etage: "", stand: "", flags: [], merkmale: [] } ] },
  "daten/adressen/a2.json": { a2: { id: "a2", besitz_quelle: "spanne", besitz_spanne: "Katzenbruchstr. 40–44 · Fried. Krupp AG" } },
};
const l = new Lader("daten/", async (u) => ({ ok: u in DATEIEN, status: u in DATEIEN ? 200 : 404, json: async () => DATEIEN[u] }));
const EIG = new Map([["a1", { id: "a1", stufe: "haus", strasse_heute: "Lattenkamp", hausnr: "25", stadtteil: "Katernberg", historisch: "Grenzstr. 25, Katernberg" }],
  ["a2", { id: "a2", stufe: "strasse", strasse_heute: "Katzenbruchstraße", hausnr: "42", stadtteil: "Altendorf", historisch: "Katzenbruchstr. 42" }]]);
const FAKS = { "I-551": 587, "II-1": 700 };
const OPT = { faksimile: FAKS, karte: "https://beispiel.de/karte.html" };
const zellen = (z) => z.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map((x) => x.replace(/,$/, ""));

test("csvZeile quotet Komma, Anführungszeichen und Zeilenumbruch", () => {
  assert.equal(csvZeile(["a", "b,c", 'd"e', "f\ng"]), 'a,"b,c","d""e","f\ng"');
});

test("csvZeile mit Semikolon (B47): quotet Semikolon statt Komma", () => {
  assert.equal(csvZeile(["a", "b,c", "d;e"], ";"), 'a;b,c;"d;e"');
});

test("csvZeile entschärft Formelinjektion (=, +, -, @)", () => {
  assert.equal(csvZeile(["=SUMME(A1)", "+1", "-1", "@HYPERLINK", "normal"]),
    "'=SUMME(A1),'+1,'-1,'@HYPERLINK,normal");
});

test("vollständiger Export bis zur Grenze: Präzision im Wortlaut, ID mit a:, Faksimile- und Kartenlink (B46, B47)", async () => {
  const csv = await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 4]]), personen: null }, l, EIG, OPT);
  const zeilen = csv.split("\r\n");
  assert.ok(zeilen[0].startsWith("﻿"));
  assert.equal(zeilen[0].replace("﻿", ""), "eintrag_id,teil,seite,name,vorname,firma,beruf,stellung,stellung_quelle,etage,stand,adresse_heute,adresse_1936,stadtteil,praezision,flags,adress_id,faksimile_url,karte_url");
  assert.equal(zeilen[1], "1,I,I-551,Sepeur,Wilh.,,Bergm.,arbeiter,vorschlag,,,\"Lattenkamp 25, Katernberg\",\"Grenzstr. 25, Katernberg\",Katernberg,hausgenau,,a:a1," +
    "https://www.digibib.genealogy.net/viewer/image/857439804_1936/587/,https://beispiel.de/karte.html?id=a1.1");
  assert.match(zeilen[2], /"Zeche ""Z"""/);
  assert.equal(zellen(zeilen[3])[17], "");   // Seite ohne Bild: kein Faksimile-Link
  assert.equal(zellen(zeilen[4])[5], '"W. Schäfer, Maler"');   // Firmenzeile (Teil III)
  assert.equal(zeilen.length, 6);   // Kopf, 4 Einträge, leere Schlusszeile
});

test("Semikolon-Fassung: gleiche Spalten, Trenner ;", async () => {
  const csv = await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 4]]), personen: null }, l, EIG, { ...OPT, trenner: ";" });
  const z = csv.split("\r\n");
  assert.equal(z[0].replace("﻿", "").split(";").length, 19);
  assert.ok(z[1].startsWith("1;I;I-551;Sepeur;Wilh.;;Bergm.;arbeiter;vorschlag;;;Lattenkamp 25, Katernberg;Grenzstr. 25, Katernberg;Katernberg;hausgenau;;a:a1;"));
});

test("über der Grenze nur Adressebene, mit Kartenlink", async () => {
  const csv = await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 2]]), personen: null }, l, EIG, { ...OPT, maxEintraege: 1 });
  assert.equal(csv.split("\r\n")[0].replace("﻿", ""), "adress_id,adresse_heute,adresse_1936,stadtteil,praezision,eintraege,karte_url");
  assert.equal(csv.split("\r\n")[1], "a:a1,\"Lattenkamp 25, Katernberg\",\"Grenzstr. 25, Katernberg\",Katernberg,hausgenau,2,https://beispiel.de/karte.html?id=a1");
  // Zahl als viertes Argument (alte Aufrufform) gilt als maxEintraege
  assert.match(await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 2]]), personen: null }, l, EIG, 1), /^﻿adress_id,/);
});

test("Personensuche: nur die gefundenen Einträge", async () => {
  const csv = await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 1]]), personen: [{ eintragId: "3", adressId: "a1" }] }, l, EIG, OPT);
  const z = csv.split("\r\n").filter(Boolean);
  assert.equal(z.length, 2); assert.ok(z[1].startsWith("3,I,I-552,Schmitz"));
});

test("Berufssuche (Rohtext, B45): nur Einträge mit genau dieser Schreibung und ohne geprüften Beruf", async () => {
  const csv = await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 1]]), personen: null, beruf: "Näherin" }, l, EIG, OPT);
  const z = csv.split("\r\n").filter(Boolean);
  assert.equal(z.length, 2); assert.ok(z[1].startsWith("3,I,I-552,Schmitz,Anna,,Näherin"));
});

test("eintragPasst (B45): norm = Teil I mit OhdAB-Schlüssel, eig = Teil-II-Zeile mit kanonischem Namen, rub = Teil III mit Rubrik", () => {
  const [e1, e2, e3, e4] = DATEIEN["daten/haus/a1.json"].a1;
  assert.equal(eintragPasst(e1, "norm:B 21112-100"), true);
  assert.equal(eintragPasst(e3, "norm:B 21112-100"), false);
  assert.equal(eintragPasst({ ...e1, teil: "II" }, "norm:B 21112-100"), false);   // Eigentümerzeile mit Beruf zählt nicht (wie der Index)
  assert.equal(eintragPasst(e2, "eig:Krupp"), true);
  assert.equal(eintragPasst(e1, "eig:Krupp"), false);
  assert.equal(eintragPasst(e4, "rub:Maler"), true);
  assert.equal(eintragPasst(e4, "rub:Bäcker"), false);
  assert.equal(eintragPasst(e1, "xyz"), false);
});

test("Vergleich (B45): je Gruppe nur passende Einträge; Haus einer Eigentümergruppe ohne eigene Zeile mit Hinweis", async () => {
  const gruppen = [
    { schluessel: "eig:Krupp", name: "Fried. Krupp AG", farbe: "#dc2626", adressIds: ["a1", "a2"], zaehler: new Map([["a1", 1], ["a2", 1]]) },
    { schluessel: "norm:B 21112-100", name: "Bergmann", farbe: "#2563eb", adressIds: ["a1"], zaehler: new Map([["a1", 1]]) },
  ];
  const erg = { adressIds: ["a1", "a2"], zaehler: new Map([["a1", 2], ["a2", 1]]), personen: null, gruppen };
  const voll = (await csvAusTreffern(erg, l, EIG, OPT)).split("\r\n").filter(Boolean);
  assert.ok(voll[0].endsWith(",adress_id,faksimile_url,karte_url,gruppe,hinweis"));
  const krupp = voll.slice(1).map(zellen).filter((z) => z[19] === "Fried. Krupp AG");
  assert.equal(krupp.length, 2);   // = 2 Einträge laut Zähler
  assert.deepEqual([krupp[0][0], krupp[0][1]], ["2", "II"]);
  const teil3 = voll.slice(1).map(zellen).find((z) => z[0] === "4");
  assert.equal(teil3, undefined);   // Gewerbeeintrag gehört zu keiner der Gruppen
  assert.deepEqual([krupp[1][0], krupp[1][16], krupp[1][18], krupp[1][20]],
    ["", "a:a2", "https://beispiel.de/karte.html?id=a2", "kein eigener Eintrag im Haus; Eigentümer laut Adressbuch (Hausnummernspanne): Katzenbruchstr. 40–44 · Fried. Krupp AG"]);
  const berg = voll.slice(1).map(zellen).filter((z) => z[19] === "Bergmann");
  assert.deepEqual(berg.map((z) => z[0]), ["1"]);   // nicht mehr alle Bewohner des Hauses
  const kurz = (await csvAusTreffern(erg, l, EIG, { ...OPT, maxEintraege: 1 })).split("\r\n");
  assert.equal(kurz[0].replace("﻿", ""), "adress_id,adresse_heute,adresse_1936,stadtteil,praezision,eintraege,karte_url,gruppe");
  assert.equal(kurz[1], "a:a1,\"Lattenkamp 25, Katernberg\",\"Grenzstr. 25, Katernberg\",Katernberg,hausgenau,1,https://beispiel.de/karte.html?id=a1,Fried. Krupp AG");
});

test("ohneZeileHinweis: Herkunft des Besitzes im Wortlaut der Hausansicht, sonst allgemein", () => {
  assert.equal(ohneZeileHinweis({ besitz_quelle: "nummer", besitz_spanne: "Baumstr. 3 · Stadt Essen" }), "kein eigener Eintrag im Haus; Eigentümer laut Adressbuch (gleiche Hausnummer, andere Schreibung): Baumstr. 3 · Stadt Essen");
  assert.equal(ohneZeileHinweis(null), "kein eigener Eintrag dieser Gruppe im Haus");
});

test("Dateiname (B46): Umschrift statt Unterstrich für ß und Umlaute, Filter und Fassung im Namen", () => {
  assert.equal(dateiTeil("Kannengießer"), "Kannengiesser");
  assert.equal(dateiTeil("Fried. Krupp AG"), "Fried_Krupp_AG");
  assert.equal(dateiTeil("Überruhr-Hinsel"), "Ueberruhr_Hinsel");
  assert.equal(dateiTeil("Café „Rü“"), "Cafe_Rue");
  assert.equal(dateiname("Kannengießer"), "essen1936-Kannengiesser_CC-BY-SA.csv");
  assert.equal(dateiname("x", { vergleich: true, filter: ["Bredeney", "nur Straße"], art: "semikolon" }), "essen1936-vergleich-Bredeney-nur_Strasse-semikolon_CC-BY-SA.csv");
  assert.equal(dateiname("§§"), "essen1936-treffer_CC-BY-SA.csv");
  assert.equal(idText("026327182752"), "a:026327182752");
});

test("zusammengeführtes Haus (B37): adresse_1936 je Eintrag in seiner eigenen Schreibung, auf Adressebene alle", async () => {
  const D = { "daten/haus/b1.json": { b1: [
    { id: "7", teil: "I", seite: "I-10", name: "Adam", vorname: "", beruf: "", etage: "", stand: "", flags: [], merkmale: [], schreibung: "Alfredstr. 48" },
    { id: "8", teil: "II", seite: "II-5", name: "Bauverein", vorname: "", beruf: "", etage: "", stand: "", flags: [], merkmale: [], schreibung: "Alfredstraße 48" } ] } };
  const lb = new Lader("daten/", async (u) => ({ ok: u in D, status: u in D ? 200 : 404, json: async () => D[u] }));
  const eig = new Map([["b1", { id: "b1", stufe: "haus", strasse_heute: "Alfredstraße", hausnr: "48", stadtteil: "Rüttenscheid", historisch: "Alfredstr. 48 / Alfredstraße 48" }]]);
  const zeilen = (await csvAusTreffern({ adressIds: ["b1"], zaehler: new Map([["b1", 2]]), personen: null }, lb, eig, OPT)).split("\r\n");
  assert.equal(zellen(zeilen[1])[12], "Alfredstr. 48");
  assert.equal(zellen(zeilen[2])[12], "Alfredstraße 48");
  assert.equal(zellen(zeilen[2])[16], "a:b1");
  const kurz = (await csvAusTreffern({ adressIds: ["b1"], zaehler: new Map([["b1", 2]]), personen: null }, lb, eig, { ...OPT, maxEintraege: 1 })).split("\r\n");
  assert.equal(zellen(kurz[1])[2], "Alfredstr. 48 / Alfredstraße 48");
});

test("Fortschritt des CSV-Exports (Nachtrag B45): je Haus gemeldet, Text mit Tausenderpunkt", async () => {
  const { fortschrittText } = await import("../js/exportcsv.js");
  const schritte = [];
  await csvAusTreffern({ adressIds: ["a1"], zaehler: new Map([["a1", 4]]), personen: null }, l, EIG, { ...OPT, fortschritt: (f, g) => schritte.push([f, g]) });
  assert.deepEqual(schritte, [[0, 1], [1, 1]]);
  assert.equal(fortschrittText(180, 3112), "CSV wird zusammengestellt … 180 von 3.112 Häusern");
  assert.equal(fortschrittText(0, 1), "CSV wird zusammengestellt … 0 von 1 Haus");
  assert.equal(fortschrittText(0, 0), "CSV wird zusammengestellt …");
});

test("Fortschrittsanzeige erst nach 300 ms (kleine Exporte flackern nicht), danach jeder Schritt, am Ende weg", async () => {
  const { exportFortschritt } = await import("../js/exportcsv.js");
  let ausloesen = null; let geloescht = false;
  const uhr = { setTimeout: (fn, ms) => { assert.equal(ms, 300); ausloesen = fn; return 1; }, clearTimeout: () => { geloescht = true; } };
  // schnell fertig: nichts gezeigt
  const gezeigt = [];
  let a = exportFortschritt((t) => gezeigt.push(t), { uhr });
  a.schritt(1, 2); a.schritt(2, 2);
  assert.equal(a.ende(), false); assert.ok(geloescht); assert.deepEqual(gezeigt, []);
  // langsam: nach 300 ms der letzte Stand, dann jeder Schritt, am Ende null
  a = exportFortschritt((t) => gezeigt.push(t), { uhr });
  a.schritt(5, 3112); ausloesen(); a.schritt(6, 3112);
  assert.equal(a.ende(), true);
  assert.deepEqual(gezeigt, ["CSV wird zusammengestellt … 5 von 3.112 Häusern", "CSV wird zusammengestellt … 6 von 3.112 Häusern", null]);
});

test("Fortschrittsanzeige mit der echten Uhr: setTimeout nicht als Methode eines fremden Objekts (Illegal invocation im Browser)", async () => {
  const { exportFortschritt } = await import("../js/exportcsv.js");
  const echt = globalThis.setTimeout;
  globalThis.setTimeout = function (fn, ms) { if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation"); return echt(fn, ms); };
  try { const a = exportFortschritt(() => {}, { nach: 5 }); assert.equal(a.ende(), false); }
  finally { globalThis.setTimeout = echt; }
});
