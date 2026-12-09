import test from "node:test";
import assert from "node:assert/strict";
import { popupHtml, popupZeile, hausHtml, faksimileUrl, praezisionText, esc, trefferzeileHtml } from "../js/popup.js";

const EIG = { id: "a1", stufe: "strasse", strasse_heute: "Lattenkamp", hausnr: "25", stadtteil: "Katernberg",
              historisch: "Grenzstr. 25, Katernberg", n_I: 2, n_II: 1, n_III: 0, nummer_unsicher: "nein" };
const E = [
  { id: "1", teil: "I", seite: "I-551", name: "Sepeur", vorname: "Wilh.", beruf: "Bergm.", etage: "Erdg.", stand: "", flags: [], merkmale: [] },
  { id: "2", teil: "I", seite: "I-402", name: "Kowalski", vorname: "Jos.", beruf: "Hauer", etage: "", stand: "Wwe.", flags: ["nummer_unsicher"], merkmale: [] },
  { id: "3", teil: "II", seite: "II-088", name: "Zeche Zollverein", vorname: "", beruf: "", etage: "", stand: "", eigentuemer: "Eigentümer", flags: [], merkmale: [] },
];

test("esc entschärft HTML", () => {
  assert.equal(esc("<b>&\"'"), "&lt;b&gt;&amp;&quot;&#39;");
});

test("hausHtml nennt die Herkunft einer Besitzklasse aus einer Hausnummernspanne", () => {
  const h = hausHtml({ ...EIG, besitz: "kirche_stiftung", besitz_quelle: "spanne", besitz_spanne: "Sommerburgstr. 2–84 · Frau-Margarete-Krupp-Stiftung" }, E);
  assert.match(h, /Hausnummernspanne\): Sommerburgstr\. 2–84 · Frau-Margarete-Krupp-Stiftung · /);
  assert.match(hausHtml({ ...EIG, besitz: "industrie", besitz_quelle: "nummer", besitz_spanne: "Grenzstraße 20 · Fried. Krupp A.G." }, E), /gleiche Hausnummer, andere Schreibung\): Grenzstraße 20 · Fried\. Krupp A\.G\. · /);
  assert.doesNotMatch(hausHtml({ ...EIG, besitz: "industrie", besitz_quelle: "eintrag", besitz_spanne: "" }, E), /Eigentümer laut Adressbuch/);
});

test("hausHtml nennt bei Regel-Klassifikation die Regel statt eines Namens", () => {
  const e = [{ id: "9", teil: "II", seite: "II-1", name: "Schmidt", vorname: "W.", firma: "", eigentuemer: "Eigentümer", eigentuemer_kanon: "", kategorie: "privatperson", pruefung: "regel", flags: [], merkmale: [] }];
  const h = hausHtml(EIG, e);
  assert.match(h, /Zugeordnet<\/span> Privatperson.* \(Regel: Person ohne Firmenname → Privatperson, keine Handprüfung\)/);
});

