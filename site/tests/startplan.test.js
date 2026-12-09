import test from "node:test";
import assert from "node:assert/strict";
import { kaertchenLage, merkator, punktLage } from "../js/startplan.js";

const PLAN = { bbox3857: [0, 0, 3000, 2000], seitenverhaeltnis: 1.5, ankerX: 0.3, ankerY: 0.5 };
const lonLat = (x, y) => [x * 180 / 20037508.34, (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) * 180 / Math.PI];

test("merkator ist die Umkehrung von lonLat", () => {
  const [lon, lat] = lonLat(780000, 6702000);
  const [x, y] = merkator(lon, lat);
  assert.ok(Math.abs(x - 780000) < 1e-6 && Math.abs(y - 6702000) < 1e-3);
});

test("punktLage: Bildmitte bei passendem Seitenverhältnis in der Fenstermitte", () => {
  const p = punktLage(...lonLat(1500, 1000), PLAN, 1500, 1000);
  assert.ok(Math.abs(p.x - 750) < 1e-6 && Math.abs(p.y - 500) < 1e-6);
});

test("punktLage: cover beschneidet nach ankerX; außerhalb des Fensters → null", () => {
  // Fenster 1000 × 1000: Bild wird 1500 × 1000, 500 px Überstand, davon 30 % links abgeschnitten (150 px).
  const p = punktLage(...lonLat(1500, 1000), PLAN, 1000, 1000);
  assert.ok(Math.abs(p.x - 600) < 1e-6 && Math.abs(p.y - 500) < 1e-6);
  assert.equal(punktLage(...lonLat(30, 1000), PLAN, 1000, 1000), null);       // links abgeschnitten
  assert.equal(punktLage(...lonLat(-10, 1000), PLAN, 1000, 1000), null);      // außerhalb des Ausschnitts
});

test("kaertchenLage: rechts, sonst links, sonst null", () => {
  const p = { x: 500, y: 300 };
  assert.equal(kaertchenLage(p, 200, 40, [], 1000, 800).seite, "rechts");
  assert.equal(kaertchenLage({ x: 900, y: 300 }, 200, 40, [], 1000, 800).seite, "links");
  const block = [{ x: 520, y: 250, w: 300, h: 100 }];
  assert.equal(kaertchenLage(p, 200, 40, block, 1000, 800).seite, "links");
  assert.equal(kaertchenLage(p, 200, 40, [{ x: 0, y: 250, w: 1000, h: 100 }], 1000, 800), null);
});
