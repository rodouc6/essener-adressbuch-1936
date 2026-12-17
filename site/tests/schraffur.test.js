import test from "node:test";
import assert from "node:assert/strict";
import { schraffurBild, SCHRAFFUR_ID, schraffurEbene } from "../js/schraffur.js";

test("Schraffur: quadratisches Kachelbild mit schrägen Strichen auf durchsichtigem Grund", () => {
  const b = schraffurBild(8);
  assert.deepEqual([b.width, b.height, b.data.length], [8, 8, 8 * 8 * 4]);
  const deckt = (x, y) => b.data[(y * 8 + x) * 4 + 3] > 0;
  let striche = 0;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (deckt(x, y)) striche++;
  assert.equal(striche, 16);                                   // zwei Pixel je Zeile: ein Strich von zwei Pixeln Breite
  assert.ok(deckt(0, 0) && deckt(7, 1) && deckt(1, 7));        // derselbe Strich läuft über den Rand weiter: die Kachel schließt nahtlos an
  assert.ok(!deckt(4, 0) && !deckt(3, 3));
});

test("Schraffur-Ebene: nur Felder mit zu kleinem Nenner (Klasse −1), mit dem Muster gefüllt", () => {
  const e = schraffurEbene("flaechen");
  assert.equal(e.type, "fill");
  assert.equal(e.source, "flaechen");
  assert.deepEqual(e.filter, ["==", ["get", "k"], -1]);
  assert.equal(e.paint["fill-pattern"], SCHRAFFUR_ID);
});
