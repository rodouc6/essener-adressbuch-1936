import test from "node:test";
import assert from "node:assert/strict";
import { entpacke, legeZusatz } from "../js/neu_haustabelle.js";
import { MERKMALE, merkmal, wertFarbe, GLEICHSTAND } from "../js/neu_merkmale.js";
import { rechne, punkte, bereinige } from "../js/neu_auswahl.js";
import { einzelMaske, einzelZahlen, einzelHtml, klasseSchalter, istEinzel, klasseVon, klassenHinweis, bergbauOhneIndustrie } from "../js/eigentuemer_wahl.js";
import { entpackeEintraege, MERKMALE as AW } from "../js/aw_daten.js";
import { rechne as aRechne, verteilung } from "../js/aw_rechnen.js";
import { lies, schreibe } from "../js/aw_zustand.js";
import { FARBEN } from "../js/konfig.js";

// vier Häuser: a Bergbau, b Industrie (Krupp), c Industrie (Krupp und Hoesch), d Privat
const spalten = { teil: ["I", "II", "III"], stellung: ["arbeiter", "beamte"], hgruppe: ["B21"], branche: ["bau"], bergbau: ["leitung"] };
const meta = { n: 4, id: ["a", "b", "c", "d"], adresse: ["A 1", "B 1", "C 1", "D 1"], lng: [1, 2, 3, 4], lat: [1, 2, 3, 4], grad: 1, spalten,
  codes: { stadtteil: { werte: ["", "Steele"], nr: [1, 1, 1, 0] }, besitz: { werte: ["", "bergbau", "industrie", "privatperson"], nr: [1, 2, 2, 3] }, stufe: { werte: ["", "haus"], nr: [1, 1, 1, 1] }, stellung: { werte: [""], nr: [0, 0, 0, 0] } } };
const T = legeZusatz(entpacke(meta, Uint8Array.from([1, 1, 1, 1, ...Array(28).fill(0)]).buffer), { n: 4, adresse_1936: {}, belege: {}, eigentuemer: [["Fried. Krupp AG", "industrie", [1, 1]], ["Hoesch", "industrie", [2]]] });
const haeuser = (w) => [...rechne(T, MERKMALE, w).treffer].map((h) => T.id[h]).join("");
const m = merkmal("besitz");

test("Klasse und einzelner Eigentümer zusammen: Häuser der Klasse oder dieses Eigentümers", () => {
  assert.equal(haeuser({ besitz: ["bergbau"] }), "a"); assert.equal(haeuser({ besitz: ["Fried. Krupp AG"] }), "bc");
  assert.equal(haeuser({ besitz: ["bergbau", "Hoesch"] }), "ac"); assert.equal(haeuser({ besitz: ["Hoesch"], stadtteil: ["Steele"] }), "c");
  assert.equal(einzelMaske(T, m, ["bergbau"]), null);
  assert.deepEqual(einzelZahlen(T, [0, 1]), [1, 0]);
});
test("Unbekannter Eigentümer aus einem Link fällt weg und wird gemeldet", () => {
  const wahl = { besitz: ["Fried. Krupp AG", "Atlantis AG", "bergbau"] };
  assert.deepEqual(bereinige(T, [m], wahl), ["Eigentümer des Hauses: Atlantis AG"]); assert.deepEqual(wahl.besitz, ["Fried. Krupp AG", "bergbau"]);
});
test("Farben: einzeln Gewählte gehen der Klasse vor, zwei am selben Haus sind Gleichstand", () => {
  const f = (besitz) => { const w = { besitz }, R = rechne(T, MERKMALE, w); return punkte(T, MERKMALE, w, [], R, "besitz"); };
  assert.deepEqual(f(["industrie", "Fried. Krupp AG"]).farbe, [FARBEN.gruppen[1], FARBEN.gruppen[1]]);
  const p = f(["Fried. Krupp AG", "Hoesch"]); assert.deepEqual(p.farbe, [FARBEN.gruppen[0], GLEICHSTAND]); assert.deepEqual([...p.mehrfach], [0, 1]);
  assert.equal(wertFarbe(m, "bergbau", ["bergbau"]), m.farbe.bergbau);            // nur Klassen: feste Farben wie bisher
  assert.ok(istEinzel(m, "Hoesch") && !istEinzel(m, "bergbau")); assert.equal(klasseVon(T, "Hoesch"), "industrie");
});
test("Ausklappfeld: Eigentümer einer Klasse mit Häuserzahl, Suche über alle", () => {
  const zahlen = einzelZahlen(T, [1, 2]);
  const h = einzelHtml(T, { klasse: "industrie", wahl: ["Hoesch"], zahlen });
  assert.ok(h.indexOf("Hoesch") < h.indexOf("Krupp")); assert.match(h, /data-wert="besitz:Fried\. Krupp AG" aria-pressed="false">Fried\. Krupp AG <small>2</);
  assert.match(einzelHtml(T, { q: "krup", zahlen }), /Industrie/); assert.match(einzelHtml(T, { q: "xyz", zahlen }), /Kein benannter/);
  assert.equal(klasseSchalter(T, "privatperson", false), ""); assert.match(klasseSchalter(T, "industrie", true), /aria-expanded="true"/);
});

