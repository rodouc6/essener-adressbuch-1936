import test from "node:test";
import assert from "node:assert/strict";
import { hausHtml, popupHtml, gewaehltKarteHtml } from "../js/popup.js";
import { FARBEN } from "../js/konfig.js";

const eig = { id: "h1", stufe: "haus", historisch: "Weg 1", strasse_heute: "Weg", hausnr: "1", n_I: 2, n_II: 0, n_III: 1 };
const eintraege = [
  { id: "e1", teil: "I", name: "Eiting", vorname: "Josef", beruf: "Schreiner", seite: "I-119" },
  { id: "e2", teil: "I", name: "Abel", vorname: "Karl", beruf: "Bergm.", seite: "I-001" },
  { id: "e3", teil: "III", firma: "Kolonialwaren Meier", name: "Meier", rubrik: "Kolonialwaren", seite: "III-033" },
];

test("Hausansicht: gewählter Gewerbeeintrag in der Farbe seines Teils, mit Kennzeile", () => {
  const h = hausHtml(eig, eintraege, null, "alle", null, null, 0, null, "e3");
  assert.match(h, new RegExp(`class="eintrag gewaehlt" id="e-e3" style="--f:${FARBEN.III}"`));
  assert.match(h, /gewaehlt-kenn"><span class="buchteil"[^>]*>Gewerbe<\/span>gewählt/);
  assert.equal((h.match(/eintrag gewaehlt/g) || []).length, 1);
});

test("Hausansicht: ohne Wahl keine Markierung", () => {
  assert.ok(!hausHtml(eig, eintraege).includes("gewaehlt"));
});

test("Kärtchen am Punkt: Teil im Wort, Name, Rubrik, Knopf zum vollen Fenster", () => {
  const k = gewaehltKarteHtml(eintraege[2]);
  assert.match(k, /data-voll="1"/);
  assert.match(k, />Gewerbe</);
  assert.match(k, /<b>Kolonialwaren Meier<\/b>/);
  assert.match(k, /<small>Kolonialwaren<\/small>/);
  assert.match(gewaehltKarteHtml(eintraege[0]), /<b>Eiting, Josef<\/b><small>Schreiner<\/small>/);
});

test("Popup: gewählter Eintrag steht in seinem Teil vorn und ist markiert", () => {
  const p = popupHtml(eig, eintraege, true, ["I", "II", "III"], null, false, { gewaehlt: "e2" });
  const i2 = p.indexOf('data-eintrag="e2"'), i1 = p.indexOf('data-eintrag="e1"');
  assert.ok(i2 > -1 && i2 < i1, "e2 vor e1");
  assert.match(p, new RegExp(`class="z gewaehlt" style="--f:${FARBEN.I}" data-eintrag="e2"`));
});
