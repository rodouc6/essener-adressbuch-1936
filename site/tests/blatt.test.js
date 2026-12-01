import test from "node:test";
import assert from "node:assert/strict";
import { naechsteStufe, stufeFuerTaste, stufeNachZug, stufenHoehen, griffBeschriftung, ZUG_SCHWELLE } from "../js/blatt.js";

test("naechsteStufe: Tippen schaltet griff → halb → voll → griff (B49)", () => {
  assert.equal(naechsteStufe("griff"), "halb");
  assert.equal(naechsteStufe("halb"), "voll");
  assert.equal(naechsteStufe("voll"), "griff");
});

test("stufeFuerTaste: Pfeile eine Stufe, Pos1/Ende an die Enden, andere Tasten null (B49)", () => {
  assert.equal(stufeFuerTaste("griff", "ArrowUp"), "halb");
  assert.equal(stufeFuerTaste("voll", "ArrowUp"), "voll");
  assert.equal(stufeFuerTaste("voll", "ArrowDown"), "halb");
  assert.equal(stufeFuerTaste("griff", "ArrowDown"), "griff");
  assert.equal(stufeFuerTaste("halb", "Home"), "griff");
  assert.equal(stufeFuerTaste("halb", "End"), "voll");
  assert.equal(stufeFuerTaste("halb", "a"), null);
});

test("stufeNachZug: kurze Wege rasten zurück, längere mindestens eine Stufe weiter, weite zur nächstgelegenen (B49)", () => {
  const h = stufenHoehen(800);   // griff 120, halb 360, voll 736
  assert.equal(stufeNachZug("griff", -(ZUG_SCHWELLE - 1), h), "griff");
  assert.equal(stufeNachZug("griff", -40, h), "halb");      // kurzer Zug nach oben: eine Stufe
  assert.equal(stufeNachZug("griff", -600, h), "voll");     // bis fast oben: voll
  assert.equal(stufeNachZug("voll", 40, h), "halb");        // kurzer Zug nach unten aus voll: halb, nicht zweimal tippen
  assert.equal(stufeNachZug("voll", 700, h), "griff");
  assert.equal(stufeNachZug("halb", 50, h), "griff");
  assert.equal(stufeNachZug("halb", -50, h), "voll");
  assert.equal(stufeNachZug("griff", 80, h), "griff");      // nach unten aus griff bleibt griff
  assert.equal(stufeNachZug("voll", -80, h), "voll");
});

test("griffBeschriftung nennt Zustand und Wirkung (B49)", () => {
  assert.match(griffBeschriftung("griff"), /eingeklappt/);
  assert.match(griffBeschriftung("voll"), /Einklappen/);
});
