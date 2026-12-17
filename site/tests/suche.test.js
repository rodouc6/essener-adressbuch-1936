import test from "node:test";
import assert from "node:assert/strict";
import { Lader } from "../js/daten.js";
import { vorschlaege, treffer, hinweisHJ, ortVorschlaege, genauerOrt } from "../js/suche.js";

const DATEIEN = {
  "daten/suche/namen/se.json": [
    ["sepeur anna", "Sepeur", "Anna", "Bergm.", "Lattenkamp 27, Katernberg", "2", "b2", "I"],
    ["sepeur wilh", "Sepeur", "Wilh.", "Bergm.", "Lattenkamp 25, Katernberg", "1", "a1", "I"],
    ["seppelt karl", "Seppelt", "Karl", "Kfm.", "Viehofer Str. 3", "3", "c3", "I"],
  ],
  // Auszug aus dem echten Namenindex (Kannengießer, Scherbe „ka“) und zwei Zeilen „Hoffmann“ (Scherbe „ho“, Teil II/III)
  "daten/suche/namen/ka.json": [
    ["kannengiesser heinr", "Kannengießer", "Heinr.", "Arbeiter", "Heisinger Straße 483, Heisingen", "14041878", "22ecaf3eca10", "I"],
    ["kannengiesser heinrich", "Kannengießer", "Heinrich", "Stoßer", "Helenenstraße 72, Altendorf", "14041880", "510dafde96ea", "I"],
    ["kannengiesser karl", "Kannengießer", "Karl", "Bergm.", "Eltingstraße 25, Nordviertel", "14041898", "3b0bae0aa517", "I"],
    ["kannengiesser wilh", "Kannengießer", "Wilh.", "Kontrolleur", "Markscheide 21, Altendorf", "14041904", "af87224e32b9", "I"],
    ["kannengiesser wilh", "Kannengießer", "Wilh.", "Putzer", "Frintroper Straße 536, Frintrop", "14041906", "b1106e44465b", "I"],
    ["karl franz", "Karl", "Franz", "Schlosser", "Testweg 1", "70", "k70", "I"],
  ],
  "daten/suche/namen/fr.json": [["franz paul", "Franz", "Paul", "Bergm.", "Testweg 2", "71", "f71", "I"]],
  "daten/suche/namen/pa.json": [["paul franziska", "Paul", "Franziska", "", "Testweg 3", "72", "p72", "I"]],
  "daten/suche/namen/ho.json": [
    ["hoffmann wilh", "Hoffmann", "Wilh.", "Hausbes.", "Testweg 4", "80", "h80", "II"],
    ["hoffmann wilhelm", "Hoffmann", "Wilhelm", "Kaufm.", "Testweg 5", "81", "h81", "III"],
  ],
  "daten/suche/namen/wi.json": [["wilhelm anton", "Wilhelm", "Anton", "", "Testweg 6", "90", "w90", "I"]],
  "daten/suche/firmen/se.json": [["sepp soehne kohlen", "Sepp & Söhne, Kohlen", "Viehofer Str. 3", "9", "c3"]],
  "daten/suche/strassen.json": [
    { schluessel: "grenzstr", name: "Grenzstr.", art: "1936", ort: "Katernberg", zeilen: 3, adressen_n: 2 },
    { schluessel: "lattenkamp", name: "Lattenkamp", art: "heute", ort: "Katernberg", zeilen: 3, adressen_n: 2 },
  ],
  "daten/suche/strassen/gr.json": { "Grenzstr.|1936|Katernberg": ["a1", "b2"] },
  "daten/suche/strassen/la.json": { "Lattenkamp|heute|Katernberg": ["a1", "b2"] },
  "daten/suche/berufe.json": [["bergm", "Bergm.", 2], ["kfm", "Kfm.", 1]],
  "daten/suche/berufe/be.json": { "Bergm.": [["a1", 1], ["b2", 1]] },
  "daten/suche/eigentuemer.json": [["fried krupp ag", "Fried. Krupp AG", 2, "industrie"], ["stadt essen", "Stadt Essen", 1, "stadt_staat"]],
  "daten/suche/eigentuemer/fr.json": { "Fried. Krupp AG": [["a1", 1], ["b2", 2]] },
  "daten/suche/eigentuemer/st.json": { "Stadt Essen": [["b2", 1], ["c3", 3]] },
  "daten/suche/berufe_norm.json": [["bergmann", "Bergmann", "B 21112-100", 3, 2, "fachlich"]],
  "daten/suche/berufe_norm/be.json": { "B 21112-100": [["a1", 2], ["b2", 1]] },
  "daten/suche/rubriken.json": [["schneider fuer herren", "Schneider für Herren", 2, "textil_bekleidung"]],
  "daten/suche/rubriken/sc.json": { "Schneider für Herren": [["c3", 1], ["d4", 2]] },
};
const fetchFake = async (url) => ({
  ok: url in DATEIEN, status: url in DATEIEN ? 200 : 404, json: async () => DATEIEN[url],
});
const lader = () => new Lader("daten/", fetchFake);

