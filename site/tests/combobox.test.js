import test from "node:test";
import assert from "node:assert/strict";
import { naechsterIndex, vorschlaegeHtml, vorschlagAnsage, Combobox } from "../js/combobox.js";

test("naechsterIndex: Pfeil runter/hoch mit Umlauf, -1 = nichts markiert (B59)", () => {
  assert.equal(naechsterIndex(-1, 3, "ArrowDown"), 0);
  assert.equal(naechsterIndex(0, 3, "ArrowDown"), 1);
  assert.equal(naechsterIndex(2, 3, "ArrowDown"), 0);    // vom letzten zum ersten
  assert.equal(naechsterIndex(-1, 3, "ArrowUp"), 2);     // ohne Markierung: hoch = letzter
  assert.equal(naechsterIndex(0, 3, "ArrowUp"), 2);
  assert.equal(naechsterIndex(2, 3, "ArrowUp"), 1);
  assert.equal(naechsterIndex(1, 3, "Enter"), 1);
  assert.equal(naechsterIndex(0, 0, "ArrowDown"), -1);   // leere Liste
});

const G = {
  gesamt: 4,
  personen: [{ art: "person", text: "Müller, Alfred", teil: "I", untertitel: "Bergm. · Alfredstraße 48", adressId: "a1", eintragId: "e1" }],
  gesamt_personen: 52,
  strassen: [], firmen: [], berufe: [],
  eigentuemer: [{ art: "eigentuemer", text: "Fried. Krupp AG", name: "Fried. Krupp AG", untertitel: "45 Häuser" }],
  rubriken: [{ art: "rubrik", text: "Baugeschäft", name: "Baugeschäft", untertitel: "196 Betriebe" }],
};

test("vorschlaegeHtml (Karte): Gruppen mit Namen, Optionen mit id, aria-selected und data-index (B59)", () => {
  const { html, liste } = vorschlaegeHtml(G);
  assert.equal(liste.length, 3);
  assert.match(html, /^<div role="group" aria-label="Personen"><div class="gruppe" aria-hidden="true">Personen<\/div>/);
  assert.match(html, /<div class="eintrag" role="option" id="vs-0" aria-selected="false" data-index="0">Müller, Alfred<small>Einwohner · Bergm\. · Alfredstraße 48<\/small><\/div>/);
  assert.match(html, /<div class="eintrag alle" role="option" id="vs-alle-personen" aria-selected="false" data-alle="personen">alle 52 anzeigen<\/div><\/div>/);
  assert.match(html, /id="vs-1" aria-selected="false" data-index="1">Fried\. Krupp AG<small>/);
  assert.match(html, /<div role="group" aria-label="Rubriken">/);
  assert.doesNotMatch(html, /role="group" aria-label="Straßen"/);   // leere Gruppe fehlt
  assert.doesNotMatch(html, /tabindex|href/);                        // Optionen sind keine Tab-Halte
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);                       // ids eindeutig
});

test("vorschlaegeHtml: „+“ beim Vergleich mit Text für Screenreader", () => {
  const { html } = vorschlaegeHtml(G, { plus: (k) => k === "eigentuemer" });
  assert.match(html, /Fried\. Krupp AG<span class="plus" title="zum Vergleich hinzufügen" aria-hidden="true">\+<\/span><span class="sr-only"> \(zum Vergleich hinzufügen\)<\/span><small>/);
  assert.equal((html.match(/class="plus"/g) || []).length, 1);
});

test("vorschlaegeHtml (Startseite): Optionen als Links ohne Tab-Halt, „alle“ nur für Personen als Link", () => {
  const { html } = vorschlaegeHtml(G, { ziel: (v) => `karte.html?q=${encodeURIComponent(v.text)}&x=1`, alleZiel: (k) => (k === "personen" ? "karte.html?q=M%C3%BCller" : null) });
  assert.match(html, /<a class="eintrag" role="option" id="vs-0" aria-selected="false" tabindex="-1" href="karte\.html\?q=M%C3%BCller%2C%20Alfred&amp;x=1">Müller, Alfred<small>/);
  assert.match(html, /<a class="eintrag alle" role="option" id="vs-alle-personen" aria-selected="false" tabindex="-1" href="karte\.html\?q=M%C3%BCller">alle 52 anzeigen<\/a>/);
  assert.doesNotMatch(html, /data-index/);
});

