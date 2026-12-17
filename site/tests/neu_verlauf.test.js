import test from "node:test";
import assert from "node:assert/strict";
import { kern, schreibart, feldStand, feldUnberuehrt } from "../js/neu_verlauf.js";
import { lies } from "../js/neu_zustand.js";

const k = (q) => kern(lies(q));

test("kern: Kartenausschnitt und Kartenebenen sind kein eigener Schritt, Auswahl, Farbe und Haus schon", () => {
  assert.equal(k("stadtteil=Werden&z=14&c=7,51.4&plan=0.6&zechen=1&karte=liberty"), k("stadtteil=Werden"));
  assert.notEqual(k("stadtteil=Werden"), k("stadtteil=Werden&farbe=besitz"));
  assert.notEqual(k("stadtteil=Werden"), k("stadtteil=Werden&id=72d736cf555b"));
});
test("jeder Schritt außerhalb des Ausklappfelds bekommt einen eigenen Eintrag, Gleiches keinen zweiten", () => {
  assert.equal(schreibart(null, "", k("stadtteil=Werden"), false), "neu");
  assert.equal(schreibart(null, k("stadtteil=Werden"), k("stadtteil=Werden"), false), "ersetzen");
});
test("ein Besuch im Ausklappfeld ist ein Schritt, auch mit mehreren Werten", () => {
  const st = feldStand("");
  assert.equal(schreibart(st, "", k("stadtteil=Werden"), true), "ersetzen");
  assert.equal(schreibart(st, k("stadtteil=Werden"), k("stadtteil=Werden|Steele"), true), "ersetzen");
});
test("aus dem Feld heraus: unberührt wird sein Eintrag verbraucht, nach einer Auswahl folgt ein neuer", () => {
  const st = feldStand(k("stadtteil=Werden"));
  assert.equal(schreibart(st, k("stadtteil=Werden"), k("stadtteil=Werden&id=72d736cf555b"), false), "ersetzen");
  assert.equal(schreibart(st, k("stadtteil=Steele"), k("stadtteil=Steele&id=72d736cf555b"), false), "neu");
});
test("feldUnberuehrt: nur beim Eintrag des Felds und bei gleicher Auswahl", () => {
  assert.equal(feldUnberuehrt(feldStand("a"), "a"), true);
  assert.equal(feldUnberuehrt(feldStand("a"), "b"), false);
  assert.equal(feldUnberuehrt(null, "a"), false);
});
