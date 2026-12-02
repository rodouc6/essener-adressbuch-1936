import test from "node:test";
import assert from "node:assert/strict";
import { MIN_N, STANDARD_ANSICHT, dekodiere, dekodiereOderNull, kennzahlen, kodiere, normalisiere, praefix, schluesselDerEinheit, standardGruppen } from "../js/ansicht.js";

const G = [{ name: "Arbeiter", aus: ["arbeiter"], farbe: "#e69f00" }, { name: "Bürgertum", aus: ["beamte", "freie_berufe", "unternehmer", "angestellte"], farbe: "#0072b2" }];
const E = { id: "Katernberg", n_I: 100, n_st_arbeiter: 60, n_st_beamte: 5, n_st_angestellte: 5, n_st_selbstaendige: 10, n_st_kaufleute: 4, n_st_unbestimmt: 16, adressen: 40 };

test("normalisiere füllt Standard, min_n je Ebene, Farben und eindeutige Namen", () => {
  const a = normalisiere({ daten: "stellung", ebene: "strasse", form: "hüpf", gruppen: [{ name: "A", aus: ["arbeiter"] }, { name: "A", aus: ["beamte"] }] });
  assert.equal(a.form, "karte"); assert.equal(a.min_n, MIN_N.strasse);
  assert.deepEqual(a.gruppen.map((g) => g.name), ["A", "A 2"]);
  assert.equal(a.gruppen[0].farbe, "#e69f00"); assert.equal(a.gruppen[1].farbe, "#56b4e9");
  assert.deepEqual(normalisiere({}), STANDARD_ANSICHT);
  // Farben aus der URL dürfen nicht aus dem SVG-Attribut ausbrechen.
  assert.equal(normalisiere({ gruppen: [{ name: "A", aus: ["x"], farbe: '#fff" onclick="x' }] }).gruppen[0].farbe, "#e69f00");
});

