import test from "node:test";
import assert from "node:assert/strict";
import { STANDARD, liesZustand, schreibeZustand, zustandGleich } from "../js/zustand.js";

test("leerer Query ergibt Standard", () => {
  assert.deepEqual(liesZustand(""), STANDARD);
  assert.deepEqual(liesZustand("?"), STANDARD);
});

test("Parameter werden gelesen und getippt", () => {
  const z = liesZustand("?q=Sepeur&ebene=I,II&praez=haus&plan=0.5&zechen=1&z=15.2&c=7.06,51.49&id=abc&karte=liberty");
  assert.equal(z.q, "Sepeur");
  assert.deepEqual(z.ebene, ["I", "II"]);
  assert.deepEqual(z.praez, ["haus"]);
  assert.equal(z.plan, 0.5);
  assert.equal(z.zechen, 1);
  assert.equal(z.z, 15.2);
  assert.deepEqual(z.c, [7.06, 51.49]);
  assert.equal(z.id, "abc");
  assert.equal(z.karte, "liberty");
});

test("ungültige Werte fallen auf Standard zurück", () => {
  const z = liesZustand("?ebene=X,I&karte=bunt&plan=7&c=a,b&z=abc");
  assert.deepEqual(z.ebene, ["I"]);
  assert.equal(z.karte, "positron");
  assert.equal(z.plan, 1);
  assert.equal(z.c, null);
  assert.equal(z.z, null);
});

test("leeres z ergibt null statt 0", () => {
  assert.equal(liesZustand("?z=").z, null);
});

test("schreibeZustand lässt Standardwerte weg und sortiert", () => {
  assert.equal(schreibeZustand(STANDARD), "");
  const s = schreibeZustand({ ...STANDARD, q: "Grenzstr. Katernberg", ebene: ["I"], c: [7.06, 51.49], z: 15 });
  assert.equal(s, "c=7.06,51.49&ebene=I&q=Grenzstr.+Katernberg&z=15");
  assert.deepEqual(liesZustand("?" + s), { ...STANDARD, q: "Grenzstr. Katernberg", ebene: ["I"], c: [7.06, 51.49], z: 15 });
});

test("zustandGleich vergleicht tief", () => {
  assert.ok(zustandGleich(liesZustand("?ebene=I,II"), { ...STANDARD, ebene: ["I", "II"] }));
  assert.ok(!zustandGleich(STANDARD, { ...STANDARD, q: "x" }));
});

import { MAX_VERGLEICH, schluesselliste, schluessel } from "../js/zustand.js";

test("vergleich: typisierte Schlüssel, |-Liste, Dubletten, Kappung auf fünf, unbekannter Typ fällt weg", () => {
  assert.deepEqual(liesZustand("?vergleich=eig:Fried.+Krupp+AG").vergleich, ["eig:Fried. Krupp AG"]);
  assert.deepEqual(liesZustand("?vergleich=eig:Fried.+Krupp+AG|norm:B+21112-100").vergleich, ["eig:Fried. Krupp AG", "norm:B 21112-100"]);
  assert.deepEqual(liesZustand("?vergleich=eig:A|eig:A|eig:B|eig:C|eig:D|eig:E|eig:F").vergleich, ["eig:A", "eig:B", "eig:C", "eig:D", "eig:E"]);
  assert.deepEqual(liesZustand("?vergleich=rub:X|quatsch|eig:|+").vergleich, ["rub:X"]);   // rub: = Gewerberubrik (Teil III)
  assert.equal(MAX_VERGLEICH, 5);
  assert.deepEqual(schluesselliste(["norm:B 1", " norm:B 1 ", "eig:x"]), ["norm:B 1", "eig:x"]);
  assert.deepEqual(schluesselliste(null), []);
  assert.deepEqual(schluessel("norm:B 21112-100"), { typ: "norm", wert: "B 21112-100" });
  assert.deepEqual(schluessel("eig:Fa. Müller: Söhne"), { typ: "eig", wert: "Fa. Müller: Söhne" });   // nur der erste Doppelpunkt trennt
});

test("alte URL-Parameter eigentuemer= und ohdab= werden zu vergleich migriert und nie mehr geschrieben (Review Focus 1)", () => {
  const z = liesZustand("?eigentuemer=Fried.+Krupp+AG|Stadt+Essen&ohdab=B+21112-100");
  assert.deepEqual(z.vergleich, ["eig:Fried. Krupp AG", "eig:Stadt Essen", "norm:B 21112-100"]);
  assert.equal(z.eigentuemer, undefined); assert.equal(z.ohdab, undefined);
  assert.equal(schreibeZustand(z), "vergleich=eig:Fried.+Krupp+AG|eig:Stadt+Essen|norm:B+21112-100");
  assert.deepEqual(liesZustand("?" + schreibeZustand(z)).vergleich, z.vergleich);
  // vergleich= hat Vorrang vor den alten Parametern
  assert.deepEqual(liesZustand("?vergleich=eig:A&eigentuemer=B").vergleich, ["eig:A"]);
  assert.equal(schreibeZustand(STANDARD), "");
});

