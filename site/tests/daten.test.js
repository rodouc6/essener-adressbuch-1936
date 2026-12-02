import test from "node:test";
import assert from "node:assert/strict";
import { Lader } from "../js/daten.js";

const DATEIEN = { "daten/adressen/a1.json": { a1b2c3d4e5f6: { id: "a1b2c3d4e5f6", stufe: "haus", lat: 51.49, lon: 7.06 } } };
const fakeFetch = async (u) => ({ ok: u in DATEIEN, status: u in DATEIEN ? 200 : 404, json: async () => DATEIEN[u] });

test("Lader.adresse liest die Adressscherbe und liefert die passende Adresse", async () => {
  const l = new Lader("daten/", fakeFetch);
  const a = await l.adresse("a1b2c3d4e5f6");
  assert.deepEqual(a, { id: "a1b2c3d4e5f6", stufe: "haus", lat: 51.49, lon: 7.06 });
});

test("Lader.adresse liefert null, wenn die ID in der (vorhandenen) Scherbe fehlt", async () => {
  const l = new Lader("daten/", fakeFetch);
  const a = await l.adresse("a1ffffffffff");
  assert.equal(a, null);
});

test("Lader.adresse liefert null bei 404 (Scherbe existiert nicht)", async () => {
  const l = new Lader("daten/", fakeFetch);
  const a = await l.adresse("zzffffffffff");
  assert.equal(a, null);
});

test("Lader.ebene lädt ebenen/<name>.json", async () => {
  const DATEIEN2 = { "daten/ebenen/strassen.json": [{ id: "00001", name: "Aachener Straße" }] };
  const fetchFake2 = async (u) => ({ ok: u in DATEIEN2, status: u in DATEIEN2 ? 200 : 404, json: async () => DATEIEN2[u] });
  const l = new Lader("daten/", fetchFake2);
  const s = await l.ebene("strassen");
  assert.deepEqual(s, [{ id: "00001", name: "Aachener Straße" }]);
});

test("Lader.adressenKurz lädt nur die betroffenen Dateien (zwei Zeichen, B64), einmal, und baut Objekte aus den sieben Werten", async () => {
  const DATEIEN3 = {
    "daten/adressen_kurz/a1.json": { a1x: [7.06, 51.49, "haus", "Katernberg", "Lattenkamp", "25", "Grenzstr. 25, Katernberg"], a1y: [7.07, 51.5, "strasse", "Kray", "", "", "Kampstr. 3"] },
    "daten/adressen_kurz/b1.json": { b1x: [7.0, 51.4, "stadtplan", "", "", "3", "Alte Str. 3"] },
  };
  const geladen = [];
  const l = new Lader("daten/", async (u) => { geladen.push(u); return { ok: u in DATEIEN3, status: u in DATEIEN3 ? 200 : 404, json: async () => DATEIEN3[u] }; });
  const m = await l.adressenKurz(["a1x", "b1x", "a1y", "zzz"]);
  assert.deepEqual(m.get("a1x"), { id: "a1x", lon: 7.06, lat: 51.49, stufe: "haus", stadtteil: "Katernberg", strasse_heute: "Lattenkamp", hausnr: "25", historisch: "Grenzstr. 25, Katernberg" });
  assert.equal(m.get("b1x").stufe, "stadtplan");
  assert.equal(m.has("zzz"), false);                      // Datei fehlt (404) → keine Ausnahme, kein Eintrag
  assert.deepEqual(geladen.sort(), ["daten/adressen_kurz/a1.json", "daten/adressen_kurz/b1.json", "daten/adressen_kurz/zz.json"]);
  await l.adressenKurz(["a1y"]);
  assert.equal(geladen.length, 3);                        // zweiter Aufruf lädt nichts nach
});

