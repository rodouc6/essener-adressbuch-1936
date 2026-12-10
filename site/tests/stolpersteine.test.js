import test from "node:test";
import assert from "node:assert/strict";
import { hausHtml, stolpersteineHausHtml, stolpersteinEintragHtml } from "../js/popup.js";

const st = {
  steine: {
    s1: { name: "Leo Katz", geboren: "1891", inschrift: "HIER WOHNTE LEO KATZ JG. 1891", adresse: "Sachsenstraße 13", verlegt: "2011-12-05",
          url: "https://de.wikipedia.org/wiki/Liste_der_Stolpersteine_in_Essen_%E2%80%93_Bezirk_I" },
    s2: { name: "Anna <b>X</b>", inschrift: "HIER LERNTE", adresse: "Weg 1", url: "javascript:alert(1)" },
  },
  haeuser: { h1: ["s1", "s2"] },
  eintraege: { e1: ["s1"] },
};

test("Hausansicht: Steine vor dem Haus mit Inschrift, Datum, Link und Hinweis", () => {
  const h = stolpersteineHausHtml({ id: "h1" }, st);
  assert.match(h, /2 Stolpersteine vor diesem Haus \(heute\)/);
  assert.match(h, /HIER WOHNTE LEO KATZ JG\. 1891/);
  assert.match(h, /verlegt 5\.12\.2011/);
  assert.match(h, /href="https:\/\/de\.wikipedia\.org\//);
  assert.match(h, /letzten frei gewählten Wohn-, Lern- oder Arbeitsort/);
  assert.ok(!h.includes("<b>X</b>"), "Namen werden maskiert");
  assert.ok(!h.includes("javascript:"), "nur Wikipedia-Links");
});

test("Hausansicht: ohne Steine oder ohne Datei nichts", () => {
  assert.equal(stolpersteineHausHtml({ id: "h9" }, st), "");
  assert.equal(stolpersteineHausHtml({ id: "h1" }, null), "");
  assert.equal(stolpersteinEintragHtml({ id: "e1" }, null), "");
});

test("Eintrag: nur bestätigte Person, mit Vermerk der Handprüfung", () => {
  assert.match(stolpersteinEintragHtml({ id: "e1" }, st), /für Leo Katz \(\* 1891\), vor Sachsenstraße 13:.*von Hand geprüft/);
  assert.equal(stolpersteinEintragHtml({ id: "e2" }, st), "");
});

test("hausHtml reicht die Steine an Kopf und Einträge durch", () => {
  const eig = { id: "h1", stufe: "haus", historisch: "Sachsenstr. 13", strasse_heute: "Sachsenstraße", hausnr: "13" };
  const html = hausHtml(eig, [{ id: "e1", teil: "I", name: "Katz, Leo", seite: "I-269" }], null, "alle", null, null, 0, st);
  assert.match(html, /Stolpersteine vor diesem Haus/);
  assert.match(html, /<span class="k">Stolperstein<\/span> für Leo Katz/);
});
