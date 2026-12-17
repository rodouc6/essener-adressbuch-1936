import test from "node:test";
import assert from "node:assert/strict";
import { SCHLUESSEL, MAX_EINTRAEGE, MAX_NAME, pruefe, lies, schreibe, auswahlZeilen, vorschlagName, hinzu, aendere, entferne, setzeZurueck, adresse, datumText, alsCsv, textAusDatei, csvZeilen, ausCsv, nimmAuf, aufnahmeText } from "../js/merkliste.js";

const speicher = (anfang = {}) => { const d = { ...anfang }; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } }; };

test("leerer Speicher: leere Liste, kein Fehler", () => {
  assert.deepEqual(lies(speicher()), { liste: [], fehler: false });
});

test("Schreiben und Lesen ergeben dieselbe Liste", () => {
  const s = speicher(), a = hinzu([], { seite: "karte", q: "?stellung=arbeiter", name: "Arbeiter", beschreibung: "Stellung im Beruf: Arbeiter" }, 1000).liste;
  assert.equal(schreibe(s, a), true);
  assert.deepEqual(lies(s).liste, a);
  assert.equal(a[0].q, "stellung=arbeiter", "ohne führendes Fragezeichen");
});

test("beschädigter Inhalt im Speicher: leere Liste statt Absturz", () => {
  assert.deepEqual(lies(speicher({ [SCHLUESSEL]: "{kaputt" })), { liste: [], fehler: false });
  assert.deepEqual(lies(speicher({ [SCHLUESSEL]: '{"a":1}' })).liste, []);
});

test("Browser verweigert den Speicher: Fehler gemeldet, Schreiben schlägt fehl", () => {
  const zu = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("QuotaExceededError"); } };
  assert.deepEqual(lies(zu), { liste: [], fehler: true });
  assert.equal(schreibe(zu, []), false);
});

test("pruefe verwirft Fremdes, Doppeltes und unbekannte Seiten", () => {
  const gut = { id: "m1", seite: "auswertung", q: "form=hex", name: "Sechsecke", notiz: "", beschreibung: "", zeit: 5 };
  const liste = pruefe([gut, { ...gut }, { id: "m2", seite: "fremd", q: "" }, null, "text", { id: "m3", seite: "karte", q: 7 }, { id: "m4", seite: "karte", q: "", name: "" }]);
  assert.deepEqual(liste.map((e) => e.id), ["m1", "m4"]);
  assert.equal(liste[1].name, "ohne Namen");
  assert.equal(liste[1].zeit, 0);
});

test("dieselbe Auswahl wird nicht doppelt abgelegt; dieselbe Adresse auf der anderen Seite schon", () => {
  const a = hinzu([], { seite: "karte", q: "stadtteil=Katernberg", name: "Katernberg" }, 1000);
  const b = hinzu(a.liste, { seite: "karte", q: "?stadtteil=Katernberg", name: "anders" }, 2000);
  assert.equal(b.schon, true);
  assert.equal(b.liste.length, 1);
  assert.equal(b.eintrag.name, "Katernberg");
  const c = hinzu(a.liste, { seite: "auswertung", q: "stadtteil=Katernberg", name: "Katernberg" }, 2000);
  assert.equal(c.schon, false);
  assert.deepEqual(c.liste.map((e) => e.seite), ["auswertung", "karte"], "neueste zuerst");
});

test("gleiche Zeit ergibt verschiedene Kennungen", () => {
  const a = hinzu([], { seite: "karte", q: "a=1", name: "eins" }, 1000), b = hinzu(a.liste, { seite: "karte", q: "a=2", name: "zwei" }, 1000);
  assert.notEqual(b.liste[0].id, b.liste[1].id);
});

test("volle Liste nimmt nichts mehr auf", () => {
  let liste = [];
  for (let i = 0; i < MAX_EINTRAEGE; i++) liste = hinzu(liste, { seite: "karte", q: `n=${i}`, name: `n${i}` }, i).liste;
  const r = hinzu(liste, { seite: "karte", q: "n=neu", name: "neu" }, 9999);
  assert.equal(r.voll, true);
  assert.equal(r.eintrag, null);
  assert.equal(r.liste.length, MAX_EINTRAEGE);
});