test("Lader cached und liefert null bei 404", async () => {
  const l = lader();
  assert.equal(await l.namen("xx"), null);
  const a = await l.namen("se"); const b = await l.namen("se");
  assert.equal(a, b);
});

test("vorschlaege gruppiert und begrenzt", async () => {
  const v = await vorschlaege("Sep", lader());
  assert.deepEqual(v.personen.map((p) => p.text), ["Sepeur, Anna", "Sepeur, Wilh.", "Seppelt, Karl"]);
  assert.equal(v.personen[1].adressId, "a1");
  assert.equal(v.firmen[0].text, "Sepp & Söhne, Kohlen");
  assert.deepEqual(v.strassen, []);
  assert.equal(v.gesamt, 4);
  assert.equal(v.gesamt_personen, 3);
  assert.equal(v.gesamt_firmen, 1);
  assert.equal(v.gesamt_strassen, 0);
  assert.equal(v.gesamt_berufe, 0);
});

test("vorschlaege alle liefert die ungekürzte Gruppe (I6)", async () => {
  const kurz = await vorschlaege("Grenz", lader());
  assert.equal(kurz.strassen.length, kurz.gesamt_strassen);   // hier bereits unter dem Limit
  const voll = await vorschlaege("Grenz", lader(), { strassen: true });
  assert.equal(voll.strassen.length, voll.gesamt_strassen);
  assert.deepEqual(voll.strassen.map((s) => s.text), kurz.strassen.map((s) => s.text));
});

test("vorschlaege Nachname Vorname und Straße 1936", async () => {
  const v = await vorschlaege("sepeur w", lader());
  assert.deepEqual(v.personen.map((p) => p.text), ["Sepeur, Wilh."]);
  const s = await vorschlaege("Grenz", lader());
  assert.equal(s.strassen[0].text, "Grenzstr. (Katernberg)");
  assert.equal(s.strassen[0].untertitel, "Name 1936 · 2 Häuser · 3 Einträge");
  assert.equal(s.strassen[0].artName, "1936");
  assert.equal(s.strassen[0].ort, "Katernberg");
  const b = await vorschlaege("berg", lader());
  // Normbezeichnungen (Vorschlagsart "ohdab") stehen vor den Rohtexten — Task 11.
  assert.equal(b.berufe[1].text, "Bergm.");
});

test("treffer für Straße, Beruf und Person", async () => {
  const s = await treffer({ art: "strasse", name: "Lattenkamp", artName: "heute", ort: "Katernberg" }, lader());
  assert.deepEqual(s.adressIds, ["a1", "b2"]);
  assert.deepEqual(s.strasse, { zeilen: null, jeHaus: false });   // altes Paket (reine IDs): nur die Summe aus dem Index, hier keine
  const s2 = await treffer({ art: "strasse", name: "Lattenkamp", artName: "heute", ort: "Katernberg", zeilen: 7 }, lader());
  assert.deepEqual(s2.strasse, { zeilen: 7, jeHaus: false });
  const b = await treffer({ art: "beruf", beruf: "Bergm." }, lader());
  assert.deepEqual([...b.zaehler.entries()], [["a1", 1], ["b2", 1]]);
  const p = await treffer({ art: "person", q: "Sepeur" }, lader());
  assert.deepEqual(p.adressIds, ["b2", "a1"]);
  assert.equal(p.personen.length, 2);
});

