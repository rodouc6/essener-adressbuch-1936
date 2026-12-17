import test from "node:test";
import assert from "node:assert/strict";
import { umbrich, kuerze, meterJePunkt, massstab, ohneTags, dateiName, lesbareAdresse, bildPlan } from "../js/bild.js";

const messe = (t) => t.length * 6;                       // jedes Zeichen sechs Punkte breit
const messeGr = (t, groesse) => t.length * groesse * 0.5;

test("Umbruch an Leerzeichen, nichts geht verloren", () => {
  const zeilen = umbrich("Stellung im Beruf: Arbeiter, Angestellte und Beamte", 120, messe);
  assert.ok(zeilen.length > 1);
  assert.ok(zeilen.every((z) => messe(z) <= 120));
  assert.equal(zeilen.join(" "), "Stellung im Beruf: Arbeiter, Angestellte und Beamte");
});

test("ein zu langes Wort (Adresse) wird zerteilt statt abgeschnitten", () => {
  const adresse = "https://beispiel.example/site/karte.html?stadtteil=Katernberg|Altenessen-Nord&stellung=arbeiter";
  const zeilen = umbrich(`Erstellt mit ${adresse}`, 180, messe);
  assert.ok(zeilen.every((z) => messe(z) <= 180));
  assert.equal(zeilen.join("").replace(/^Erstellt ?mit/, ""), adresse);
});

test("leerer Text ergibt keine Zeile", () => { assert.deepEqual(umbrich("  ", 100, messe), []); });

test("Kürzen mit Auslassungszeichen", () => {
  assert.equal(kuerze("kurz", 100, messe), "kurz");
  const k = kuerze("nur straßengenau oder nach dem Stadtplan 1935", 120, messe);
  assert.ok(k.endsWith("…") && messe(k) <= 120);
});

test("Maßstab: runde Länge, die in den Platz passt", () => {
  const m = meterJePunkt(51.45, 12);                      // Essen, Zoom 12: rund 12 m je Punkt
  assert.ok(m > 11 && m < 13, String(m));
  const b = massstab(m, 150);
  assert.equal(b.meter, 1000);
  assert.equal(b.text, "1 km");
  assert.ok(b.punkte <= 150 && b.punkte > 60);
  assert.equal(massstab(1.5, 100).text, "100 m");
  assert.equal(massstab(1.5, 80).text, "100 m");
  assert.equal(massstab(1.5, 60).text, "50 m");
  assert.equal(massstab(0, 100), null);
});

test("Quellenangabe ohne HTML", () => {
  assert.equal(ohneTags('<a href="https://openfreemap.org">OpenFreeMap</a> <a href="x">&copy; OpenMapTiles</a> Data from <a href="y">OpenStreetMap</a>'), "OpenFreeMap © OpenMapTiles Data from OpenStreetMap");
  assert.equal(ohneTags(undefined), "");
});

test("Dateiname: Umlaute ausgeschrieben, keine Sonderzeichen", () => {
  assert.equal(dateiName("karte", "Krupp · Rüttenscheid · Bäcker/Müller", "2026-12-14"), "essen1936-karte-krupp-ruettenscheid-baecker-mueller_2026-12-14.png");
  assert.equal(dateiName("auswertung", "", "2026-12-14"), "essen1936-auswertung_2026-12-14.png");
  assert.ok(dateiName("karte", "x".repeat(200), "2026-12-14").length <= 91);
});

test("Blatt: Kopf über der Karte, Legende und Quelle darunter, nichts überlappt", () => {
  const legende = { titel: "Stellung im Beruf", eintraege: [{ form: "kreis", farbe: "#111", text: "Arbeiter", zahl: "1.234" }, { form: "kreis", farbe: "#222", text: "Angestellte", zahl: "56" },
    { form: "kreis", farbe: "#333", text: "Beamte", zahl: "7" }], hinweise: ["Zahl = Häuser, in denen der Wert vorkommt, bei sonst gleicher Auswahl."] };
  const plan = bildPlan({ breite: 800, kartenhoehe: 500, titel: "Essen 1936 · Karte", zeilen: ["Stadtteil: Katernberg", "1.300 Häuser mit 9.000 Einträgen"], legende, quelle: ["Daten: Essener Adreßbuch 1936"], messe: messeGr });
  assert.equal(plan.breite, 828);
  assert.equal(plan.karte.b, 800);
  assert.equal(plan.karte.h, 500);
  const kopf = plan.texte.filter((t) => t.y < plan.karte.y), unten = plan.texte.filter((t) => t.y > plan.karte.y + plan.karte.h);
  assert.deepEqual(kopf.map((t) => t.text), ["Essen 1936 · Karte", "Stadtteil: Katernberg", "1.300 Häuser mit 9.000 Einträgen"]);
  assert.equal(kopf.length + unten.length, plan.texte.length, "kein Text liegt in der Karte");
  assert.equal(plan.zeichen.length, 3);
  assert.ok(plan.zeichen.every((z) => z.y > plan.karte.y + plan.karte.h));
  assert.ok(unten.some((t) => t.text === "1.234"));
  assert.ok(plan.hoehe > plan.karte.y + plan.karte.h + 60 && plan.texte.every((t) => t.y < plan.hoehe));
  assert.equal(plan.linien.length, 1);
});