test("Umbenennen, Notiz, Löschen und Rückgängig", () => {
  let liste = hinzu([], { seite: "karte", q: "a=1", name: "eins" }, 1).liste;
  liste = hinzu(liste, { seite: "karte", q: "a=2", name: "zwei" }, 2).liste;
  const [zwei, eins] = liste;
  liste = aendere(liste, eins.id, { name: "  Bergleute   in Katernberg " });
  assert.equal(liste[1].name, "Bergleute in Katernberg");
  liste = aendere(liste, eins.id, { name: "   " });
  assert.equal(liste[1].name, "Bergleute in Katernberg", "leerer Name ändert nichts");
  liste = aendere(liste, eins.id, { notiz: "fällt auf" });
  assert.equal(liste[1].notiz, "fällt auf");
  assert.equal(liste[1].name, "Bergleute in Katernberg");
  assert.equal(aendere(liste, eins.id, { name: "x".repeat(200) })[1].name.length, MAX_NAME);
  const ohne = entferne(liste, zwei.id);
  assert.deepEqual(ohne.map((e) => e.id), [eins.id]);
  assert.deepEqual(setzeZurueck(ohne, zwei, 0).map((e) => e.id), [zwei.id, eins.id]);
  assert.equal(setzeZurueck(liste, zwei, 0).length, 2, "schon vorhanden: nichts doppelt");
});

test("Auswahl in Worten und Namensvorschlag", () => {
  const merkmale = [{ k: "stadtteil", titel: "Stadtteil" }, { k: "stellung", titel: "Stellung im Beruf" }, { k: "branche", titel: "Branche" }];
  const text = (m, w) => (m.k === "stellung" ? { arbeiter: "Arbeiter", angestellte: "Angestellte" }[w] : w);
  const zeilen = auswahlZeilen(merkmale, { stadtteil: ["Katernberg"], stellung: ["arbeiter", "angestellte"], branche: [] }, text, [{ text: "Krupp" }]);
  assert.deepEqual(zeilen, ["Suche: Krupp", "Stadtteil: Katernberg", "Stellung im Beruf: Arbeiter, Angestellte"]);
  assert.equal(vorschlagName(zeilen), "Krupp · Katernberg · Arbeiter, Angestellte");
  assert.equal(vorschlagName([]), "Ganze Stadt");
  assert.deepEqual(auswahlZeilen(merkmale, {}, text), []);
});

test("Adresse und Datum eines Eintrags", () => {
  assert.equal(adresse({ seite: "karte", q: "stellung=arbeiter" }), "karte.html?stellung=arbeiter");
  assert.equal(adresse({ seite: "auswertung", q: "" }), "auswertung.html");
  assert.equal(datumText(new Date(2026, 11, 14, 15, 30).getTime()), "14.12.2026");
  assert.equal(datumText(0), "");
});

test("CSV: Kopfzeile, Link je Zeile, Anführungszeichen bei Trennern", () => {
  const liste = hinzu([], { seite: "auswertung", q: "stellung=arbeiter", name: "Arbeiter; Stadt", beschreibung: "Stellung im Beruf: Arbeiter" }, new Date(2026, 11, 14).getTime()).liste;
  const csv = alsCsv(liste, "https://beispiel.example/site/", ";");
  const zeilen = csv.replace("﻿", "").trim().split("\r\n");
  assert.equal(zeilen[0], "name;notiz;seite;auswahl;gespeichert;link");
  assert.equal(zeilen[1], '"Arbeiter; Stadt";;Auswertung;Stellung im Beruf: Arbeiter;14.12.2026;https://beispiel.example/site/auswertung.html?stellung=arbeiter');
});

