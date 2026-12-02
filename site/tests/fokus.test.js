import test from "node:test";
import assert from "node:assert/strict";
import { fokusSelektor, cssWert, fokusErsatz, fokusMerken, fokusSetzen, fokusVerloren } from "../js/fokus.js";

test("fokusSelektor: stabile Selektoren aus data-Attributen (B60)", () => {
  assert.equal(fokusSelektor({ "data-klasse": "arbeiter", id: "klasse-arbeiter", type: "checkbox" }), '[data-klasse="arbeiter"]');
  assert.equal(fokusSelektor({ "data-auf": "angestellte", class: "auf" }), '[data-auf="angestellte"]');
  assert.equal(fokusSelektor({ "data-schluessel": 'eig:Fried. "Krupp" AG' }), '[data-schluessel="eig:Fried. \\"Krupp\\" AG"]');
  assert.equal(fokusSelektor({ "data-ebene": "II", "aria-pressed": "true" }), '[data-ebene="II"]');
  assert.equal(fokusSelektor({ "data-teil": "alle" }), '[data-teil="alle"]');
  assert.equal(fokusSelektor({ "data-filter": "stadtteil" }), '[data-filter="stadtteil"]');
  assert.equal(fokusSelektor({ "data-weg": "norm:B 1" }), '[data-weg="norm:B 1"]');
  // Trefferzeile über Adresse und Eintrag; ohne Eintrag ausdrücklich ohne
  assert.equal(fokusSelektor({ "data-adresse": "a1", "data-eintrag": "e2", href: "x" }), '.treffer[data-adresse="a1"][data-eintrag="e2"]');
  assert.equal(fokusSelektor({ "data-adresse": "a1" }), '.treffer[data-adresse="a1"]:not([data-eintrag])');
  assert.equal(fokusSelektor({ "data-nur": "beamte" }), '[data-nur="beamte"]');
  assert.equal(fokusSelektor({ id: "suche" }), null);
  assert.equal(fokusSelektor(null), null);
});

test("cssWert entschärft Anführungszeichen, Backslash und Zeilenumbruch", () => {
  assert.equal(cssWert('a"b\\c'), 'a\\"b\\\\c');
  assert.equal(cssWert("x\ny"), "x\\a y");
});

test("fokusErsatz: Ersatzziele, wenn das Element nach dem Neuzeichnen fehlt oder gesperrt ist", () => {
  assert.deepEqual(fokusErsatz('[data-alle-an="1"]'), ["[data-alle-aus]"]);
  assert.deepEqual(fokusErsatz('[data-alle-aus="1"]'), ["[data-alle-an]"]);
  assert.deepEqual(fokusErsatz('[data-alle="angestellte"]', { pillsKurz: 15 }), [".pills-s > .pill-s:nth-child(16)"]);
  assert.deepEqual(fokusErsatz('[data-weg="eig:A"]'), ["[data-weg]"]);
  assert.deepEqual(fokusErsatz('[data-filter-aus="1"]'), ['[data-filter="stadtteil"]', "details.filter > summary"]);
  assert.deepEqual(fokusErsatz('[data-teil="II"]'), ['.reiter [aria-pressed="true"]']);
  assert.deepEqual(fokusErsatz('[data-klasse="arbeiter"]'), []);
  assert.deepEqual(fokusErsatz(null), []);
});

// Attrappen: Elemente mit focus(), Container mit contains/querySelector, Dokument mit activeElement.
function welt() {
  const dok = { body: { name: "body" }, activeElement: null };
  dok.activeElement = dok.body;
  const el = (name, attribute = {}, { disabled = false, sichtbar = true, focusVisible = true } = {}) => ({
    name, disabled, attributes: Object.entries(attribute).map(([n, value]) => ({ name: n, value })),
    focus() { if (sichtbar && !disabled) dok.activeElement = this; },
    matches: (s) => s === ":focus-visible" && focusVisible,
  });
  return { dok, el };
}

test("fokusMerken: nur Elemente im Container, mit Tastatur-Kennzeichen", () => {
  const { dok, el } = welt();
  const kaestchen = el("kaestchen", { "data-klasse": "arbeiter" });
  const draussen = el("draussen", { "data-ebene": "I" });
  const box = { contains: (x) => x === kaestchen };
  assert.equal(fokusMerken(box, dok), null);                    // Fokus auf <body>
  assert.equal(fokusVerloren(dok), true);
  dok.activeElement = draussen;
  assert.equal(fokusMerken(box, dok), null);                    // außerhalb
  dok.activeElement = kaestchen;
  assert.deepEqual(fokusMerken(box, dok), { sel: '[data-klasse="arbeiter"]', tastatur: true });
  assert.equal(fokusVerloren(dok), false);
  const maus = el("pill", { "data-schluessel": "x" }, { focusVisible: false });
  dok.activeElement = maus;
  assert.deepEqual(fokusMerken({ contains: () => true }, dok), { sel: '[data-schluessel="x"]', tastatur: false });
});

test("fokusSetzen: erstes Ziel, das den Fokus annimmt; gesperrte und fehlende werden übersprungen", () => {
  const { dok, el } = welt();
  const an = el("alle an", {}, { disabled: true });
  const aus = el("alle aus");
  const verborgen = el("verborgen", {}, { sichtbar: false });
  const box = { querySelector: (s) => ({ "[data-alle-an]": an, "[data-alle-aus]": aus, ".weg": verborgen })[s] || null };
  assert.equal(fokusSetzen(box, ["[data-alle-an]", "[data-alle-aus]"], dok), aus);
  assert.equal(dok.activeElement, aus);
  dok.activeElement = dok.body;
  assert.equal(fokusSetzen(box, [".fehlt", ".weg", null], dok), null);   // nichts fokussierbar: Fokus bleibt, wo er ist
  assert.equal(dok.activeElement, dok.body);
  const direkt = el("direkt");
  assert.equal(fokusSetzen(box, [direkt], dok), direkt);                 // Elemente statt Selektoren
});

test("Geöffneter Eintrag wird Fokusziel mit dem Namen des Eintrags (Nachtrag B60)", async () => {
  const { eintragFokussierbar } = await import("../js/sidebar.js");
  const attr = (o) => Object.assign(o, { a: {}, setAttribute(n, v) { this.a[n] = String(v); } });
  const name = { id: "" };
  const el = attr({ id: "e-15", querySelector: (s) => (s === ".ename" ? name : null) });
  assert.equal(eintragFokussierbar(el), el);
  assert.equal(name.id, "e-15-name");
  assert.deepEqual(el.a, { tabindex: "-1", role: "group", "aria-labelledby": "e-15-name" });
  // ohne Namenszeile kein Fokusziel: die Hausansicht fokussiert dann die Überschrift
  assert.equal(eintragFokussierbar(attr({ id: "e-16", querySelector: () => null })), null);
});
