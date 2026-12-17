import test from "node:test";
import assert from "node:assert/strict";
import { rahmenVon, gemeinsamerZoom, mitteVon, verteilungIn, balkenFuer, feldMasse } from "../js/stadtteilbild.js";
import { bildPlan } from "../js/bild.js";
import { MERKMALE, merkmal } from "../js/neu_merkmale.js";

// vier Häuser: a, b in Nord, c, d in Süd
const null4 = () => [0, 0, 0, 0];
const zahlen = (m) => ({ werte: ["x"], sp: [null4()] });
const T = { n: 4, code: { stadtteil: { werte: ["", "Nord", "Süd"], nr: [1, 1, 2, 2] }, besitz: { werte: ["", "privatperson"], nr: [1, 1, 1, 1] } },
  zahl: { teil: { werte: ["I", "II", "III"], sp: [[3, 2, 4, 1], null4(), null4()] }, stellung: { werte: ["arbeiter", "beamte", "unbestimmt"], sp: [[2, 1, 1, 0], [0, 1, 2, 1], [1, 0, 1, 0]] },
    hgruppe: zahlen(), bergbau: zahlen(), branche: zahlen() } };
const st = merkmal("stellung");

test("Verteilung je Stadtteil: eigene Wahl bleibt außer Acht, „unbestimmt“ fällt aus dem Nenner", () => {
  const wahl = { stadtteil: ["Nord", "Süd"], stellung: ["arbeiter"] };
  assert.deepEqual(verteilungIn(T, MERKMALE, wahl, [], st, "Nord"), { summe: 4, n: { arbeiter: 3, beamte: 1 }, fehl: 1, haeuser: 2 });
  assert.deepEqual(verteilungIn(T, MERKMALE, wahl, [], st, "Süd"), { summe: 4, n: { arbeiter: 1, beamte: 3 }, fehl: 1, haeuser: 2 });
  assert.deepEqual(verteilungIn(T, MERKMALE, wahl, [], st, null), { summe: 8, n: { arbeiter: 4, beamte: 4 }, fehl: 2, haeuser: 4 });
});
test("Balken: die gewählten Werte mit Stadtwert, ohne Wahl alle in gleicher Reihenfolge", () => {
  const hier = { summe: 4, n: { arbeiter: 3, beamte: 1 } }, stadt = { summe: 10, n: { arbeiter: 4, beamte: 6 } };
  assert.deepEqual(balkenFuer(st, ["arbeiter"], hier, stadt).map((b) => [b.text, b.anteil, b.stadt]), [["Arbeiter", 0.75, 0.4]]);
  assert.deepEqual(balkenFuer(st, [], hier, stadt).map((b) => b.text), ["Beamte", "Arbeiter"]);
});
test("gemeinsamer Zoom: der größte Stadtteil passt, der kleinere bekommt denselben Maßstab", () => {
  const klein = [[7, 51.4], [7.02, 51.41]], gross = [[7, 51.4], [7.08, 51.44]], { b, h } = feldMasse(2);
  assert.equal(gemeinsamerZoom([klein, gross], b, h), gemeinsamerZoom([gross], b, h));
  const zo = gemeinsamerZoom([gross], b, h);
  assert.ok(512 * 2 ** zo * 0.08 / 360 <= b - 36 + 1e-6);
  assert.deepEqual(rahmenVon({ coordinates: [[[7, 51], [7.2, 51.1], [7.1, 51.3], [7, 51]]] }), [[7, 51], [7.2, 51.3]]);
  assert.ok(Math.abs(mitteVon(gross)[1] - 51.42) < 0.001);
});
test("Bildblatt mit Balken: Länge nach Anteil auf gemeinsamer Skala, Strich für die Stadt", () => {
  const p = bildPlan({ breite: 500, kartenhoehe: 300, titel: "Nord", messe: (t, g) => t.length * g * 0.5, balken: { titel: "Anteile", hinweis: "", reihen: [{ text: "Arbeiter", farbe: "#e69f00", anteil: 0.5, stadt: 0.25 }] } });
  const [grund, wert] = p.flaechen;
  assert.ok(Math.abs(wert.b / grund.b - 0.5) < 1e-9);
  assert.ok(Math.abs((p.linien[0].x1 - grund.x) / grund.b - 0.25) < 1e-9);
  assert.ok(p.texte.some((t) => t.text === "50,0 %"));
});