test("Vorschlagsart Eigentümer und Treffermenge", async () => {
  const l = lader();
  const v = await vorschlaege("fried", l);
  assert.deepEqual(v.eigentuemer, [{ art: "eigentuemer", text: "Fried. Krupp AG", untertitel: "2 Häuser · Industrie", name: "Fried. Krupp AG" }]);
  assert.equal(v.gesamt_eigentuemer, 1);
  const t = await treffer({ art: "vergleich", schluessel: ["eig:Fried. Krupp AG"] }, l);
  assert.deepEqual(t.adressIds, ["a1", "b2"]);
  assert.equal(t.zaehler.get("b2"), 2);
});

test("Vorschläge: Normbezeichnung vor Rohtext, Untertitel mit Niveau", async () => {
  const v = await vorschlaege("Berg", lader());
  assert.deepEqual(v.berufe.map((b) => [b.art, b.text]), [["ohdab", "Bergmann"], ["beruf", "Bergm."]]);
  assert.equal(v.berufe[0].untertitel, "3 Einträge · 2 Schreibweisen · Fachliche Tätigkeit");
});

test("Hinweis auf Lücke H–J", async () => {
  assert.ok(hinweisHJ("Hoffmann"));
  assert.ok(hinweisHJ("jäger"));
  assert.ok(!hinweisHJ("Sepeur"));
  const t = await treffer({ art: "person", q: "Hinrichs" }, lader());
  assert.equal(t.hinweisHJ, true);
  assert.deepEqual(t.adressIds, []);
});

test("Lücke H–J: Hinweis auch neben Treffern aus Teil II/III und unabhängig von der Wortfolge (B01, B09)", async () => {
  const l = lader();
  // Hoffmann: Treffer nur aus Teil II und III → Hinweis
  const h = await treffer({ art: "person", q: "Hoffmann" }, l);
  assert.equal(h.personen.length, 2); assert.equal(h.hinweisHJ, true);
  assert.equal((await treffer({ art: "person", q: "Wilhelm Hoffmann" }, l)).hinweisHJ, true);   // H-Wort am Ende
  // H-Wort als Vorname, Nachname außerhalb H–J mit Treffer aus Teil I → kein Hinweis
  assert.equal((await treffer({ art: "person", q: "Kannengießer Heinrich" }, l)).hinweisHJ, false);
  assert.equal((await treffer({ art: "person", q: "Heinrich Kannengießer" }, l)).hinweisHJ, false);
  // ohne H/I/J kein Hinweis, auch bei 0 Treffern
  assert.equal((await treffer({ art: "person", q: "Xqzw" }, l)).hinweisHJ, false);
  // reine Regel
  assert.equal(hinweisHJ("Müller Johann", [{ teil: "I", nachname: "Müller" }]), false);
  assert.equal(hinweisHJ("Müller Johann", [{ teil: "II", nachname: "Müller" }]), true);
  assert.equal(hinweisHJ("Jansen", [{ teil: "I", nachname: "Jansen" }]), true);   // Teil-I-Treffer mit J (Seite 185/259) zählen nicht
  // Vorschläge (Startseite): gleiche Regel, aber nicht, wenn nur Straßen u. Ä. passen
  assert.equal((await vorschlaege("Hoffmann", l)).hinweisHJ, true);
  assert.equal((await vorschlaege("Sepeur", l)).hinweisHJ, false);
});

test("Buchteil vor dem Untertitel eines Personenvorschlags und als Marke in der Trefferzeile (B01)", async () => {
  const { teilUntertitel, trefferzeileHtml } = await import("../js/popup.js");
  assert.equal(teilUntertitel({ art: "person", teil: "II", untertitel: "Hausbes. · Testweg 4" }), "Eigentümer · Hausbes. · Testweg 4");
  assert.equal(teilUntertitel({ art: "strasse", untertitel: "heutiger Name" }), "heutiger Name");
  assert.match(trefferzeileHtml({ adressId: "a", titel: "Hoffmann, Wilh.", untertitel: "", stufe: "haus", teil: "III" }), /<span class="buchteil" style="--f:#c2410c">Gewerbe<\/span>/);
  assert.doesNotMatch(trefferzeileHtml({ adressId: "a", titel: "Alfredstraße 48", untertitel: "", stufe: "haus" }), /buchteil/);
});

