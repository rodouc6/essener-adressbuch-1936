// Kartenlegende der Punkte (B29): zeigt die Farben, die die Karte gerade zeichnet — Themenklassen, Treffer bzw.
// Vergleichsgruppen mit Nummer, Grundfarbe —, die Präzision nur als neutrale Form. Rein und ohne DOM: app.js rendert.
// Zeilen: { art: "titel"|"punkt"|"gruppe"|"ring"|"skala"|"text", text, farbe?, form?: "voll"|"ungenau", nr?, stufen? }
import { FARBEN, EBENEN } from "./konfig.js";
import { schalterKlassen } from "./themen.js";
import { anzeigeFuer } from "./kategorien.js";

export const PRAEZ_GRAU = "#6b7280";

// Klassen, die ein Kategorien-Thema gerade färbt: mit Schaltern die eingeschalteten (Reihenfolge des Themas), ohne Schalter
// alle Farbwerte plus „ungeprüft“ (sonst-Farbe) — wie der Themenbaum.
export function themaKlassen(thema, klassen = "") {
  const f = thema.farbe || {}, werte = f.werte || {}, sonst = f.sonst || "#c8c8c8";
  const namen = anzeigeFuer(f.feld);
  const liste = thema.schalter ? schalterKlassen(thema, klassen) : [...Object.keys(werte), "ungeprueft"];
  return liste.map((k) => ({ klasse: k, farbe: werte[k] || sonst, text: thema.schalter?.namen?.[k] || namen[k] || k }));
}

// mehrfach: Zahl der Häuser in mehreren Vergleichsgruppen (vergleich.js mehrfachZahl).
// auswahl: { jetzt, ab } — die Karte zeigt bei Zoom `jetzt` nur eine Auswahl der Adressen, alle erst ab Zoom `ab` (B24); null, wenn
// die gezeichneten Punkte vollständig sind (ab dieser Stufe oder mit Themenkacheln).
export function punktLegende({ thema = null, klassen = "", vorschlaege = "", ergebnis = null, ebene = ["I", "II", "III"], mehrfach = 0, auswahl = null } = {}) {
  const z = [];
  // Treffer nur, wenn es welche gibt: bei 0 Treffern zeichnet die Karte alle Punkte wie ohne Suche (Nebenbefund Paket 2).
  const treffer = !!(ergebnis && ergebnis.adressIds && ergebnis.adressIds.length);
  // Ausdünnung (B24) zuerst: die Startansicht sieht sonst aus wie eine Verteilungskarte. Treffer selbst sind immer vollständig.
  if (auswahl) z.push({ art: "hinweis", text: treffer ? `Treffer vollständig; übrige Adressen nur als Auswahl, alle ab Zoom ${auswahl.ab} (jetzt ${auswahl.jetzt})`
    : `Auswahl der Adressen – alle erst ab Zoom ${auswahl.ab} (jetzt ${auswahl.jetzt}); näher heranzoomen` });
  const f = thema && thema.farbe;
  if (f && f.art === "einfach") z.push({ art: "punkt", farbe: treffer ? FARBEN.gedimmt : f.wert, form: "voll", text: thema.legende || thema.titel });
  else if (f && f.art === "skala") z.push({ art: "skala", stufen: f.stufen.map(([, c]) => c), text: thema.legende || thema.titel });
  else if (f && f.art === "kategorien") {
    z.push({ art: "titel", text: `Thema ${thema.titel}` });
    if (treffer) z.push({ art: "text", text: "Themenfarben ruhen, solange Treffer markiert sind; die Häuser des Themas sind grau." });
    else {
      const k = themaKlassen(thema, klassen);
      if (!k.length) z.push({ art: "punkt", farbe: f.sonst || "#c8c8c8", form: "voll", text: "keine Klasse gewählt: alle Häuser des Themas" });
      for (const x of k) z.push({ art: "punkt", farbe: x.farbe, form: "voll", text: x.text });
    }
    if (vorschlaege === "aus" && thema.vorschlag) z.push({ art: "text", text: "ohne Häuser mit Vorschlägen der Automatik" });   // B35
  } else if (!treffer) {
    const farbe = ebene.length === 1 ? FARBEN[ebene[0]] : FARBEN.neutral;
    z.push({ art: "punkt", farbe, form: "voll", text: `Adresse (${ebene.map((e) => EBENEN[e]).join(", ")})` });
  }
  if (treffer && ergebnis.gruppen) {
    ergebnis.gruppen.forEach((g, i) => z.push({ art: "gruppe", nr: i + 1, farbe: g.farbe, text: g.name }));
    if (mehrfach) z.push({ art: "ring", text: "in mehreren Gruppen" });
  } else if (treffer) z.push({ art: "punkt", farbe: FARBEN.treffer, form: "voll", text: "Suchtreffer" });
  // Präzision als Form in neutralem Grau (B29): die Farbe gehört dem Thema bzw. den Treffern.
  // Eine Zeile mit Vorsatz „Form:“, damit das Grau nicht als weitere Farbklasse gelesen wird (unbestimmt ist auch grau).
  z.push({ art: "form", farbe: PRAEZ_GRAU, text: "Form:", voll: "hausgenau", ungenau: "nur straßengenau / Stadtplan 1935" });
  // Themenkacheln zeichnen unter Zoom 14 gleich große Punkte (RADIUS_THEMA), darüber nach Einträgen wie die Grundkarte.
  // Während einer Suche richtet sich die Größe der Treffer nach den Treffern im Haus, die übrigen Punkte sind klein und grau (B21, B43).
  z.push({ art: "text", text: treffer ? "Größe = Zahl der Treffer im Haus; übrige Adressen klein und grau"
    : thema ? "Größe = Zahl der Einträge ab Zoom 14, darunter gleich groß" : "Größe = Zahl der Einträge" });
  return z;
}

// Legende einklappen (Nachtrag B29): am Laptop die Kopfzeile „Legende“ (anfangs offen; zu = Klasse „zu“), am Handy der Knopf
// „≡“ in der Knopfspalte (anfangs zu; offen = Klasse „offen“). Beide setzen Klasse und aria-expanded in einem Schritt. Der
// Zustand gilt bis zum Neuladen, steht also weder in der URL noch in localStorage. kasten: #legende, knopf: der Knopf.
export const LEGENDE_KLAPPE = { laptop: { klasse: "zu", beiOffen: false }, handy: { klasse: "offen", beiOffen: true } };
export function legendeKlappen(kasten, knopf, art, offen) {
  const k = LEGENDE_KLAPPE[art];
  kasten.classList.toggle(k.klasse, offen === k.beiOffen);
  knopf.setAttribute("aria-expanded", String(offen));
  return offen;
}
// Gerüst der Legende: Kopfzeile (nur am Laptop sichtbar, stil.css) und der Inhalt, den app.js zeichnet.
export const LEGENDE_GERUEST = `<button type="button" class="legende-kopf" data-legende-kopf="1" aria-expanded="true" aria-controls="legende-inhalt">` +
  `Legende <span class="zeichen" aria-hidden="true"></span></button><div id="legende-inhalt" class="legende-inhalt"></div>`;
