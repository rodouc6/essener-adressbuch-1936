import { test } from "node:test";
import assert from "node:assert/strict";
import { hell, konturFarbe, abbilden, KONTUR_DUNKEL } from "../js/kontur.js";

test("hell: Farben unter 3:1 gegen die Grundkarte (Positron) — Gelb, Orange, Hellblau, Grau, Weiß; dunkle nicht", () => {
  for (const f of ["#f0e442", "#e69f00", "#56b4e9", "#c8c8c8", "#ffffff", "#60a5fa", "#d97706", "#ca8a04"]) assert.equal(hell(f), true, f);
  for (const f of ["#009e73", "#0072b2", "#d55e00", "#111827", "#6b7280", "#4c1d95", "#b91c1c", "#1d4ed8"]) assert.equal(hell(f), false, f);
  assert.equal(hell("rot"), false);
  assert.equal(konturFarbe("#f0e442"), KONTUR_DUNKEL);
  assert.equal(konturFarbe("#111827"), "#fff");
});

test("abbilden: Ausgaben von match und case (auch verschachtelt), Bedingungen und Beschriftungen bleiben", () => {
  const m = ["match", ["get", "k"], "a", "#f0e442", "b", "#111827", "#c8c8c8"];
  assert.deepEqual(abbilden(m, hell), ["match", ["get", "k"], "a", true, "b", false, true]);
  const c = ["case", ["boolean", ["feature-state", "t"], false], m, "#1d4ed8"];
  assert.deepEqual(abbilden(c, konturFarbe), ["case", ["boolean", ["feature-state", "t"], false], ["match", ["get", "k"], "a", KONTUR_DUNKEL, "b", "#fff", KONTUR_DUNKEL], "#fff"]);
  assert.equal(abbilden("#ffffff", hell), true);
  assert.equal(abbilden(["interpolate", ["linear"], ["get", "x"], 0, "#fff", 1, "#000"], hell), false);   // Skala: kein Urteil
  // Zahlen als Beschriftung (Gruppenindex) bleiben Zahlen
  assert.deepEqual(abbilden(["match", ["get", "gruppe"], 0, "#e69f00", 1, "#117733", "#dc2626"], hell), ["match", ["get", "gruppe"], 0, true, 1, false, false]);
});
