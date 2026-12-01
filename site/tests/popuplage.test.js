import test from "node:test";
import assert from "node:assert/strict";
import { popupAnker, popupVersatz } from "../js/popuplage.js";

// iPhone 13 hochkant, Blatt „halb“: frei zwischen Logozeile (bis 50) und Blattkante (357), links 8, rechts vor der Knopfspalte.
const frei = { left: 8, top: 50, right: 382, bottom: 357 };

test("popupAnker: über dem Punkt, wenn Platz; sonst darunter; waagerecht zur Seite mit Platz (B57)", () => {
  assert.equal(popupAnker({ x: 195, y: 340 }, { w: 300, h: 250 }, frei), "bottom");
  assert.equal(popupAnker({ x: 195, y: 90 }, { w: 300, h: 250 }, frei), "top");
  assert.equal(popupAnker({ x: 195, y: 200 }, { w: 300, h: 250 }, frei), "top");          // oben 150, unten 157: mehr Platz unten
  assert.equal(popupAnker({ x: 40, y: 340 }, { w: 300, h: 250 }, frei), "bottom-left");
  assert.equal(popupAnker({ x: 360, y: 340 }, { w: 300, h: 250 }, frei), "bottom-right");
});

test("popupVersatz: Popup unter dem Blatt wird hochgeschoben, „Haus im Detail ›“ bleibt sichtbar (B57)", () => {
  assert.deepEqual(popupVersatz({ left: 40, top: 160, right: 340, bottom: 450 }, frei), [0, 93]);
  assert.deepEqual(popupVersatz({ left: 40, top: 60, right: 340, bottom: 300 }, frei), [0, 0]);
  // höher als frei: oben bündig an der Logozeile
  assert.deepEqual(popupVersatz({ left: 40, top: 100, right: 340, bottom: 500 }, frei), [0, 50]);
});

test("popupVersatz: Knopfspalte rechts schiebt das Popup nach links, Maßstab oben links nach unten (B55)", () => {
  const spalte = [{ left: 348, top: 10, right: 380, bottom: 180 }];
  const r = popupVersatz({ left: 60, top: 120, right: 355, bottom: 300 }, { ...frei, right: 382 }, { rechts: spalte });
  assert.deepEqual(r, [11, 0]);   // rechter Rand 355 → 344, das Kreuz liegt frei
  // unterhalb der Spalte darf das Popup bis an den Rand
  assert.deepEqual(popupVersatz({ left: 60, top: 200, right: 375, bottom: 340 }, frei, { rechts: spalte }), [0, 0]);
  const massstab = [{ left: 10, top: 98, right: 94, bottom: 120 }];
  assert.deepEqual(popupVersatz({ left: 20, top: 60, right: 300, bottom: 200 }, frei, { oben: massstab }), [0, -64]);
  // kein Platz unter dem Maßstab: das Blatt geht vor, das Popup bleibt bündig über der Blattkante
  assert.deepEqual(popupVersatz({ left: 20, top: 60, right: 300, bottom: 330 }, frei, { oben: massstab }), [0, -27]);
});

test("popupVersatz: Attribution oder Legende am unteren Rand schieben das Popup nach oben (B57, Handy quer)", () => {
  const quer = { left: 328, top: 50, right: 742, bottom: 334 };
  const attribution = [{ left: 330, top: 288, right: 740, bottom: 332 }];
  assert.deepEqual(popupVersatz({ left: 344, top: 60, right: 664, bottom: 300 }, quer, { unten: attribution }), [0, 10]);
  // passt nicht zwischen Logozeile und Attribution: oben bündig, die Attribution deckt nur den untersten Rand
  assert.deepEqual(popupVersatz({ left: 344, top: 60, right: 664, bottom: 330 }, quer, { unten: attribution }), [0, 10]);
});