test("treffer vergleich: Gruppen je Schlüssel in Reihenfolge mit Farbe; eig: über die Eigentümerscherbe, norm: über Normindex + Normscherbe", async () => {
  const geladen = []; const l = new Lader("daten/", async (u) => { geladen.push(u); return fetchFake(u); });
  const t = await treffer({ art: "vergleich", schluessel: ["eig:Fried. Krupp AG", "norm:B 21112-100", "eig:Stadt Essen"] }, l);
  assert.deepEqual(t.gruppen.map((g) => [g.schluessel, g.name, g.farbe, g.adressIds]), [
    ["eig:Fried. Krupp AG", "Fried. Krupp AG", "#882255", ["a1", "b2"]],
    ["norm:B 21112-100", "Bergmann", "#56b4e9", ["a1", "b2"]],
    ["eig:Stadt Essen", "Stadt Essen", "#117733", ["b2", "c3"]]]);
  assert.deepEqual(t.adressIds, ["a1", "b2", "c3"]);
  assert.equal(t.zaehler.get("b2"), 4);                    // 2 Krupp + 1 Bergmann + 1 Stadt
  assert.equal(t.gruppen[1].zaehler.get("a1"), 2);
  assert.equal(geladen.filter((u) => u.includes("berufe_norm/")).length, 1);
});

test("treffer vergleich: unbekannte Norm → Gruppe mit Schlüssel als Name und null Häusern; andere Gruppen normal (Review Focus 2)", async () => {
  const t = await treffer({ art: "vergleich", schluessel: ["norm:X 999", "eig:Stadt Essen"] }, lader());
  assert.deepEqual(t.gruppen.map((g) => [g.name, g.adressIds]), [["X 999", []], ["Stadt Essen", ["b2", "c3"]]]);
  assert.equal((await treffer({ art: "beruf", beruf: "Bergm." }, lader())).gruppen, null);
});

test("treffer vergleich rub: Rubrikscherbe (Teil III), Name = Rubrik; unbekannte Rubrik leer", async () => {
  const t = await treffer({ art: "vergleich", schluessel: ["rub:Schneider für Herren", "rub:Gibtsnicht"] }, lader());
  assert.deepEqual(t.gruppen.map((g) => [g.name, g.adressIds]), [["Schneider für Herren", ["c3", "d4"]], ["Gibtsnicht", []]]);
  assert.equal(t.zaehler.get("d4"), 2);
});

test("Vorschläge: Rubriken (Teil III) als eigene Gruppe mit Betrieben und Branche; alle=rubriken ungekürzt", async () => {
  const v = await vorschlaege("schn", lader());
  assert.deepEqual(v.rubriken, [{ art: "rubrik", text: "Schneider für Herren", untertitel: "2 Betriebe · Textil und Bekleidung", name: "Schneider für Herren" }]);
  assert.equal(v.gesamt_rubriken, 1);
  assert.equal((await vorschlaege("xyz", lader())).rubriken.length, 0);
});

test("anzahl: Einzahl bei 1, sonst Mehrzahl (B12)", async () => {
  const { anzahl } = await import("../js/popup.js");
  assert.equal(anzahl(1, "Eintrag", "Einträge"), "1 Eintrag"); assert.equal(anzahl(0, "Haus", "Häuser"), "0 Häuser");
  assert.equal(anzahl(5, "Eintrag", "Einträge"), "5 Einträge");
});

test("Personensuche: ausgeschriebener Vorname findet die Abkürzung mit Punkt, nicht umgekehrt ohne Punkt (B02)", async () => {
  const l = lader();
  const w = await treffer({ art: "person", q: "Kannengießer Wilhelm" }, l);
  assert.deepEqual(w.personen.map((p) => p.eintragId), ["14041904", "14041906"]);
  assert.deepEqual(w.suchnotiz, { abkuerzungen: ["Wilh."], vertauscht: false });
  const h = await treffer({ art: "person", q: "Kannengiesser Heinrich" }, l);
  assert.deepEqual(h.personen.map((p) => p.text), ["Kannengießer, Heinr.", "Kannengießer, Heinrich"]);
  // bisheriges Verhalten bleibt: Anfang von „Nachname Vorname“
  assert.equal((await treffer({ art: "person", q: "Kannengießer Wilh" }, l)).personen.length, 2);
  assert.deepEqual((await treffer({ art: "person", q: "Kannengießer Wilh" }, l)).suchnotiz, { abkuerzungen: [], vertauscht: false });
  // Abkürzung erst ab drei Buchstaben und nur mit Punkt: „Franz“ findet nicht „Franziska“, „Pauline“ nicht „Paul“
  // „Paul Franz“: „Paul, Franziska“ (franz ist Anfang von franziska) und „Franz, Paul“ (Vorname zuerst)
  assert.deepEqual((await treffer({ art: "person", q: "Paul Franz" }, l)).personen.map((p) => p.eintragId).sort(), ["71", "72"]);
  assert.equal((await treffer({ art: "person", q: "Franz Pauline" }, l)).personen.length, 0);
});