test("Blatt: schmale Karte setzt die Legende einspaltig und kürzt lange Zeilen", () => {
  const eintraege = Array.from({ length: 6 }, (_, i) => ({ form: "flaeche", farbe: "#abc", text: `Ein recht langer Legendentext Nummer ${i} mit vielen Wörtern darin` }));
  const schmal = bildPlan({ breite: 240, kartenhoehe: 300, titel: "T", legende: { titel: "", eintraege, hinweise: [] }, messe: messeGr });
  const breit = bildPlan({ breite: 1200, kartenhoehe: 300, titel: "T", legende: { titel: "", eintraege, hinweise: [] }, messe: messeGr });
  assert.equal(new Set(schmal.zeichen.map((z) => z.x)).size, 1);
  assert.ok(new Set(breit.zeichen.map((z) => z.x)).size > 1);
  assert.ok(schmal.hoehe > breit.hoehe);
  assert.ok(schmal.texte.filter((t) => t.text.endsWith("…")).length === 6);
  assert.ok(schmal.texte.every((t) => t.x + messeGr(t.text, t.groesse) <= schmal.breite));
});

test("Blatt ohne Legende und Quelle: nur Kopf und Karte", () => {
  const plan = bildPlan({ breite: 400, kartenhoehe: 200, titel: "T", messe: messeGr });
  assert.equal(plan.zeichen.length, 0);
  assert.equal(plan.linien.length, 0);
  assert.ok(plan.hoehe < 300);
});

test("Adresse in der Quellenzeile: Umlaute lesbar, Trennzeichen der Adresse bleiben", () => {
  assert.equal(lesbareAdresse("https://beispiel.example/karte.html?stadtteil=R%C3%BCttenscheid&s=beruf:B%C3%A4cker%26Co"), "https://beispiel.example/karte.html?stadtteil=Rüttenscheid&s=beruf:Bäcker%26Co");
  assert.equal(lesbareAdresse("https://beispiel.example/?x=%E0%A4%A"), "https://beispiel.example/?x=%E0%A4%A", "unlesbare Kodierung bleibt, wie sie ist");
});

test("Raster: Blätter in zwei Spalten, Kopf darüber, Quelle darunter", async () => {
  const { rasterPlan } = await import("../js/bild.js");
  const plan = rasterPlan([{ b: 400, h: 500 }, { b: 420, h: 480 }, { b: 400, h: 510 }], { spalten: 2, titel: "Vergleich", zeilen: ["1 Arbeiter", "2 Beamte"], quelle: ["Daten: …"], messe: messeGr });
  assert.equal(plan.breite, 820);
  assert.deepEqual(plan.plaetze.map((p) => p.x), [0, 400, 0]);
  assert.equal(plan.plaetze[0].y, plan.plaetze[1].y);
  assert.equal(plan.plaetze[2].y, plan.plaetze[0].y + 500, "zweite Reihe unter dem höchsten Blatt der ersten");
  const kopf = plan.texte.filter((t) => t.y < plan.plaetze[0].y), fuss = plan.texte.filter((t) => t.y > plan.plaetze[2].y + 510);
  assert.deepEqual(kopf.map((t) => t.text), ["Vergleich", "1 Arbeiter", "2 Beamte"]);
  assert.deepEqual(fuss.map((t) => t.text), ["Daten: …"]);
  assert.ok(plan.hoehe > plan.plaetze[2].y + 510);
  assert.equal(rasterPlan([{ b: 300, h: 200 }], { spalten: 2, messe: messeGr }).breite, 300, "ein Blatt: eine Spalte");
});