// Auswertung: je Haus ein Eintrag (a Arbeiter, b Arbeiter, c Beamter, d Beamter)
const sp = { teil: ["", "I"], stellung: ["", "arbeiter", "beamte"], hgruppe: [""], bergbau: [""], branche: [""], stand: [""], pruef: [""], beruf: [""], rubrik: [""] };
const E = (() => {
  const namen = Object.keys(sp), n = 4, puffer = new ArrayBuffer(8 + (namen.length + 1) * n), liste = [{ k: "je_haus", bytes: 2, laenge: 4 }];
  new Uint16Array(puffer, 0, 4).set([1, 1, 1, 1]); let ab = 8;
  for (const k of [...namen, "zaehlt"]) { new Uint8Array(puffer, ab, n).set(k === "teil" ? [1, 1, 1, 1] : k === "stellung" ? [1, 1, 2, 2] : [0, 0, 0, 0]); liste.push({ k, bytes: 1, laenge: n, ...(sp[k] ? { werte: sp[k] } : {}) }); ab += n; }
  return entpackeEintraege({ version: 1, n, haeuser: 4, spalten: liste }, puffer, T);
})();
test("Auswertung: einzelner Eigentümer als Filter, Vergleichswerte aus einer zweiten Auswahl", () => {
  const R = aRechne(E, AW, { besitz: ["Fried. Krupp AG"] }), S = aRechne(E, AW, {});
  assert.deepEqual([...R.treffer], [1, 2]); assert.equal(R.haeuser, 2);
  const v = verteilung(E, AW.find((x) => x.k === "stellung"), R, 0, S.zahl.stellung);
  assert.deepEqual(v.zeilen.map((r) => [r.wert, r.anteil, r.nStadt, r.stadt]), [["arbeiter", 0.5, 2, 0.5], ["beamte", 0.5, 2, 0.5]]);
  const nurA = verteilung(E, AW.find((x) => x.k === "stellung"), aRechne(E, AW, { besitz: ["bergbau"] }), 0, S.zahl.stellung);
  assert.deepEqual(nurA.zeilen.map((r) => [r.wert, r.n, r.nStadt]), [["arbeiter", 1, 2], ["beamte", 0, 2]]);   // auch, was nur im Vergleich vorkommt
});
test("Vergleich steht im Link und übersteht Lesen und Schreiben", () => {
  for (const q of ["besitz=bergbau&mit=stadt", "besitz=bergbau&mit=a:besitz=genossenschaft_siedlung&mitn=Genossenschaft"]) assert.deepEqual(lies("?" + schreibe(lies("?" + q))), lies("?" + q));
  const z = lies("?besitz=bergbau&mit=" + encodeURIComponent("k:stellung=beamte&z=14")); assert.equal(z.mit, "k:stellung=beamte&z=14"); assert.equal(lies("?" + schreibe(z)).mit, z.mit);
  assert.equal(lies("?mit=boese:x").mit, "");
});
test("Hinweis an der Klasse Bergbau: nur beim Eigentümer, in der Legende nur ohne Industrie", () => {
  assert.match(klassenHinweis(m, "bergbau"), /Vereinigten Stahlwerken stehen unter „Industrie“/);
  assert.equal(klassenHinweis(m, "industrie"), ""); assert.equal(klassenHinweis(merkmal("stadtteil"), "bergbau"), "");
  assert.equal(bergbauOhneIndustrie(m, ["bergbau"]), true);
  assert.equal(bergbauOhneIndustrie(m, ["bergbau", "industrie"]), false); assert.equal(bergbauOhneIndustrie(m, []), false);
});
