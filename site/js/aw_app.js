// Auswertung (auswertung.html): zweite Ebene neben der Karte mit Mehrfachauswahl (karte.html).
//   links   Auswahl über zwölf Merkmale, dieselbe Bedienung wie auf der Karte (Ausklappfeld, Marken)
//   Mitte   Karte der Auswahl als Stadtteilflächen, Sechsecke oder Punkte
//   rechts  Auswertungsblatt: Kopfzahl mit Anteil und Stadtwert, Verteilungen je Merkmal, Tabelle der Stadtteile, CSV
// Gerechnet wird je Eintrag auf der Eintragstabelle (aw_daten.js, aw_rechnen.js): Stellung UND Berufsgruppe meinen dieselbe Person.
import { Lader } from "./daten.js";
import { esc, schriftFarbe } from "./popup.js";
import { STILE, ESSEN_MITTE, FARBEN } from "./konfig.js";
import { hell } from "./kontur.js";
import { falte } from "./schluessel.js";
import { csvZeile, csvAusTreffern, nurHaeuser, HAEUSER_HINWEIS, herunterladen, exportFortschritt, TRENNER } from "./exportcsv.js";
import { ladeHaustabelle } from "./neu_haustabelle.js";
import { ladeEintraege, MERKMALE, merkmal, spalte, wertText, wertFarbe, EINFAERBEN, BLATT, FORMEN } from "./aw_daten.js";
import { GLEICHSTAND } from "./neu_merkmale.js";
import { schraffurEinrichten } from "./schraffur.js";
import { rechne, verteilung, grundlage, flaechen, sechsecke, punkte, stellenJeHaus, einheit, bezugMerkmale } from "./aw_rechnen.js";
import { lies, schreibe, bereinige, ausKarte } from "./aw_zustand.js";
import { lies as kLies } from "./neu_zustand.js";
import { loeseMarke } from "./neu_marken.js";
import { einzelVon, istEinzel, klasseVon, einzelZahlen, einzelHtml, klasseSchalter, klassenHinweis, EINZEL_HINWEIS } from "./eigentuemer_wahl.js";
import { STADTTEILE_GEO } from "./neu_karte.js";
import { Ansage } from "./meldungen.js";
import { QUELLE } from "./zitat.js";
import { auswahlZeilen, vorschlagName } from "./merkliste.js";
import { merklisteEinrichten } from "./merkliste_feld.js";
import { kartenblatt, legendeAus, ladeBild, dateiName, lesbareAdresse } from "./bild.js";