const basis = "https://beispiel.example/site/";
const probe = () => {
  let l = hinzu([], { seite: "karte", q: "stadtteil=Margaretenhöhe&stellung=beamte&z=14&c=7,51.4", name: 'Beamte; „Margaretenhöhe“, "oben"', beschreibung: "Stadtteil: Margaretenhöhe" }, new Date(2026, 11, 14).getTime()).liste;
  l = aendere(l, l[0].id, { notiz: "=auffällig\nzweite Zeile; mit Trenner" });
  return hinzu(l, { seite: "vergleich", q: "e=a:stellung=arbeiter&n=Arbeiter", name: "Vergleich", beschreibung: "" }, new Date(2026, 11, 15).getTime()).liste;
};
const ohneId = (l) => l.map(({ id, ...e }) => ({ ...e, q: new URLSearchParams(e.q).toString() }));

test("Sichern und Einlesen ergibt dieselbe Liste, mit Komma und Semikolon", () => {
  for (const t of [",", ";"]) {
    const { eintraege, unlesbar } = ausCsv(alsCsv(probe(), basis, t));
    assert.equal(unlesbar, 0);
    const r = nimmAuf([], eintraege);
    assert.equal(r.neu, 2);
    assert.deepEqual(ohneId(r.liste), ohneId(probe()));
    assert.equal(new Set(r.liste.map((e) => e.id)).size, 2);
    assert.deepEqual(pruefe(r.liste), r.liste);           // übersteht das Ablegen im Browser
  }
});
test("Einlesen: Vorhandenes bleibt, leere Notiz wird ergänzt, Abweichendes wird genannt", () => {
  const datei = ausCsv(alsCsv(probe(), basis)).eintraege, alt = probe();
  let r = nimmAuf(alt, datei);
  assert.deepEqual([r.neu, r.schon, r.ergaenzt, r.abweichend.length], [0, 2, 0, 0]);
  const andere = aendere(aendere(alt, alt[0].id, { name: "Umbenannt" }), alt[1].id, { notiz: "" });
  r = nimmAuf(andere, datei);
  assert.equal(r.ergaenzt, 1); assert.match(r.liste[1].notiz, /zweite Zeile/);
  assert.deepEqual(r.abweichend, ["Umbenannt"]); assert.equal(r.liste[0].name, "Umbenannt");
  assert.match(aufnahmeText(r), /Nichts Neues.*Notiz ergänzt.*„Umbenannt“/);
});
test("Einlesen: fremde Datei, fremde Links und volle Liste", () => {
  assert.equal(ausCsv("a;b\n1;2"), null); assert.equal(ausCsv(""), null);
  const r = ausCsv("name;link\nGut;http://localhost:8768/site/karte.html?stellung=beamte\nFremd;https://boese.example/x.html?a=1\nSkript;javascript:alert(1)");
  assert.equal(r.unlesbar, 2); assert.equal(r.eintraege.length, 1); assert.equal(r.eintraege[0].q, "stellung=beamte");
  assert.match(adresse(r.eintraege[0]), /^karte\.html\?/);
  const voll = Array.from({ length: MAX_EINTRAEGE }, (_, i) => ({ id: `x${i}`, seite: "karte", q: `s=person:${i}`, name: "n", notiz: "", beschreibung: "", zeit: 0 }));
  const v = nimmAuf(voll, r.eintraege); assert.equal(v.zuViel, 1); assert.equal(v.liste.length, MAX_EINTRAEGE);
});
test("Einlesen: von Excel in Windows-1252 neu gespeichert", () => {
  const bytes = Uint8Array.from("name;link\r\nH\u00e4user;karte.html?stellung=beamte\r\n", (c) => c.charCodeAt(0));
  assert.equal(ausCsv(textAusDatei(bytes.buffer)).eintraege[0].name, "Häuser");
  assert.deepEqual(csvZeilen('a,b\n"x ""y""\nz",2'), [["a", "b"], ['x "y"\nz', "2"]]);
});
test("Einlesen: früh gesicherte Listen nennen noch den Arbeitsnamen karte-neu.html", () => {
  const r = ausCsv("name;link\nAlt;http://localhost:8768/site/karte-neu.html?stellung=beamte");
  assert.equal(adresse(r.eintraege[0]), "karte.html?stellung=beamte");
});