test("hausHtml gruppiert nach Teil und verlinkt das Faksimile über die Bildnummer", () => {
  const h = hausHtml(EIG, E, { "I-551": 573 });
  assert.match(h, /Einwohner \(2\)/);
  assert.match(h, /Eigentümer \(1\)/);
  assert.match(h, /id="e-1"/);
  assert.match(h, /Seite I-551/);
  assert.match(h, /digibib\.genealogy\.net\/viewer\/image\/857439804_1936\/573\//);
  assert.match(h, /Seite I-402 · <span class="kein-bild">im Digitalisat nicht vorhanden/);
  assert.match(h, /Hausnummer unsicher/);
  // Namenszeile der Hausansicht ohne Beruf/Stand (stehen als Felder darunter)
  assert.match(h, /<div class="ename"><b>Kowalski, Jos\.<\/b><\/div>/);
  assert.match(h, /<span class="k">Stand<\/span> Wwe\./);
});

test("praezisionText und faksimileUrl", () => {
  assert.equal(praezisionText("haus"), "hausgenau verortet (heutige Hausnummer auf heutiger Karte)");
  assert.equal(faksimileUrl(355), "https://www.digibib.genealogy.net/viewer/image/857439804_1936/355/");
  assert.equal(faksimileUrl(undefined), null);
});

test("praezisionText unbekannt", () => {
  assert.equal(praezisionText("unbekannt"), "Präzision unbekannt (Daten nicht geladen)");
});

test("trefferzeileHtml: mit href ein Link auf die Hausansicht, sonst ein Knopf (B59)", () => {
  const h = trefferzeileHtml({ adressId: "a1", eintragId: "e2", titel: "Müller, A.", untertitel: "Bergm.", stufe: "haus", href: "karte.html?q=M%C3%BCller&id=a1.e2" });
  assert.equal(h, `<a href="karte.html?q=M%C3%BCller&amp;id=a1.e2" class="treffer" data-adresse="a1" data-eintrag="e2"><b>Müller, A.</b> <small>Bergm.</small></a>`);
  assert.match(trefferzeileHtml({ adressId: "a1", titel: "x", untertitel: "y", stufe: "haus" }), /^<button type="button" class="treffer" data-adresse="a1"><b>x<\/b> <small>y<\/small><\/button>$/);
});

test("popupZeile: ohne Namen kein leerer Knopf (B59)", () => {
  assert.equal(popupZeile({ id: "x", teil: "I", name: "", vorname: "", firma: "", beruf: "" }), `<div class="z" data-eintrag="x"><b></b></div>`);
});

test("trefferzeileHtml zeigt Kennzeichnung für unbekannte Präzision", () => {
  const h = trefferzeileHtml({ adressId: "a1", titel: "x", untertitel: "y", stufe: "unbekannt" });
  assert.match(h, /Präzision unbekannt/);
});

test("Hausansicht zeigt geprüften Eigentümer mit Kategorie, sonst nur Buchschreibung", () => {
  const eig = { id: "a1", stufe: "haus", strasse_heute: "Lattenkamp", hausnr: "25", stadtteil: "Katernberg", historisch: "Grenzstr. 25", n_I: 0, n_II: 2, n_III: 0 };
  const e = [{ id: "1", teil: "II", seite: "II-1", name: "", vorname: "", firma: "Fried. Krupp A.G.", eigentuemer: "Eigentümer", eigentuemer_kanon: "Fried. Krupp AG", kategorie: "industrie", flags: [], merkmale: [] },
             { id: "2", teil: "II", seite: "II-1", name: "", vorname: "", firma: "Bauverein GmbH", eigentuemer: "Eigentümer", eigentuemer_kanon: "", kategorie: "", flags: [], merkmale: [] }];
  const h = hausHtml(eig, e);
  assert.match(h, /Zugeordnet<\/span> <button class="eiglink" data-schluessel="eig:Fried\. Krupp AG">Fried\. Krupp AG<\/button> · Industrie/);
  assert.match(h, /Firma<\/span> Fried\. Krupp A\.G\./);
  assert.equal((h.match(/Zugeordnet/g) || []).length, 1);
});

test("Hausansicht zeigt die Berufszuordnung mit Niveau und Status", () => {
  const h = hausHtml(EIG, [{ id: "9", teil: "I", seite: "I-1", name: "A", vorname: "", beruf: "Bergm. i. R.", beruf_norm: "Bergmann", ohdab: "B 21112-100", niveau: "fachlich", status: "ruhestand", etage: "", stand: "", flags: [], merkmale: [] }]);
  assert.match(h, /Bergm\. i\. R\. → <button class="eiglink" data-schluessel="norm:B 21112-100">Bergmann<\/button> · Fachliche Tätigkeit · Ruhestand/);
  const u = hausHtml(EIG, [{ id: "9", teil: "I", seite: "I-1", name: "A", vorname: "", beruf: "Kfm.", etage: "", stand: "", flags: [], merkmale: [] }]);
  assert.match(u, /<span class="k">Beruf<\/span> Kfm\.<\/div>/);
});

test("popupHtml zeigt bei geprüfter Zuordnung nur die Norm, ohne Rohtext, Niveau und Status", () => {
  const eintraege = [{ id: "9", teil: "I", seite: "I-1", name: "Sepeur", vorname: "Wilh.", beruf: "Bergm.",
    beruf_norm: "Bergmann", ohdab: "B 21112-100", niveau: "fachlich", status: "ruhestand", etage: "", stand: "", flags: [], merkmale: [] }];
  const h = popupHtml(EIG, eintraege, true);
  assert.match(h, /· <button class="eiglink" data-schluessel="norm:B 21112-100">Bergmann<\/button></);
  assert.doesNotMatch(h, /Bergm\.|→|Fachliche Tätigkeit|Ruhestand/);
});

const VIELE = [
  ...[1, 2, 3, 4, 5].map((i) => ({ id: `i${i}`, teil: "I", seite: "I-1", name: `Person${i}`, vorname: "A.", beruf: "Bergm.", beruf_norm: "Bergmann", etage: "", stand: "", flags: [], merkmale: [] })),
  { id: "e1", teil: "II", seite: "II-1", name: "", vorname: "", firma: "Fried. Krupp A.-G.", eigentuemer: "Eigentümer", eigentuemer_kanon: "Fried. Krupp AG", kategorie: "industrie", pruefung: "hand", flags: [], merkmale: [] },
  ...[1, 2, 3, 4, 5].map((i) => ({ id: `g${i}`, teil: "III", seite: "III-1", name: "Vößing", vorname: "W.", firma: `Firma ${i}`, rubrik: "Schneiderin", flags: [], merkmale: [] })),
];

test("popupHtml: Kopf mit Adresse, Buchadresse, Kennzeile; Teile in fester Reihenfolge", () => {
  const h = popupHtml({ ...EIG, stufe: "haus" }, VIELE, false);
  assert.match(h, /<div class="popup-kopf"><b>Lattenkamp 25, Katernberg<\/b><div class="hist">Grenzstr\. 25, Katernberg im Adressbuch<\/div>/);
  assert.match(h, /<div class="kennzeile">2 Einwohner · 1 Eigentümer<\/div>/);   // hausgenau: kein Präzisionstext
  assert.doesNotMatch(h, /hausgenau verortet/);
  const iE = h.indexOf("<h4>Einwohner · 5</h4>"), iG = h.indexOf("<h4>Eigentümer</h4>"), iW = h.indexOf("<h4>Gewerbe · 5</h4>");
  assert.ok(iE > 0 && iG > iE && iW > iG, "Reihenfolge I, II, III; Zahl nur bei > 1");
  assert.match(h, /<button type="button" class="pmehr" data-mehr="1">Haus im Detail ›<\/button>$/);
});

test("popupHtml: Kennzeile nennt die Präzision, wenn nicht hausgenau", () => {
  assert.match(popupHtml(EIG, E, false), /<div class="kennzeile"><span class="praez-strasse">nur straßengenau<\/span> · 2 Einwohner · 1 Eigentümer<\/div>/);
  assert.match(popupHtml({ ...EIG, stufe: "stadtplan" }, E, false), /praez-stadtplan">Punkt vom Stadtplan 1935</);
});

test("popupHtml: Kennzeile bei unbekannter Präzision", () => {
  assert.match(popupHtml({ ...EIG, stufe: "unbekannt" }, E, false), /praez-unbekannt">Präzision unbekannt</);
});

test("popupHtml: Kappung je Teil, Laptop 4 und Handy 2", () => {
  const h = popupHtml(EIG, VIELE, false);
  assert.equal((h.match(/data-eintrag="i/g) || []).length, 4);
  assert.equal((h.match(/data-eintrag="g/g) || []).length, 4);
  assert.equal((h.match(/und 1 weitere Zeile</g) || []).length, 2);
  const k = popupHtml(EIG, VIELE, true);
  assert.equal((k.match(/data-eintrag="i/g) || []).length, 2);
  assert.match(k, /und 3 weitere Zeilen</);
  assert.doesNotMatch(popupHtml(EIG, E, false), /weitere/);   // nichts gekappt
});

test("popupZeile: Einwohner nur mit Norm, sonst Buchschreibung kursiv mit Tooltip; Stand bleibt", () => {
  assert.equal(popupZeile(VIELE[0]), `<div class="z" data-eintrag="i1"><b><button type="button" class="zname" title="Eintrag in der Hausansicht zeigen">Person1, A.</button></b> <span class="n">· Bergmann</span></div>`);
  assert.match(popupZeile(E[0]), /<b><button [^>]+>Sepeur, Wilh\.<\/button><\/b> <span class="n">· <i title="Schreibung im Adressbuch, Beruf noch nicht zugeordnet">Bergm\.<\/i><\/span>/);
  assert.match(popupZeile(E[1]), /<i title="[^"]+">Hauer<\/i>, Wwe\.<\/span>/);
  assert.doesNotMatch(popupZeile(VIELE[0]), /→|Erdg\./);
});

test("popupZeile: Eigentümer mit Kanon und Klasse, per Regel mit Vermerk; Gewerbe mit Firma und Rubrik", () => {
  assert.equal(popupZeile(VIELE[5]), `<div class="z" data-eintrag="e1"><b><button class="eiglink" data-schluessel="eig:Fried. Krupp AG">Fried. Krupp AG</button></b> <span class="n">· Industrie</span></div>`);
  const regel = { id: "r", teil: "II", name: "Schmidt", vorname: "W.", firma: "", eigentuemer_kanon: "", kategorie: "privatperson", pruefung: "regel" };
  assert.match(popupZeile(regel), /<b><button [^>]+>Schmidt, W\.<\/button><\/b> <span class="n">· Privatperson \(Regel\)<\/span>/);
  assert.equal(popupZeile(VIELE[6]), `<div class="z" data-eintrag="g1"><b><button type="button" class="zname" title="Eintrag in der Hausansicht zeigen">Firma 1</button></b> <span class="n">· <button class="eiglink" data-schluessel="rub:Schneiderin">Schneiderin</button></span></div>`);
  assert.equal(popupZeile({ id: "g0", teil: "III", name: "Meier", vorname: "K.", firma: "", rubrik: "" }), `<div class="z" data-eintrag="g0"><b><button type="button" class="zname" title="Eintrag in der Hausansicht zeigen">Meier, K.</button></b></div>`);
  // Das Firmenfeld in Teil III endet im Datenpaket auf „, Rubrik“ — der Zusatz darf sie nicht doppeln.
  assert.equal(popupZeile({ id: "g9", teil: "III", name: "", vorname: "", firma: "Karl Autenrieth, Kunstgewerbe", rubrik: "Kunstgewerbe" }), `<div class="z" data-eintrag="g9"><b><button type="button" class="zname" title="Eintrag in der Hausansicht zeigen">Karl Autenrieth</button></b> <span class="n">· <button class="eiglink" data-schluessel="rub:Kunstgewerbe">Kunstgewerbe</button></span></div>`);
});

test("popupZeile: Teil-I-Eintrag ohne Namen nimmt die Firma", () => {
  assert.match(popupZeile({ id: "v", teil: "I", name: "", vorname: "", firma: "Turnverein 1877", beruf: "", beruf_norm: "" }), /<b><button [^>]+>Turnverein 1877<\/button><\/b><\/div>/);
});

test("popupHtml: eine oder zwei Ebenen heben ihre Teile hervor, drei nicht", () => {
  const eine = popupHtml(EIG, VIELE, false, ["III"]);
  assert.match(eine, /<div class="teil hervor" style="--f:#c2410c"><h4>Gewerbe · 5<\/h4>/);
  assert.match(eine, /<div class="teil"><h4>Einwohner · 5<\/h4>/);
  assert.equal((eine.match(/class="teil hervor"/g) || []).length, 1);
  const zwei = popupHtml(EIG, VIELE, false, ["I", "II"]);
  assert.equal((zwei.match(/class="teil hervor"/g) || []).length, 2);
  assert.match(zwei, /--f:#1d4ed8"><h4>Einwohner/); assert.match(zwei, /--f:#ca8a04"><h4>Eigentümer/);
  assert.doesNotMatch(popupHtml(EIG, VIELE, false, ["I", "II", "III"]), /hervor/);
  assert.doesNotMatch(popupHtml(EIG, VIELE, false), /hervor/);
});

test("popupHtml: leere Ebenenliste hebt nichts hervor", () => {
  assert.doesNotMatch(popupHtml(EIG, VIELE, false, []), /hervor/);
});

test("hausHtml: Reiter je vorhandenem Teil plus „Alle“, aktiver Reiter filtert die Gruppen", () => {
  const alle = hausHtml(EIG, VIELE, null, "alle");
  assert.match(alle, /<div class="reiter"><button data-teil="alle" aria-pressed="true">Alle 11<\/button><button data-teil="I" aria-pressed="false">Einwohner 5<\/button><button data-teil="II" aria-pressed="false">Eigentümer 1<\/button><button data-teil="III" aria-pressed="false">Gewerbe 5<\/button><\/div>/);
  assert.match(alle, /<h3>Einwohner \(5\)<\/h3>/); assert.match(alle, /<h3>Gewerbe \(5\)<\/h3>/);
  const nurG = hausHtml(EIG, VIELE, null, "III");
  assert.match(nurG, /data-teil="III" aria-pressed="true"/);
  assert.doesNotMatch(nurG, /<h3>Einwohner|<h3>Eigentümer|id="e-i1"/);
  assert.match(nurG, /id="e-g5"/);   // im Reiter keine Kappung
});

test("hausHtml: ohne Reiterangabe „Alle“; bei nur einem Teil keine Reiterzeile", () => {
  assert.match(hausHtml(EIG, VIELE), /data-teil="alle" aria-pressed="true"/);
  const einTeil = hausHtml(EIG, VIELE.filter((e) => e.teil === "I"));
  assert.doesNotMatch(einTeil, /class="reiter"/);
  assert.match(einTeil, /<h3>Einwohner \(5\)<\/h3>/);
  // Reiter auf einen Teil ohne Einträge fällt auf „Alle“ zurück
  assert.match(hausHtml(EIG, VIELE.filter((e) => e.teil !== "III"), null, "III"), /data-teil="alle" aria-pressed="true"/);
});

test("trefferzeileHtml: Farbpunkt und Ring-Klasse bei Gruppen", () => {
  const h = trefferzeileHtml({ adressId: "a1", titel: "x", untertitel: "y", stufe: "haus", farbe: "#dc2626", mehrfach: true });
  assert.match(h, /^<button type="button" class="treffer mehrfach" data-adresse="a1"><span class="punkt" style="background:#dc2626"><\/span><b>x<\/b>/);
  assert.doesNotMatch(trefferzeileHtml({ adressId: "a1", titel: "x", untertitel: "y", stufe: "haus" }), /punkt|mehrfach/);
  // Buchteil und Präzision durch Leerzeichen getrennt (Name des Links für Screenreader, B59)
  assert.match(trefferzeileHtml({ adressId: "a1", titel: "x", untertitel: "Altendorfer Straße 8", stufe: "strasse", teil: "II" }), /Eigentümer<\/span> <span class="kenn">nur Straße<\/span> <small>Altendorfer Straße 8<\/small>/);
});

test("Eigentümer-Knopf: nur bei geprüftem Eigentümer (eigentuemer_kanon), im Popup und in der Hausansicht", () => {
  const knopf = `<button class="eiglink" data-schluessel="eig:Fried. Krupp AG">Fried. Krupp AG</button>`;
  assert.equal(popupZeile(VIELE[5]), `<div class="z" data-eintrag="e1"><b>${knopf}</b> <span class="n">· Industrie</span></div>`);
  const eig = { id: "a1", stufe: "haus", strasse_heute: "Lattenkamp", hausnr: "25", stadtteil: "Katernberg", historisch: "Grenzstr. 25", n_I: 0, n_II: 2, n_III: 0 };
  const e = [{ id: "1", teil: "II", seite: "II-1", name: "", vorname: "", firma: "Fried. Krupp A.G.", eigentuemer: "Eigentümer", eigentuemer_kanon: "Fried. Krupp AG", kategorie: "industrie", flags: [], merkmale: [] },
             { id: "2", teil: "II", seite: "II-1", name: "", vorname: "", firma: "Bauverein GmbH", eigentuemer: "Eigentümer", eigentuemer_kanon: "", kategorie: "", flags: [], merkmale: [] }];
  const h = hausHtml(eig, e);
  assert.ok(h.includes(`Zugeordnet</span> ${knopf} · Industrie`), h);
  assert.equal((h.match(/eiglink/g) || []).length, 1);
});

test("popupZeile und eintragHtml: Beruf mit Norm ist ein Vergleichsknopf norm:<ohdab>; ohne Norm kursiver Rohtext ohne Knopf", () => {
  const e = { id: "1", teil: "I", seite: "I-1", name: "Sepeur", vorname: "W.", beruf: "Bergm.", beruf_norm: "Bergmann", ohdab: "B 21112-100", niveau: "fachlich", stellung: "arbeiter", stellung_quelle: "vorschlag", etage: "", stand: "", flags: [], merkmale: [] };
  assert.match(popupZeile(e), /<span class="n">· <button class="eiglink" data-schluessel="norm:B 21112-100">Bergmann<\/button><\/span>/);
  assert.doesNotMatch(popupZeile(E[0]), /data-schluessel/);
  const h = hausHtml(EIG, [e]);
  assert.match(h, /<span class="k">Beruf<\/span> Bergm\. → <button class="eiglink" data-schluessel="norm:B 21112-100">Bergmann<\/button> · Fachliche Tätigkeit/);
  assert.match(h, /<span class="k">Stellung<\/span> Arbeiter \(Vorschlag der Automatik, nicht handgeprüft\)/);
  assert.match(hausHtml(EIG, [{ ...e, stellung_quelle: "hand" }]), /<span class="k">Stellung<\/span> Arbeiter<\/div>/);
  assert.doesNotMatch(hausHtml(EIG, [{ ...e, stellung: "", stellung_quelle: "" }]), /Stellung<\/span>/);
});

import { gruppeFuerEintrag } from "../js/popup.js";
const GR = [{ schluessel: "eig:Zeche Zollverein", name: "Zeche Zollverein", farbe: "#dc2626" }, { schluessel: "norm:B 21112-100", name: "Bergmann", farbe: "#2563eb" }];

test("gruppeFuerEintrag: Eigentümerzeile über eigentuemer_kanon, Teil-I-Eintrag über ohdab, sonst null", () => {
  assert.deepEqual(gruppeFuerEintrag({ teil: "II", eigentuemer_kanon: "Zeche Zollverein" }, GR), { index: 0, name: "Zeche Zollverein", farbe: "#dc2626" });
  assert.deepEqual(gruppeFuerEintrag({ teil: "I", beruf_norm: "Bergmann", ohdab: "B 21112-100" }, GR), { index: 1, name: "Bergmann", farbe: "#2563eb" });
  assert.equal(gruppeFuerEintrag({ teil: "I", beruf_norm: "Hauer", ohdab: "B 21112-105" }, GR), null);
  assert.equal(gruppeFuerEintrag({ teil: "II", eigentuemer_kanon: "Zeche Zollverein" }, null), null);
  assert.equal(gruppeFuerEintrag({ teil: "I", ohdab: "B 21112-100" }, [GR[0]]), null);   // Teil I trifft keine Eigentümergruppe
});

test("hausHtml mit Gruppen: Treffer-Einträge tragen Balken in Gruppenfarbe und Etikett; Reiter springt auf den Teil des ersten Treffers", () => {
  const e = [
    { id: "1", teil: "I", seite: "I-1", name: "Meurer", vorname: "P.", beruf: "Ing.", beruf_norm: "Ingenieur", ohdab: "B 99", etage: "", stand: "", flags: [], merkmale: [] },
    { id: "2", teil: "I", seite: "I-2", name: "Sepeur", vorname: "W.", beruf: "Bergm.", beruf_norm: "Bergmann", ohdab: "B 21112-100", etage: "", stand: "", flags: [], merkmale: [] },
    { id: "3", teil: "II", seite: "II-1", name: "Zeche Zollverein", vorname: "", eigentuemer: "Eigentümer", eigentuemer_kanon: "Zeche Zollverein", kategorie: "bergbau", flags: [], merkmale: [] },
  ];
  const h = hausHtml(EIG, e, null, "alle", GR);
  assert.match(h, /<div class="eintrag hervor" id="e-2" style="--f:#2563eb"><div class="ename"><b>Sepeur, W\.<\/b><span class="etikett" style="background:#2563eb;color:#fff">2 · Bergmann<\/span><\/div>/);
  assert.match(h, /<div class="eintrag hervor" id="e-3" style="--f:#dc2626">/);
  assert.match(h, /<div class="eintrag" id="e-1">/);
  assert.doesNotMatch(hausHtml(EIG, e, null, "alle"), /hervor|etikett/);
  // Reiter "auto": Teil des ersten Treffers; ohne Gruppen "alle"; ein ausdrücklich gewählter Reiter (auch "alle") gewinnt
  assert.match(hausHtml(EIG, e, null, "auto", [GR[1]]), /<button data-teil="I" aria-pressed="true">/);
  assert.match(hausHtml(EIG, e, null, "auto", [GR[0]]), /<button data-teil="II" aria-pressed="true">/);
  assert.match(hausHtml(EIG, e, null, "auto"), /<button data-teil="alle" aria-pressed="true">/);
  assert.match(hausHtml(EIG, e, null, "alle", [GR[1]]), /<button data-teil="alle" aria-pressed="true">/);
  assert.match(hausHtml(EIG, e, null, "II", [GR[1]]), /<button data-teil="II" aria-pressed="true">/);
});

test("popupZeile Teil III: Rubrik ist ein Vergleichsknopf rub:<Rubrik>", () => {
  const e = { id: "7", teil: "III", seite: "III-1", firma: "Müller, K., Schneider für Herren", rubrik: "Schneider für Herren", flags: [], merkmale: [] };
  assert.equal(popupZeile(e), `<div class="z" data-eintrag="7"><b><button type="button" class="zname" title="Eintrag in der Hausansicht zeigen">Müller, K.</button></b> <span class="n">· <button class="eiglink" data-schluessel="rub:Schneider für Herren">Schneider für Herren</button></span></div>`);
});

test("schriftFarbe wählt je Füllfarbe die Schrift mit mindestens 4,5:1 (B62)", async () => {
  const { schriftFarbe, kontrast } = await import("../js/popup.js");
  for (const f of ["#dc2626", "#2563eb", "#16a34a", "#7c3aed", "#f59e0b", "#ca8a04", "#1d4ed8", "#c2410c"]) {
    assert.ok(kontrast(schriftFarbe(f), f) >= 4.5, `${f}: ${kontrast(schriftFarbe(f), f).toFixed(2)}`);
  }
  assert.equal(schriftFarbe("#f59e0b"), "#1f2328"); assert.equal(schriftFarbe("#2563eb"), "#fff");
  assert.equal(schriftFarbe("kein Hex"), "#fff");
});

test("Gruppennummer (B42): Ziffer im Farbpunkt in Popup-Zeile, Trefferliste und Hausansicht-Etikett; helle Farbe mit Rand", async () => {
  const { gruppenMarke, schriftFarbe, kontrast } = await import("../js/popup.js");
  const { FARBEN } = await import("../js/konfig.js");
  assert.equal(gruppenMarke(0, "#882255"), '<span class="gnr" style="background:#882255;color:#fff" title="Gruppe 1">1</span>');
  assert.match(gruppenMarke(4, "#e69f00"), /class="gnr hell"[^>]*color:#1f2328[^>]*>5</);
  for (const f of FARBEN.gruppen) assert.ok(kontrast(schriftFarbe(f), f) >= 4.5, f);   // Ziffer lesbar (4,5:1)
  const G = [{ schluessel: "eig:Zeche Zollverein", name: "Zeche Zollverein", farbe: "#882255" }];
  const e = { id: "3", teil: "II", seite: "II-1", eigentuemer_kanon: "Zeche Zollverein", kategorie: "bergbau", flags: [], merkmale: [] };
  assert.match(popupZeile(e, G), /^<div class="z" data-eintrag="3"><span class="gnr"[^>]*>1<\/span> <b>/);
  assert.doesNotMatch(popupZeile(e), /gnr/);
  assert.match(trefferzeileHtml({ adressId: "a", titel: "x", untertitel: "", stufe: "haus", farbe: "#56b4e9", nr: 2 }), /<span class="gnr hell"[^>]*>2<\/span> <b>x<\/b>/);
  // Popup kompakt (2 Zeilen je Teil): der Gruppeneintrag rückt nach vorn
  const viele = [1, 2, 3].map((i) => ({ id: `p${i}`, teil: "II", seite: "II-1", firma: `F${i}`, flags: [], merkmale: [] }));
  const h = popupHtml({ id: "a", stufe: "haus", historisch: "X 1", strasse_heute: "X", hausnr: "1", n_I: 0, n_II: 4, n_III: 0 }, [...viele, e], true, ["II"], G);
  assert.ok(h.indexOf('data-eintrag="3"') > 0 && h.indexOf('data-eintrag="3"') < h.indexOf('data-eintrag="p1"'));
});

test("Popup im Thema Berufe (B35): Stellung hinter dem Beruf, Vorschlag der Automatik gekennzeichnet; sonst nicht", () => {
  const e = { id: "1", teil: "I", seite: "I-1", name: "Sepeur", vorname: "W.", beruf: "Bergm.", beruf_norm: "Bergmann", ohdab: "B 1", stellung: "arbeiter", stellung_quelle: "vorschlag", flags: [], merkmale: [] };
  assert.match(popupZeile(e, null, true), /Bergmann<\/button>, Arbeiter <span class="kenn" title="Stellung von der Automatik vorgeschlagen, nicht handgeprüft">Vorschlag<\/span>/);
  assert.doesNotMatch(popupZeile({ ...e, stellung_quelle: "hand" }, null, true), /Vorschlag/);
  assert.match(popupZeile({ ...e, stellung_quelle: "hand" }, null, true), /, Arbeiter<\/span>/);
  assert.doesNotMatch(popupZeile(e), /Arbeiter|Vorschlag/);
});

test("popupHtml und hausHtml: Themenklasse als Zeile mit Farbpunkt (B39)", async () => {
  const { popupHtml, hausHtml, klasseHtml } = await import("../js/popup.js");
  const eig = { id: "a", stufe: "haus", strasse_heute: "Alfredstraße", hausnr: "48", stadtteil: "Rüttenscheid", historisch: "Alfredstr. 48", n_I: 5, n_II: 0, n_III: 0 };
  const k = { farbe: "#e69f00", text: "Mehrheit: Arbeiter (3 von 5 Bewohnern mit geprüftem Beruf)" };
  assert.match(popupHtml(eig, [], false, ["I"], null, false, { klasse: k }), /<div class="themaklasse"><span class="punkt( hell)?" style="background:#e69f00"><\/span> Mehrheit: Arbeiter \(3 von 5 Bewohnern mit geprüftem Beruf\)<\/div>/);
  assert.doesNotMatch(popupHtml(eig, [], false), /themaklasse/);
  assert.match(klasseHtml({ farbe: "#ffffff", text: "x" }), /class="punkt hell"/);   // weißer Punkt (gemischt) mit Rand
  assert.match(hausHtml(eig, [], null, "alle", null, k), /<div class="themaklasse">/);
  assert.doesNotMatch(hausHtml(eig, []), /themaklasse/);
});

test("popupHtml: Hinweis auf gestapelte Adressen ohne verortbare Hausnummer mit Knopf zur Liste (B16)", async () => {
  const { popupHtml, stapelHtml } = await import("../js/popup.js");
  const eig = { id: "a", stufe: "strasse", strasse_heute: "Bochumer Straße", hausnr: "306", stadtteil: "Steele", historisch: "Bochumer Str. 306, Steele", n_I: 5, n_II: 1, n_III: 1 };
  assert.match(popupHtml(eig, [], false, ["I"], null, false, { stapel: 526 }),
    /<div class="stapel">Hier liegen 526 straßengenaue Adressen auf einem Punkt; die Karte zeigt sie als ein Zeichen\. <button type="button" class="eiglink" data-stapel="1">Alle 526 als Liste ›<\/button><\/div>/);
  assert.doesNotMatch(popupHtml(eig, [], false), /data-stapel/);
  assert.equal(stapelHtml({ ...eig, stufe: "haus" }, 3), "");                 // hausgenaue Punkte haben eigene Koordinaten
  assert.equal(stapelHtml(eig, 1), "");                                        // allein auf dem Punkt: kein Hinweis
  assert.match(stapelHtml({ ...eig, stufe: "stadtplan" }, 74), /Hier liegen 74 Adressen vom Stadtplan 1935 auf einem Punkt/);
});

test("Lader.stapel liefert die Liste des Punktes einer Adresse, null ohne Stapel oder ohne Datei (B16)", async () => {
  const { Lader } = await import("../js/daten.js");
  const D = { "daten/stapel.json": [[["a1", 5], ["a2", 1]], [["b1", 2], ["b2", 3], ["b3", 1]]] };
  let n = 0;
  const l = new Lader("daten/", async (u) => { n++; return { ok: u in D, status: u in D ? 200 : 404, json: async () => D[u] }; });
  assert.deepEqual(await l.stapel("b2"), [["b1", 2], ["b2", 3], ["b3", 1]]);
  assert.equal(await l.stapel("zz"), null);
  assert.equal(n, 1);                                                          // einmal geladen
  const ohne = new Lader("daten/", async () => ({ ok: false, status: 404 }));
  assert.equal(await ohne.stapel("a1"), null);
});

// Zusammengeführtes Haus (B37): mehrere Buchschreibungen, jeder Eintrag trägt seine eigene.
const ZUSAMMEN = { ...EIG, stufe: "haus", historisch: "Grenzstr. 25 / Grenzstraße 25, Katernberg" };
const ZE = [{ ...E[0], schreibung: "Grenzstr. 25, Katernberg" }, { ...E[1], schreibung: "Grenzstr. 25, Katernberg" },
  { ...E[2], schreibung: "Grenzstraße 25, Katernberg" }];

test("popupHtml: zusammengeführtes Haus nennt alle Schreibungen und den Vermerk (B37)", () => {
  const h = popupHtml(ZUSAMMEN, ZE, false);
  assert.match(h, /<div class="hist">Grenzstr\. 25 \/ Grenzstraße 25, Katernberg im Adressbuch \(2 Schreibungen, ein Haus\)<\/div>/);
  assert.match(popupHtml({ ...EIG, stufe: "haus" }, E, false), /<div class="hist">Grenzstr\. 25, Katernberg im Adressbuch<\/div>/);   // sonst wie bisher
});

test("hausHtml: zusammengeführtes Haus mit Vermerk oben und Schreibung je Eintrag (B37)", () => {
  const h = hausHtml(ZUSAMMEN, ZE);
  assert.match(h, /historische Adresse: Grenzstr\. 25 \/ Grenzstraße 25, Katernberg/);
  assert.match(h, /Das Adressbuch schreibt die Straße dieses Hauses auf 2 Arten; die Karte führt die Einträge als ein Haus\. Jeder Eintrag nennt seine Schreibung\./);
  assert.equal((h.match(/<span class="k">Adresse laut Adressbuch<\/span> Grenzstr\. 25, Katernberg/g) || []).length, 2);
  assert.match(h, /<span class="k">Adresse laut Adressbuch<\/span> Grenzstraße 25, Katernberg/);
  const einfach = hausHtml({ ...EIG, stufe: "haus" }, E);
  assert.doesNotMatch(einfach, /Adresse laut Adressbuch|Schreibung/);
});

test("Hausansicht nennt die weiteren Adressen auf demselben Kartenpunkt mit Link auf die Liste (B16)", async () => {
  const { stapelHausHtml } = await import("../js/popup.js");
  const eig = { id: "s1", stufe: "strasse", historisch: "Mintropstr. 49", strasse_heute: "Rüscherie", hausnr: "49", stadtteil: "Holsterhausen", n_I: 1, n_II: 0, n_III: 0 };
  assert.equal(stapelHausHtml(eig, 7), '<div class="stapel">Diese Adresse ist nur straßengenau verortet; am selben Kartenpunkt liegen 6 weitere Adressen. ' +
    '<button type="button" class="eiglink" data-stapel="1">Alle als Liste ›</button></div>');
  assert.match(stapelHausHtml(eig, 2), /liegt 1 weitere Adresse\. /);
  assert.match(stapelHausHtml({ ...eig, stufe: "stadtplan" }, 3), /^<div class="stapel">Diese Adresse ist nur nach dem Stadtplan 1935 verortet; am selben Kartenpunkt liegen 2 weitere Adressen/);
  assert.equal(stapelHausHtml(eig, 1), ""); assert.equal(stapelHausHtml(eig, 0), ""); assert.equal(stapelHausHtml({ ...eig, stufe: "haus" }, 5), "");
  assert.match(hausHtml(eig, [], null, "alle", null, null, 7), /nicht verortbar<\/div><div class="stapel">Diese Adresse/);
  assert.doesNotMatch(hausHtml(eig, []), /class="stapel"/);
});

test("hausHtml verweist auf dieselbe Person in anderen Teilen (Personen Stufe 1)", () => {
  const ein = [
    { id: "1", teil: "I", seite: "I-371", name: "Marx", vorname: "Edmund", beruf: "Schankw.", person: [{ id: "5", regel: "B" }, { id: "9", regel: "X" }] },
    { id: "5", teil: "III", seite: "III-051", name: "Marx", vorname: "Edmund", firma: "Edmund Marx, Schankwirt", rubrik: "Schankwirt", person: [{ id: "1", regel: "B" }] },
  ];
  const h = hausHtml(EIG, ein);
  assert.match(h, /Dieselbe Person<\/span> <button type="button" class="eiglink" data-person="5" title="Verknüpft nach Regel: gleicher Name im selben Haus, gleiches Berufswort[^"]*">Gewerbe: Schankwirt · III-051 ›<\/button>/);
  assert.match(h, /data-person="1"[^>]*>Einwohner · I-371 ›/);
  assert.doesNotMatch(h, /data-person="9"/);   // Verweis auf einen Eintrag, den das Haus nicht hat, entfällt
  assert.equal((hausHtml(EIG, [{ id: "2", teil: "I", seite: "I-1", name: "Ost" }]).match(/Dieselbe Person/g) || []).length, 0);
});

test("hausHtml zeigt Lebensdaten und Verweise (Personen Stufe 3)", () => {
  const n = { koepfe_seite: "10", wikidata: "Q123", gnd: "118505025", wikipedia: "https://de.wikipedia.org/wiki/X",
    geboren: "29. Dezember 1865", geburtsort: "Essen-Steele", gestorben: "20. April 1958", sterbeort: "Essen-Steele",
    beruf: "Konrektorin, Landtagsabgeordnete", lebensdaten_quelle: "koepfe" };
  const h = hausHtml(EIG, [{ id: "1", teil: "I", seite: "I-015", name: "Badenberg", vorname: "Albertine", normdaten: n }]);
  assert.match(h, /Lebensdaten<\/span> \* 29\. Dezember 1865 Essen-Steele, † 20\. April 1958 Essen-Steele; Konrektorin, Landtagsabgeordnete <span class="k">\(nach Essener Köpfe\)<\/span>/);
  assert.match(h, /Genannt in<\/span> Essener Köpfe \(Dickhoff 1985\), S\. 10 · <a href="https:\/\/de\.wikipedia\.org\/wiki\/X" target="_blank" rel="noopener">Wikipedia<\/a> · <a href="https:\/\/www\.wikidata\.org\/wiki\/Q123"[^>]*>Wikidata<\/a> · <a href="https:\/\/d-nb\.info\/gnd\/118505025"[^>]*>GND<\/a>/);
  // Ungültige Kennungen werden nicht verlinkt
  const h2 = hausHtml(EIG, [{ id: "1", teil: "I", seite: "I-1", name: "X", normdaten: { wikidata: "javascript:x", wikipedia: "https://example.org" } }]);
  assert.doesNotMatch(h2, /Genannt in|Lebensdaten/);
});
