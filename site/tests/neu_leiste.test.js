import test from "node:test";
import assert from "node:assert/strict";
import { leerHtml, legendeHtml, zeigeHinweisHJ } from "../js/neu_leiste.js";

// Stand der Leiste, soweit die Meldung bei null Treffern ihn braucht: Suchmarken, Treffer ohne Filter, gewählte Merkmale.
const stand = (marken, { ohneFilter = 0, wahl = {} } = {}) => ({ marken, wahl, R: { treffer: [], trefferOhneFilter: ohneFilter } });
const strasse = { art: "strasse", text: "Eltingstraße 60 (Nordviertel)", untertitel: "heutiger Name · Haus Nr. 60 suchen", gruppe: "Straße", nr: "60" };

test("Null Treffer bei einem Begriff: bietet die Vorschläge anderer Art an und behauptet nicht, es seien zwei Angaben", () => {
  const html = leerHtml(stand([{ art: "person", wert: "Eltingstraße 60", text: "Eltingstraße 60", leer: { varianten: [], woerter: [], andere: [strasse] } }]));
  assert.match(html, /Keine Person mit dem Namen „Eltingstraße 60“/);
  assert.match(html, /data-hilfe-wahl="0"[^>]*><b>Eltingstraße 60 \(Nordviertel\)<\/b><small>Straße · heutiger Name · Haus Nr\. 60 suchen/);
  assert.doesNotMatch(html, /einen Begriff auf einmal/);
});

test("Null Treffer bei mehreren Wörtern: erklärt „ein Begriff auf einmal“ und bietet die einzelnen Wörter an", () => {
  const html = leerHtml(stand([{ art: "person", wert: "Krupp Bergmann", text: "Krupp Bergmann", leer: { varianten: [], woerter: [{ q: "Krupp", n: 52 }, { q: "Bergmann", n: 1234 }], andere: [] } }]));
  assert.match(html, /einen Begriff auf einmal/);
  assert.match(html, /data-hilfe-q="Krupp">Krupp <small>52 Treffer<\/small>/);
  assert.match(html, /data-hilfe-q="Bergmann">Bergmann <small>1\.234 Treffer<\/small>/);
});

test("Null Treffer nach einem Tippfehler: ähnliche Schreibweisen mit Treffern zum Anklicken", () => {
  const html = leerHtml(stand([{ art: "person", wert: "Wiseler", text: "Wiseler", leer: { varianten: [{ q: "Wieseler", n: 22 }], woerter: [], andere: [] } }]));
  assert.match(html, /Ähnliche Schreibweise mit Treffern: <button[^>]*data-hilfe-q="Wieseler">Wieseler <small>22 Treffer/);
});

test("Null Treffer, Hilfe noch nicht geladen oder Suche anderer Art: schlichte Meldung ohne Knöpfe", () => {
  const html = leerHtml(stand([{ art: "rub", wert: "Nix", text: "Nix" }]));
  assert.match(html, /Keine Treffer/);
  assert.doesNotMatch(html, /data-hilfe/);
});

test("Null Treffer nur wegen der Filter: verweist auf die Filter, nicht auf die Schreibweise", () => {
  const html = leerHtml(stand([{ art: "person", wert: "Krupp", text: "Krupp" }], { ohneFilter: 52, wahl: { stadtteil: ["Werden"] } }));
  assert.match(html, /Ohne die Filter gibt es 52 Treffer/);
});

test("Kein Haus bei Filtern ohne Suche: Hinweis auf die gewählten Merkmale", () => {
  assert.match(leerHtml(stand([], { wahl: { stadtteil: ["Werden"] } })), /Kein Haus erfüllt alle gewählten Merkmale/);
});

test("Hinweis auf die Lücke H–J: nicht, wenn die Eingabe erkennbar etwas anderes meint (Straße mit H)", () => {
  assert.equal(zeigeHinweisHJ(stand([{ art: "person", wert: "Hermannstraße 60", hinweisHJ: true, leer: { varianten: [], woerter: [], andere: [strasse] } }])), false);
  assert.equal(zeigeHinweisHJ(stand([{ art: "person", wert: "Hoffmann", hinweisHJ: true }])), true);
  assert.equal(zeigeHinweisHJ(stand([{ art: "person", wert: "Hxyz", hinweisHJ: true, leer: { varianten: [], woerter: [], andere: [] } }])), true);
  assert.equal(zeigeHinweisHJ(stand([{ art: "rub", wert: "Schankwirt" }])), false);
});

test("Legende im Bild: aus der Nähe nur die Kuchen erklärt, von fern nur die Punkte", () => {
  const S = { farbe: "stellung", wahl: { stellung: ["arbeiter", "beamte"] }, marken: [], namen: {}, gleichstand: 23,
    T: { zahl: { stellung: { werte: ["arbeiter", "beamte"], sp: [] } } }, R: { zahl: { stellung: [2340, 205] } } };
  const leiste = legendeHtml(S), nah = legendeHtml({ ...S, nah: true }), fern = legendeHtml({ ...S, nah: false });
  assert.match(leiste, /Nah herangezoomt/); assert.match(leiste, /gleich viele der gewählten Werte/);
  assert.match(nah, /Ein Kuchenstück = eine eingetragene Person/); assert.match(nah, /übrige eingetragene Personen/);
  assert.doesNotMatch(nah, /häufigster|gleich viele|dunkler Rand/);
  assert.doesNotMatch(fern, /Kuchen/); assert.match(fern, /häufigster der gewählten Werte/);
});
