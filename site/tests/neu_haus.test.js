import test from "node:test";
import assert from "node:assert/strict";
import { hausHtml, eintragHtml, abgeleitetHtml, fundstellen } from "../js/neu_haus.js";
import { legeZusatz, adresseVon, adressZeile } from "../js/neu_haustabelle.js";
import { hjKasten } from "../js/neu_leiste.js";

const eig = { id: "x", stufe: "haus", strasse_heute: "Matthias-Erzberger-Straße", hausnr: "81", stadtteil: "Schonnebeck", historisch: "Von-Epp-Straße 81, Schonnebeck", besitz: "bergbau", besitz_quelle: "eintrag", besitz_spanne: "" };
const e = { id: "7", teil: "I", seite: "I-700", name: "Wieseler", vorname: "Anton", beruf: "Bergm.", stand: "", etage: "II", beruf_norm: "Bergmann", ohdab: "B 1", niveau: "fachlich", status: "invalide", stellung: "arbeiter", stellung_quelle: "vorschlag", flags: ["mehrdeutig"] };

test("Eintrag: erst die Buchzeile mit Seite, dann abgesetzt die Einordnung", () => {
  const h = eintragHtml(e, eig, { faksimile: { "I-700": 722 } });
  const buch = h.indexOf("Wieseler, Anton, Bergm."), seite = h.indexOf("Seite I-700"), ein = h.indexOf("Einordnung des Projekts");
  assert.ok(buch >= 0 && buch < seite && seite < ein);
  assert.ok(h.indexOf("Arbeiter") > ein && h.indexOf("Invalide") > ein && h.indexOf("mehrdeutig") > ein && h.includes("Vorschlag"));
  assert.match(h, /Bergm\.<\/b>, Von-Epp-Straße 81, Schonnebeck <span class="etage">II/);
  assert.doesNotMatch(eintragHtml({ id: "8", teil: "I", seite: "I-1", name: "Meier" }, eig), /Einordnung/);
});
test("Eigentümer aus der Hausnummernspanne: eigener Abschnitt mit Herkunft und Seite; ohne Seite steht die Lücke da", () => {
  const s = { ...eig, besitz_quelle: "spanne", besitz_spanne: "Hermannstr. 50–60 · Gewerkschaft Viktoria Mathias" };
  const h = hausHtml(s, [e], { belege: { [s.besitz_spanne]: ["II-150"] }, faksimile: { "II-150": 900 } });
  assert.match(h, /<h3 id="abgeleitet">Eigentümer<\/h3>/); assert.match(h, /Gewerkschaft Viktoria Mathias/);
  assert.match(h, /die Hausnummern <b>Hermannstr\. 50–60<\/b> genannt, nicht eigens für dieses Haus/); assert.match(h, /Seite II-150 · <a/);
  assert.match(h, /data-teil="II"/);
  assert.match(abgeleitetHtml(s, {}), /Buchseite nicht ermittelt/);
  assert.equal(abgeleitetHtml(eig, {}), "");
  assert.doesNotMatch(hausHtml(s, [e], { reiter: "I" }), /id="abgeleitet"/);
});
test("Fundstellen: ein Name darf selbst einen Strich enthalten", () => {
  assert.deepEqual(fundstellen("Baumstr. 4 · Meier | Müller | Baumstr. 4, Kray · Schulz"), [{ ort: "Baumstr. 4", name: "Meier | Müller" }, { ort: "Baumstr. 4, Kray", name: "Schulz" }]);
});
test("Info-Zeichen nur bei hausgenauer Verortung", () => {
  assert.match(hausHtml(eig, [e]), /<details class="info">.*nicht geprüft/);
  assert.doesNotMatch(hausHtml({ ...eig, stufe: "strasse" }, [e]), /class="info"/);
});

const T = () => ({ n: 3, adresse: ["Matthias-Erzberger-Straße 81", "Meersternweg 26", "Dechenstraße 10"], rang: null, code: { stadtteil: { werte: ["", "Schonnebeck"], nr: [1, 1, 0] }, besitz: { werte: ["", "bergbau"], nr: [1, 0, 0] } } });
test("Adresse von 1936 zuerst, die heutige als Zusatz", () => {
  const t = legeZusatz(T(), { n: 3, adresse_1936: { 0: "Von-Epp-Straße 81", 1: "Kirchstr. 28" }, eigentuemer: [["Krupp", "industrie", [0, 2]]], belege: {} });
  assert.equal(adressZeile(t, 0), "Von-Epp-Straße 81, Schonnebeck · heute Matthias-Erzberger-Straße");
  assert.equal(adresseVon(t, 1).heute, "Meersternweg 26");                       // andere Nummer: ganze Adresse
  assert.deepEqual(adresseVon(t, 2), { text: "Dechenstraße 10", heute: "" });
  assert.deepEqual([...t.rang], [2, 1, 0]);                                       // geordnet wie angezeigt
  assert.deepEqual([...t.code.besitz.einzel.haeuser[0]], [0, 2]);
  assert.equal(adressZeile(legeZusatz(T(), null), 0), "Matthias-Erzberger-Straße 81, Schonnebeck");
  assert.throws(() => legeZusatz(T(), { n: 4, adresse_1936: {}, eigentuemer: [] }));
});
test("Kasten zur Lücke H–J nennt die Folge für die Treffer und führt zum Faksimile", () => {
  const nur = hjKasten({ marken: [{ personen: [{ teil: "II" }] }], hjBild: "https://x/208/" });
  assert.match(nur, /nur aus dem Eigentümer- und dem Gewerbeverzeichnis/); assert.match(nur, /href="https:\/\/x\/208\/"/);
  assert.match(hjKasten({ marken: [{ personen: [{ teil: "I" }, { teil: "II" }] }] }), /fast nur/);
  assert.match(hjKasten({ marken: [{ personen: [] }] }), /kann trotzdem im Buch stehen/);
});
