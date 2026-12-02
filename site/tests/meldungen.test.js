import test from "node:test";
import assert from "node:assert/strict";
import { ladeText, fehlerQuelle, fehlerText, trefferSatz, wahlSatz, Ansage } from "../js/meldungen.js";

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

test("trefferSatz: Personen, Straße, Vergleich, Filter, keine Treffer (B61)", () => {
  assert.equal(trefferSatz({ n: 1910, haeuser: 1553, personen: true, q: "Müller" }), "1910 Treffer in 1553 Häusern.");
  assert.equal(trefferSatz({ n: 1, haeuser: 1, personen: true, q: "x" }), "1 Treffer in 1 Haus.");
  assert.equal(trefferSatz({ n: 515, haeuser: 116, strasse: { zeilen: 515 } }), "116 Häuser mit 515 Einträgen.");
  assert.equal(trefferSatz({ n: 1, haeuser: 1, strasse: { zeilen: 1 } }), "1 Haus mit 1 Eintrag.");
  assert.equal(trefferSatz({ n: 5, haeuser: 3, strasse: { zeilen: null } }), "3 Häuser.");
  assert.equal(trefferSatz({ n: 0, haeuser: 0, personen: true, q: "Xyz" }), "Keine Personen zu „Xyz“ gefunden.");
  assert.equal(trefferSatz({ n: 0, haeuser: 0, personen: true, q: "Hahn", hinweisHJ: true }), "Keine Treffer. Einwohner mit H, I und J fehlen in der Transkription.");
  assert.equal(trefferSatz({ n: 120, haeuser: 98, gruppen: [{ name: "Fried. Krupp AG" }] }), "Fried. Krupp AG: 120 Treffer in 98 Häusern.");
  assert.equal(trefferSatz({ n: 300, haeuser: 200, gruppen: [{ name: "A" }, { name: "B" }] }), "Vergleich von 2 Gruppen: 300 Treffer in 200 Häusern.");
  assert.equal(trefferSatz({ n: 10, haeuser: 9, personen: true, filter: "Stadtteil Altendorf · Präzision: hausgenau" }), "10 Treffer in 9 Häusern. Filter: Stadtteil Altendorf, Präzision: hausgenau.");
  assert.equal(wahlSatz(3), "3 Straßen zur Auswahl.");
  assert.equal(wahlSatz(1), "1 Straße zur Auswahl.");
});

test("Ansage: leert und setzt verzögert, nurNeu je Sorte, leerer Text wird übergangen (B61)", async () => {
  const el = { textContent: "alt" };
  const a = new Ansage(el, 5);
  const warte = () => new Promise((ok) => setTimeout(ok, 20));
  a.sage("1910 Treffer in 1553 Häusern.", { art: "treffer" });
  assert.equal(el.textContent, "");                      // erst geleert …
  await warte(); assert.equal(el.textContent, "1910 Treffer in 1553 Häusern.");   // … dann gesetzt
  a.sage("Thema „Berufe“ eingeschaltet.", { art: "thema" }); await warte();
  a.sage("1910 Treffer in 1553 Häusern.", { art: "treffer", nurNeu: true }); await warte();
  assert.equal(el.textContent, "Thema „Berufe“ eingeschaltet.");   // gleiche Trefferzahl: nichts Neues
  a.sage("1910 Treffer in 1553 Häusern.", { art: "treffer" }); await warte();
  assert.equal(el.textContent, "1910 Treffer in 1553 Häusern.");   // ohne nurNeu (neue Suche): wieder angesagt
  a.sage("   "); await warte();
  assert.equal(el.textContent, "1910 Treffer in 1553 Häusern.");
  a.sage("erst"); a.sage("dann"); await warte();
  assert.equal(el.textContent, "dann");                  // schnelle Folge: nur der letzte Satz
});
