// Punktgröße der neuen Karte: wenige Häuser (etwa die Treffer einer Namenssuche) dürfen in der Stadtansicht nicht verschwinden.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mindestRadius, radiusRegel, symbolRegel } from "../js/neu_karte.js";

test("mindestRadius: wenige Häuser bekommen 6 px wie die Suchtreffer der bisherigen Karte", () => {
  assert.equal(mindestRadius(1), 6);
  assert.equal(mindestRadius(16), 6);
  assert.equal(mindestRadius(200), 6);
});

test("mindestRadius: mittlere Mengen bleiben sichtbar, große Mengen behalten die feinen Punkte", () => {
  assert.equal(mindestRadius(201), 3.5);
  assert.equal(mindestRadius(2000), 3.5);
  assert.equal(mindestRadius(2001), 0);
  assert.equal(mindestRadius(60447), 0);
  assert.equal(mindestRadius(0), 0);
});

test("radiusRegel: der Zoom-Ausdruck steht außen, das Mindestmaß gilt in jeder Stufe", () => {
  const r = radiusRegel(6);
  assert.deepEqual(r.slice(0, 3), ["interpolate", ["linear"], ["zoom"]]);
  for (const i of [4, 6, 8]) { assert.equal(r[i][0], "max"); assert.equal(r[i][1], 6); }
});

test("radiusRegel ohne Mindestmaß ist die bisherige Regel", () => {
  const r = radiusRegel(0);
  for (const i of [4, 6, 8]) assert.equal(r[i][0], "min");
});

test("symbolRegel: gestrichelte Kreise wachsen mit (Radius durch 16)", () => {
  const s = symbolRegel(6);
  assert.deepEqual(s.slice(0, 3), ["interpolate", ["linear"], ["zoom"]]);
  for (const i of [4, 6, 8]) { assert.equal(s[i][0], "/"); assert.equal(s[i][1][0], "max"); assert.equal(s[i][2], 16); }
});