test("Personensuche: Vorname zuerst findet den Nachnamen, auch abgekürzt und in anderer Scherbe (B09)", async () => {
  const l = lader();
  const k = await treffer({ art: "person", q: "Karl Kannengießer" }, l);
  assert.deepEqual(k.personen.map((p) => p.eintragId), ["14041898"]);
  assert.equal(k.suchnotiz.vertauscht, true);
  const h = await treffer({ art: "person", q: "Wilhelm Hoffmann" }, l);
  assert.deepEqual(h.personen.map((p) => p.eintragId), ["80", "81"]);   // „Wilhelm, Anton“ passt nicht
  assert.deepEqual(h.suchnotiz, { abkuerzungen: ["Wilh."], vertauscht: true });
  // Nachname am Ende darf unvollständig sein (wird zuletzt getippt)
  assert.equal((await treffer({ art: "person", q: "Karl Kanneng" }, l)).personen.length, 1);
  // Vorschläge nutzen dieselbe Suche
  const v = await vorschlaege("Wilhelm Hoffmann", l);
  assert.equal(v.gesamt_personen, 2);
});

test("Personensuche: reine Logik der Vornamenwörter (B02)", async () => {
  const { vornamenWoerter, vornameWortPasst, personPasst } = await import("../js/suche.js");
  assert.deepEqual(vornamenWoerter("Joh.-Heinr. Wilhelm"), [{ w: "joh", abk: true, roh: "Joh." }, { w: "heinr", abk: true, roh: "Heinr." }, { w: "wilhelm", abk: false, roh: "Wilhelm" }]);
  assert.equal(vornameWortPasst("wilhelm", { w: "wilh", abk: true }), "abk");
  assert.equal(vornameWortPasst("wilh", { w: "wilhelm", abk: false }), true);
  assert.equal(vornameWortPasst("friedrich", { w: "fr", abk: true }), false);    // unter drei Buchstaben
  assert.equal(vornameWortPasst("franziska", { w: "franz", abk: false }), false); // ohne Punkt keine Abkürzung
  assert.equal(personPasst(["sepeur anna", "Sepeur", "Anna"], "sep", ["sep"]).vertauscht, false);
  assert.equal(personPasst(["sepeur anna", "Sepeur", "Anna"], "anna sepeur", ["anna", "sepeur"]).vertauscht, true);
  assert.equal(personPasst(["sepeur anna", "Sepeur", "Anna"], "sepe anna", ["sepe", "anna"]), null);   // Nachname zuerst: vollständig
});

test("0 Treffer: Schreibvarianten des ersten Worts (Umlaut ohne e, einfacher/doppelter Mitlaut) (B07)", async () => {
  const { schreibVarianten } = await import("../js/suche.js");
  assert.ok(schreibVarianten("Muller").includes("Müller"));
  assert.ok(schreibVarianten("Kannengieser").includes("Kannengiesser"));
  assert.ok(schreibVarianten("Kanengießer").includes("Kannengießer"));
  assert.ok(schreibVarianten("Muller Karl").includes("Müller Karl"));    // nur das erste Wort wird variiert
  assert.ok(!schreibVarianten("Mueller").includes("Müeller"));           // vor e kein Umlaut
});

test("0 Treffer: Hilfe mit Schreibvariante, Einzelwörtern und Einträgen anderer Art (B07, B08)", async () => {
  const { leerHilfe } = await import("../js/suche.js");
  const l = lader();
  const v = await leerHilfe("Kannengieser", l);
  assert.deepEqual(v.varianten, [{ q: "Kannengiesser", n: 5 }]);   // „ß“ und „ss“ werden gleich gefaltet
  const w = await leerHilfe("Hoffmann Xaver", l);
  assert.deepEqual(w.woerter, [{ q: "Hoffmann", n: 2 }]);
  const r = await leerHilfe("Schneider für", l);
  assert.deepEqual(r.andere.map((x) => [x.gruppe, x.text]), [["Rubrik", "Schneider für Herren"]]);
});

