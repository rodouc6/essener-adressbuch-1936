import test from "node:test";
import assert from "node:assert/strict";
import { entpacke } from "../js/neu_haustabelle.js";
import { entpackeEintraege, MERKMALE, merkmal, spalte, wertText, EINFAERBEN, BLATT } from "../js/aw_daten.js";
import { rechne, verteilung, grundlage, flaechen, sechsecke, punkte, stellenJeHaus, einheit, bezugMerkmale } from "../js/aw_rechnen.js";

// Drei Häuser. Einträge in der Reihenfolge der Häuser:
//   a Katernberg, Industrie:  0 Arbeiter B21 Belegschaft Bergmann · 1 Arbeiter B24 Schlosser · 2 unbestimmt (Witwe) · 3 Eigentümer (Teil II)
//   b Katernberg, Privat:     4 Beamte B21 Aufsicht Steiger · 5 Betrieb Bürken, Bäcker · 6 derselbe Betrieb, Konditorei
//   c Steele, Privat:         7 Arbeiter B21 Belegschaft Bergmann · 8 Betrieb Stein, Bäcker · 9 Eigentümerin (Witwe)
function tabellen() {
  const T = entpacke({ n: 3, id: ["a", "b", "c"], adresse: ["Hermannstraße 1", "Hermannstraße 2", "Grendplatz 3"], lng: [7010000, 7011000, 7070000], lat: [51500000, 51500500, 51446000], grad: 1e6,
    spalten: { teil: ["I", "II", "III"] }, codes: { stadtteil: { werte: ["", "Katernberg", "Steele"], nr: [1, 1, 2] }, besitz: { werte: ["", "industrie", "privatperson"], nr: [1, 2, 2] },
      stufe: { werte: ["", "haus", "strasse"], nr: [1, 1, 2] }, stellung: { werte: [""], nr: [0, 0, 0] } } }, Uint8Array.from([3, 1, 1, 1, 0, 1, 0, 2, 1]).buffer);
  const W = { teil: ["", "I", "II", "III"], stellung: ["", "arbeiter", "unbestimmt", "beamte"], hgruppe: ["", "B21", "B24", "ungeprueft"], bergbau: ["", "belegschaft", "aufsicht"],
    branche: ["", "lebensmittel"], stand: ["", "Witwe/verwitwet"], pruef: ["", "hand", "vorschlag"], beruf: ["", "Bergmann", "Schlosser", "Steiger"], rubrik: ["", "Bäcker", "Konditorei"] };
  const S = {
    teil:     [1, 1, 1, 2, 1, 3, 3, 1, 3, 2],
    stellung: [1, 1, 2, 0, 3, 0, 0, 1, 0, 0],
    hgruppe:  [1, 2, 3, 0, 1, 0, 0, 1, 0, 0],
    bergbau:  [1, 0, 0, 0, 2, 0, 0, 1, 0, 0],
    branche:  [0, 0, 0, 0, 0, 1, 1, 0, 1, 0],
    stand:    [0, 0, 1, 0, 0, 0, 0, 0, 0, 1],
    pruef:    [1, 2, 0, 0, 1, 1, 1, 1, 1, 0],
    beruf:    [1, 2, 0, 0, 3, 0, 0, 1, 0, 0],
    rubrik:   [0, 0, 0, 0, 0, 1, 2, 0, 1, 0],
    zaehlt:   [0, 0, 0, 0, 0, 3, 2, 0, 3, 0],     // Bürken: Bäcker zählt für Branche und Rubrik, Konditorei nur für die Rubrik
  };
  const breit = ["je_haus", "beruf", "rubrik"], schmal = ["teil", "stellung", "hgruppe", "bergbau", "branche", "stand", "pruef", "zaehlt"];
  const jeHaus = [4, 3, 3], n = 10, puffer = new ArrayBuffer(2 * 3 + 2 * 2 * n + schmal.length * n);
  const spalten = [];
  let ab = 0;
  for (const k of breit) { const w = k === "je_haus" ? jeHaus : S[k]; new Uint16Array(puffer, ab, w.length).set(w); spalten.push({ k, bytes: 2, laenge: w.length, ...(W[k] ? { werte: W[k] } : {}) }); ab += 2 * w.length; }
  for (const k of schmal) { new Uint8Array(puffer, ab, n).set(S[k]); spalten.push({ k, bytes: 1, laenge: n, ...(W[k] ? { werte: W[k] } : {}) }); ab += n; }
  return { T, E: entpackeEintraege({ version: 1, n, haeuser: 3, spalten }, puffer, T) };
}
const { T, E } = tabellen();
const z = (R, art, k) => Object.fromEntries(spalte(E, merkmal(k)).werte.map((w, c) => [w || "leer", R[art][k][c]]));

