import test from "node:test";
import assert from "node:assert/strict";
import { kuchenTeile, kuchenName, liesKuchenName, kuchenMoeglich, kuchenFeatures, sammelText, UEBRIGE } from "../js/kuchen.js";
import { merkmal } from "../js/neu_merkmale.js";

// Haus 0: 2 Arbeiter, 2 Beamte, 1 Angestellter, 1 unbestimmt; Haus 1 (gleiche Koordinate): 1 Arbeiter; Haus 2: nur Eigentümer
const T = { lng: [7, 7, 7.1], lat: [51, 51, 51.1], ort: [0, 0, 1], amOrt: [[0, 1], [2]], code: { stufe: { werte: ["", "haus", "strasse"], nr: [1, 2, 1] } },
  zahl: { teil: { werte: ["I", "II"], sp: [[6, 1, 0], [0, 0, 1]] }, stellung: { werte: ["arbeiter", "angestellte", "beamte", "unbestimmt"], sp: [[2, 1, 0], [1, 0, 0], [2, 0, 0], [1, 0, 0]] } } };
const m = merkmal("stellung");

test("ohne Wahl: jeder Einwohner ist ein Stück, die Summe stimmt", () => {
  const { teile, gesamt } = kuchenTeile(T, m, [], [0]);
  assert.equal(gesamt, 6);
  assert.deepEqual(teile.map((t) => [t.wert, t.n]), [["arbeiter", 2], ["angestellte", 1], ["beamte", 2], ["unbestimmt", 1]]);
});
test("mit Wahl: Gleichstand bleibt sichtbar, die Übrigen sind hellgrau", () => {
  const { teile } = kuchenTeile(T, m, ["beamte", "arbeiter"], [0]);
  assert.deepEqual(teile.map((t) => [t.wert, t.n]), [["arbeiter", 2], ["beamte", 2], [null, 2]]);
  assert.equal(teile[2].farbe, UEBRIGE);
});
test("gleiche Koordinate: ein Kuchen für beide Häuser; Haus ohne Einwohner bekommt keinen", () => {
  const f = kuchenFeatures(T, m, [], [0, 1, 2], new Set([0, 1, 2]));
  assert.equal(f.length, 1);
  assert.equal(f[0].properties.k, 2); assert.equal(f[0].properties.n, 7);
  assert.equal(liesKuchenName(f[0].properties.i).ungenau, true);
});
test("Bildname hin und zurück; fremde Namen nicht", () => {
  const teile = [{ farbe: "#e69f00", n: 3 }, { farbe: "#009e73", n: 1 }];
  assert.deepEqual(liesKuchenName(kuchenName(teile, false)), { ungenau: false, teile });
  assert.equal(liesKuchenName("zeche"), null);
});
test("Kuchen nur für Personenmerkmale, Berufsgruppen erst mit Wahl", () => {
  assert.equal(kuchenMoeglich(m, []), true);
  assert.equal(kuchenMoeglich(merkmal("besitz"), []), false);
  assert.equal(kuchenMoeglich(merkmal("hgruppe"), []), false);
  assert.equal(kuchenMoeglich(merkmal("hgruppe"), ["B21"]), true);
});
test("Sammelpunkt: Zusatz nennt, ob die Lage bekannt ist", () => {
  const S = (nr) => ({ code: { stufe: { werte: ["", "haus", "stadtplan", "strasse"], nr } } });
  assert.equal(sammelText(S([3, 3]), [0, 1]), "2 Häuser,\ngenaue Lage unbekannt");
  assert.equal(sammelText(S([1, 3, 3]), [0, 1, 2]), "3 Häuser, Lage bei\n2 davon unbekannt");
  assert.equal(sammelText(S([2, 2]), [0, 1]), "2 Häuser,\nLage nach Stadtplan 1935");
  assert.equal(sammelText(S([1, 1]), [0, 1]), "2 Häuser");
  assert.equal(sammelText(S([3]), [0]), "");
});
