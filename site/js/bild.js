// Bildexport der Karte (Ü17): das Kartenbild mit Titel, Auswahl in Worten, Legende, Maßstab und Quellenzeile als PNG.
// Oben stehen die reinen Rechenteile (Umbruch, Maßstab, Aufteilung des Blatts), unten die Teile, die den Browser brauchen
// (Kartenbild abgreifen, zeichnen, herunterladen).
// Der Stadtplan 1935 der Stadt Essen gehört nicht ins Bild, solange nicht geklärt ist, ob die Genehmigung auch
// heruntergeladene Bilder deckt (Christos, 2026-12-14): Die Seiten blenden ihn vor dem Abgreifen aus.

export const SCHRIFT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const GROESSE_G = { titel: 17, zeile: 12.5, legende: 12, hinweis: 11, quelle: 10 };
export const RAND = 14;
const ZEILE = 1.4, SYMBOL_G = 11;
const groessen = (s) => Object.fromEntries(Object.entries(GROESSE_G).map(([k, g]) => [k, g * s]));

// ---- rein ----
// Bricht text an Leerzeichen auf die Breite um; ein Wort, das allein zu breit ist (eine lange Adresse), wird zerteilt.
// messe(text) → Breite in derselben Einheit wie breite.
export function umbrich(text, breite, messe) {
  const zeilen = [];
  let zeile = "";
  const schiebe = (wort) => {
    while (messe(wort) > breite && wort.length > 1) {
      let n = wort.length - 1;
      while (n > 1 && messe(wort.slice(0, n)) > breite) n--;
      zeilen.push(wort.slice(0, n)); wort = wort.slice(n);
    }
    return wort;
  };
  for (const wort of String(text).split(/\s+/).filter(Boolean)) {
    const probe = zeile ? `${zeile} ${wort}` : wort;
    if (messe(probe) <= breite) { zeile = probe; continue; }
    if (zeile) zeilen.push(zeile);
    zeile = schiebe(wort);
  }
  if (zeile) zeilen.push(zeile);
  return zeilen;
}
export function kuerze(text, breite, messe) {
  if (messe(text) <= breite) return text;
  let t = String(text);
  while (t.length > 1 && messe(t + "…") > breite) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

// Meter je Bildschirmpunkt der Karte (Kacheln von 512 Punkten wie in MapLibre) auf der Breite der Kartenmitte.
export const meterJePunkt = (breitengrad, zoom) => 40075016.686 * Math.cos(breitengrad * Math.PI / 180) / (512 * 2 ** zoom);
// Maßstabsbalken: die größte runde Länge (1, 2 oder 5 mal Zehnerpotenz), die in maxPunkte passt.
export function massstab(meterJePkt, maxPunkte) {
  const grenze = meterJePkt * maxPunkte;
  if (!(grenze > 0)) return null;
  const zehner = 10 ** Math.floor(Math.log10(grenze));
  const meter = [5, 2, 1].map((f) => f * zehner).find((m) => m <= grenze);
  return { meter, punkte: meter / meterJePkt, text: meter >= 1000 ? `${(meter / 1000).toLocaleString("de-DE")} km` : `${meter.toLocaleString("de-DE")} m` };
}

export function ohneTags(html) {
  return String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&copy;/g, "©").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
// Adresse der Seite für die Quellenzeile: Umlaute lesbar statt als %C3%BC; die Adresse bleibt aufrufbar.
export function lesbareAdresse(adresse) { try { return decodeURI(adresse); } catch { return adresse; } }
// Dateiname aus dem Namen der Auswahl: nur Buchstaben, Ziffern und Bindestriche, Umlaute ausgeschrieben.
export function dateiName(seite, name, datum) {
  const s = String(name ?? "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `essen1936-${seite}${s ? "-" + s : ""}_${datum}.png`;
}

// Teilt das Blatt auf. Alle Maße in Bildschirmpunkten der Seite; gezeichnet wird später mit dem Faktor des Geräts.
//   breite, kartenhoehe   Größe des Kartenausschnitts
//   titel, zeilen         Überschrift und Zeilen darunter (Auswahl in Worten, Zahlen)
//   legende               { titel, eintraege: [{ form, farbe, text, zahl }], hinweise: [text] } oder null
//   balken                { titel, reihen: [{ text, farbe, anteil, stadt }], hinweis } oder null: Anteile als Balken, Strich = Stadt
//   tabelle               [{ titel, reihen: [[links, rechts]] }] unter der Karte (höchste und niedrigste Stadtteile)
//   hinweise              [{ kopf, text }]: fester Hinweisblock vor der Quelle (blatthinweise.js)
//   schrift               Vergrößerung aller Schriften und Zeichen (schriftFuer)
//   quelle                Zeilen der Quellenangabe
//   messe(text, groesse, fett) → Breite
// Gibt { breite, hoehe, karte: { x, y, b, h }, texte: [{ text, x, y, groesse, fett, farbe }], zeichen: [{ form, farbe, x, y, g }], linien } zurück;
// y eines Textes ist seine Grundlinie.
export function bildPlan({ breite, kartenhoehe, titel, zeilen = [], legende = null, balken = null, tabelle = [], hinweise = [], quelle = [], schrift = 1, messe }) {
  const GROESSE = groessen(schrift), SYMBOL = SYMBOL_G * schrift;
  const texte = [], zeichen = [], linien = [], flaechen = [], innen = breite, x0 = RAND;
  let y = RAND;
  const absatz = (text, groesse, { fett = false, farbe = "#1f2328", nach = 0 } = {}) => {
    for (const z of umbrich(text, innen, (t) => messe(t, groesse, fett))) { y += groesse * ZEILE; texte.push({ text: z, x: x0, y: y - groesse * 0.35, groesse, fett, farbe }); }
    y += nach;
  };
  if (titel) absatz(titel, GROESSE.titel, { fett: true, nach: 2 });
  for (const z of zeilen) absatz(z, GROESSE.zeile);
  y += 8;
  const karte = { x: x0, y, b: breite, h: kartenhoehe };
  y += kartenhoehe + 10;
  if (balken && balken.reihen.length) {
    if (balken.titel) absatz(balken.titel, GROESSE.legende, { fett: true, nach: 3 });
    const g = GROESSE.legende, reihe = g * 1.6, spalteB = messe("100,0 %", g, true) + 8, zahlB = 2 * spalteB;
    // Kopf der beiden Zahlenspalten
    for (const [t, i] of [["hier", 1], ["Stadt", 0]]) texte.push({ text: t, x: x0 + innen - i * spalteB - messe(t, GROESSE.hinweis, false), y: y - g * 0.45, groesse: GROESSE.hinweis, fett: false, farbe: "#4b5563" });
    const textB = Math.min(innen * 0.42, Math.max(...balken.reihen.map((r) => messe(r.text, g, false))) + 10), voll = innen - textB - zahlB;
    // Alle Balken auf 0 bis 100 %: So lassen sich auch die Felder untereinander vergleichen.
    for (const r of balken.reihen) {
      const m = y + reihe / 2, x = x0 + textB;
      texte.push({ text: kuerze(r.text, textB - 10, (t) => messe(t, g, false)), x: x0, y: m + g * 0.35, groesse: g, fett: false, farbe: "#1f2328" });
      flaechen.push({ x, y: m - g * 0.45, b: voll, h: g * 0.9, farbe: "#eeeeec" }, { x, y: m - g * 0.45, b: voll * r.anteil, h: g * 0.9, farbe: r.farbe, rand: true });
      linien.push({ x1: x + voll * r.stadt, y1: m - g * 0.7, x2: x + voll * r.stadt, y2: m + g * 0.7, farbe: "#111827", dicke: 2 });
      for (const [w, i, fett] of [[r.anteil, 1, true], [r.stadt, 0, false]]) {
        const t = `${(100 * w).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
        texte.push({ text: t, x: x0 + innen - i * spalteB - messe(t, g, fett), y: m + g * 0.35, groesse: g, fett, farbe: fett ? "#1f2328" : "#4b5563" });
      }
      y += reihe;
    }
    y += 2;
    if (balken.hinweis) absatz(balken.hinweis, GROESSE.hinweis, { farbe: "#4b5563" });
    y += 4;
  }
  for (const t of tabelle) {
    const g = GROESSE.legende;
    absatz(t.titel, g, { fett: true, nach: 1 });
    for (const [links, rechts] of t.reihen) {
      y += g * ZEILE;
      const rb = messe(rechts, g, false);
      texte.push({ text: kuerze(links, innen - rb - 8, (s) => messe(s, g, false)), x: x0, y: y - g * 0.35, groesse: g, fett: false, farbe: "#1f2328" }, { text: rechts, x: x0 + innen - rb, y: y - g * 0.35, groesse: g, fett: false, farbe: "#1f2328" });
    }
    y += 5;
  }
  if (legende && (legende.eintraege.length || legende.hinweise.length || legende.titel)) {
    if (legende.titel) absatz(legende.titel, GROESSE.legende, { fett: true, nach: 2 });
    const g = GROESSE.legende, abstand = 22 * schrift, vor = SYMBOL + 6 * schrift;
    const zahlB = (e) => (e.zahl ? messe(e.zahl, g, false) + 10 : 0);
    const bedarf = legende.eintraege.map((e) => vor + messe(e.text, g, false) + zahlB(e));
    const spalte = Math.min(innen, Math.max(120, ...bedarf) + abstand), spalten = Math.max(1, Math.floor((innen + abstand) / spalte));
    const hoehe = g * 1.55, reihen = Math.ceil(legende.eintraege.length / spalten);
    legende.eintraege.forEach((e, i) => {
      // spaltenweise füllen: die Reihenfolge der Legende läuft von oben nach unten
      const sp = Math.floor(i / reihen), rh = i % reihen, x = x0 + sp * spalte, mitte = y + rh * hoehe + hoehe / 2;
      zeichen.push({ form: e.form || "flaeche", farbe: e.farbe || "#999999", farbe2: e.farbe2 || "", x, y: mitte - SYMBOL / 2, g: SYMBOL });
      const platz = Math.min(spalte - abstand, innen) - vor - zahlB(e), t = kuerze(e.text, platz, (s) => messe(s, g, false));
      texte.push({ text: t, x: x + vor, y: mitte + g * 0.35, groesse: g, fett: false, farbe: "#1f2328" });
      if (e.zahl) texte.push({ text: e.zahl, x: x + vor + messe(t, g, false) + 10, y: mitte + g * 0.35, groesse: g, fett: false, farbe: "#5b6270" });
    });
    y += reihen * hoehe + (reihen ? 4 : 0);
    for (const h of legende.hinweise) absatz(h, GROESSE.hinweis, { farbe: "#4b5563" });
    y += 6;
  }
  for (const h of hinweise) {
    // Kopf fett, Text dahinter in derselben Zeile
    const g = GROESSE.hinweis, kb = messe(h.kopf, g, true), breiteVon = (t) => (t.startsWith(h.kopf) ? kb + messe(t.slice(h.kopf.length), g, false) : messe(t, g, false));
    umbrich(`${h.kopf} ${h.text}`, innen, breiteVon).forEach((t, i) => {
      y += g * ZEILE;
      if (i === 0 && t.startsWith(h.kopf)) {
        texte.push({ text: h.kopf, x: x0, y: y - g * 0.35, groesse: g, fett: true, farbe: "#1f2328" });
        if (t.length > h.kopf.length) texte.push({ text: t.slice(h.kopf.length).trimStart(), x: x0 + kb + messe(" ", g, false), y: y - g * 0.35, groesse: g, fett: false, farbe: "#374151" });
      } else texte.push({ text: t, x: x0, y: y - g * 0.35, groesse: g, fett: false, farbe: "#374151" });
    });
    y += 3 * schrift;
  }
  if (hinweise.length) y += 5;
  if (quelle.length) {
    linien.push({ x1: x0, y1: y, x2: x0 + innen, y2: y, farbe: "#c9c9c9" });
    y += 3;
    for (const q of quelle) absatz(q, GROESSE.quelle, { farbe: "#4b5563" });
  }
  return { breite: breite + 2 * RAND, hoehe: Math.ceil(y + RAND), karte, texte, zeichen, linien, flaechen };
}

// Raster für mehrere Blätter: groessen = [{ b, h }] in Bildschirmpunkten. Jede Spalte so breit wie ihr breitestes Blatt,
// jede Reihe so hoch wie ihr höchstes. Gibt { breite, hoehe, plaetze: [{ x, y }], texte, linien } zurück.
export function rasterPlan(groessen, { spalten = 2, titel = "", zeilen = [], quelle = [], messe }) {
  const GROESSE = GROESSE_G;
  const sp = Math.max(1, Math.min(spalten, groessen.length)), reihen = Math.ceil(groessen.length / sp);
  const breiten = Array.from({ length: sp }, (_, s) => Math.max(0, ...groessen.filter((_, i) => i % sp === s).map((g) => g.b)));
  const hoehen = Array.from({ length: reihen }, (_, r) => Math.max(0, ...groessen.filter((_, i) => Math.floor(i / sp) === r).map((g) => g.h)));
  const innen = breiten.reduce((a, b) => a + b, 0), texte = [], linien = [];
  let y = RAND;
  const absatz = (text, groesse, { fett = false, farbe = "#1f2328" } = {}) => {
    for (const z of umbrich(text, innen - 2 * RAND, (t) => messe(t, groesse, fett))) { y += groesse * ZEILE; texte.push({ text: z, x: 2 * RAND, y: y - groesse * 0.35, groesse, fett, farbe }); }
  };
  if (titel) absatz(titel, GROESSE.titel + 2, { fett: true });
  for (const z of zeilen) absatz(z, GROESSE.zeile);
  if (titel || zeilen.length) y += 4; else y = 0;   // Felder bringen ihren Rand mit
  const plaetze = [];
  for (let r = 0; r < reihen; r++) {
    let x = 0;
    for (let s = 0; s < sp && r * sp + s < groessen.length; s++) { plaetze.push({ x, y }); x += breiten[s]; }
    y += hoehen[r];
  }
  if (quelle.length) {
    linien.push({ x1: 2 * RAND, y1: y, x2: innen - 2 * RAND + RAND, y2: y, farbe: "#c9c9c9" });
    y += 3;
    for (const q of quelle) absatz(q, GROESSE.quelle, { farbe: "#4b5563" });
  }
  return { breite: innen, hoehe: Math.ceil(quelle.length ? y + RAND : y), plaetze, texte, linien };
}

// ---- Browser ----
// Liest eine Legende aus ihrem HTML (Leiste der Karte, Legendenkasten der Auswertung), damit im Bild dasselbe steht wie
// auf der Seite. Erkennt: Titel (h2, b), Zeilen mit Farbfleck (.lzeile, .punktzeile, .stufe), Erklärzeilen (.klein).
// Sind in der Legende Werte angehakt, färbt die Karte nur nach diesen: Dann stehen auch nur sie im Bild (auf der Seite
// zeigt das Häkchen den Unterschied, im Bild gäbe es ihn nicht).
export function legendeAus(el, punktform = "kreis") {
  const legende = { titel: "", eintraege: [], hinweise: [] };
  if (!el) return legende;
  const farbeVon = (e) => (e && e.style && (e.style.backgroundColor || e.style.background)) || "";
  const nurGewaehlte = !!el.querySelector("button.lzeile.gewaehlt");
  const textOhneKnoepfe = (e) => { const k = e.cloneNode(true); k.querySelectorAll("button").forEach((b) => b.remove()); return k.textContent.replace(/\s+/g, " ").trim(); };
  for (const e of el.children) {
    if (e.matches("h2, h3, b")) { legende.titel = e.textContent.trim(); continue; }
    if (e.matches(".formzeile")) {
      legende.eintraege.push({ form: "voll", farbe: "#6b7280", text: "hausgenau verortet" }, { form: "ungenau", farbe: "#6b7280", text: "nur straßengenau oder nach dem Stadtplan 1935" });
      continue;
    }
    if (e.matches(".restzeile")) { legende.eintraege.push({ form: "voll", farbe: "#b9bec7", text: e.textContent.replace(/\s+/g, " ").trim() }); continue; }
    if (nurGewaehlte && e.matches("button.lzeile:not(.gewaehlt)")) continue;
    if (e.matches(".lzeile, .punktzeile")) {
      const fleck = e.querySelector(".fleck"), text = e.querySelector(".lt"), zahl = e.querySelector(".lz");
      legende.eintraege.push({ form: punktform, farbe: farbeVon(fleck), text: (text ? text.textContent : e.textContent).replace(/\s+/g, " ").trim(), zahl: zahl ? zahl.textContent.trim() : "" });
      continue;
    }
    if (e.matches(".stufe")) {
      const kasten = e.querySelector("span");
      legende.eintraege.push({ form: kasten && kasten.classList.contains("schraffur") ? "schraffur" : "flaeche", farbe: farbeVon(kasten), text: e.textContent.replace(/\s+/g, " ").trim() });
      continue;
    }
    if (e.matches(".klein")) {
      const ring = e.querySelector(".ringmuster"), t = textOhneKnoepfe(e);
      if (ring) legende.eintraege.push({ form: "ring", farbe: "#9ca3af", text: t });
      else if (t && !/wählen$|^Noch /.test(t)) legende.hinweise.push(t);
    }
  }
  return legende;
}

// Quellenangaben der Grundkarte, wie die Kartenquellen sie mitbringen (ohne die Quellen in `ohne`).
export function grundkartenQuellen(map, ohne = []) {
  const gefunden = new Set();
  for (const id of Object.keys((map.getStyle() || {}).sources || {})) {
    if (ohne.includes(id)) continue;
    const q = map.getSource(id), t = ohneTags(q && q.attribution);
    if (t) gefunden.add(t);
  }
  return [...gefunden];
}

// Kopie des Kartenbilds. Die Zeichenfläche einer WebGL-Karte ist nur im Augenblick des Zeichnens lesbar: deshalb ein
// neues Zeichnen anstoßen und im selben Zug kopieren. Wartet vorher, bis die Karte fertig geladen ist (höchstens 8 s).
export function kartenBild(map) {
  return new Promise((fertig, fehler) => {
    let los = false;
    const nimm = () => {
      if (los) return; los = true;
      map.once("render", () => {
        try {
          const q = map.getCanvas(), c = document.createElement("canvas");
          c.width = q.width; c.height = q.height;
          c.getContext("2d").drawImage(q, 0, 0);
          fertig(c);
        } catch (f) { fehler(f); }
      });
      map.triggerRepaint();
    };
    if (map.loaded() && !map.isMoving()) nimm();
    else { map.once("idle", nimm); setTimeout(nimm, 8000); }
  });
}

function zeichneZeichen(ctx, z, f) {
  const x = z.x * f, y = z.y * f, g = z.g * f, mx = x + g / 2, my = y + g / 2;
  ctx.save();
  ctx.lineWidth = Math.max(1, f);
  if (z.form === "flaeche" || z.form === "schraffur") {
    const b = g * 1.5, x1 = x - g * 0.25;
    ctx.fillStyle = z.form === "schraffur" ? "#ffffff" : z.farbe; ctx.fillRect(x1, y, b, g);
    if (z.form === "schraffur") {
      ctx.save(); ctx.beginPath(); ctx.rect(x1, y, b, g); ctx.clip(); ctx.strokeStyle = "#8b919c"; ctx.lineWidth = 1.5 * f;
      for (let d = -g; d < b + g; d += 4 * f) { ctx.beginPath(); ctx.moveTo(x1 + d, y + g); ctx.lineTo(x1 + d + g, y); ctx.stroke(); }
      ctx.restore();
    }
    ctx.strokeStyle = "#b5b5b5"; ctx.lineWidth = Math.max(1, f * 0.8); ctx.strokeRect(x1, y, b, g);
  } else {
    ctx.beginPath(); ctx.arc(mx, my, g / 2 - f * 0.5, 0, 2 * Math.PI);
    if (z.form === "ineinander") {
      ctx.fillStyle = z.farbe; ctx.fill();
      ctx.beginPath(); ctx.arc(mx, my, g * 0.3, 0, 2 * Math.PI); ctx.fillStyle = "#ffffff"; ctx.fill();
      ctx.beginPath(); ctx.arc(mx, my, g * 0.24, 0, 2 * Math.PI); ctx.fillStyle = z.farbe2 || "#111827"; ctx.fill();
    } else if (z.form === "linie") {
      ctx.beginPath(); ctx.moveTo(x - g * 0.2, my); ctx.lineTo(x + g * 1.1, my); ctx.setLineDash([3 * f, 2 * f]); ctx.strokeStyle = "#1f2328"; ctx.lineWidth = 1.6 * f; ctx.stroke();
    } else if (z.form === "ungenau") { ctx.setLineDash([2.5 * f, 2 * f]); ctx.strokeStyle = z.farbe; ctx.lineWidth = 1.6 * f; ctx.stroke(); }
    else {
      ctx.fillStyle = z.farbe; ctx.fill();
      ctx.strokeStyle = z.form === "ring" ? "#111827" : "rgba(0,0,0,.28)"; ctx.lineWidth = (z.form === "ring" ? 2 : 0.8) * f; ctx.stroke();
    }
  }
  ctx.restore();
}

// Setzt das Blatt zusammen. kartenCanvas: Kopie des Kartenbilds (Gerätepunkte), ausschnitt: { x, y, b, h } darin in
// Bildschirmpunkten, f: Gerätepunkte je Bildschirmpunkt, balken: Ergebnis von massstab() oder null.
export function zeichneBild(plan, kartenCanvas, ausschnitt, f, balken, { rahmen = true, schrift = 1 } = {}) {
  const c = document.createElement("canvas");
  c.width = Math.round(plan.breite * f); c.height = Math.round(plan.hoehe * f);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
  for (const r of plan.flaechen || []) { ctx.fillStyle = r.farbe; ctx.fillRect(r.x * f, r.y * f, r.b * f, r.h * f); if (r.rand && r.b > 0) { ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = Math.max(1, f * 0.6); ctx.strokeRect(r.x * f, r.y * f, r.b * f, r.h * f); } }
  const k = plan.karte;
  ctx.drawImage(kartenCanvas, ausschnitt.x * f, ausschnitt.y * f, ausschnitt.b * f, ausschnitt.h * f, k.x * f, k.y * f, k.b * f, k.h * f);
  if (rahmen) { ctx.strokeStyle = "#9aa0a6"; ctx.lineWidth = Math.max(1, f * 0.8); ctx.strokeRect(k.x * f, k.y * f, k.b * f, k.h * f); }
  if (balken) {
    const g = 10.5 * schrift * f, b = balken.punkte * f, x = (k.x + 10) * f, y = (k.y + k.h - 12) * f;
    ctx.font = `${g}px ${SCHRIFT}`;
    const tb = ctx.measureText(balken.text).width;
    ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.fillRect(x - 5 * f, y - g - 7 * f, Math.max(b, tb) + 10 * f, g + 14 * f);
    ctx.fillStyle = "#1f2328"; ctx.textBaseline = "alphabetic"; ctx.fillText(balken.text, x, y - 5 * f);
    ctx.strokeStyle = "#1f2328"; ctx.lineWidth = 1.5 * f;
    ctx.beginPath(); ctx.moveTo(x, y - 3 * f); ctx.lineTo(x, y + 1 * f); ctx.lineTo(x + b, y + 1 * f); ctx.lineTo(x + b, y - 3 * f); ctx.stroke();
  }
  for (const l of plan.linien) { ctx.strokeStyle = l.farbe; ctx.lineWidth = Math.max(1, f * (l.dicke || 0.8)); ctx.beginPath(); ctx.moveTo(l.x1 * f, l.y1 * f); ctx.lineTo(l.x2 * f, l.y2 * f); ctx.stroke(); }
  for (const z of plan.zeichen) zeichneZeichen(ctx, z, f);
  ctx.textBaseline = "alphabetic";
  for (const t of plan.texte) { ctx.font = `${t.fett ? "600 " : ""}${t.groesse * f}px ${SCHRIFT}`; ctx.fillStyle = t.farbe; ctx.fillText(t.text, t.x * f, t.y * f); }
  return c;
}

export function ladeBild(canvas, name) {
  return new Promise((fertig, fehler) => {
    canvas.toBlob((blob) => {
      if (!blob) return fehler(new Error("Bild konnte nicht erzeugt werden"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      fertig();
    }, "image/png");
  });
}

// Der ganze Weg: Kartenbild abgreifen, Blatt aufteilen, zeichnen. Gibt die fertige Zeichenfläche zurück.
//   map         MapLibre-Karte
//   ausschnitt  sichtbarer Teil der Karte in Bildschirmpunkten relativ zur Kartenfläche ({ x, y, b, h }) oder null = alles
//   ohneEbenen  Ebenen, die für das Bild ausgeblendet werden (Stadtplan 1935); ohneQuellen: deren Quellen
//   grundkarte  falsch = ohne die Zeile „Grundkarte: …“ (wenn mehrere Blätter zu einem Bild werden, steht sie dort einmal)
// Die Zeichenfläche trägt den Faktor Gerätepunkte je Bildschirmpunkt als .faktor.
export async function kartenblatt({ map, ausschnitt = null, titel, zeilen, legende, quelle, balken: anteile = null, tabelle = [], hinweise = [], schrift = 1, ohneEbenen = [], ohneQuellen = [], grundkarte = true }) {
  const versteckt = ohneEbenen.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
  let bild;
  try {
    for (const id of versteckt) map.setLayoutProperty(id, "visibility", "none");
    bild = await kartenBild(map);
  } finally {
    for (const id of versteckt) map.setLayoutProperty(id, "visibility", "visible");
  }
  const flaeche = map.getContainer().getBoundingClientRect(), f = bild.width / flaeche.width;
  const a = ausschnitt || { x: 0, y: 0, b: flaeche.width, h: flaeche.height };
  const mitte = map.unproject([a.x + a.b / 2, a.y + a.h / 2]);
  const balken = massstab(meterJePunkt(mitte.lat, map.getZoom()), Math.min(160, a.b * 0.3));
  const mess = document.createElement("canvas").getContext("2d");
  const messe = (t, g, fett) => { mess.font = `${fett ? "600 " : ""}${g}px ${SCHRIFT}`; return mess.measureText(t).width; };
  const grund = grundkarte ? grundkartenQuellen(map, ohneQuellen) : [];
  const plan = bildPlan({ breite: a.b, kartenhoehe: a.h, titel, zeilen, legende, balken: anteile, tabelle, hinweise, schrift, quelle: [...quelle, ...(grund.length ? [`Grundkarte: ${grund.join(" · ")}`] : [])], messe });
  const blatt = zeichneBild(plan, bild, a, f, balken, { schrift });
  blatt.faktor = f;
  return blatt;
}

// Mehrere Blätter (Zeichenflächen von kartenblatt) als Raster in ein Bild: Titel und Zeilen oben, Quellenzeilen unten.
export function fuegeZusammen(blaetter, { titel, zeilen = [], quelle = [], spalten = 2 }) {
  const f = blaetter[0].faktor || 1;
  const mess = document.createElement("canvas").getContext("2d");
  const messe = (t, g, fett) => { mess.font = `${fett ? "600 " : ""}${g}px ${SCHRIFT}`; return mess.measureText(t).width; };
  const plan = rasterPlan(blaetter.map((b) => ({ b: b.width / f, h: b.height / f })), { spalten, titel, zeilen, quelle, messe });
  const c = document.createElement("canvas");
  c.width = Math.round(plan.breite * f); c.height = Math.round(plan.hoehe * f);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
  plan.plaetze.forEach((p, i) => ctx.drawImage(blaetter[i], Math.round(p.x * f), Math.round(p.y * f)));
  for (const l of plan.linien) { ctx.strokeStyle = l.farbe; ctx.lineWidth = Math.max(1, f * 0.8); ctx.beginPath(); ctx.moveTo(l.x1 * f, l.y1 * f); ctx.lineTo(l.x2 * f, l.y2 * f); ctx.stroke(); }
  ctx.textBaseline = "alphabetic";
  for (const t of plan.texte) { ctx.font = `${t.fett ? "600 " : ""}${t.groesse * f}px ${SCHRIFT}`; ctx.fillStyle = t.farbe; ctx.fillText(t.text, t.x * f, t.y * f); }
  c.faktor = f;
  return c;
}

// Fertige Zeichenfläche (Kartenfelder nebeneinander, mit eigenem Rand) als Blatt mit Titel, Legende, Hinweisen und Quelle fassen.
export function fasseEin(flaeche, { titel, zeilen = [], legende = null, hinweise = [], quelle = [], schrift = 1 }) {
  const f = flaeche.faktor || 1, b = flaeche.width / f, h = flaeche.height / f, mess = document.createElement("canvas").getContext("2d");
  const messe = (t, g, fett) => { mess.font = `${fett ? "600 " : ""}${g}px ${SCHRIFT}`; return mess.measureText(t).width; };
  const plan = bildPlan({ breite: b - 2 * RAND, kartenhoehe: h, titel, zeilen, legende, hinweise, quelle, schrift, messe });
  plan.karte.x = 0; plan.karte.b = b;
  return zeichneBild(plan, flaeche, { x: 0, y: 0, b, h }, f, null, { rahmen: false });
}