test("ansicht wird roh durchgereicht", () => {
  const z = liesZustand("?ansicht=eyJkYXRlbiI6ImJlc2l0eiJ9");
  assert.equal(z.ansicht, "eyJkYXRlbiI6ImJlc2l0eiJ9");
  assert.equal(schreibeZustand(z), "ansicht=eyJkYXRlbiI6ImJlc2l0eiJ9");
  assert.equal(liesZustand("").ansicht, "");
});

test("plan mit zwei Nachkommastellen wird gelesen und unverändert geschrieben", () => {
  const z = liesZustand("?plan=0.35");
  assert.equal(z.plan, 0.35);
  assert.equal(schreibeZustand(z), "plan=0.35");
});

test("klassen: Komma-Liste oder 'keine', Standard leer, Rundreise", () => {
  assert.equal(STANDARD.klassen, "");
  assert.equal(liesZustand("?thema=bergbau&klassen=leitung,aufsicht").klassen, "leitung,aufsicht");
  assert.equal(liesZustand("?klassen=keine").klassen, "keine");
  assert.equal(liesZustand("").klassen, "");
  assert.equal(schreibeZustand({ ...STANDARD, thema: "bergbau", klassen: "leitung" }), "klassen=leitung&thema=bergbau");
});


test("Koordinaten und Zoom außerhalb des gültigen Bereichs fallen auf Standard zurück", () => {
  // Breite 1000 würde MapLibre im Konstruktor werfen — die Karte bliebe tot
  assert.equal(liesZustand("?c=7,1000").c, null);
  assert.equal(liesZustand("?c=1e400,51").c, null);
  assert.equal(liesZustand("?c=200,51").c, null);
  assert.deepEqual(liesZustand("?c=7.01,51.45").c, [7.01, 51.45]);
  assert.equal(liesZustand("?z=Infinity").z, null);
  assert.equal(liesZustand("?z=99").z, 18);
  assert.equal(liesZustand("?z=-3").z, 9);
  assert.equal(liesZustand("?z=12.5").z, 12.5);
});

test("startStufe: Handy bei Suche/Vergleich/Beruf/Thema/Haus halb, sonst griff; Laptop immer halb (B58)", async () => {
  const { startStufe, liesZustand } = await import("../js/zustand.js");
  assert.equal(startStufe(liesZustand(""), true), "griff");
  for (const q of ["q=M%C3%BCller", "thema=bergbau", "beruf=Bergm.", "vergleich=eig:Krupp", "eigentuemer=Krupp", "id=abc", "stadtteil=R%C3%BCttenscheid", "ansicht=abc"]) assert.equal(startStufe(liesZustand("?" + q), true), "halb", q);
  assert.equal(startStufe(liesZustand(""), false), "halb");
});

test("vorschlagZustand: Startseiten-Vorschläge führen wie auf der Karte zu Vergleich, Beruf, Haus oder Straße (B08)", async () => {
  const { vorschlagZustand } = await import("../js/zustand.js");
  assert.equal(vorschlagZustand({ art: "rubrik", name: "Baugeschäft" }), "vergleich=rub:Baugesch%C3%A4ft");
  assert.equal(vorschlagZustand({ art: "eigentuemer", name: "Fried. Krupp AG" }), "vergleich=eig:Fried.+Krupp+AG");
  assert.equal(vorschlagZustand({ art: "ohdab", name: "Bergmann", ohdab: "B 21112-100" }), "vergleich=norm:B+21112-100");
  assert.equal(vorschlagZustand({ art: "beruf", beruf: "Bergm." }), "beruf=Bergm.");
  assert.equal(vorschlagZustand({ art: "person", text: "Muceika, Michael", adressId: "a1", eintragId: "7" }), "id=a1.7&q=Muceika,+Michael");
});

test("vorschlaege (B35): nur „aus“ wird gelesen und geschrieben", () => {
  assert.equal(liesZustand("?thema=berufe&vorschlaege=aus").vorschlaege, "aus");
  assert.equal(liesZustand("?vorschlaege=x").vorschlaege, "");
  assert.equal(schreibeZustand({ ...STANDARD, thema: "berufe", vorschlaege: "aus" }), "thema=berufe&vorschlaege=aus");
});

test("stapel= (B16): Liste eines Kartenpunkts in der URL; nur Adress-IDs, „a:“ übergangen; Handy startet halb", async () => {
  const { startStufe } = await import("../js/zustand.js");
  assert.equal(STANDARD.stapel, "");
  assert.equal(liesZustand("?stapel=3c7d08e468d6").stapel, "3c7d08e468d6");
  assert.equal(liesZustand("?stapel=a:3c7d08e468d6").stapel, "3c7d08e468d6");
  for (const kaputt of ["<script>", "3c7d 08", "", "xyz"]) assert.equal(liesZustand("?stapel=" + encodeURIComponent(kaputt)).stapel, "", kaputt);
  assert.equal(schreibeZustand({ ...STANDARD, stapel: "3c7d08e468d6" }), "stapel=3c7d08e468d6");
  assert.equal(schreibeZustand({ ...STANDARD, stapel: "3c7d08e468d6", id: "abc123" }), "id=abc123&stapel=3c7d08e468d6");   // Haus aus der Liste
  assert.equal(startStufe(liesZustand("?stapel=3c7d08e468d6"), true), "halb");
});