test("Lader.orte nimmt die Orte aus den Ortsscherben der Namensanfänge, Fehlendes aus dem Kurzindex (B64)", async () => {
  const D = {
    "daten/suche/namen_orte/mu.json": { a1x: [7.06, 51.49, "haus", "Katernberg"] },
    "daten/suche/namen_orte/he.json": { b1x: [7.0, 51.4, "strasse", "Kray"] },
    "daten/adressen_kurz/c1.json": { c1x: [7.1, 51.45, "haus", "Steele", "Bochumer Straße", "3", "Bochumer Str. 3"] },
  };
  const geladen = [];
  const l = new Lader("daten/", async (u) => { geladen.push(u); return { ok: u in D, status: u in D ? 200 : 404, json: async () => D[u] }; });
  const m = await l.orte(["mu", "he", "mu"], ["a1x", "b1x", "c1x"]);
  assert.deepEqual(m.get("a1x"), { id: "a1x", lon: 7.06, lat: 51.49, stufe: "haus", stadtteil: "Katernberg" });
  assert.equal(m.get("b1x").stadtteil, "Kray");
  assert.equal(m.get("c1x").historisch, "Bochumer Str. 3");          // nicht in den Ortsscherben → Kurzindex
  assert.deepEqual(geladen.sort(), ["daten/adressen_kurz/c1.json", "daten/suche/namen_orte/he.json", "daten/suche/namen_orte/mu.json"]);
});

test("Lader.adressenKurz mit leerer Liste liefert eine leere Map ohne Ladevorgang", async () => {
  let n = 0;
  const l = new Lader("daten/", async () => { n++; return { ok: false, status: 404 }; });
  assert.equal((await l.adressenKurz([])).size, 0);
  assert.equal(n, 0);
});

test("themaListe lädt themen/<id>_liste.json, null wenn es sie nicht gibt", async () => {
  const l = new Lader("daten/", async (u) => ({ ok: u === "daten/themen/besitz_liste.json", status: u === "daten/themen/besitz_liste.json" ? 200 : 404, json: async () => ({ oberkategorien: [] }) }));
  assert.deepEqual(await l.themaListe("besitz"), { oberkategorien: [] });
  assert.equal(await l.themaListe("bergbau"), null);
});

test("Lader hängt die Versionsmarke an jede Daten-URL, im Entwicklungsmodus nicht", async () => {
  const { Lader } = await import("../js/daten.js");
  const urls = [];
  const fetchFn = (u) => { urls.push(u); return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); };
  await new Lader("daten/", fetchFn, "abc1234").json("kennzahlen.json");
  await new Lader("daten/", fetchFn, "dev").json("kennzahlen.json");
  assert.deepEqual(urls, ["daten/kennzahlen.json?v=abc1234", "daten/kennzahlen.json"]);
});

test("Lader: gescheiterter Ladeversuch bleibt nicht im Speicher, der nächste lädt neu (B13)", async () => {
  let netz = false, aufrufe = 0;
  const f = async (u) => { aufrufe++; if (!netz) throw new TypeError("Failed to fetch"); return { ok: true, status: 200, json: async () => ({ da: 1 }) }; };
  const l = new Lader("daten/", f, "dev");
  await assert.rejects(l.kennzahlen());
  netz = true;
  assert.deepEqual(await l.kennzahlen(), { da: 1 });
  assert.deepEqual(await l.kennzahlen(), { da: 1 });
  assert.equal(aufrufe, 2);                                   // Erfolg bleibt im Speicher
  const l2 = new Lader("daten/", async () => ({ ok: false, status: 500 }), "dev");
  await assert.rejects(l2.kennzahlen()); await Promise.resolve();
  assert.equal(l2.cache.size, 0);
});

test("Hausscherbe mit Alias (B37): scherbe() nur für Häuser, hausId() führt die alte Adress-ID zum Haus", async () => {
  const D = { "daten/haus/aa.json": { aa0000000001: [{ id: "1" }], aa0000000002: "bb0000000003" } };
  const l = new Lader("daten/", async (u) => ({ ok: u in D, status: u in D ? 200 : 404, json: async () => D[u] }));
  assert.deepEqual(await l.scherbe("aa0000000001"), [{ id: "1" }]);
  assert.equal(await l.scherbe("aa0000000002"), null);
  assert.equal(await l.hausId("aa0000000002"), "bb0000000003");
  assert.equal(await l.hausId("aa0000000001"), "aa0000000001");
  assert.equal(await l.hausId("cc0000000009"), "cc0000000009");   // Scherbe fehlt (404): die ID selbst
});
