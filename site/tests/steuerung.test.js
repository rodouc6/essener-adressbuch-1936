import test from "node:test";
import assert from "node:assert/strict";
import { steuerungHtml, abweichend } from "../js/steuerung.js";

const STANDARD = { karte: "positron", zechen: 0, plan: 0 };

test("abweichend: nur bei Liberty, Zechen oder sichtbarem Plan", () => {
  assert.equal(abweichend(STANDARD), false);
  assert.equal(abweichend({ ...STANDARD, karte: "liberty" }), true);
  assert.equal(abweichend({ ...STANDARD, zechen: 1 }), true);
  assert.equal(abweichend({ ...STANDARD, plan: 0.3 }), true);
});

test("steuerungHtml: Knopf, Feld verborgen, Umschalter und Schalter mit Zustand, ohne Planregler", () => {
  const h = steuerungHtml({ ...STANDARD, zechen: 1 }, { offen: false, plan: false });
  assert.match(h, /data-legende="1" aria-expanded="false" aria-controls="legende"/);   // Handy: „≡“ meldet auf/zu (Nachtrag B29)
  assert.match(h, /<button class="ebenenknopf aktiv" data-feld="1" aria-expanded="false" aria-label="Kartenebenen"/);
  assert.match(h, /<div class="ebenenfeld" hidden>/);
  assert.match(h, /data-karte="positron" aria-pressed="true"/); assert.match(h, /data-karte="liberty" aria-pressed="false"/);
  assert.match(h, /data-zechen="1" aria-pressed="true"[^>]*><svg/);
  assert.doesNotMatch(h, /data-plan/);
  assert.doesNotMatch(h, /planknopf/);
  // Legendenknopf immer im Markup (CSS blendet ihn am Laptop aus) — sonst fehlt er nach einer Fensterverkleinerung.
  assert.match(h, /data-legende="1"/);
});

test("steuerungHtml: offen, Legendenknopf, Planregler stufenlos mit Prozent", () => {
  const h = steuerungHtml({ ...STANDARD, plan: 0.35 }, { offen: true, plan: true });
  assert.match(h, /aria-expanded="true"/);
  assert.match(h, /<div class="ebenenfeld">/);
  assert.match(h, /data-legende="1"/);
  assert.match(h, /<input type="range" min="0" max="1" step="0.01" value="0.35" data-plan="1"/);
  assert.match(h, /<span class="prozent">35 %<\/span>/);
});

test("steuerungHtml: beschrifteter Schnellschalter „1935“ mit Zustand, nur bei freigegebenem Plan (B28)", () => {
  assert.match(steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: false, plan: true }), /<button class="ebenenknopf planknopf" data-plan-schalter="1" aria-pressed="true"[^>]*>1935<\/button>/);
  assert.match(steuerungHtml(STANDARD, { offen: false, plan: true }), /data-plan-schalter="1" aria-pressed="false"/);
});

test("steuerungHtml: Hinweis „Stadtplan 1935 lädt nicht“ am Regler, sichtbar nur bei Ausfall (B26)", () => {
  assert.match(steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: true, plan: true }), /<span class="planfehler" hidden>Stadtplan 1935 lädt nicht \(Server der Stadt Essen\)<\/span>/);
  assert.match(steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: true, plan: true, planFehler: true }), /<span class="planfehler">Stadtplan 1935 lädt nicht/);
  // B61: keine eigene Live-Region — den Ausfall sagt die Zeile über der Karte an, sonst käme er doppelt
  assert.doesNotMatch(steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: true, plan: true, planFehler: true }), /role="status"/);
  assert.doesNotMatch(steuerungHtml(STANDARD, { offen: true, plan: false }), /planfehler/);
});

test("steuerungHtml: Ladeanzeige des Stadtplans am Schalter „1935“ und am Regler (Ü14)", () => {
  const ruhig = steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: true, plan: true });
  assert.match(ruhig, /data-plan-schalter="1" aria-pressed="true" aria-busy="false"/);
  assert.match(ruhig, /<span class="planlaedt laden" hidden>Stadtplan 1935 wird geladen …<\/span>/);
  const laedt = steuerungHtml({ ...STANDARD, plan: 0.7 }, { offen: true, plan: true, planLaedt: true });
  assert.match(laedt, /data-plan-schalter="1" aria-pressed="true" aria-busy="true"/);
  assert.match(laedt, /<span class="planlaedt laden">Stadtplan 1935 wird geladen …<\/span>/);
  // Keine eigene Live-Region: das Laden sagt die Zeile über der Karte an (wie beim Ausfall, B61)
  assert.doesNotMatch(laedt, /role="status"/);
  assert.doesNotMatch(steuerungHtml(STANDARD, { offen: true, plan: false, planLaedt: true }), /planlaedt|aria-busy/);
});