test("Eintragstabelle: Haus je Eintrag, Anfang je Haus, Merkmale des Hauses auf den Einträgen", () => {
  assert.equal(E.n, 10);
  assert.deepEqual([...E.haus], [0, 0, 0, 0, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual([...E.ab], [0, 4, 7, 10]);
  assert.deepEqual([...E.vomHaus.stadtteil.nr], [1, 1, 1, 1, 1, 1, 1, 2, 2, 2]);
  assert.equal(E.sp.beruf.werte[E.sp.beruf.nr[4]], "Steiger");
  assert.throws(() => entpackeEintraege({ n: 1, haeuser: 5, spalten: [] }, new ArrayBuffer(0), T), /Haustabelle hat 3/);
});

test("ohne Auswahl: alle Einträge; Betriebe zählen einmal je Branche, Häuser bei Merkmalen des Hauses", () => {
  const R = rechne(E, MERKMALE, {});
  assert.equal(R.treffer.length, 10); assert.equal(R.haeuser, 3); assert.equal(R.eng, false);
  assert.deepEqual(z(R, "zahl", "teil"), { leer: 0, I: 5, II: 2, III: 3 });
  assert.deepEqual(z(R, "zahl", "branche"), { leer: 0, lebensmittel: 2 });      // drei Zeilen, zwei Betriebe; „ohne Angabe“ zählt bei Betrieben nicht
  assert.deepEqual(z(R, "zahl", "rubrik"), { leer: 0, Bäcker: 2, Konditorei: 1 });
  assert.deepEqual(z(R, "zahl", "besitz"), { leer: 0, industrie: 1, privatperson: 2 });   // Häuser, nicht Einträge
  assert.deepEqual(z(R, "zahl", "stadtteil"), { leer: 0, Katernberg: 2, Steele: 1 });
});

test("je Eintrag: Stellung UND Berufsgruppe meinen dieselbe Person", () => {
  let R = rechne(E, MERKMALE, { stellung: ["arbeiter"], hgruppe: ["B21"] });
  assert.deepEqual([...R.treffer], [0, 7]);                                        // nicht der Schlosser, nicht der Steiger
  assert.equal(R.haeuser, 2); assert.equal(R.eng, true);
  // im Haus a gibt es einen Arbeiter (Schlosser) und B21 nur beim Bergmann: auf der Karte wäre Haus b nicht dabei, hier auch nicht
  R = rechne(E, MERKMALE, { stellung: ["beamte"], hgruppe: ["B24"] });
  assert.equal(R.treffer.length, 0);
});

test("Zahl je Wert bei sonst gleicher Auswahl und Stadtwert ohne den Stadtteilfilter", () => {
  const R = rechne(E, MERKMALE, { stadtteil: ["Katernberg"], stellung: ["arbeiter"] });
  assert.deepEqual([...R.treffer], [0, 1]);
  assert.deepEqual(z(R, "zahl", "stadtteil"), { leer: 0, Katernberg: 1, Steele: 1 });          // Häuser mit Arbeitern je Stadtteil
  assert.deepEqual(z(R, "zahl", "stellung"), { leer: 3, arbeiter: 2, unbestimmt: 1, beamte: 1 });   // Katernberg je Stellung (leer: ein Eigentümer, zwei Zeilen eines Betriebs)
  assert.deepEqual(z(R, "stadt", "stellung"), { leer: 5, arbeiter: 3, unbestimmt: 1, beamte: 1 });  // ganze Stadt je Stellung: die eigene Wahl bleibt außer Acht
  assert.deepEqual(z(R, "zahl", "hgruppe"), { leer: 0, B21: 1, B24: 1, ungeprueft: 0 });
  assert.deepEqual(z(R, "stadt", "hgruppe"), { leer: 0, B21: 2, B24: 1, ungeprueft: 0 });      // Arbeiter der ganzen Stadt
  assert.deepEqual([...R.nHausStadt], [2, 0, 1]); assert.deepEqual([...R.bezugStadt], [2, 1, 1]);   // dieselbe Auswahl ohne den Stadtteilfilter
  assert.equal(R.stadtteilAktiv, true);
});

test("Bezug: gleiche Häuser und Buchteile, bestimmter Wert zu jedem gewählten Merkmal", () => {
  const R = rechne(E, MERKMALE, { stellung: ["arbeiter"] });
  assert.deepEqual([...R.nHaus], [2, 0, 1]);
  assert.deepEqual([...R.bezug], [2, 1, 1]);      // a: zwei Arbeiter (die Witwe ist unbestimmt und zählt nicht), b: der Beamte, c: der Bergmann
  const mit = rechne(E, MERKMALE, { stellung: ["arbeiter"], besitz: ["privatperson"] });
  assert.deepEqual([...mit.bezug], [0, 1, 1]);    // die Eigentümerklasse ist Rahmen: Haus a fällt aus Auswahl und Bezug
  assert.deepEqual([...mit.treffer], [7]);
});

test("Branche und Rubrik: Betriebe in Auswahl, Bezug und Zahlen", () => {
  const R = rechne(E, MERKMALE, { branche: ["lebensmittel"] });
  assert.equal(R.betriebe, true);
  assert.deepEqual([...R.treffer], [5, 6, 8]);    // die Zeilen bleiben in der Auswahl (für die Liste der Einträge)
  assert.deepEqual([...R.nHaus], [0, 1, 1]);      // gezählt wird je Haus der Betrieb
  assert.deepEqual([...R.bezug], [0, 1, 1]);
  // Filter über Branche und Rubrik zusammen greifen an derselben Zeile
  assert.deepEqual([...rechne(E, MERKMALE, { branche: ["lebensmittel"], rubrik: ["Konditorei"] }).treffer], [6]);
});

test("Verteilung fürs Blatt: gültige Prozente, Fehlwert eigens, Stadtwert, Kürzen auf die häufigsten", () => {
  let R = rechne(E, MERKMALE, { stadtteil: ["Katernberg"] });
  let v = verteilung(E, merkmal("stellung"), R);
  assert.equal(v.summe, 3); assert.equal(v.fehl, 1); assert.equal(v.ohne, 3);
  // ein gewählter Wert lässt die Verteilung seines Merkmals stehen (bei sonst gleicher Auswahl)
  const mitWahl = verteilung(E, merkmal("stellung"), rechne(E, MERKMALE, { stadtteil: ["Katernberg"], stellung: ["arbeiter"] }));
  assert.deepEqual(mitWahl.zeilen.map((x) => [x.wert, x.n]), [["arbeiter", 2], ["beamte", 1]]);
  assert.deepEqual(verteilung(E, merkmal("besitz"), rechne(E, MERKMALE, { besitz: ["industrie"] })).zeilen.map((x) => [x.wert, x.n]), [["privatperson", 2], ["industrie", 1]]);
  assert.deepEqual(v.zeilen.map((x) => [x.wert, x.n, +x.anteil.toFixed(3), +x.stadt.toFixed(3)]), [["arbeiter", 2, 0.667, 0.75], ["beamte", 1, 0.333, 0.25]]);
  v = verteilung(E, merkmal("hgruppe"), R, 1);
  assert.equal(v.zeilen.length, 1); assert.equal(v.alle, 2); assert.equal(v.fehl, 1);
  // Merkmal mit fester Ordnung: Reihenfolge des Rangs, nicht der Häufigkeit
  R = rechne(E, MERKMALE, {});
  assert.deepEqual(verteilung(E, merkmal("bergbau"), R).zeilen.map((x) => x.wert), ["aufsicht", "belegschaft"]);   // Aufsicht vor Belegschaft, obwohl seltener
  assert.equal(verteilung(E, merkmal("stellung"), R).zeilen[0].stadt, 0.75);
});

test("Flächen: Anteil der Auswahl am Bezug je Feld, Mindestzahl, Klassen", () => {
  const R = rechne(E, MERKMALE, { stellung: ["arbeiter"] });
  const feldVon = Int32Array.from([0, 0, 1]);     // a und b in Feld 0, c in Feld 1
  let F = flaechen(R, feldVon, 3, 1);
  assert.equal(F.anteil, true);
  assert.deepEqual([F.feld(0).n, F.feld(0).bezug, +F.feld(0).w.toFixed(3)], [2, 3, 0.667]);
  assert.deepEqual([F.feld(1).n, F.feld(1).bezug, F.feld(1).w], [1, 1, 1]);
  assert.equal(F.feld(2).k, -2);                  // leeres Feld
  assert.ok(F.feld(1).k > F.feld(0).k);
  F = flaechen(R, feldVon, 3, 2);
  assert.equal(F.feld(1).k, -1);                  // zu wenige im Nenner: kein Anteil
  // ohne engere Auswahl: Zahl der Einträge
  F = flaechen(rechne(E, MERKMALE, {}), feldVon, 3, 2);
  assert.equal(F.anteil, false);
  assert.deepEqual([F.feld(0).w, F.feld(1).w], [7, 3]);
  // stadtweit: der Stadtteilfilter schränkt die Flächen nicht ein
  const RK = rechne(E, MERKMALE, { stadtteil: ["Katernberg"], stellung: ["arbeiter"] });
  assert.deepEqual([flaechen(RK, feldVon, 3, 1).feld(1).n, flaechen(RK, feldVon, 3, 1, true).feld(1).n], [0, 1]);
});

test("Sechsecke: nahe Häuser teilen ein Feld, ferne nicht; Ring mit sieben Punkten", () => {
  const S = sechsecke(T.lng, T.lat);
  assert.equal(S.von[0], S.von[1]);               // rund 90 m auseinander
  assert.notEqual(S.von[0], S.von[2]);
  assert.equal(S.ecken[S.von[0]].length, 7);
  assert.deepEqual(S.ecken[0][0], S.ecken[0][6]);
});

test("Punkte und Stellen der Einträge je Haus", () => {
  const R = rechne(E, MERKMALE, { teil: ["I"] });
  const P = punkte(E, MERKMALE, R, "stellung");
  assert.deepEqual(P.haeuser, [0, 1, 2]); assert.deepEqual(P.n, [3, 1, 1]);
  assert.deepEqual(P.platz.map((c) => E.sp.stellung.werte[c]), ["arbeiter", "beamte", "arbeiter"]);
  const S = stellenJeHaus(E, rechne(E, MERKMALE, { hgruppe: ["B21"] }));
  assert.deepEqual([...S].map(([h, s]) => [h, [...s]]), [[0, [0]], [1, [0]], [2, [0]]]);
});

test("Merkmale der Auswertung: Texte, Blöcke und Einfärbung beziehen sich auf vorhandene Merkmale", () => {
  assert.equal(wertText(merkmal("stufe"), "strasse"), "nur straßengenau");
  assert.equal(wertText(merkmal("hgruppe"), "B21", { B21: { kurz: "Bergbau, Glas, Keramik" } }), "Bergbau, Glas, Keramik");
  assert.equal(wertText(merkmal("stellung"), "arbeiter"), "Arbeiter");
  for (const [k] of BLATT) assert.ok(merkmal(k), k);
  for (const k of EINFAERBEN) assert.ok(merkmal(k).farbe, k);
  assert.equal(new Set(MERKMALE.map((m) => m.param)).size, MERKMALE.length);
});

test("Kopfzahl: Auswahl und Bezug im Stadtteil und in der ganzen Stadt; Einheit der Auswahl", () => {
  const R = rechne(E, MERKMALE, { stadtteil: ["Katernberg"], stellung: ["arbeiter"] });
  assert.deepEqual(R.summe, { auswahl: 2, bezug: 3, auswahlStadt: 3, bezugStadt: 4 });   // Katernberg 2 von 3, Stadt 3 von 4
  assert.deepEqual(rechne(E, MERKMALE, {}).summe, { auswahl: 10, bezug: 10, auswahlStadt: 10, bezugStadt: 10 });
  assert.deepEqual(rechne(E, MERKMALE, { branche: ["lebensmittel"] }).summe, { auswahl: 2, bezug: 2, auswahlStadt: 2, bezugStadt: 2 });   // Betriebe
  assert.equal(einheit(MERKMALE, { stellung: ["arbeiter"] })[1], "eingetragene Personen");
  assert.equal(einheit(MERKMALE, { teil: ["I"] })[1], "eingetragene Personen");
  assert.equal(einheit(MERKMALE, { branche: ["lebensmittel"], stellung: [] })[1], "Betriebe");
  assert.equal(einheit(MERKMALE, { stadtteil: ["Steele"] })[1], "Einträge");
});

// ---- Prüfszenario S10: Beim Stand ist „kein Vermerk“ eine Angabe, kein fehlender Wert ----
test("Stand: der Anteil rechnet gegen alle Einträge, nicht nur gegen Einträge mit Standvermerk", () => {
  const R = rechne(E, MERKMALE, { stand: ["Witwe/verwitwet"] });
  assert.deepEqual([R.summe.auswahl, R.summe.bezug], [2, 10]);          // 2 Witwen unter allen 10 Einträgen (bisher: unter 2 mit Vermerk)
  const I = rechne(E, MERKMALE, { stand: ["Witwe/verwitwet"], teil: ["I"] });
  assert.deepEqual([I.summe.auswahl, I.summe.bezug], [1, 5]);            // 1 Witwe unter den 5 Einwohnern
});

test("Stand zusammen mit Stellung: Im Nenner zählt weiter nur, wer eine bestimmte Stellung hat", () => {
  const R = rechne(E, MERKMALE, { stand: ["Witwe/verwitwet"], stellung: ["arbeiter"] });
  assert.deepEqual([R.summe.auswahl, R.summe.bezug], [0, 4]);            // Einträge 0, 1, 4, 7: bestimmte Stellung, mit oder ohne Vermerk
});

test("Verteilung des Stands: Anteile an allen Einträgen, „ohne Vermerk“ als eigene Zahl", () => {
  const v = verteilung(E, merkmal("stand"), rechne(E, MERKMALE, {}));
  assert.equal(v.summe, 10);
  assert.deepEqual(v.zeilen.map((r) => [r.wert, r.n, r.anteil]), [["Witwe/verwitwet", 2, 0.2]]);
  assert.deepEqual([v.leer, v.leerText], [8, "ohne Vermerk"]);
  const st = verteilung(E, merkmal("stellung"), rechne(E, MERKMALE, {}));
  assert.deepEqual([st.leer, st.leerText], [0, ""]);                      // andere Merkmale: unverändert, kein „ohne“-Wert im Nenner
});

test("Bezugsmerkmale: Der Stand engt den Nenner nicht ein, Stellung und Berufsgruppe schon", () => {
  const titel = (wahl) => bezugMerkmale(MERKMALE, wahl).map((m) => m.k);
  assert.deepEqual(titel({ stand: ["Witwe/verwitwet"], stadtteil: ["Katernberg"], teil: ["I"] }), []);
  assert.deepEqual(titel({ stand: ["Witwe/verwitwet"], stellung: ["arbeiter"], hgruppe: ["B21"] }), ["stellung", "hgruppe"]);
});

test("Punkte: zwei Werte gleich häufig im Haus ergeben Platz −1 statt des ersten Werts", () => {
  const R = rechne(E, MERKMALE, {}), P = punkte(E, MERKMALE, R, "stellung"), nr = E.sp.stellung.nr;
  P.haeuser.forEach((h, i) => {
    const z = {};
    E.haus.forEach((x, e) => { if (x === h && nr[e]) z[nr[e]] = (z[nr[e]] || 0) + 1; });
    const max = Math.max(0, ...Object.values(z)), vorn = Object.keys(z).filter((c) => z[c] === max);
    assert.equal(P.platz[i], vorn.length > 1 ? -1 : vorn.length ? Number(vorn[0]) : 0);
  });
});

test("Grundlage der Anteile (S10.F2): Hinweis unter der Hälfte, bei kleiner Zahl und beim Vergleichswert", () => {
  const P = { einheit: "Einwohner" }, g = (summe, fehl, summeStadt = 0, fehlStadt = 0) => grundlage(P, { summe, fehl, summeStadt, fehlStadt });
  assert.deepEqual(g(543, 17108).saetze, ["Nur 543 von 17.651 eingetragenen Personen (3 %) haben eine bestimmbare Angabe. Die Anteile gelten nur für sie."]);
  assert.deepEqual(g(500, 500).saetze, []);                       // genau die Hälfte trägt
  assert.equal(g(499, 501).duenn, true);
  assert.match(g(3, 0).saetze[0], /Kleine Grundlage.* nur 3 Angaben/);
  assert.equal(g(50, 0).klein, false);
  assert.equal(g(2, 998).saetze.length, 1);                       // dünn geht vor klein, kein doppelter Hinweis
  assert.match(g(2, 998).saetze[0], /unter 1 %/);
  assert.deepEqual(g(0, 10).saetze, []);                          // keine Anteile, kein Vorbehalt
  assert.equal(g(900, 100, 3, 97).satzStadt, "Der Vergleichswert beruht auf nur 3 von 100 eingetragenen Personen (3 %).");
  assert.equal(g(900, 100, 900, 100).satzStadt, "");
});
