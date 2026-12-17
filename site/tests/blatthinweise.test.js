import test from "node:test";
import assert from "node:assert/strict";
import { schriftFuer, hinweisBlock, spanne, obergrenzeText, undListe } from "../js/blatthinweise.js";
import { bildPlan } from "../js/bild.js";

const messe = (t, g) => t.length * g * 0.5;
test("Schrift: kleinste Zeile misst auf A4 (17 cm) mindestens 8 pt, nie kleiner als auf dem Bildschirm", () => {
  for (const b of [856, 954, 1300]) assert.ok(10 * schriftFuer(b) * ((17 / 2.54) * 72) / b >= 8 - 1e-9);
  assert.equal(schriftFuer(300), 1);
});
test("Hinweisblock: Haushaltsvorstände, Lücke H–J, unbestimmte Angaben, heutige Grenzen, Zitat", () => {
  const t = hinweisBlock({ fehl: [{ titel: "Stellung im Beruf", quoten: [["Katernberg", 0.157], ["ganze Stadt", 0.2258]] }], punkte: true, stand: "2026-12-10", datum: "17.12.2026", adresse: "https://x" }).map((h) => `${h.kopf} ${h.text}`).join("\n");
  for (const r of [/Haushaltsvorstände/, /H, I und J/, /Katernberg 15,7 %, ganze Stadt 22,6 %/, /nicht die von 1936/, /Rodouniklis.*Datenstand 2026-12-10, erstellt am 17\.12\.2026\. https:\/\/x/]) assert.match(t, r);
});
test("Spanne: die höchsten und niedrigsten Stadtteile, ohne Felder unter der Mindestzahl", () => {
  const w = [0.2, 0.5, 0.9, 0.7, 0.1], F = { felder: 5, feld: (f) => ({ w: w[f], k: f === 2 ? -1 : 0 }) };
  const s = spanne(F, ["A", "B", "C", "D", "E"], 3);
  assert.deepEqual([s.hoch.map((x) => x.name), s.tief.map((x) => x.name), s.anzahl], [["D", "B"], ["E", "A"], 4]);
  assert.equal(spanne({ felder: 1, feld: () => ({ w: 1, k: 0 }) }, ["A"]).hoch.length, 0);
});
test("Obergrenze: nur bei Gruppen über der Hälfte der Stadt", () => {
  const sp = { hoch: [{ anteil: 0.768 }], tief: [{ anteil: 0.199 }], anzahl: 47 };
  const t = obergrenzeText([{ name: "Arbeiter", stadt: 0.559, spanne: sp }, { name: "Beamte", stadt: 0.064, spanne: sp }]);
  assert.match(t, /„Arbeiter“.*55,9 %.*1,8-Fache.*19,9 % bis 76,8 %/); assert.doesNotMatch(t, /Beamte/);
  assert.equal(undListe(["a", "b", "c"]), "a, b und c");
});
test("Bildblatt: Hinweise mit fettem Kopf, Tabelle rechtsbündig, Stadtwert als Zahl, alles größer", () => {
  const p = bildPlan({ breite: 400, kartenhoehe: 100, titel: "T", messe, schrift: 1.5, hinweise: [{ kopf: "Karte:", text: "heutige Grenzen ".repeat(8).trim() }],
    tabelle: [{ titel: "Am höchsten", reihen: [["Huttrop", "21,9 %"]] }], balken: { titel: "Anteile", hinweis: "", reihen: [{ text: "Arbeiter", farbe: "#e69f00", anteil: 0.5, stadt: 0.25 }] } });
  const finde = (t) => p.texte.find((x) => x.text === t);
  assert.equal(finde("Karte:").fett, true);
  const r = finde("21,9 %"); assert.ok(Math.abs(r.x + messe(r.text, r.groesse) - 414) < 1e-6);
  assert.ok(finde("50,0 %").fett && !finde("25,0 %").fett);
  assert.ok(p.texte.every((t) => t.groesse >= 15));
  for (const t of p.texte) assert.ok(t.x + messe(t.text, t.groesse) <= 414 + 1e-6, t.text);
});