test("vorschlaegeHtml: nichts bei leerem Ergebnis", () => {
  assert.deepEqual(vorschlaegeHtml(null), { html: "", liste: [] });
  assert.deepEqual(vorschlaegeHtml({ gesamt: 0, personen: [] }), { html: "", liste: [] });
});

test("vorschlagAnsage: Zahl und Bedienung (B61)", () => {
  assert.equal(vorschlagAnsage(1), "1 Vorschlag, Auswahl mit Pfeiltasten und Eingabetaste.");
  assert.equal(vorschlagAnsage(15), "15 Vorschläge, Auswahl mit Pfeiltasten und Eingabetaste.");
  assert.equal(vorschlagAnsage(0), "");
});

// Kleine DOM-Attrappe: Eingabe mit Attributen und Ereignissen, Liste mit Optionen.
function attrappe(n) {
  const attr = (o) => Object.assign(o, { _a: {}, setAttribute(k, v) { this._a[k] = String(v); }, getAttribute(k) { return this._a[k] ?? null; }, removeAttribute(k) { delete this._a[k]; } });
  const opts = Array.from({ length: n }, (_, i) => attr({ id: `vs-${i}`, geklickt: 0, classList: { set: new Set(), toggle(c, an) { an ? this.set.add(c) : this.set.delete(c); } }, scrollIntoView() {}, click() { this.geklickt++; } }));
  const liste = attr({ id: "vorschlaege", hidden: false, querySelectorAll: () => opts, contains: (z) => opts.includes(z) });
  const hoerer = {};
  const eingabe = attr({ addEventListener: (t, f) => { hoerer[t] = f; } });
  const taste = (key) => { const ev = { key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; hoerer.keydown(ev); return ev; };
  return { opts, liste, eingabe, hoerer, taste };
}

test("Combobox: Rollen, Pfeiltasten setzen aria-activedescendant, Enter klickt die Option (B59)", () => {
  const d = attrappe(3); let zu = 0;
  const cb = new Combobox(d.eingabe, d.liste, { schliesse: () => { zu++; } });
  assert.equal(d.eingabe.getAttribute("role"), "combobox");
  assert.equal(d.eingabe.getAttribute("aria-controls"), "vorschlaege");
  assert.equal(d.liste.getAttribute("role"), "listbox");
  assert.equal(d.liste.tabIndex, -1);
  cb.aktualisiere();
  assert.equal(d.eingabe.getAttribute("aria-expanded"), "true");
  assert.equal(d.taste("Enter").defaultPrevented, false);   // ohne Markierung: freie Suche bleibt der Seite überlassen
  assert.equal(d.taste("ArrowDown").defaultPrevented, true);
  d.taste("ArrowDown");
  assert.equal(d.eingabe.getAttribute("aria-activedescendant"), "vs-1");
  assert.equal(d.opts[1].getAttribute("aria-selected"), "true");
  assert.equal(d.opts[0].getAttribute("aria-selected"), "false");
  assert.ok(d.opts[1].classList.set.has("aktiv"));
  const ev = d.taste("Enter");
  assert.equal(ev.defaultPrevented, true);
  assert.equal(d.opts[1].geklickt, 1);
  assert.equal(d.taste("Escape").defaultPrevented, false);   // Karte: Escape erledigt app.js
  assert.equal(zu, 0);
  d.liste.hidden = true; cb.aktualisiere();
  assert.equal(d.eingabe.getAttribute("aria-expanded"), "false");
  assert.equal(d.eingabe.getAttribute("aria-activedescendant"), null);
});

test("Combobox: Escape (Startseite) und Tab aus dem Feld schließen; Fokus auf ausgenommenen Knopf nicht", () => {
  const d = attrappe(2); let zu = 0;
  const ausgenommen = {};
  new Combobox(d.eingabe, d.liste, { escape: true, schliesse: () => { zu++; }, bleibtOffen: (z) => z === ausgenommen });
  assert.equal(d.taste("Escape").defaultPrevented, true);
  assert.equal(zu, 1);
  d.hoerer.focusout({ relatedTarget: {} });          // Tab zu einem anderen Element
  assert.equal(zu, 2);
  d.hoerer.focusout({ relatedTarget: d.opts[0] });   // Mausklick auf eine Option
  d.hoerer.focusout({ relatedTarget: ausgenommen }); // „Suche leeren“, Griff
  d.hoerer.focusout({ relatedTarget: null });        // Fenster verlassen
  assert.equal(zu, 2);
});
