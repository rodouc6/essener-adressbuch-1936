import { test } from "node:test";
import assert from "node:assert/strict";
import { punktLegende, themaKlassen, PRAEZ_GRAU } from "../js/legende.js";

const BB = { id: "bergbau", titel: "Bergbau", farbe: { art: "kategorien", feld: "bergbau", werte: { leitung: "#4c1d95", aufsicht: "#60a5fa" } },
  schalter: { praefix: "n_bb_", klassen: ["leitung", "aufsicht"], namen: { leitung: "Leitung und Beamte", aufsicht: "Aufsicht" } } };
const BS = { id: "besitz", titel: "Besitz", farbe: { art: "kategorien", feld: "besitz", werte: { privatperson: "#d97706", gemischt: "#ffffff" }, sonst: "#c8c8c8" },
  schalter: { feld: "besitz", klassen: ["privatperson", "gemischt", "ungeprueft"] } };
const praez = (z) => z.filter((x) => x.art === "form");

test("Thema: Klassenfarben in der Legende (B29), Präzision in neutralem Grau statt Ebenenfarbe", () => {
  const z = punktLegende({ thema: BB, ebene: ["I"] });
  assert.deepEqual(z[0], { art: "titel", text: "Thema Bergbau" });
  assert.deepEqual(z.slice(1, 3).map((x) => [x.farbe, x.text]), [["#4c1d95", "Leitung und Beamte"], ["#60a5fa", "Aufsicht"]]);
  assert.deepEqual(praez(z), [{ art: "form", farbe: PRAEZ_GRAU, text: "Form:", voll: "hausgenau", ungenau: "nur straßengenau / Stadtplan 1935" }]);
  assert.ok(!z.some((x) => x.farbe === "#1d4ed8"));   // kein Einwohner-Blau mehr als „hausgenau“
  assert.equal(z.at(-1).text, "Größe = Zahl der Einträge ab Zoom 14, darunter gleich groß");
});

test("Thema mit Schaltern: nur eingeschaltete Klassen; ungeprüft mit sonst-Farbe und Anzeigename; keine Klasse → Hinweis", () => {
  assert.deepEqual(themaKlassen(BS, "gemischt,ungeprueft").map((x) => [x.klasse, x.farbe, x.text]), [["gemischt", "#ffffff", "mehrere Kategorien"], ["ungeprueft", "#c8c8c8", "ungeprüft"]]);
  const z = punktLegende({ thema: BS, klassen: "keine" });
  assert.equal(z[1].text, "keine Klasse gewählt: alle Häuser des Themas");
});

test("Vergleich: Gruppen mit Nummer und Farbe, Ring nur bei Mehrfachhäusern; Themenfarben ruhen (B43)", () => {
  const ergebnis = { adressIds: ["a"], gruppen: [{ name: "Krupp", farbe: "#882255" }, { name: "Stadt Essen", farbe: "#56b4e9" }] };
  const z = punktLegende({ thema: BS, ergebnis, mehrfach: 2 });
  assert.deepEqual(z.filter((x) => x.art === "gruppe").map((x) => [x.nr, x.farbe, x.text]), [[1, "#882255", "Krupp"], [2, "#56b4e9", "Stadt Essen"]]);
  assert.ok(z.some((x) => x.art === "ring"));
  assert.ok(z.some((x) => x.text.startsWith("Themenfarben ruhen")));
  assert.ok(!z.some((x) => x.farbe === "#d97706"));
  assert.equal(z.at(-1).text, "Größe = Zahl der Treffer im Haus; übrige Adressen klein und grau");
  assert.ok(!punktLegende({ ergebnis, mehrfach: 0 }).some((x) => x.art === "ring"));
});

test("Suche: „Suchtreffer“ nur mit Treffern; bei 0 Treffern Legende wie ohne Suche (Nebenbefund Paket 2)", () => {
  const mit = punktLegende({ ergebnis: { adressIds: ["a", "b"] }, ebene: ["I", "II", "III"] });
  assert.ok(mit.some((x) => x.text === "Suchtreffer" && x.farbe === "#dc2626"));
  const ohne = punktLegende({ ergebnis: { adressIds: [], personen: [] }, ebene: ["I", "II", "III"] });
  assert.ok(!ohne.some((x) => x.text === "Suchtreffer"));
  assert.equal(ohne.at(-1).text, "Größe = Zahl der Einträge");
  assert.deepEqual(ohne[0], { art: "punkt", farbe: "#1f2937", form: "voll", text: "Adresse (Einwohner, Eigentümer, Gewerbe)" });
  assert.equal(punktLegende({ ebene: ["II"] })[0].farbe, "#ca8a04");
});

test("punktLegende: Zeile zur Ausdünnung zuerst, nur mit auswahl; mit Treffern auf die übrigen Adressen bezogen (B24)", () => {
  const ohne = punktLegende({});
  assert.ok(!ohne.some((z) => z.art === "hinweis"));
  const mit = punktLegende({ auswahl: { ab: 15, jetzt: 11 } });
  assert.deepEqual(mit[0], { art: "hinweis", text: "Auswahl der Adressen – alle erst ab Zoom 15 (jetzt 11); näher heranzoomen" });
  const treffer = punktLegende({ auswahl: { ab: 15, jetzt: 12 }, ergebnis: { adressIds: ["a"] } });
  assert.equal(treffer[0].text, "Treffer vollständig; übrige Adressen nur als Auswahl, alle ab Zoom 15 (jetzt 12)");
});

test("Legende einklappen (Nachtrag B29): Laptop-Kopfzeile und Handy-Knopf setzen Klasse und aria-expanded", async () => {
  const { legendeKlappen, LEGENDE_GERUEST } = await import("../js/legende.js");
  const kasten = { k: new Set(), classList: { toggle(c, an) { if (an) kasten.k.add(c); else kasten.k.delete(c); } } };
  const knopf = { a: {}, setAttribute(n, v) { this.a[n] = v; } };
  assert.equal(legendeKlappen(kasten, knopf, "laptop", false), false);
  assert.ok(kasten.k.has("zu")); assert.equal(knopf.a["aria-expanded"], "false");
  legendeKlappen(kasten, knopf, "laptop", true);
  assert.ok(!kasten.k.has("zu")); assert.equal(knopf.a["aria-expanded"], "true");
  legendeKlappen(kasten, knopf, "handy", true);
  assert.ok(kasten.k.has("offen")); assert.equal(knopf.a["aria-expanded"], "true");
  legendeKlappen(kasten, knopf, "handy", false);
  assert.ok(!kasten.k.has("offen"));
  // Kopfzeile ist ein echter Knopf, anfangs offen, steuert den Inhalt; das Auf-/Zu-Zeichen liest kein Screenreader vor.
  assert.match(LEGENDE_GERUEST, /^<button type="button" class="legende-kopf" data-legende-kopf="1" aria-expanded="true" aria-controls="legende-inhalt">Legende <span class="zeichen" aria-hidden="true"><\/span><\/button><div id="legende-inhalt"/);
});