const $ = (s) => document.querySelector(s);
const zahlText = (n) => Number(n).toLocaleString("de-DE");
const prozent = (a, b) => (b ? `${(100 * a / b).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %` : "–");
const prozentWert = (w) => `${(100 * w).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
const KLEIN = 50;                             // Tabelle: ab so vielen Angaben ein grauer Anteil mit Vermerk (Christos 2026-12-14, S08.F4)
const klein = (fl, x) => fl.anteil && x.k < 0 && x.bezug >= KLEIN;
const MIN_N = { stadtteile: 200, hex: 50 };   // Mindestzahl im Nenner je Feld, wie MIN_N der Schlaglichter (ansicht.js)
const STUFEN = ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"];   // fünf Klassen, hell nach dunkel (ColorBrewer PuBu)
const FORMTEXT = { stadtteile: "Stadtteile", hex: "Sechsecke", punkte: "Punkte" };

const lader = new Lader(), ansage = new Ansage($("#ansage"));
let z = lies(location.search);
const ui = { klasse: "", offen: null, facettensuche: "", unbekannt: [], format: "komma" };
let T = null, E = null, R = null, namen = {}, stand = "", karte = null, popup = null;
let geo = null, hex = null, feldStadtteil = null, F = null, tabelleSt = null;

const werteVon = (m) => spalte(E, m).werte;
const bekannte = (m) => (m.einzeln && einzelVon(T) ? [...werteVon(m), ...einzelVon(T).werte] : werteVon(m));   // dazu die benannten Eigentümer
const text = (m, w) => wertText(m, w, namen);
const farbfleck = (farbe) => `<i class="fleck${hell(farbe) ? " hell" : ""}" style="background:${esc(farbe)}"></i>`;
const wertAttr = (m, w) => `data-wert="${esc(m.k)}:${esc(w)}"`;
const gewaehlt = () => MERKMALE.filter((m) => z.wahl[m.k].length);
const auswahlText = () => gewaehlt().map((m) => `${m.titel}: ${z.wahl[m.k].map((w) => text(m, w)).join(", ")}`).join("; ") || "keine (alle verorteten Einträge)";

const haeuserVon = (r) => { const l = []; for (let h = 0; h < T.n; h++) if (r.inAuswahl[h]) l.push(h); return l; };

// ---- Auswahl links ----
function markenHtml() {
  const marken = MERKMALE.flatMap((m) => z.wahl[m.k].map((w) => `<span class="marke" title="${esc(m.titel)}"><small>${esc(m.kurz || m.titel)}${istEinzel(m, w) ? ` · ${esc(text(m, klasseVon(T, w)))}` : ""}</small> ${esc(text(m, w))}` +
    `<button type="button" data-weg="${esc(m.k)}:${esc(w)}" aria-label="${esc(m.titel)} ${esc(text(m, w))} abwählen">✕</button></span>`));
  return marken.length ? marken.join("") + (marken.length > 1 ? `<button type="button" class="alles-weg" data-alles-weg="1">alles aufheben</button>` : "")
    : `<span class="leer">Noch nichts gewählt: alle ${zahlText(E.n)} verorteten Einträge.</span>`;
}
function merkmaleHtml() {
  return [...new Set(MERKMALE.map((m) => m.gruppe))].map((g) => `<div class="mzeile"><span class="mgruppe">${esc(g)}</span>` + MERKMALE.filter((m) => m.gruppe === g).map((m) => {
    const n = z.wahl[m.k].length;
    return `<button type="button" class="merkmal${n ? " aktiv" : ""}${ui.offen === m.k ? " offen" : ""}" data-merkmal="${esc(m.k)}" aria-expanded="${ui.offen === m.k}" aria-controls="ausklapp">${esc(m.titel)}${n ? ` <b>${n}</b>` : ""} <span class="pfeil" aria-hidden="true">›</span></button>`;
  }).join("") + `</div>`).join("");
}
function ausklappHtml() {
  const m = merkmal(ui.offen), werte = werteVon(m), zahl = R.zahl[m.k], wahl = z.wahl[m.k], q = falte(ui.facettensuche.trim());
  let reihen = [];
  for (let c = 1; c < zahl.length; c++) reihen.push(c);
  if (q) reihen = reihen.filter((c) => falte(text(m, werte[c])).includes(q));
  if (m.ordnung) reihen.sort((a, b) => m.ordnung.indexOf(werte[a]) - m.ordnung.indexOf(werte[b]));
  else reihen.sort((a, b) => (wahl.includes(werte[b]) - wahl.includes(werte[a])) || (zahl[b] - zahl[a]) || text(m, werte[a]).localeCompare(text(m, werte[b]), "de"));
  // Lange Listen: Werte ohne Treffer weglassen; wer sucht, sieht sie mit der Zahl 0 (sonst hieße es fälschlich „gibt es nicht“).
  if (werte.length > 21 && !q) reihen = reihen.filter((c) => zahl[c] > 0 || wahl.includes(werte[c]));
  const gesamt = reihen.length;
  if (m.max && !q) reihen = reihen.slice(0, Math.max(m.max, wahl.length));
  const was = m.gewicht ? "Betriebe" : m.haus ? "Häuser" : "Einträge";   // Merkmale des Hauses zählen Häuser (aw_rechnen.js)
  // Häuser je benanntem Eigentümer bei sonst gleicher Auswahl
  const zahlen = m.einzeln && einzelVon(T) && einzelVon(T).werte.length ? einzelZahlen(T, haeuserVon(rechne(E, MERKMALE, { ...z.wahl, besitz: [] }))) : null;
  return `<div class="akopf"><h2 id="ausklapp-titel" tabindex="-1">${esc(m.titel)}</h2><button type="button" class="zu" data-ausklapp-zu="1" aria-label="Feld schließen">✕</button></div>` +
    `<p class="klein">${esc(m.hinweis || "")}${zahlen ? ` ${EINZEL_HINWEIS}` : ""}</p>` +
    (m.suche ? `<input type="search" id="facettensuche" placeholder="${esc(m.titel)} suchen …" value="${esc(ui.facettensuche)}" autocomplete="off" aria-label="${esc(m.titel)} suchen">` : "") +
    `<div class="azeile"><span class="klein">Zahl = ${was} bei sonst gleicher Auswahl</span>${wahl.length ? `<button type="button" data-leeren="${esc(m.k)}">Auswahl leeren</button>` : ""}</div>` +
    `<div class="werte">` + (reihen.length ? reihen.map((c) => { const w = werte[c], an = wahl.includes(w);
      const pille = `<button type="button" class="wert${an ? " gewaehlt" : ""}${zahl[c] ? "" : " null"}" ${wertAttr(m, w)} aria-pressed="${an}">${m.farbe ? farbfleck(wertFarbe(m, w)) : ""}${esc(text(m, w))} <small>${zahlText(zahl[c])}</small></button>`;
      if (!zahlen || q) return pille + klassenHinweis(m, w);
      return `<span class="klassenzeile">${pille}${klasseSchalter(T, w, ui.klasse === w)}</span>` + (ui.klasse === w ? einzelHtml(T, { klasse: w, wahl, zahlen }) : "") + klassenHinweis(m, w); }).join("")
      : zahlen ? "" : `<div class="klein">Kein Wert passt zu „${esc(ui.facettensuche)}“.</div>`) + (zahlen && q ? einzelHtml(T, { q: ui.facettensuche, wahl, zahlen }) : "") + `</div>` +
    (gesamt > reihen.length ? `<p class="klein">${zahlText(gesamt - reihen.length)} weitere Werte: über die Suche oben.</p>` : "") +
    `<div class="afuss"><span><b>${zahlText(R.summe.auswahl)}</b> ${esc(einheit(MERKMALE, z.wahl)[R.summe.auswahl === 1 ? 0 : 1])} in der Auswahl</span><button type="button" class="fertig" data-ausklapp-zu="1">Fertig</button></div>`;
}

// ---- Auswertungsblatt rechts ----
// Kopfzahl: die Auswahl und, sobald ein Merkmal der Einträge gewählt ist, ihr Anteil am Bezug, im Stadtteil und in der Stadt.
function kopfHtml() {
  const e = einheit(MERKMALE, z.wahl), s = R.summe;
  const kopf = `<div class="aw-summe"><b>${zahlText(s.auswahl)}</b> ${esc(e[s.auswahl === 1 ? 0 : 1])} in <b>${zahlText(R.haeuser)}</b> ${R.haeuser === 1 ? "Haus" : "Häusern"}</div>`;
  if (!R.treffer.length) {
    // Leere Auswahl: am häufigsten, weil Merkmale der Einwohner (Teil I) und des Gewerbes (Teil III) zusammen gewählt sind.
    const gemischt = gewaehlt().some((m) => m.einheit === "Einwohner") && gewaehlt().some((m) => m.gewicht);
    return kopf + `<div class="hinweis warn">${gemischt ? "Merkmale der Einwohner und des Gewerbes sind zusammen gewählt. Kein Eintrag ist beides zugleich: Ein Einwohner steht in Teil I, ein Betrieb in Teil III. Die Karte versteht dieselbe Wahl als „Häuser, in denen beides vorkommt“; die Auswertung rechnet je Eintrag. Eine der beiden Seiten an den Marken links abwählen."
      : "Kein Eintrag erfüllt alle gewählten Merkmale zugleich. Einen Wert an den Marken links abwählen."}</div>`;
  }
  if (!R.eng) return kopf + `<p class="klein">Ein gewählter Wert der Einträge (etwa eine Stellung, eine Berufsgruppe oder eine Branche) ergibt einen Anteil und färbt die Flächenkarte. Eine Zeile im Blatt anklicken genügt.</p>`;
  // „mit bestimmter Angabe zu …“ nur für Merkmale, die den Nenner einengen; der Stand tut das nicht (ohne Vermerk zählt mit).
  const wozu = bezugMerkmale(MERKMALE, z.wahl).map((m) => esc(m.titel)).join(" und ");
  return kopf + `<div class="aw-anteil"><b>${prozent(s.auswahl, s.bezug)}</b> der ${zahlText(s.bezug)} ${esc(e[2] === "Einträgen" || e[2] === "Betrieben" ? e[1] : e[2])}${wozu ? ` mit bestimmter Angabe zu ${wozu}` : ""}` +
    (R.stadtteilAktiv ? ` in ${z.wahl.stadtteil.length === 1 ? esc(z.wahl.stadtteil[0]) : "den gewählten Stadtteilen"}<span class="stadt">Ganze Stadt: <b style="font-size:inherit">${prozent(s.auswahlStadt, s.bezugStadt)}</b> (${zahlText(s.auswahlStadt)} von ${zahlText(s.bezugStadt)})</span>` : "") + `</div>` +
    // Der Nenner oben sind nur die Einträge mit bestimmter Angabe; sind das wenige, steht es dabei (S10.F2).
    bezugMerkmale(MERKMALE, z.wahl).filter((m) => m.fehl).map((m) => grundlage(m, verteilung(E, m, R, 0)).saetze.join(" ")).filter(Boolean).map((t) => `<div class="hinweis warn">${esc(t)}</div>`).join("");
}
// ---- Gegenüberstellung: ein Vergleichswert je Zeile (Christos 2026-12-14, S08.F2 und S08.F3) ----
// G = { art, name, kurz, R } oder null. Ohne eigene Wahl: mit Stadtteil dieselbe Auswahl in der ganzen Stadt, sonst die ganze Stadt.
let G = null;
const weitereWahl = () => MERKMALE.some((m) => m.k !== "stadtteil" && z.wahl[m.k].length);
async function gemerkteWahl(mit) {
  if (mit[0] === "a") { const y = lies(mit.slice(2)); const fehlt = bereinige(y, bekannte); return { wahl: y.wahl, ohne: [...y.ohne, ...fehlt] }; }
  const zk = kLies(mit.slice(2)), marken = [];
  for (const x of zk.s) { const l = await loeseMarke(x, T, lader).catch(() => null); if (l) marken.push(l); }
  const y = lies(ausKarte(zk, marken)), fehlt = bereinige(y, bekannte);
  return { wahl: y.wahl, ohne: [...y.ohne, ...fehlt] };
}
const gSpeicher = new Map();                                 // „mit“ → gerechnete Vergleichsauswahl
async function rechneGegen() {
  const art = z.mit || (R.stadtteilAktiv ? "auswahl" : "stadt"), irgend = gewaehlt().length > 0;
  if (art === "auswahl") return R.stadtteilAktiv ? { art, name: weitereWahl() ? "dieselbe Auswahl in der ganzen Stadt" : "ganze Stadt", kurz: "Stadt", zahl: R.stadt } : null;
  if (art === "stadt" && !irgend) return null;                 // ganze Stadt gegen sich selbst
  if (!gSpeicher.has(art)) {
    const g = art === "stadt" ? { wahl: {}, ohne: [] } : await gemerkteWahl(art);
    gSpeicher.set(art, { ohne: g.ohne, R: rechne(E, MERKMALE, g.wahl) });
  }
  const g = gSpeicher.get(art);
  return { art, name: art === "stadt" ? "ganze Stadt" : z.mitn || "gemerkte Auswahl", kurz: art === "stadt" ? "Stadt" : "Vergl.", zahl: g.R.zahl, ohne: g.ohne, summe: g.R.summe.auswahl, haeuser: g.R.haeuser };
}
function gegenHtml() {
  const stadt = !R.stadtteilAktiv || weitereWahl(), eintraege = merkliste.liste().filter((e) => e.seite === "karte" || e.seite === "auswertung");
  const jetzt = z.mit || (R.stadtteilAktiv ? "auswahl" : "stadt"), o = (w, t) => `<option value="${esc(w)}"${w === jetzt ? " selected" : ""}>${esc(t)}</option>`;
  const gemerkt = eintraege.map((e) => [`${e.seite[0]}:${e.q}`, e.name]);
  if (/^[ka]:/.test(jetzt) && !gemerkt.some(([w]) => w === jetzt)) gemerkt.unshift([jetzt, z.mitn || "gemerkte Auswahl"]);
  return `<div class="gegen"><label for="mit">Vergleichen mit</label> <select id="mit">` + (R.stadtteilAktiv ? o("auswahl", weitereWahl() ? "derselben Auswahl in der ganzen Stadt" : "der ganzen Stadt") : "") +
    (stadt ? o("stadt", weitereWahl() && R.stadtteilAktiv ? "der ganzen Stadt, alle Einträge" : "der ganzen Stadt") : "") +
    (gemerkt.length ? `<optgroup label="Gemerkte Auswahlen">${gemerkt.map(([w, n]) => o(w, n)).join("")}</optgroup>` : "") + `</select>` +
    (gemerkt.length ? "" : `<span class="klein">Auch gemerkte Auswahlen erscheinen hier.</span>`) +
    (G ? `<div class="klein gegenlegende"><i class="probe auswahl"></i> diese Auswahl <i class="probe vergleich"></i> ${esc(G.name)}${G.summe !== undefined && G.art !== "stadt" ? ` (${zahlText(G.summe)} Einträge in ${zahlText(G.haeuser)} Häusern)` : ""}</div>` : `<div class="klein">Gewählt ist nichts: Das Blatt zeigt die ganze Stadt. Ein Vergleichswert erscheint mit der ersten Auswahl.</div>`) +
    (G && G.ohne && G.ohne.length ? `<div class="hinweis warn">In der Vergleichsauswahl nicht enthalten: ${G.ohne.map(esc).join("; ")}.</div>` : "") + `</div>`;
}
function blockHtml(k, max) {
  const m = merkmal(k), v = verteilung(E, m, R, max, G ? G.zahl[k] : undefined);
  if (!v.summe && !v.fehl) return "";
  const wahl = z.wahl[k], mitStadt = !!G && v.summeStadt > 0;
  let groesste = 0;
  for (const r of v.zeilen) groesste = Math.max(groesste, r.anteil, mitStadt ? r.stadt : 0);
  const fehlText = m.fehl ? text(m, m.fehl) : "";
  const nenner = v.summe + v.fehl, g = grundlage(m, v), vorbehalt = [...g.saetze, mitStadt ? g.satzStadt : ""].filter(Boolean).join(" ");
  return `<section class="block${g.duenn || g.klein ? " duenne-grundlage" : ""}"><h2>${esc(m.titel)}</h2>` +
    `<div class="klein">${zahlText(v.summe)} ${esc(m.einheit === "Einwohner" ? "eingetragene Personen" : m.einheit)}${m.fehl ? " mit bestimmter Angabe" : ""}${max && v.alle > max ? `; die ${max} häufigsten von ${v.alle} Werten` : ""}</div>` +
    (vorbehalt ? `<div class="hinweis warn">${esc(vorbehalt)}</div>` : "") +
    v.zeilen.map((r) => `<button type="button" class="reihe${wahl.includes(r.wert) ? " gewaehlt" : ""}" ${wertAttr(m, r.wert)} aria-pressed="${wahl.includes(r.wert)}" title="Anklicken: als Filter setzen oder aufheben">` +
      `<span class="rt">${m.farbe ? farbfleck(wertFarbe(m, r.wert)) : ""}${esc(text(m, r.wert))}</span>` +
      `<span class="rz">${zahlText(r.n)} · <b>${prozentWert(r.anteil)}</b>${mitStadt ? `<span class="stadtwert" title="${esc(G.name)}: ${zahlText(r.nStadt)}">${G.kurz} ${prozentWert(r.stadt)}</span>` : ""}</span>` +
      `<span class="balken"><span style="width:${(100 * r.anteil / groesste).toFixed(1)}%;${m.farbe ? `background:${esc(wertFarbe(m, r.wert))}` : ""}"></span>` +
      `</span>` + (mitStadt ? `<span class="balken gegenbalken"><span style="width:${Math.min(100, 100 * r.stadt / groesste).toFixed(1)}%"></span></span>` : "") + `</button>`).join("") +
    (v.fehl ? `<button type="button" class="reihe fehl${wahl.includes(m.fehl) ? " gewaehlt" : ""}" ${wertAttr(m, m.fehl)} aria-pressed="${wahl.includes(m.fehl)}" title="Nicht in den Anteilen oben enthalten">` +
      `<span class="rt">${esc(fehlText)}</span><span class="rz">${zahlText(v.fehl)} · ${prozent(v.fehl, nenner)} aller ${zahlText(nenner)} ${esc(m.einheit === "Einwohner" ? "eingetragenen Personen" : m.einheit)}</span></button>` : "") +
    // Stand: „ohne Vermerk“ zählt im Nenner mit und steht deshalb mit seinem Anteil da (kein Filterwert).
    (v.leer ? `<div class="reihe fehl fest" title="In den Anteilen oben mitgezählt"><span class="rt">${esc(v.leerText)}</span><span class="rz">${zahlText(v.leer)} · <b>${prozent(v.leer, v.summe)}</b>` +
      `${mitStadt ? `<span class="stadtwert">${G.kurz} ${prozentWert(v.leerStadt / v.summeStadt)}</span>` : ""}</span></div>` : "") + `</section>`;
}
function verteilungHtml() {
  return gegenHtml() +
    BLATT.map(([k, max]) => blockHtml(k, max)).join("");
}
// Tabelle der Stadtteile: dieselben Zahlen wie die Flächenkarte, zum Nachlesen und Sortieren nach Anteil.
function stadtteilTabelle() {
  const st = T.code.stadtteil, feldVon = new Int32Array(T.n);
  for (let h = 0; h < T.n; h++) feldVon[h] = st.nr[h] - 1;
  const fl = flaechen(R, feldVon, st.werte.length - 1, MIN_N.stadtteile, true);   // alle Stadtteile, auch wenn einzelne gewählt sind
  const zeilen = st.werte.slice(1).map((name, i) => ({ name, ...fl.feld(i) })).filter((x) => x.n > 0 || x.bezug > 0);
  zeilen.sort((a, b) => (fl.anteil ? (b.k >= 0) - (a.k >= 0) || klein(fl, b) - klein(fl, a) || b.w - a.w : b.n - a.n) || a.name.localeCompare(b.name, "de"));
  return { fl, zeilen };
}
function stadtteileHtml() {
  const { fl, zeilen } = tabelleSt, e = einheit(MERKMALE, z.wahl), wahl = z.wahl.stadtteil;
  return `<div class="klein">${fl.anteil ? `Anteil der Auswahl an den ${esc(e[2])} des Stadtteils${bezugMerkmale(MERKMALE, z.wahl).length ? " mit bestimmter Angabe" : ""}. Ab ${fl.min} Angaben gilt der Anteil wie auf der Karte; zwischen ${KLEIN} und ${fl.min} steht er grau mit „kleine Grundlage“, darunter gar nicht.` : `Zahl der ${esc(e[1])} je Stadtteil. Sie hängt an der Größe des Stadtteils; erst ein gewählter Wert ergibt einen Anteil.`} Alle Stadtteile, auch wenn einzelne gewählt sind; ein Stadtteil lässt sich hier oder auf der Karte wählen.</div>` +
    `<table class="aw-tabelle"><thead><tr><th scope="col">Stadtteil</th><th scope="col">Auswahl</th>${fl.anteil ? `<th scope="col">von</th><th scope="col">Anteil</th>` : ""}</tr></thead><tbody>` +
    zeilen.map((x) => `<tr class="${wahl.includes(x.name) ? "gewaehlt" : ""}${fl.anteil && x.k < 0 ? " duenn" : ""}"><td><button type="button" data-wert="stadtteil:${esc(x.name)}" aria-pressed="${wahl.includes(x.name)}">${esc(x.name)}</button></td>` +
      `<td><span>${zahlText(x.n)}</span></td>${fl.anteil ? `<td><span>${zahlText(x.bezug)}</span></td><td><span>${x.k >= 0 ? prozentWert(x.w) : klein(fl, x) ? `<span title="${zahlText(x.n)} von nur ${zahlText(x.bezug)}: Ein einzelner Eintrag verschiebt den Anteil spürbar.">${prozentWert(x.w)} <small>kleine Grundlage</small></span>` : "–"}</span></td>` : ""}</tr>`).join("") + `</tbody></table>`;
}
function blattHtml() {
  const reiter = [["verteilung", "Verteilung"], ["stadtteile", "Stadtteile"]];
  return kopfHtml() + `<div class="aw-reiter" role="group" aria-label="Ansicht des Blatts">` + reiter.map(([k, t]) => `<button type="button" data-reiter="${k}" aria-pressed="${z.reiter === k}">${t}</button>`).join("") + `</div>` +
    (z.reiter === "stadtteile" ? stadtteileHtml() : verteilungHtml()) +
    `<div class="aw-laden"><span class="mgruppe">Als Datei</span><button type="button" data-csv="verteilung">Verteilung</button><button type="button" data-csv="stadtteile">Stadtteile</button>` +
    `<button type="button" data-csv="eintraege" title="Bis 5.000 Einträge die Einträge selbst, darüber die Liste der Häuser">Einträge</button>` +
    `<select id="format" aria-label="Format der CSV-Datei"><option value="komma"${ui.format === "komma" ? " selected" : ""}>CSV mit Komma (R, Python)</option><option value="semikolon"${ui.format === "semikolon" ? " selected" : ""}>CSV mit Semikolon (Excel)</option></select> <a class="klein spaltenhilfe" href="ueber.html#daten" target="_blank" rel="noopener">Was steht in den Spalten?</a></div>` +
    `<div class="klein">Auswahl: ${esc(auswahlText())}. Datenstand ${esc(stand)}; nur verortete Einträge. Lizenz der Daten: CC BY-SA 4.0.</div>`;
}

// ---- Karte in der Mitte ----
function karteBauen() {
  karte = new maplibregl.Map({ container: "karte", style: STILE.positron, center: ESSEN_MITTE, zoom: 10.6, minZoom: 9, maxZoom: 18, attributionControl: false });
  karte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  karte.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Adressbuch-Transkription: <a href="https://des.genealogy.net/essen1936/" rel="noopener">Verein für Computergenealogie</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" rel="noopener">CC BY-SA 4.0</a>' }), "bottom-right");
  popup = new maplibregl.Popup({ closeButton: false, closeOnClick: true, offset: 8, className: "aw-popup", maxWidth: "260px" });
  karte.on("load", () => {
    const leer = { type: "FeatureCollection", features: [] };
    karte.addSource("flaechen", { type: "geojson", data: leer });
    karte.addSource("punkte", { type: "geojson", data: leer });
    const stufe = ["match", ["get", "k"], 0, STUFEN[0], 1, STUFEN[1], 2, STUFEN[2], 3, STUFEN[3], 4, STUFEN[4], "#e5e5e5"];
    karte.addLayer({ id: "flaechen", type: "fill", source: "flaechen", paint: { "fill-color": stufe, "fill-opacity": ["case", ["<", ["get", "k"], 0], 0.35, 0.8] } });
    karte.addLayer({ id: "flaechen-rand", type: "line", source: "flaechen", paint: { "line-color": "#ffffff", "line-width": 0.8 } });
    schraffurEinrichten(karte, "flaechen", "flaechen-rand");   // Felder ohne Anteil: schraffiert wie in der Legende
    karte.addLayer({ id: "flaechen-wahl", type: "line", source: "flaechen", filter: ["in", ["get", "name"], ["literal", []]], paint: { "line-color": "#111827", "line-width": 2.4 } });
    karte.addLayer({ id: "punkte", type: "circle", source: "punkte", paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["min", 3, ["+", 0.7, ["*", 0.25, ["sqrt", ["get", "n"]]]]], 14, ["min", 11, ["+", 2.5, ["*", 1.1, ["sqrt", ["get", "n"]]]]], 17, ["min", 18, ["+", 5, ["*", 1.6, ["sqrt", ["get", "n"]]]]]],
      "circle-color": ["to-color", ["get", "c"]], "circle-opacity": 0.88, "circle-stroke-color": "#fff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 0, 14, 0.8] } });
    const flaechenText = (p) => (F && F.anteil ? `${zahlText(p.n)} von ${zahlText(p.bezug)}${p.k >= 0 ? ` (${prozent(p.n, p.bezug)})` : ` – unter ${F.min} im Nenner, kein Anteil`}` : `${zahlText(p.n)} ${esc(einheit(MERKMALE, z.wahl)[1])}`);
    karte.on("mousemove", "flaechen", (ev) => { const p = ev.features[0].properties; karte.getCanvas().style.cursor = z.form === "stadtteile" ? "pointer" : "";
      popup.setLngLat(ev.lngLat).setHTML(`${p.name ? `<b>${esc(p.name)}</b><br>` : ""}${flaechenText(p)}`).addTo(karte); });
    karte.on("mouseleave", "flaechen", () => { popup.remove(); karte.getCanvas().style.cursor = ""; });
    // Klick auf eine Stadtteilfläche wählt den Stadtteil an oder ab; auf ein Sechseck zeigt er dessen Zahlen (auch ohne Maus).
    karte.on("click", "flaechen", (ev) => { const p = ev.features[0].properties;
      if (z.form === "stadtteile" && p.name) return umschalten("stadtteil", p.name);
      popup.setLngLat(ev.lngLat).setHTML(flaechenText(p)).addTo(karte); });
    karte.on("click", "punkte", (ev) => { const h = ev.features[0].properties.h, st = T.code.stadtteil;
      popup.setLngLat([T.lng[h], T.lat[h]]).setHTML(`<b>${esc(T.adresse[h])}</b><br>${esc(st.werte[st.nr[h]] || "ohne Stadtteil")} · ${zahlText(R.nHaus[h])} in der Auswahl<br><a href="karte.html?id=${encodeURIComponent(T.id[h])}" target="_blank" rel="noopener">Haus auf der Karte öffnen ›</a>`).addTo(karte); });
    karte.on("mouseenter", "punkte", () => { karte.getCanvas().style.cursor = "pointer"; });
    karte.on("mouseleave", "punkte", () => { karte.getCanvas().style.cursor = ""; });
    zeichneKarte();
  });
}
function zeichneKarte() {
  if (!karte || !karte.getSource("punkte") || !R) return;
  const sicht = (id, an) => karte.setLayoutProperty(id, "visibility", an ? "visible" : "none"), alsPunkte = z.form === "punkte";
  sicht("punkte", alsPunkte); sicht("flaechen", !alsPunkte); sicht("flaechen-rand", !alsPunkte); sicht("flaechen-wahl", z.form === "stadtteile");
  popup.remove();
  if (alsPunkte) {
    const m = merkmal(z.farbe), werte = werteVon(m), P = punkte(E, MERKMALE, R, z.farbe);
    karte.getSource("punkte").setData({ type: "FeatureCollection", features: P.haeuser.map((h, i) => ({ type: "Feature", geometry: { type: "Point", coordinates: [T.lng[h], T.lat[h]] },
      properties: { h, n: P.n[i], c: P.platz[i] < 0 ? GLEICHSTAND : wertFarbe(m, werte[P.platz[i]]) } })) });
    F = null;
  } else if (z.form === "stadtteile") {
    F = flaechen(R, feldStadtteil, geo.features.length, MIN_N.stadtteile, true);   // Vergleich über die ganze Stadt; gewählte Stadtteile sind umrandet
    karte.getSource("flaechen").setData({ type: "FeatureCollection", features: geo.features.map((f, i) => ({ type: "Feature", geometry: f.geometry, properties: { name: f.properties.id, ...F.feld(i) } })) });
    karte.setFilter("flaechen-wahl", ["in", ["get", "name"], ["literal", z.wahl.stadtteil]]);
  } else {
    F = flaechen(R, hex.von, hex.ecken.length, MIN_N.hex);
    karte.getSource("flaechen").setData({ type: "FeatureCollection", features: hex.ecken.map((ring, i) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: { name: "", ...F.feld(i) } })).filter((f) => f.properties.k > -2) });
  }
  zeichneLegende();
}
function zeichneLegende() {
  const el = $("#kartenlegende"), e = einheit(MERKMALE, z.wahl);
  if (z.form === "punkte") {
    const m = merkmal(z.farbe), v = verteilung(E, m, R, 0);
    el.innerHTML = `<b>Punkte: ${esc(m.titel)}</b><div class="klein">Ein Punkt je Haus der Auswahl; Größe: ${esc(e[1])} der Auswahl im Haus. Farbe: ${m.haus ? "Wert des Hauses" : "häufigster Wert unter den Einträgen der Auswahl im Haus"}.</div>` +
      (m.haus ? "" : `<div class="punktzeile">${farbfleck(GLEICHSTAND)}mehrere Werte gleich häufig</div>`) +
      v.zeilen.slice(0, 12).map((r) => `<div class="punktzeile">${farbfleck(wertFarbe(m, r.wert))}${esc(text(m, r.wert))}</div>`).join("") +
      (m.fehl && v.fehl ? `<div class="punktzeile">${farbfleck(wertFarbe(m, m.fehl))}${esc(text(m, m.fehl))}</div>` : "");
    return;
  }
  const name = z.form === "stadtteile" ? "Stadtteile" : "Sechsecke (rund 200 m)";
  const umfang = z.form === "stadtteile" && z.wahl.stadtteil.length ? ` Die Karte vergleicht alle Stadtteile; die gewählten sind umrandet.` : "";
  const wert = (w) => (F.anteil ? prozentWert(w) : zahlText(Math.round(w))), g = F.grenzen;
  const bereiche = [`bis ${wert(g[0])}`, `bis ${wert(g[1])}`, `bis ${wert(g[2])}`, `bis ${wert(g[3])}`, `über ${wert(g[3])}`];
  el.innerHTML = `<b>${name}</b><div class="klein">${F.anteil ? `Anteil der Auswahl an den ${esc(e[2])} des Feldes${bezugMerkmale(MERKMALE, z.wahl).length ? " mit bestimmter Angabe zu den gewählten Merkmalen" : ""}.`
    : `Zahl der ${esc(e[1])} je Feld. Erst ein gewählter Wert ergibt einen Anteil.${z.form === "stadtteile" ? " Absolute Zahlen je Stadtteil hängen an dessen Größe." : ""}`}${umfang}</div>` +
    (F.gueltige ? STUFEN.map((c, i) => `<div class="stufe"><span style="background:${c}"></span>${bereiche[i]}</div>`).join("") : `<div class="klein">Kein Feld erreicht die Mindestzahl.</div>`) +
    (F.anteil ? `<div class="stufe"><span class="schraffur"></span>unter ${F.min} im Nenner: kein Anteil</div>` : "") +
    (F.gueltige ? `<div class="klein">Fünf gleich stark besetzte Klassen (Quintile der ${zahlText(F.gueltige)} gezeigten Felder).</div>` : "");
}

// ---- Merkliste (merkliste_feld.js) und Bild der Karte (bild.js) ----
const auswahlInWorten = () => auswahlZeilen(MERKMALE, z.wahl, text);
const merkName = () => `${vorschlagName(auswahlInWorten())} (${FORMTEXT[z.form]})`.slice(0, 80);
const merkliste = merklisteEinrichten({
  seite: "auswertung",
  aktuell: () => ({ q: schreibe(z), name: merkName(), beschreibung: `${auswahlInWorten().join("; ") || "alle verorteten Einträge"}; Karte als ${FORMTEXT[z.form]}` }),
  beiAenderung: () => { zeichneMerkknopf(); if (R) zeichne(); },
});
function zeichneMerkknopf() { const n = merkliste.anzahl(); $("#merkliste-auf").textContent = `Merkliste${n ? ` (${zahlText(n)})` : ""} ›`; }
let bildLaeuft = false;
async function bildExport() {
  if (bildLaeuft || !karte || !R) return;
  bildLaeuft = true;
  $("#bild").setAttribute("aria-disabled", "true");
  ansage.sage("Bild der Karte wird erstellt …");
  try {
    const zeilen = auswahlInWorten(), heute = new Date(), zwei = (n) => String(n).padStart(2, "0");
    // Kopfzahl und Anteil, wie sie im Blatt stehen; innerText trennt den Stadtwert als eigene Zeile ab
    const kopf = [...document.querySelectorAll("#blatt .aw-summe, #blatt .aw-anteil")].flatMap((e) => e.innerText.split("\n")).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
    popup.remove();
    const blatt = await kartenblatt({
      map: karte,
      titel: `Essen 1936: ${vorschlagName(zeilen)}`,
      zeilen: [...zeilen, ...kopf],
      legende: legendeAus($("#kartenlegende")),
      quelle: [`Daten: ${QUELLE}; Transkription: Verein für Computergenealogie, CC BY-SA 4.0${stand ? `; Datenstand ${stand}` : ""}. Gezählt sind nur Einträge mit verorteter Adresse.`,
        `Erstellt am ${zwei(heute.getDate())}.${zwei(heute.getMonth() + 1)}.${heute.getFullYear()}: ${lesbareAdresse(location.href)}`],
    });
    await ladeBild(blatt, dateiName("auswertung", merkName(), `${heute.getFullYear()}-${zwei(heute.getMonth() + 1)}-${zwei(heute.getDate())}`));
    ansage.sage("Das Bild ist fertig und wird heruntergeladen.");
  } catch (f) {
    console.error("Bildexport fehlgeschlagen", f);
    ansage.sage("Das Bild konnte nicht erstellt werden. Bitte erneut versuchen.");
  } finally { bildLaeuft = false; $("#bild").removeAttribute("aria-disabled"); }
}

// ---- Zeichnen ----
function zeichne() {
  const a = document.activeElement, attr = a && a.hasAttribute ? ["data-wert", "data-merkmal", "data-reiter", "data-form", "data-weg", "data-csv"].find((x) => a.hasAttribute(x)) : null;
  const sel = attr ? `[${attr}="${CSS.escape(a.getAttribute(attr))}"]` : null, ort = a && a.closest ? a.closest("#blatt, #leiste, #ausklapp, #mitte") : null;
  tabelleSt = stadtteilTabelle();
  $("#auswahl").innerHTML = markenHtml();
  $("#merkmale").innerHTML = merkmaleHtml();
  $("#form").innerHTML = FORMEN.map((k) => `<button type="button" data-form="${k}" aria-pressed="${z.form === k}">${FORMTEXT[k]}</button>`).join("");
  $("#farbwahl").hidden = z.form !== "punkte";
  $("#farbe").innerHTML = EINFAERBEN.map((k) => `<option value="${k}"${z.farbe === k ? " selected" : ""}>${esc(merkmal(k).titel)}</option>`).join("");
  const hinweise = [...z.ohne.map((x) => `Aus der Karte nicht übernommen: ${x}. Die Auswertung kennt keine Namen und Straßen; sie rechnet mit Merkmalen.`),
    ...ui.unbekannt.map((x) => `Nicht gefunden und deshalb nicht gewählt: ${x}.`)];
  $("#uebergabe").hidden = !hinweise.length; $("#uebergabe").innerHTML = hinweise.map(esc).join("<br>");
  const blatt = $("#blatt"), oben = blatt.scrollTop;
  blatt.innerHTML = blattHtml(); blatt.scrollTop = oben;
  zeichneAusklapp();
  $("#zur-karte").href = `karte.html${kartenAdresse()}`;
  if (sel && ort) (ort.querySelector(sel) || document.querySelector(sel))?.focus({ preventScroll: true });
}
function zeichneAusklapp() {
  const el = $("#ausklapp");
  if (!ui.offen) { el.hidden = true; el.innerHTML = ""; return; }
  const rollen = el.querySelector(".werte") ? el.querySelector(".werte").scrollTop : 0;
  el.hidden = false; el.innerHTML = ausklappHtml();
  if (el.querySelector(".werte")) el.querySelector(".werte").scrollTop = rollen;
}
// Zurück zur Karte mit den Merkmalen, die sie kennt (dort gilt wieder: Häuser, in denen der Wert vorkommt).
function kartenAdresse() {
  const p = new URLSearchParams();
  for (const k of ["stadtteil", "teil", "stellung", "hgruppe", "bergbau", "besitz", "branche"]) if (z.wahl[k].length) p.set(merkmal(k).param, z.wahl[k].join("|"));
  const t = p.toString().replace(/%7C/g, "|");
  return t ? `?${t}` : "";
}
let lauf = 0;
async function neu() {
  R = rechne(E, MERKMALE, z.wahl);
  const meiner = ++lauf, g = await rechneGegen().catch((f) => { console.error(f); return null; });
  if (meiner !== lauf) return;                               // inzwischen hat sich die Auswahl geändert
  G = g;
  history.replaceState(null, "", `${location.pathname}${schreibe(z) ? "?" + schreibe(z) : ""}`);
  zeichne(); zeichneKarte();
  const e = einheit(MERKMALE, z.wahl);
  ansage.sage(`${zahlText(R.summe.auswahl)} ${e[1]} in ${zahlText(R.haeuser)} Häusern${R.eng ? `, ${prozent(R.summe.auswahl, R.summe.bezug)}` : ""}`, { nurNeu: true, art: "treffer" });
}
function umschalten(k, wert) { const w = z.wahl[k], i = w.indexOf(wert); if (i >= 0) w.splice(i, 1); else w.push(wert); neu(); }

// ---- CSV: Verteilung, Stadtteile, Einträge. Auswahl und Datenstand stehen als Spalten in jeder Zeile, nicht als Kommentar. ----
const dezimal = (w, stellen = 4) => (w === null || w === undefined || Number.isNaN(w) ? "" : ui.format === "semikolon" ? w.toFixed(stellen).replace(".", ",") : w.toFixed(stellen));
function ladeCsv(name, kopf, zeilen) {
  const tr = TRENNER[ui.format] || ",", auswahl = auswahlText();
  const text = [csvZeile([...kopf, "filter", "datenstand"], tr), ...zeilen.map((zl) => csvZeile([...zl, auswahl, stand], tr))].join("\r\n");
  herunterladen("﻿" + text + "\r\n", `essen1936-auswertung-${name}${ui.format === "semikolon" ? "-semikolon" : ""}_CC-BY-SA.csv`);
}
let exportLaeuft = false;
async function csv(art) {
  if (art === "verteilung") {
    const zeilen = [];
    const gn = G ? G.name : "", gz = (a, s) => (G && s ? dezimal(a / s) : ""), gi = (n) => (G ? n : "");
    for (const [k] of BLATT) { const m = merkmal(k), v = verteilung(E, m, R, 0, G ? G.zahl[k] : undefined);
      const gr = grundlage(m, v), vorbehalt = [...gr.saetze, G ? gr.satzStadt : ""].filter(Boolean).join(" ");
      for (const r of v.zeilen) zeilen.push([m.titel, text(m, r.wert), r.n, m.einheit, dezimal(r.anteil), gn, gi(r.nStadt), gz(r.nStadt, v.summeStadt), vorbehalt]);
      if (v.leer) zeilen.push([m.titel, v.leerText, v.leer, m.einheit, dezimal(v.leer / v.summe), gn, gi(v.leerStadt), gz(v.leerStadt, v.summeStadt), "in den Anteilen mitgezählt"]);
      if (v.fehl) zeilen.push([m.titel, text(m, m.fehl), v.fehl, m.einheit, "", gn, gi(v.fehlStadt), "", "nicht bestimmbar; in den Anteilen nicht enthalten"]); }
    return ladeCsv("verteilung", ["merkmal", "wert", "anzahl", "einheit", "anteil_an_bestimmten", "vergleich_mit", "vergleich_anzahl", "vergleich_anteil", "hinweis"], zeilen);
  }
  if (art === "stadtteile") {
    const { fl, zeilen } = tabelleSt;
    return ladeCsv("stadtteile", ["stadtteil", "auswahl", "bezug", "anteil", "einheit", "hinweis"], zeilen.map((x) => [x.name, x.n, fl.anteil ? x.bezug : "", fl.anteil && (x.k >= 0 || klein(fl, x)) ? dezimal(x.w) : "", einheit(MERKMALE, z.wahl)[1],
      klein(fl, x) ? `kleine Grundlage (unter ${fl.min} Angaben)` : fl.anteil && x.k < 0 ? `unter ${KLEIN} Angaben, kein Anteil` : ""]));
  }
  if (exportLaeuft) return;
  exportLaeuft = true;
  const knopf = $('[data-csv="eintraege"]');
  let anzeige = null;
  try {
    anzeige = exportFortschritt((t) => { if (knopf) { knopf.textContent = t ? t.replace("CSV wird zusammengestellt … ", "") : "Einträge"; if (t) knopf.setAttribute("aria-disabled", "true"); else knopf.removeAttribute("aria-disabled"); } });
    // Die Einträge der Auswahl sind Stellen in den Hausscherben: genau die Zeilen, die oben gezählt sind.
    const stellen = stellenJeHaus(E, R), ids = [...stellen.keys()].map((h) => T.id[h]);
    const zaehler = new Map([...stellen].map(([h, s]) => [T.id[h], s.size]));
    let letztes = null, stelle = 0;
    const passt = (e, id) => { if (id !== letztes) { letztes = id; stelle = 0; } return stellen.get(T.nrVon.get(id)).has(stelle++); };
    const [eig, faksimile] = await Promise.all([lader.adressenKurz(ids), lader.faksimile().catch(() => null)]);
    const inhalt = await csvAusTreffern({ adressIds: ids, zaehler, gruppen: null, personen: null, beruf: null, passt }, lader, eig,
      { trenner: TRENNER[ui.format] || ",", faksimile, karte: new URL("karte.html", location.href).href, fortschritt: anzeige.schritt });
    herunterladen(inhalt, `essen1936-auswertung-${nurHaeuser(inhalt) ? "haeuser" : "eintraege"}${ui.format === "semikolon" ? "-semikolon" : ""}_CC-BY-SA.csv`);
    anzeige.ende();
    if (nurHaeuser(inhalt)) { $(".aw-laden")?.insertAdjacentHTML("afterend", `<div class="hinweis warn">${HAEUSER_HINWEIS}</div>`); ansage.sage(HAEUSER_HINWEIS); }
  } catch (f) { if (anzeige) anzeige.ende(); console.error("CSV fehlgeschlagen", f); ansage.sage("CSV konnte nicht zusammengestellt werden."); }
  finally { exportLaeuft = false; }
}

// ---- Bedienung ----
const teile = (t) => { const i = t.indexOf(":"); return [t.slice(0, i), t.slice(i + 1)]; };
document.addEventListener("click", (ev) => {
  if (!R) return;
  const b = (sel) => ev.target.closest(sel);
  let x;
  if ((x = b("[data-merkmal]"))) { ui.offen = ui.offen === x.dataset.merkmal ? null : x.dataset.merkmal; ui.facettensuche = ""; zeichne(); if (ui.offen) $("#ausklapp-titel")?.focus({ preventScroll: true }); return; }
  if ((x = b("[data-klasse]"))) { const k = x.dataset.klasse; ui.klasse = ui.klasse === k ? "" : k; zeichneAusklapp(); return $(`[data-klasse="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  if (b("[data-ausklapp-zu]")) { const k = ui.offen; ui.offen = null; zeichne(); return $(`[data-merkmal="${k}"]`)?.focus({ preventScroll: true }); }
  if ((x = b("[data-wert]"))) return umschalten(...teile(x.dataset.wert));
  if ((x = b("[data-weg]"))) return umschalten(...teile(x.dataset.weg));
  if ((x = b("[data-leeren]"))) { z.wahl[x.dataset.leeren] = []; return neu(); }
  if (b("[data-alles-weg]")) { for (const m of MERKMALE) z.wahl[m.k] = []; z.ohne = []; ui.unbekannt = []; ui.offen = null; return neu(); }
  if ((x = b("[data-form]"))) { z.form = x.dataset.form; return neu(); }
  if ((x = b("[data-reiter]"))) { z.reiter = x.dataset.reiter; return neu(); }
  if ((x = b("[data-csv]"))) return csv(x.dataset.csv);
  if (b("#merken")) return merkliste.merke();
  if (b("#bild")) return bildExport();
  if (b("#merkliste-auf")) return merkliste.oeffne();
  if (ui.offen && b("#mitte")) { ui.offen = null; zeichne(); }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id === "mit") {
    const w = ev.target.value, e = merkliste.liste().find((x) => `${x.seite[0]}:${x.q}` === w);
    z.mitn = e ? e.name : w === z.mit ? z.mitn : ""; z.mit = w === (R.stadtteilAktiv ? "auswahl" : "stadt") ? "" : w;
    return neu().then(() => $("#mit")?.focus({ preventScroll: true }));
  }
  if (ev.target.id === "farbe") { z.farbe = ev.target.value; neu(); }
  if (ev.target.id === "format") ui.format = ev.target.value;
});
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "facettensuche") return;
  ui.facettensuche = ev.target.value; zeichneAusklapp();
  const f = $("#facettensuche"); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && ui.offen) { const k = ui.offen; ui.offen = null; zeichne(); $(`[data-merkmal="${k}"]`)?.focus({ preventScroll: true }); } });