test("kodiere/dekodiere Rundreise, Standardwerte fallen weg, Unsinn → Standard", () => {
  const a = normalisiere({ daten: "besitz", ebene: "stadtteil", gruppen: G, bezug: "Arbeiter", min_n: 50 });
  const s = kodiere(a);
  assert.match(s, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(dekodiere(s), a);
  assert.ok(!JSON.parse(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()).kaufleute);
  assert.deepEqual(dekodiere("%%%"), STANDARD_ANSICHT);
});

test("praefix und Schlüssel der Einheit, Kaufleute-Umschalten", () => {
  assert.equal(praefix("stellung"), "n_st_"); assert.equal(praefix("gewerbe"), "n_gw_"); assert.equal(praefix("niveau"), "n_");
  const a = normalisiere({ daten: "stellung", gruppen: G, bezug: "Arbeiter" });
  assert.deepEqual(schluesselDerEinheit(E, a), { arbeiter: 60, beamte: 5, angestellte: 5, selbstaendige: 10, kaufleute: 4, unbestimmt: 16 });
  const b = normalisiere({ daten: "stellung", gruppen: G, bezug: "Arbeiter", kaufleute: "angestellte" });
  assert.deepEqual(schluesselDerEinheit(E, b).angestellte, 9);
  assert.equal(schluesselDerEinheit(E, b).kaufleute, undefined);
});

test("kennzahlen: N, n_aus, Anteile, unter_min, dominant, mischung", () => {
  const a = normalisiere({ daten: "stellung", gruppen: G, bezug: "Arbeiter", min_n: 50 });
  const k = kennzahlen(E, a);
  assert.equal(k.N, 70); assert.equal(k.n_aus, 30);            // selbstaendige 10 + kaufleute 4 + unbestimmt 16
  assert.equal(k.anteile["Arbeiter"], 60 / 70); assert.equal(k.wert, 60 / 70); assert.equal(k.unter_min, false);
  assert.equal(k.dominant, "Arbeiter");
  const d = kennzahlen(E, normalisiere({ ...a, mass: "dominant", min_n: 200 }));
  assert.equal(d.unter_min, true); assert.equal(d.wert, "Arbeiter");
  const gleich = kennzahlen({ n_st_arbeiter: 10, n_st_beamte: 10 }, normalisiere({ daten: "stellung", gruppen: G, mass: "mischung", min_n: 0 }));
  assert.equal(gleich.mischung, 1); assert.equal(gleich.wert, 1);
  const eins = kennzahlen({ n_st_arbeiter: 10 }, normalisiere({ daten: "stellung", gruppen: G, mass: "mischung", min_n: 0 }));
  assert.equal(eins.mischung, 0);
  assert.equal(kennzahlen({ n_st_arbeiter: 3, n_st_beamte: 3 }, normalisiere({ daten: "stellung", gruppen: G, mass: "dominant", min_n: 0 })).wert, "gemischt");
  assert.equal(kennzahlen({ n_st_arbeiter: 45, n_st_beamte: 55 }, normalisiere({ daten: "stellung", gruppen: G, mass: "dominant", min_n: 0 })).wert, "Bürgertum");
  assert.equal(kennzahlen({ n_st_arbeiter: 41, n_st_beamte: 59 }, normalisiere({ daten: "stellung", gruppen: G, mass: "dominant", min_n: 0 })).wert, "Bürgertum");
  assert.equal(kennzahlen({ n_st_arbeiter: 59, n_st_beamte: 41 }, normalisiere({ daten: "stellung", gruppen: G, mass: "dominant", min_n: 0 })).wert, "Arbeiter");
  assert.equal(kennzahlen({}, a).N, 0); assert.equal(kennzahlen({}, a).wert, 0);
  // regel: nur bei Besitz, aus n_besitz_regel der Einheit
  const b = normalisiere({ daten: "besitz", gruppen: [{ name: "Privat", aus: ["privatperson"] }], min_n: 0 });
  assert.equal(kennzahlen({ n_bs_privatperson: 10, n_besitz_regel: 7 }, b).regel, 7);
  assert.equal(kennzahlen({ n_bs_privatperson: 10 }, b).regel, 0);
  assert.equal(kennzahlen({ n_st_arbeiter: 10, n_besitz_regel: 7 }, a).regel, 0);
  // stellung_hand: nur bei Stellung, aus n_stellung_hand der Einheit
  assert.equal(kennzahlen({ n_st_arbeiter: 10, n_stellung_hand: 9 }, a).stellung_hand, 9);
  assert.equal(kennzahlen({ n_bs_privatperson: 10, n_stellung_hand: 9 }, b).stellung_hand, 0);
  assert.equal(kennzahlen({ n_st_arbeiter: 10, n_I: 50 }, a).n_I, 50);
});

test("dichte nur für gewerbe: Betriebe je 1.000 Teil-I-Einträge", () => {
  const a = normalisiere({ daten: "gewerbe", gruppen: [{ name: "Lebensmittel", aus: ["lebensmittel"], farbe: "#000" }], bezug: "Lebensmittel", mass: "dichte", min_n: 0 });
  assert.equal(kennzahlen({ n_I: 500, n_gw_lebensmittel: 25, n_gw_bau: 5 }, a).wert, 50);
  assert.equal(kennzahlen({ n_I: 0, n_gw_lebensmittel: 25 }, a).wert, null);
  // min_n schwellt bei dichte den Nenner (Teil-I-Einträge), nicht die gemessenen Betriebe.
  const b = normalisiere({ ...a, min_n: 200 });
  assert.equal(kennzahlen({ n_I: 150, n_gw_lebensmittel: 25 }, b).unter_min, true);
  assert.equal(kennzahlen({ n_I: 500, n_gw_lebensmittel: 25 }, b).unter_min, false);
});

test("dekodiereOderNull: null statt Standardansicht bei kaputtem Parameter", () => {
  const a = normalisiere({ daten: "besitz", ebene: "stadtteil", gruppen: G, bezug: "Arbeiter", min_n: 50 });
  assert.deepEqual(dekodiereOderNull(kodiere(a)), a);
  assert.equal(dekodiereOderNull("%%%"), null);
  assert.equal(dekodiereOderNull(""), null);
  assert.equal(dekodiereOderNull(Buffer.from('{"daten":"besitz"}', "utf8").toString("base64url")), null);   // ohne gruppen
  assert.deepEqual(dekodiere("%%%"), STANDARD_ANSICHT);                                                    // Vertrag von dekodiere bleibt
});

test("standardGruppen je Datenkern", () => {
  assert.equal(standardGruppen("stellung").length, 8);
  assert.equal(standardGruppen("besitz").length, 8);
  assert.equal(standardGruppen("gewerbe").length, 15);
  const hg = { B21: { kurz: "Bergbau, Glas, Keramik" }, A10: { kurz: "Berufslose" } };
  assert.deepEqual(standardGruppen("gruppe", hg).map((g) => [g.name, g.aus]), [["Berufslose", ["A10"]], ["Bergbau, Glas, Keramik", ["B21"]]]);
});

import { BERGBAU, DATEN, FORMEN, PUNKTE_ZUSTAENDE } from "../js/ansicht.js";

test("bergbau als Datenkern: Präfix, Standardgruppen, punktkarte als Form", () => {
  assert.ok(DATEN.includes("bergbau")); assert.ok(FORMEN.includes("punktkarte"));
  assert.equal(praefix("bergbau"), "n_bb_");
  assert.deepEqual(PUNKTE_ZUSTAENDE, ["gesammelt", "karten", "haeuser"]);
  const g = standardGruppen("bergbau");
  assert.deepEqual(g.map((x) => x.aus[0]), ["belegschaft", "aufsicht", "leitung", "invaliden"]);
  assert.equal(g[2].name, "Leitung und Beamte"); assert.equal(g[3].farbe, "#047857");
  assert.equal(BERGBAU.belegschaft[1], "#c2410c");
  const e = { n_I: 10, n_bb_belegschaft: 4, n_bb_aufsicht: 1, n_gr_ungeprueft: 2 };
  const k = kennzahlen(e, normalisiere({ daten: "bergbau", ebene: "hex", gruppen: g, bezug: "Belegschaft", min_n: 0 }));
  assert.equal(k.N, 5); assert.equal(k.zaehler.Belegschaft, 4);
});

test("punkte nur bei punktkarte; hervor auf Gruppennamen gefiltert; unbekannter Zustand → gesammelt", () => {
  const g = standardGruppen("bergbau");
  const a = normalisiere({ daten: "bergbau", ebene: "hex", form: "punktkarte", gruppen: g, punkte: { zustand: "karten", hervor: ["Belegschaft", "Erfunden"] } });
  assert.deepEqual(a.punkte, { zustand: "karten", hervor: ["Belegschaft"] });
  assert.equal(normalisiere({ daten: "bergbau", form: "punktkarte", gruppen: g, punkte: { zustand: "fliegen" } }).punkte.zustand, "gesammelt");
  assert.deepEqual(normalisiere({ daten: "bergbau", form: "punktkarte", gruppen: g }).punkte, { zustand: "gesammelt", hervor: [] });
  assert.equal(normalisiere({ daten: "bergbau", form: "balken", gruppen: g, punkte: { zustand: "karten" } }).punkte, null);
  assert.deepEqual(dekodiere(kodiere(a)), a);      // Rundreise erhält punkte
});

import { readFileSync } from "node:fs";
import { BESITZ, STELLUNG } from "../js/ansicht.js";

// Eine Klasse, eine Farbe: die Standardgruppen nehmen dieselben Farben wie die Karte (kuratierung/themen).
test("Klassenfarben der Standardgruppen = Farben der Kartenthemen", () => {
  const thema = (id) => JSON.parse(readFileSync(new URL(`../../kuratierung/themen/${id}.json`, import.meta.url), "utf8")).farbe.werte;
  for (const [tabelle, id] of [[STELLUNG, "berufe"], [BESITZ, "besitz"], [BERGBAU, "bergbau"]]) {
    const werte = thema(id);
    for (const [k, [, farbe]] of Object.entries(tabelle)) assert.equal(farbe.toLowerCase(), werte[k].toLowerCase(), `${id}: ${k}`);
  }
  assert.equal(STELLUNG.kaufleute[1], "#111827");
});