test("Straße: Einträge je Haus aus dem neuen Paket ([[ID, n]]), Häuserauswahl der Hausnummernsuche (Nachtrag B12, B03)", async () => {
  const daten = { ...DATEIEN, "daten/suche/strassen/la.json": { "Lattenkamp|heute|Katernberg": [["a1", 2], ["b2", 1]] } };
  const l = new Lader("daten/", async (u) => ({ ok: u in daten, status: u in daten ? 200 : 404, json: async () => daten[u] }));
  const s = await treffer({ art: "strasse", name: "Lattenkamp", artName: "heute", ort: "Katernberg", zeilen: 3 }, l);
  assert.deepEqual([...s.zaehler.entries()], [["a1", 2], ["b2", 1]]);
  assert.deepEqual(s.strasse, { zeilen: 3, jeHaus: true });
  const h = await treffer({ art: "haeuser", haeuser: [["a1", 2], ["b2", 5]], vorab: { text: "x" } }, l);
  assert.deepEqual(h.adressIds, ["a1", "b2"]); assert.deepEqual(h.strasse, { zeilen: 7, jeHaus: true }); assert.deepEqual(h.vorab, { text: "x" });
});

test("Straßenvorschläge: heutiger Name zuerst, 1936 mit heutigem Namen, Hausnummer abgetrennt (B10, B03)", async () => {
  const daten = { ...DATEIEN, "daten/suche/strassen.json": [
    { schluessel: "alfredstr", name: "Alfredstr.", art: "1936", ort: "Rüttenscheid", zeilen: 433, adressen_n: 174, heute: ["Alfredstraße"] },
    { schluessel: "alfredstrasse", name: "Alfredstraße", art: "1936", ort: "Bredeney", zeilen: 30, adressen_n: 30, heute: ["Alfredstraße"] },
    { schluessel: "alfredstrasse", name: "Alfredstraße", art: "heute", ort: "Bredeney", zeilen: 79, adressen_n: 61 },
    { schluessel: "alfredstrasse", name: "Alfredstraße", art: "heute", ort: "Rüttenscheid", zeilen: 592, adressen_n: 318 },
    { schluessel: "wasserstr", name: "Wasserstr.", art: "1936", ort: "Stoppenberg", zeilen: 183, adressen_n: 28, heute: ["Rahmbruchsweg"] }] };
  const l = new Lader("daten/", async (u) => ({ ok: u in daten, status: u in daten ? 200 : 404, json: async () => daten[u] }));
  const v = await vorschlaege("Alfredstraße", l);
  assert.deepEqual(v.strassen.map((s) => s.text), ["Alfredstraße (Rüttenscheid)", "Alfredstraße (Bredeney)", "Alfredstraße (Bredeney)"]);
  assert.equal(v.strassen[0].untertitel, "heutiger Name · 318 Häuser · 592 Einträge");
  assert.equal(v.strassen[2].untertitel, "Name 1936 · 30 Häuser · 30 Einträge");   // heute gleich geschrieben: kein Zusatz
  assert.equal((await vorschlaege("Wasserstr", l)).strassen[0].untertitel, "Name 1936 · heute Rahmbruchsweg · 28 Häuser · 183 Einträge");
  const n = await vorschlaege("Alfredstr. 48", l);
  assert.deepEqual(n.strassen.map((s) => [s.text, s.nr]), [["Alfredstraße 48 (Rüttenscheid)", "48"], ["Alfredstraße 48 (Bredeney)", "48"], ["Alfredstr. 48 (Rüttenscheid)", "48"]]);
  assert.equal(n.strassen[0].untertitel, "heutiger Name · Haus Nr. 48 suchen");
});