window.addEventListener("popstate", () => { if (!E) return; z = lies(location.search); ui.unbekannt = bereinige(z, bekannte); ui.offen = null; neu(); });

async function start() {
  try {
    T = await ladeHaustabelle();
    const [eintraege, hg, kz, grenzen] = await Promise.all([ladeEintraege(T), lader.hauptgruppen().catch(() => null), lader.kennzahlen().catch(() => null), fetch(STADTTEILE_GEO).then((r) => r.json())]);
    E = eintraege; namen = hg || {}; stand = (kz && kz.stand) || ""; geo = grenzen;
    ui.unbekannt = bereinige(z, bekannte);
    hex = sechsecke(T.lng, T.lat);
    // Stadtteil je Haus → Nummer der Fläche in stadtteile.geojson (über den Namen); −1 ohne Fläche
    const nummer = new Map(geo.features.map((f, i) => [f.properties.id, i])), st = T.code.stadtteil;
    const jeWert = st.werte.map((name) => (nummer.has(name) ? nummer.get(name) : -1));
    feldStadtteil = new Int32Array(T.n);
    for (let h = 0; h < T.n; h++) feldStadtteil[h] = jeWert[st.nr[h]];
    $("#fuss").innerHTML = `Datenstand ${esc(stand)} · ${zahlText(E.n)} verortete Einträge in ${zahlText(T.n)} Häusern · <a href="impressum.html">Impressum</a> · <a href="impressum.html#datenschutz">Datenschutz</a>` +
      (E.abweichungen.length ? `<br>In ${E.abweichungen.length === 1 ? "einem Haus zählt" : `${E.abweichungen.length} Häusern zählen`} Auswertung und Karte die Betriebe verschieden (derselbe Betrieb unter zwei Schreibungen der Straße).` : "");
    karteBauen(); neu(); zeichneMerkknopf();
  } catch (f) {
    console.error(f);
    $("#blatt").innerHTML = `<div class="hinweis warn">Die Daten der Auswertung konnten nicht geladen werden. Bitte die Seite neu laden.</div>`;
    $("#merkmale").innerHTML = "";
  }
}
start();
if (new URLSearchParams(location.search).has("debug")) window.__aw = { get z() { return z; }, get R() { return R; }, get E() { return E; }, get T() { return T; }, get karte() { return karte; }, FARBEN, schriftFarbe };
