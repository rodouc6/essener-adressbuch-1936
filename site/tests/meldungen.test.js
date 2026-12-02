import test from "node:test";
import assert from "node:assert/strict";
import { ladeText, fehlerQuelle, fehlerText } from "../js/meldungen.js";

test("ladeText nennt, was gerade lädt (B32)", () => {
  assert.equal(ladeText({ art: "vergleich", schluessel: ["eig:Fried. Krupp AG"] }), "Häuser der Gruppe werden geladen …");
  assert.equal(ladeText({ art: "vergleich", schluessel: ["eig:A", "eig:B"] }), "Vergleich wird zusammengestellt …");
  assert.equal(ladeText({ art: "person", q: "Müller" }), "Suche nach „Müller“ läuft …");
  assert.equal(ladeText({ art: "strasse", name: "Alfredstraße" }), "Häuser werden geladen …");
  assert.equal(ladeText({ art: "beruf", beruf: "Bergm." }), "Häuser mit diesem Beruf werden geladen …");
  assert.equal(ladeText(null), "Wird geladen …");
});

test("fehlerQuelle ordnet MapLibre-Fehler den Hinweisen zu (B17, B26)", () => {
  assert.equal(fehlerQuelle({ sourceId: "adressen", error: new Error("Bad response code: 500") }), "adressen");
  assert.equal(fehlerQuelle({ sourceId: "thema" }), "thema");
  assert.equal(fehlerQuelle({ sourceId: "stadtplan-1935" }), "stadtplan");
  assert.equal(fehlerQuelle({ sourceId: "openmaptiles" }), "grundkarte");          // Quelle des OpenFreeMap-Stils
  assert.equal(fehlerQuelle({ sourceId: "treffer" }), null);                       // eigene Quelle ohne eigenen Hinweis
  assert.equal(fehlerQuelle({ error: { message: "x", url: "https://tiles.openfreemap.org/fonts/Noto%20Sans/0-255.pbf" } }), "grundkarte");
  assert.equal(fehlerQuelle({ error: new Error("The layer 'x' does not exist") }), null);   // Programmfehler: nur Konsole
  assert.equal(fehlerQuelle(null), null);
});

test("fehlerText: Wortlaut je Quelle, Thema mit Titel, Grundkarte je nach Ersatzstil", () => {
  assert.match(fehlerText("grundkarte", { ersatz: true }), /^Die Hintergrundkarte \(OpenFreeMap\) ist gerade nicht erreichbar\./);
  assert.match(fehlerText("grundkarte"), /lädt gerade nicht vollständig/);
  assert.match(fehlerText("thema", { thema: "Berufe" }), /^Die Punkte des Themas „Berufe“ konnten nicht geladen werden\./);
  assert.match(fehlerText("stadtplan"), /^Der Stadtplan 1935 lädt nicht \(Server der Stadt Essen\)\./);
  assert.match(fehlerText("adressen"), /^Die Adresspunkte der Karte konnten nicht geladen werden\./);
  assert.equal(fehlerText("unbekannt"), "");
});