// ---- Prüfszenarien 2026-12-14: Eigentümervorschläge (S06), Reihenfolge der Personenvorschläge (S01) ----
const DATEIEN_S06 = {
  "daten/suche/eigentuemer.json": [
    ["fried krupp ag", "Fried. Krupp AG", 3112, "industrie"],
    ["krupp v bohlen u halbach", "Krupp v. Bohlen u. Halbach", 36, "privatperson"],
    ["krupp v bohlen u halbach bertha", "Krupp v. Bohlen u. Halbach, Bertha", 35, "privatperson"],
    ["krupp v bohlen u halbach dr gustav", "Krupp v. Bohlen u. Halbach, Dr., Gustav", 19, "privatperson"],
    ["skrupp", "Skrupp", 4000, "sonstige"],
  ],
  "daten/suche/namen/wi.json": [
    ["wieseler", "Wieseler", "", "", "Raumerstraße 38, Frohnhausen", "1", "w1", "I"],
    ["wieseler", "Wieseler", "", "", "Steeler Straße 133, Südostviertel", "2", "w2", "I"],
    ["wieseler anna", "Wieseler", "Anna", "", "Bolsterbaum 42, Katernberg", "3", "w3", "I"],
    ["wieseler anton", "Wieseler", "Anton", "Schneidermstr.", "Matthias-Erzberger-Straße 81, Schonnebeck", "4", "w4", "I"],
  ],
};
const laderS06 = () => new Lader("daten/", async (url) => ({ ok: url in DATEIEN_S06, status: url in DATEIEN_S06 ? 200 : 404, json: async () => DATEIEN_S06[url] }));

test("Eigentümervorschläge: ein Wort mitten im Namen zählt, die meisten Häuser zuerst (Fried. Krupp AG bei „Krupp“)", async () => {
  const v = await vorschlaege("Krupp", laderS06());
  assert.deepEqual(v.eigentuemer.map((e) => e.text), ["Fried. Krupp AG", "Krupp v. Bohlen u. Halbach", "Krupp v. Bohlen u. Halbach, Bertha"]);
  assert.equal(v.gesamt_eigentuemer, 4);   // „Skrupp“ nicht: gezählt wird der Anfang eines Worts, nicht irgendeine Stelle
});

test("Eigentümervorschläge: mehrere Wörter passen auch mitten im Namen, Häuserzahl mit Tausenderpunkt", async () => {
  const v = await vorschlaege("krupp ag", laderS06());
  assert.deepEqual(v.eigentuemer.map((e) => [e.text, e.untertitel]), [["Fried. Krupp AG", "3.112 Häuser · Industrie"]]);
});

test("Personenvorschläge: Einträge ohne Vornamen stehen am Ende, wie in der Trefferliste", async () => {
  const v = await vorschlaege("Wieseler", laderS06());
  assert.deepEqual(v.personen.map((p) => p.text), ["Wieseler, Anna", "Wieseler, Anton", "Wieseler", "Wieseler"]);
});

// ---- Stadtteile und Zechen im Suchfeld (S07.F2) ----
const ST = [{ name: "Katernberg", zeilen: 7000, lat: 51.5, lon: 7.04 }, { name: "Altenessen-Süd", zeilen: 1, lat: 0, lon: 0 }];
const ZE = { features: [["Zollverein", "Katernberg", true], ["Christian Levin", "Dellwig", true], ["Alte Haase", "Kupferdreh", false]].map(([name, stadtteil, aktiv_1936]) => ({ geometry: { coordinates: [7, 51] }, properties: { name, stadtteil, aktiv_1936 } })) };
test("Stadtteile und Zechen: Wortanfang, „Zeche“ davor, nur belegter Betrieb 1936", () => {
  const t = (q) => ortVorschlaege(q, ST, ZE).map((v) => `${v.art}:${v.name}`);
  assert.deepEqual(t("Katern"), ["stadtteil:Katernberg"]);
  assert.deepEqual(t("zollv"), ["zeche:Zollverein"]); assert.deepEqual(t("Zeche Zollverein"), ["zeche:Zollverein"]);
  assert.deepEqual(t("Levin"), ["zeche:Christian Levin"]); assert.deepEqual(t("Alte Haase"), []);
  assert.deepEqual(t("ollverein"), []); assert.deepEqual(t("Zeche"), []);
  assert.deepEqual(ortVorschlaege("Katernberg", null, null), []);
});
test("genauerOrt: nur der ganze Name, sonst bleibt Enter bei der Personensuche", () => {
  const g = (q) => genauerOrt(q, ortVorschlaege(q, ST, ZE))?.name;
  assert.equal(g("katernberg"), "Katernberg"); assert.equal(g("Zeche Zollverein"), "Zollverein"); assert.equal(g("Katern"), undefined);
});
