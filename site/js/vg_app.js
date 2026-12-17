// Vergleich (vergleich.html): zwei bis vier gemerkte Auswahlen als Ebenen.
//   links   die Ebenen: Nummer und Farbe, Name, Auswahl in Worten, Zahlen, ein- und ausblenden, entfernen
//   rechts  „Punkte übereinander“: die Häuser aller Ebenen in einer Karte, jede Ebene in ihrer Farbe; ein Haus in mehreren
//           Ebenen trägt ineinandergesetzte Kreise. „Flächen nebeneinander“: je Ebene eine Flächenkarte (Stadtteile oder
//           Sechsecke), die Karten bewegen sich gemeinsam.
// Eine Ebene ist nur die Adresse einer Auswahl (vg_zustand.js); gerechnet wird hier neu, mit denselben Rechenkernen wie auf
// der Karte (neu_auswahl.js, je Haus) und in der Auswertung (aw_rechnen.js, je Eintrag).
import { Lader } from "./daten.js";
import { esc, schriftFarbe } from "./popup.js";
import { STILE, ESSEN_MITTE, FARBEN } from "./konfig.js";
import { QUELLE, TRANSKRIPTION } from "./zitat.js";
import { Ansage } from "./meldungen.js";
import { ladeHaustabelle } from "./neu_haustabelle.js";
import { MERKMALE as K_MERKMALE, wertText as kText } from "./neu_merkmale.js";
import { rechne as kRechne, summen as kSummen, bereinige as kBereinige } from "./neu_auswahl.js";
import { lies as kLies } from "./neu_zustand.js";
import { loeseMarke } from "./neu_marken.js";
import { ladeEintraege, MERKMALE as A_MERKMALE, spalte, wertText as aText } from "./aw_daten.js";
import { schraffurEinrichten } from "./schraffur.js";
import { rechne as aRechne, flaechen, sechsecke, einheit, bezugMerkmale } from "./aw_rechnen.js";
import { lies as aLies, bereinige as aBereinige, ausKarte } from "./aw_zustand.js";
import { STADTTEILE_GEO } from "./neu_karte.js";
import { einzelVon } from "./eigentuemer_wahl.js";
import { lies, schreibe, mitEbene, ohneEbene, nurAuswahl, FORMEN, FELDER, SKALEN, MAX_EBENEN, MIN_EBENEN } from "./vg_zustand.js";
import { ueberlagere, ringe, klasse, gemeinsameGrenzen, stadtAnteil, stadtMoeglich, STADT_GRENZEN } from "./vg_rechnen.js";
import { FEHLWERT, zeichneFelder as zeichneBlattfelder } from "./stadtteilbild.js";
import { hinweisBlock, quellenZeile, spanne, obergrenzeText, prozentText, undListe } from "./blatthinweise.js";
import { auswahlZeilen, adresse, SEITEN } from "./merkliste.js";
import { merklisteEinrichten } from "./merkliste_feld.js";
import { kartenblatt, fasseEin, grundkartenQuellen, legendeAus, ladeBild, dateiName, lesbareAdresse } from "./bild.js";

const $ = (s) => document.querySelector(s);
const zahl = (n) => Number(n).toLocaleString("de-DE");
const prozent = (a, b) => (b ? `${(100 * a / b).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %` : "–");
const prozentWert = (w) => `${(100 * w).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
const MIN_N = { stadtteile: 200, hex: 50 };               // Mindestzahl im Nenner je Feld, wie in der Auswertung
const STUFEN = ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"];
// Weniger als in der Stadt braun, mehr blaugrün, dazwischen hell (ColorBrewer BrBG, für Farbfehlsichtige unterscheidbar)
const STADTFARBEN = ["#a6611a", "#dfc27d", "#f2efe6", "#80cdc1", "#018571"];
const STADTTEXT = ["höchstens halb so viel", "weniger", "etwa wie die Stadt", "mehr", "mehr als doppelt so viel"];
const STADTFACH = ["bis 0,5-fach", "über 0,5 bis 0,8", "über 0,8 bis 1,25", "über 1,25 bis 2", "über 2-fach"], STADTZEICHEN = ["– –", "–", "", "+", "++"];   // Zeichen auf dem Bildblatt, damit die Richtung auch in Schwarz-Weiß steht
const fuellung = (farben) => ["match", ["get", "k"], 0, farben[0], 1, farben[1], 2, farben[2], 3, farben[3], 4, farben[4], "#e5e5e5"];
const mal = (q) => `${q.toLocaleString("de-DE", { maximumFractionDigits: q < 0.1 ? 2 : 1 })}-mal`;
const FORMTEXT = { punkte: "Punkte übereinander", flaechen: "Flächen nebeneinander" }, FELDTEXT = { stadtteile: "Stadtteile", hex: "Sechsecke" }, SKALATEXT = { stadt: "im Vergleich zur Stadt", eigen: "je Karte", gemeinsam: "gemeinsam" };
const VERMERK = 'Adressbuch-Transkription: <a href="https://des.genealogy.net/essen1936/" rel="noopener">Verein für Computergenealogie</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" rel="noopener">CC BY-SA 4.0</a> · <a href="impressum.html">Impressum</a> · <a href="impressum.html#datenschutz">Datenschutz</a>';

const lader = new Lader(), ansage = new Ansage($("#ansage"));
let z = lies(location.search);
let T = null, E = null, namen = {}, stand = "", geo = null, hex = null, feldStadtteil = null, stadtRahmen = null;
let L = [];                                               // gerechnete Ebenen, gleich geordnet wie z.ebenen
let U = null;                                             // Überlagerung der sichtbaren Ebenen (vg_rechnen.js)
let karte = null, popup = null, kartenStand = null;       // Punktkarte
let felder = [], felderStand = "", koppelt = false;       // Flächenkarten: [{ i, map, bereit, el }]

const farbe = (i) => FARBEN.gruppen[i % FARBEN.gruppen.length];
const nummer = (i) => `<i class="vg-nummer" style="background:${farbe(i)};color:${schriftFarbe(farbe(i))}">${i + 1}</i>`;
const sichtbar = (i) => !z.aus.includes(i);
const sichtbare = () => L.map((_, i) => i).filter(sichtbar);

// Werte eines Merkmals der Auswertung, beim Eigentümer dazu die benannten
const bekannte = (m) => (m.einzeln && einzelVon(T) ? [...spalte(E, m).werte, ...einzelVon(T).werte] : spalte(E, m).werte);

// ---- Ebene rechnen ----
// Aus der Adresse einer gemerkten Auswahl werden die Häuser (für die Punktkarte) und das Rechenergebnis der Auswertung
// (für die Flächenkarten). Eine Auswahl der Karte wird für die Flächen wie bei „Diese Auswahl auswerten“ umgerechnet.
async function rechneEbene(e) {
  const X = { ...e, hinweise: [], ohne: [] };
  let aw;
  if (e.seite === "karte") {
    const zk = kLies(e.q), marken = [];
    for (const m of zk.s) {
      const x = await loeseMarke(m, T, lader).catch((f) => { console.error(f); return null; });
      if (x) marken.push(x); else X.hinweise.push(`Suche nicht ausführbar und deshalb weggelassen: ${m.wert}`);
    }
    for (const u of kBereinige(T, K_MERKMALE, zk.wahl)) X.hinweise.push(`Nicht gefunden und deshalb nicht gewählt: ${u}`);
    const R = kRechne(T, K_MERKMALE, zk.wahl, marken), s = kSummen(T, K_MERKMALE, zk.wahl, marken, R);
    X.haeuser = R.treffer;
    X.zeilen = auswahlZeilen(K_MERKMALE, zk.wahl, (m, w) => kText(m, w, namen), marken);
    X.kopfHaus = marken.length ? `${zahl(s.sucheTreffer)} Treffer in ${zahl(R.treffer.length)} ${R.treffer.length === 1 ? "Haus" : "Häusern"}` : `${zahl(R.treffer.length)} ${R.treffer.length === 1 ? "Haus" : "Häuser"} mit ${zahl(s.eintraege)} Einträgen`;
    aw = aLies(ausKarte(zk, marken));
    X.ohne = [...aw.ohne];
    for (const u of aBereinige(aw, bekannte)) X.ohne.push(u);
  } else {
    aw = aLies(e.q);
    for (const u of aBereinige(aw, bekannte)) X.hinweise.push(`Nicht gefunden und deshalb nicht gewählt: ${u}`);
    X.zeilen = auswahlZeilen(A_MERKMALE, aw.wahl, (m, w) => aText(m, w, namen));
  }
  X.aw = aw; X.awR = aRechne(E, A_MERKMALE, aw.wahl);
  const ein = einheit(A_MERKMALE, aw.wahl), s = X.awR.summe;
  X.einheit = ein;
  X.kopfEintrag = `${zahl(s.auswahl)} ${ein[s.auswahl === 1 ? 0 : 1]} in ${zahl(X.awR.haeuser)} ${X.awR.haeuser === 1 ? "Haus" : "Häusern"}` + (X.awR.eng ? ` · ${prozent(s.auswahl, s.bezug)} der ${zahl(s.bezug)}${bezugMerkmale(A_MERKMALE, aw.wahl).length ? " mit bestimmter Angabe" : ""}` : "");
  if (e.seite === "auswertung") {
    const h = [];
    for (let i = 0; i < T.n; i++) if (X.awR.inAuswahl[i]) h.push(i);
    X.haeuser = Uint32Array.from(h);
    X.kopfHaus = `${zahl(h.length)} ${h.length === 1 ? "Haus" : "Häuser"} mit ${zahl(s.auswahl)} ${ein[s.auswahl === 1 ? 0 : 2]} der Auswahl`;
  }
  return X;
}

// ---- Merkliste ----
const namenText = () => L.map((x) => x.name || "ohne Namen").join(" / ");
const merkliste = merklisteEinrichten({
  seite: "vergleich",
  aktuell: () => ({ q: schreibe(z), name: `Vergleich: ${namenText()}`.slice(0, 80), beschreibung: `${L.length} Ebenen (${namenText()}); ${FORMTEXT[z.form]}` }),
  beiAenderung: () => { zeichneMerkknopf(); if (T) zeichneLeiste(); },
  vergleich: {
    ebenen: () => z.ebenen,
    hinzu: async (e) => {
      const vorher = z.ebenen.length;
      z.ebenen = mitEbene(z.ebenen, e);
      if (z.ebenen.length === vorher) return;
      L.push(await rechneEbene(z.ebenen[vorher]));
      neu();
    },
  },
});
function zeichneMerkknopf() { const n = merkliste.anzahl(); $("#merkliste-auf").textContent = `Merkliste${n ? ` (${zahl(n)})` : ""} ›`; }

// ---- Leiste links ----
function schnittHtml() {
  const an = sichtbare();
  if (an.length < 2 || z.form !== "punkte") return "";
  return `<div class="vg-schnitt"><h2>Überschneidung</h2><b>${zahl(U.gesamt)}</b> Häuser in mindestens einer Ebene, <b>${zahl(U.mehrfach)}</b> davon in mehreren.<table>` +
    U.paare.map((p) => `<tr><td>${nummer(p.a)} ${nummer(p.b)}</td><td>in beiden</td><td>${zahl(p.n)}</td></tr>`).join("") +
    an.map((i) => `<tr><td>${nummer(i)}</td><td>nur in dieser Ebene</td><td>${zahl(U.nur[i])}</td></tr>`).join("") + `</table></div>`;
}
function leisteHtml() {
  if (!L.length) return `<div class="vg-leer"><p><b>Noch keine Ebenen.</b></p><p>Der Vergleich legt zwei bis vier gemerkte Auswahlen nebeneinander: als Punkte in einer Karte oder als Flächenkarten Seite an Seite.</p>` +
    `<p>So geht es: auf der Karte oder in der Auswertung eine Auswahl „Merken“, eine zweite ebenso, dann hier hinzufügen.</p><p><button type="button" class="vg-knopf" id="ebene-hinzu">Ebene aus der Merkliste hinzufügen ›</button></p></div>`;
  const gemerkt = merkliste.liste(), punkte = z.form === "punkte";
  return `<h2>Ebenen</h2><ol class="vg-ebenen">` + L.map((x, i) => {
    const eintrag = gemerkt.find((m) => m.seite === x.seite && nurAuswahl(m.seite, m.q) === x.q);
    const hinweise = [...x.hinweise, ...(punkte || !x.ohne.length ? [] : [`In der Flächenkarte nicht enthalten: ${x.ohne.join("; ")}. Sie rechnet mit Merkmalen der Einträge, nicht mit Namen und Straßen.`])];
    return `<li class="${sichtbar(i) ? "" : "aus"}"><div class="vg-ek">${nummer(i)}<b>${esc(x.name || "ohne Namen")}</b><button type="button" class="weg" data-ebene-weg="${i}" aria-label="Ebene ${i + 1} aus dem Vergleich nehmen">✕</button></div>` +
      `<div class="klein">${SEITEN[x.seite].titel}: ${esc(x.zeilen.join("; ") || (x.seite === "karte" ? "alle verorteten Häuser" : "alle verorteten Einträge"))}</div>` +
      `<div class="vg-zahl">${esc(punkte ? x.kopfHaus : x.kopfEintrag)}</div>` +
      (eintrag && eintrag.notiz ? `<div class="vg-notiz">${esc(eintrag.notiz)}</div>` : "") +
      hinweise.map((h) => `<div class="hinweis warn">${esc(h)}</div>`).join("") +
      `<div class="vg-fuss"><label><input type="checkbox" data-sicht="${i}"${sichtbar(i) ? " checked" : ""}> zeigen</label><a href="${esc(adresse(x))}" target="_blank" rel="noopener">Auswahl öffnen ›</a></div></li>`;
  }).join("") + `</ol>` +
    (L.length < MAX_EBENEN ? `<button type="button" class="vg-knopf" id="ebene-hinzu">Ebene aus der Merkliste hinzufügen ›</button>` : `<div class="klein">Vier Ebenen sind die Obergrenze: Mehr lassen sich in einer Karte nicht sicher unterscheiden.</div>`) +
    (L.length < MIN_EBENEN ? `<div class="hinweis">Zum Vergleichen fehlt eine zweite Ebene.</div>` : "") +
    schnittHtml() +
    `<p class="klein aw-regel">${punkte
      ? "Gezeigt sind Häuser. Eine Ebene aus der Karte enthält die Häuser, in denen jedes gewählte Merkmal vorkommt; eine Ebene aus der Auswertung die Häuser mit mindestens einem Eintrag, der alle gewählten Merkmale trägt."
      : "Flächenkarten rechnen je Eintrag wie die Auswertung: bei einem gewählten Wert der Anteil der Auswahl an den Einträgen des Feldes mit bestimmter Angabe, sonst die Zahl. Ebenen aus der Karte sind dafür umgerechnet."}</p>` +
    `<footer class="aw-fuss klein">Datenstand ${esc(stand)} · <a href="impressum.html">Impressum</a> · <a href="impressum.html#datenschutz">Datenschutz</a></footer>`;
}
function zeichneLeiste() {
  const a = document.activeElement, attr = a && a.hasAttribute ? ["data-sicht", "data-ebene-weg"].find((x) => a.hasAttribute(x)) : null, wert = attr ? a.getAttribute(attr) : null, id = a && a.id;
  $("#leiste").innerHTML = leisteHtml();
  if (attr) ($(`#leiste [${attr}="${CSS.escape(wert)}"]`) || $("#ebene-hinzu"))?.focus({ preventScroll: true });
  else if (id === "ebene-hinzu") $("#ebene-hinzu")?.focus({ preventScroll: true });
}

// ---- Punkte übereinander ----
function baueKarte() {
  karte = new maplibregl.Map({ container: "karte", style: STILE.positron, center: ESSEN_MITTE, zoom: 10.6, minZoom: 9, maxZoom: 18, attributionControl: false });
  karte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  karte.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: VERMERK }), "bottom-right");
  popup = new maplibregl.Popup({ closeButton: false, closeOnClick: true, offset: 8, className: "aw-popup", maxWidth: "280px" });
  karte.on("load", () => {
    karte.addSource("punkte", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const r = (px) => ["*", px, ["get", "f"]];
    karte.addLayer({ id: "punkte", type: "circle", source: "punkte", layout: { "circle-sort-key": ["get", "rang"] }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, r(2.3), 13, r(4.6), 15, r(7.5), 17, r(12)],
      "circle-color": ["to-color", ["get", "c"]], "circle-opacity": 0.92,
      "circle-stroke-color": "#fff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 0, 14, 0.7] } });
    karte.on("click", "punkte", (ev) => {
      const h = ev.features[0].properties.h, st = T.code.stadtteil, dabei = sichtbare().filter((i) => U.maske[h] & (1 << i));
      popup.setLngLat([T.lng[h], T.lat[h]]).setHTML(`<b>${esc(T.adresse[h])}</b><br>${esc(st.werte[st.nr[h]] || "ohne Stadtteil")}<br>` +
        dabei.map((i) => `${nummer(i)} ${esc(L[i].name)}`).join("<br>") + `<br><a href="karte.html?id=${encodeURIComponent(T.id[h])}" target="_blank" rel="noopener">Haus auf der Karte öffnen ›</a>`).addTo(karte);
    });
    karte.on("mouseenter", "punkte", () => { karte.getCanvas().style.cursor = "pointer"; });
    karte.on("mouseleave", "punkte", () => { karte.getCanvas().style.cursor = ""; });
    zeichnePunkte();
  });
}
function zeichnePunkte() {
  if (!karte || !karte.getSource("punkte") || !U) return;
  popup.remove();
  karte.getSource("punkte").setData({ type: "FeatureCollection", features: ringe(U.maske, L.length).map((t) => ({ type: "Feature",
    geometry: { type: "Point", coordinates: [T.lng[t.h], T.lat[t.h]] }, properties: { h: t.h, c: farbe(t.e), f: t.f, rang: t.rang } })) });
  // Beim ersten Zeichnen und wenn sich die Ebenen ändern: auf die gezeigten Häuser rücken, außer sie bedecken die ganze Stadt.
  const jetzt = z.ebenen.map((e) => e.seite + e.q).join("§") + "§" + z.aus.join(",");
  if (jetzt !== kartenStand && U.gesamt && U.gesamt < T.n * 0.6) {
    let w = 180, s = 90, o = -180, n = -90;
    for (let h = 0; h < T.n; h++) if (U.maske[h]) { w = Math.min(w, T.lng[h]); o = Math.max(o, T.lng[h]); s = Math.min(s, T.lat[h]); n = Math.max(n, T.lat[h]); }
    karte.fitBounds([[w, s], [o, n]], { padding: { top: 60, bottom: 50, left: 60, right: 60 }, maxZoom: 15, duration: kartenStand === null ? 0 : 500 });
  }
  kartenStand = jetzt;
  const an = sichtbare(), el = $("#kartenlegende");
  el.innerHTML = an.length ? `<b>Ebenen</b>` + an.map((i) => `<div class="punktzeile">${nummer(i)}<span>${esc(L[i].name || "ohne Namen")}</span></div>`).join("") +
    (an.length > 1 ? `<div class="punktzeile"><span class="ringbild" style="background:radial-gradient(${farbe(an[1])} 0 42%, #fff 43% 50%, ${farbe(an[0])} 51% 100%)"></span><span>Kreise ineinander: Haus in mehreren Ebenen</span></div>` : "") +
    `<div class="klein">Ein Kreis je Haus und Ebene, alle gleich groß.</div>` : "";
}

// ---- Flächen nebeneinander ----
const stadtText = (x) => (x.stadt ? `Ganze Stadt: ${prozentWert(x.stadt)}` : "");
function flaecheVon(x) {
  return z.feld === "stadtteile" ? flaechen(x.awR, feldStadtteil, geo.features.length, MIN_N.stadtteile, true) : flaechen(x.awR, hex.von, hex.ecken.length, MIN_N.hex);
}
function legendeStadtHtml(x, F) {
  const bei = (g) => prozentWert(g * x.stadt), [a, b, c, d] = STADT_GRENZEN;
  const bereiche = [`bis ${bei(a)}`, `über ${bei(a)} bis ${bei(b)}`, `über ${bei(b)} bis ${bei(c)}`, `über ${bei(c)} bis ${bei(d)}`, `über ${bei(d)}`];
  const s = z.feld === "stadtteile" ? spanne(F, geo.features.map((f) => f.properties.id), 1) : null;
  // Eine große Gruppe kann nicht doppelt so stark vertreten sein wie in der Stadt: Klassen über 100 % entfallen.
  const unten = [0, a, b, c, d];
  return `<b>${FELDTEXT[z.feld]}${z.feld === "hex" ? " (rund 200 m)" : ""}</b>` +
    STADTFARBEN.map((f, i) => (unten[i] * x.stadt >= 1 ? "" : `<div class="stufe"><span style="background:${f}"></span>${STADTTEXT[i]} (${i === 3 && d * x.stadt >= 1 ? `über ${bei(c)}` : bereiche[i]})</div>`)).join("") +
    `<div class="stufe"><span class="schraffur"></span>unter ${F.min} Angaben: kein Anteil</div>` +
    (s && s.tief.length ? `<div class="klein"><b class="vg-spanne">Von ${prozentText(s.tief[0].anteil)} (${esc(s.tief[0].name)}) bis ${prozentText(s.hoch[0].anteil)} (${esc(s.hoch[0].name)})</b></div>` : "") +
    `<div class="klein">Anteil der Auswahl an den ${esc(x.einheit[2])} je ${z.feld === "hex" ? "Sechseck" : "Stadtteil"}${bezugMerkmale(A_MERKMALE, x.aw.wahl).length ? " mit bestimmter Angabe" : ""}, verglichen mit der ganzen Stadt (${prozentWert(x.stadt)}). Gleiche Farbe heißt auf jeder Karte dasselbe Verhältnis zur Stadt, nicht dieselbe Zahl von Menschen.</div>`;
}
function legendeFeldHtml(x, F, grenzen, gemeinsam) {
  const e = x.einheit, wert = (w) => (F.anteil ? prozentWert(w) : zahl(Math.round(w))), g = grenzen;
  const bereiche = [`bis ${wert(g[0])}`, `bis ${wert(g[1])}`, `bis ${wert(g[2])}`, `bis ${wert(g[3])}`, `über ${wert(g[3])}`];
  return `<b>${FELDTEXT[z.feld]}${z.feld === "hex" ? " (rund 200 m)" : ""}</b>` +
    (F.gueltige ? STUFEN.map((c, i) => `<div class="stufe"><span style="background:${c}"></span>${bereiche[i]}</div>`).join("") : `<div class="klein">Kein Feld erreicht die Mindestzahl.</div>`) +
    (F.anteil ? `<div class="stufe"><span class="schraffur"></span>unter ${F.min} Angaben: kein Anteil</div>` : "") +
    `<div class="klein">${F.anteil ? `Anteil der Auswahl an den ${esc(e[2])} je ${z.feld === "hex" ? "Sechseck" : "Stadtteil"}${bezugMerkmale(A_MERKMALE, x.aw.wahl).length ? " mit bestimmter Angabe" : ""}.` : `Zahl der ${esc(e[2])} je ${z.feld === "hex" ? "Sechseck" : "Stadtteil"}; erst ein gewählter Wert ergibt einen Anteil.`} ` +
      `${gemeinsam ? "Klassen über alle Karten gemeinsam: gleiche Farbe, gleicher Wert." : "Fünf gleich stark besetzte Klassen dieser Karte: Die Farben sind zwischen den Karten nicht vergleichbar."}</div>`;
}
function baueFelder(an) {
  for (const f of felder) f.map.remove();
  felder = [];
  const kasten = $("#felder");
  kasten.classList.toggle("eins", an.length === 1); kasten.classList.toggle("drei", an.length === 3);
  kasten.innerHTML = an.map((i) => `<section class="vg-feld" data-feld-nr="${i}" aria-label="Flächenkarte der Ebene ${i + 1}"><header>${nummer(i)}<b>${esc(L[i].name || "ohne Namen")}</b><strong class="vg-stadt"></strong><span class="klein vg-feldkopf"></span></header>` +
    `<div class="vg-feldkarte"></div><div class="aw-legende" role="region" aria-label="Legende der Ebene ${i + 1}"></div></section>`).join("");
  an.forEach((i, platz) => {
    const el = kasten.children[platz];
    // Start mit der ganzen Stadt: Flächenkarten vergleichen alle Stadtteile, auch wenn eine Ebene nur einen gewählt hat.
    const map = new maplibregl.Map({ container: el.querySelector(".vg-feldkarte"), style: STILE.positron, bounds: stadtRahmen, fitBoundsOptions: { padding: 16 }, minZoom: 8.5, maxZoom: 18, attributionControl: false });
    if (platz === 0) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: VERMERK }), "bottom-right");
    const feld = { i, map, el, bereit: false, tipp: new maplibregl.Popup({ closeButton: false, closeOnClick: true, offset: 8, className: "aw-popup", maxWidth: "240px" }) };
    felder.push(feld);
    // Die Karten bewegen sich gemeinsam: gleicher Ausschnitt, damit dieselbe Stelle an derselben Stelle liegt.
    map.on("move", () => {
      if (koppelt) return;
      koppelt = true;
      const c = map.getCenter(), zo = map.getZoom();
      for (const a of felder) if (a.map !== map) a.map.jumpTo({ center: c, zoom: zo });
      koppelt = false;
    });
    map.on("load", () => {
      map.addSource("flaechen", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "flaechen", type: "fill", source: "flaechen", paint: { "fill-color": fuellung(STUFEN), "fill-opacity": ["case", ["<", ["get", "k"], 0], 0.35, 0.8] } });
      map.addLayer({ id: "flaechen-rand", type: "line", source: "flaechen", paint: { "line-color": "#ffffff", "line-width": 0.8 } });
      schraffurEinrichten(map, "flaechen", "flaechen-rand");   // Felder ohne Anteil: schraffiert wie in der Legende
      map.addLayer({ id: "flaechen-wahl", type: "line", source: "flaechen", filter: ["in", ["get", "name"], ["literal", []]], paint: { "line-color": "#111827", "line-width": 2.2 } });
      const text = (p) => { const F = L[feld.i].F; return `${p.name ? `<b>${esc(p.name)}</b><br>` : ""}` + (F && F.anteil ? `${zahl(p.n)} von ${zahl(p.bezug)}${p.k >= 0 ? ` (${prozent(p.n, p.bezug)})${vergleichStadt ? `<br>${mal(p.n / p.bezug / L[feld.i].stadt)} so viel wie in der Stadt (${prozentWert(L[feld.i].stadt)})` : ""}` : ` – unter ${F.min} Angaben, kein Anteil`}` : `${zahl(p.n)} ${esc(L[feld.i].einheit[1])}`); };
      map.on("mousemove", "flaechen", (ev) => { feld.tipp.setLngLat(ev.lngLat).setHTML(text(ev.features[0].properties)).addTo(map); });
      map.on("mouseleave", "flaechen", () => feld.tipp.remove());
      map.on("click", "flaechen", (ev) => { feld.tipp.setLngLat(ev.lngLat).setHTML(text(ev.features[0].properties)).addTo(map); });
      el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");   // Quellenvermerk eingeklappt, sonst deckt er die schmale Karte zu
      feld.bereit = true;
      zeichneFeld(feld);
    });
  });
}
let gemeinsam = null, vergleichStadt = false;              // gemeinsame Grenzen oder null; Farben im Vergleich zur Stadt
function zeichneFeld(feld) {
  if (!feld.bereit) return;
  const x = L[feld.i], F = x.F, g = gemeinsam || F.grenzen;
  const eigenschaft = (f) => { const p = F.feld(f); if (vergleichStadt && p.k >= 0) return { ...p, k: klasse(p.w / x.stadt, STADT_GRENZEN) }; return gemeinsam && p.k >= 0 ? { ...p, k: klasse(p.w, gemeinsam) } : p; };
  feld.tipp.remove();
  feld.map.setPaintProperty("flaechen", "fill-color", fuellung(vergleichStadt ? STADTFARBEN : STUFEN));
  feld.map.setPaintProperty("flaechen-rand", "line-color", vergleichStadt ? "#9a9488" : "#ffffff");   // helle Mitte: weiße Grenzen gingen unter
  feld.map.getSource("flaechen").setData({ type: "FeatureCollection", features: z.feld === "stadtteile"
    ? geo.features.map((f, i) => ({ type: "Feature", geometry: f.geometry, properties: { name: f.properties.id, ...eigenschaft(i) } }))
    : hex.ecken.map((ring, i) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: { name: "", ...eigenschaft(i) } })).filter((f) => f.properties.k > -2) });
  feld.map.setFilter("flaechen-wahl", ["in", ["get", "name"], ["literal", z.feld === "stadtteile" ? x.aw.wahl.stadtteil : []]]);
  feld.el.querySelector(".aw-legende").innerHTML = vergleichStadt ? legendeStadtHtml(x, F) : legendeFeldHtml(x, F, g, !!gemeinsam);
  feld.el.querySelector(".vg-stadt").textContent = stadtText(x);
  feld.el.querySelector(".vg-feldkopf").textContent = x.kopfEintrag;
}
function zeichneFelder() {
  const an = sichtbare(), jetzt = an.map((i) => `${i}:${L[i].seite}${L[i].q}`).join("§");
  for (const i of an) { L[i].F = flaecheVon(L[i]); L[i].stadt = L[i].F.anteil ? stadtAnteil(L[i].awR) : 0; }
  const stadtGeht = stadtMoeglich(an.map((i) => L[i].F), an.map((i) => L[i].stadt));
  vergleichStadt = z.skala === "stadt" && stadtGeht;
  $("#skala").querySelector('[data-skala="stadt"]').disabled = !stadtGeht;
  const moeglich = gemeinsameGrenzen(an.map((i) => L[i].F));
  gemeinsam = z.skala === "gemeinsam" ? moeglich : null;
  $("#skala").querySelector('[data-skala="gemeinsam"]').disabled = !moeglich;
  $("#skala").title = moeglich && stadtGeht ? "" : moeglich ? "Der Vergleich zur Stadt braucht in jeder Karte einen Anteil, also mindestens einen gewählten Wert; gezeigt sind Klassen je Karte." : "Gemeinsame Klassen gehen nur, wenn alle Karten dasselbe messen: alle einen Anteil oder alle eine Zahl.";
  if (jetzt !== felderStand) { felderStand = jetzt; baueFelder(an); }
  else for (const f of felder) zeichneFeld(f);
}

// ---- Zeichnen ----
function zeichneWerkzeug() {
  const schalter = (id, werte, texte, attr, jetzt) => { $(id).innerHTML = werte.map((k) => `<button type="button" data-${attr}="${k}" aria-pressed="${jetzt === k}">${texte[k]}</button>`).join(""); };
  schalter("#form", FORMEN, FORMTEXT, "form", z.form);
  schalter("#feld", FELDER, FELDTEXT, "feld", z.feld);
  schalter("#skala", SKALEN, SKALATEXT, "skala", z.skala);
  $("#feldwahl").hidden = $("#skalawahl").hidden = z.form !== "flaechen";
}
function neu() {
  history.replaceState(null, "", `${location.pathname}${schreibe(z) ? "?" + schreibe(z) : ""}`);
  U = ueberlagere(T.n, L.map((x) => x.haeuser), L.map((_, i) => sichtbar(i)));
  const a = document.activeElement, attr = a && a.hasAttribute ? ["data-form", "data-feld", "data-skala"].find((x) => a.hasAttribute(x)) : null, wert = attr ? a.getAttribute(attr) : null;
  zeichneWerkzeug();
  if (attr) $(`[data-${attr.slice(5)}="${CSS.escape(wert)}"]`)?.focus({ preventScroll: true });
  zeichneLeiste();
  const punkte = z.form === "punkte";
  $("#punktflaeche").hidden = !punkte; $("#felder").hidden = punkte;
  if (punkte) { if (!karte) baueKarte(); else { karte.resize(); zeichnePunkte(); } }
  else zeichneFelder();
  const an = sichtbare();
  ansage.sage(an.length ? (punkte ? `${an.length} Ebenen, ${zahl(U.gesamt)} Häuser, ${zahl(U.mehrfach)} in mehreren Ebenen` : `${an.length} Flächenkarten nebeneinander`) : "Keine Ebene sichtbar", { nurNeu: true, art: "treffer" });
}

// ---- Bild ----
// Schwerpunkt der größten Teilfläche, für die Zeichen + und – auf dem Blatt.
function schwerpunkt(geometrie) {
  const ringe = geometrie.type === "Polygon" ? [geometrie.coordinates[0]] : geometrie.coordinates.map((p) => p[0]);
  let best = null, gross = 0;
  for (const r of ringe) {
    let a = 0, x = 0, y = 0;
    for (let i = 0; i < r.length - 1; i++) { const k = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; a += k; x += (r[i][0] + r[i + 1][0]) * k; y += (r[i][1] + r[i + 1][1]) * k; }
    if (Math.abs(a) > gross) { gross = Math.abs(a); best = [x / (3 * a), y / (3 * a)]; }
  }
  return best;
}
// Flächen auf dem Blatt: volle Deckung (Farbe wie in der Legende) und im Vergleich zur Stadt die Zeichen der Klassen.
function blattFlaechen(map, x) {
  map.setPaintProperty("flaechen", "fill-opacity", ["case", ["<", ["get", "k"], 0], 0.35, 1]);
  if (!vergleichStadt || z.feld !== "stadtteile") return;
  const features = geo.features.map((f, i) => { const p = x.F.feld(i); return { type: "Feature", geometry: { type: "Point", coordinates: schwerpunkt(f.geometry) }, properties: { t: p.k >= 0 ? STADTZEICHEN[klasse(p.w / x.stadt, STADT_GRENZEN)] : "" } }; }).filter((f) => f.properties.t);
  map.addSource("zeichen", { type: "geojson", data: { type: "FeatureCollection", features } });
  map.addLayer({ id: "zeichen", type: "symbol", source: "zeichen", layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true, "text-ignore-placement": true },
    paint: { "text-color": "#111827", "text-halo-color": "rgba(255,255,255,.85)", "text-halo-width": 1.4 } });
}
let bildLaeuft = false;
async function bildExport() {
  const an = sichtbare();
  if (bildLaeuft || !an.length) return;
  bildLaeuft = true;
  $("#bild").setAttribute("aria-disabled", "true");
  ansage.sage("Bild wird erstellt …");
  try {
    const heute = new Date(), zwei = (n) => String(n).padStart(2, "0");
    const namenAn = an.map((i) => L[i].name || "ohne Namen");
    const titel = `Essen 1936, Vergleich: ${namenAn.join(" · ")}`;
    const beschreibung = (i) => L[i].zeilen.join("; ") || (L[i].seite === "karte" ? "alle verorteten Häuser" : "alle verorteten Einträge");
    const quelle = [`Daten: ${QUELLE}; Transkription: Verein für Computergenealogie, CC BY-SA 4.0${stand ? `; Datenstand ${stand}` : ""}. Nur Einträge mit verorteter Adresse.`,
      `Erstellt am ${zwei(heute.getDate())}.${zwei(heute.getMonth() + 1)}.${heute.getFullYear()}: ${lesbareAdresse(location.href)}`];
    let blatt;
    if (z.form === "punkte") {
      popup.remove();
      blatt = await kartenblatt({ map: karte, titel,
        zeilen: [...an.map((i) => `${i + 1} ${L[i].name || "ohne Namen"}: ${beschreibung(i)} – ${L[i].kopfHaus}`),
          ...(an.length > 1 ? [`${zahl(U.gesamt)} Häuser in mindestens einer Ebene, ${zahl(U.mehrfach)} davon in mehreren.`] : [])],
        legende: { titel: "Ebenen", eintraege: [...an.map((i) => ({ form: "kreis", farbe: farbe(i), text: `${i + 1} ${L[i].name || "ohne Namen"}`, zahl: `${zahl(U.jeEbene[i])} Häuser` })),
          ...(an.length > 1 ? [{ form: "ineinander", farbe: farbe(an[0]), farbe2: farbe(an[1]), text: "Kreise ineinander: Haus in mehreren Ebenen" }] : [])],
          hinweise: ["Ein Kreis je Haus und Ebene, alle gleich groß."] },
        quelle });
    } else {
      const datum = `${zwei(heute.getDate())}.${zwei(heute.getMonth() + 1)}.${heute.getFullYear()}`, stadtteile = z.feld === "stadtteile", namenF = stadtteile ? geo.features.map((f) => f.properties.id) : [];
      // Ganze Stadt, solange sie ganz im Blick ist; sonst der Ausschnitt, den die Karten zeigen.
      const sicht = felder[0].map.getBounds(), [[w, s], [o, n]] = stadtRahmen;
      const ganz = sicht.getWest() <= w && sicht.getEast() >= o && sicht.getSouth() <= s && sicht.getNorth() >= n;
      const rahmen = ganz ? stadtRahmen : [[sicht.getWest(), sicht.getSouth()], [sicht.getEast(), sicht.getNorth()]];
      const masse = felder.length === 3 ? { b: 290, h: 310, spalten: 3 } : felder.length === 1 ? { b: 560, h: 600, spalten: 1 } : { b: 400, h: 440, spalten: 2 };
      for (const f of felder) f.tipp.remove();
      const ebenen = felder.map((f) => ({ name: L[f.i].name || "ohne Namen", stadt: L[f.i].stadt, spanne: L[f.i].F.anteil && stadtteile ? spanne(L[f.i].F, namenF) : { hoch: [], tief: [], anzahl: 0 } }));
      const flaeche = await zeichneBlattfelder(felder.map((f, p) => {
        const x = L[f.i], e = ebenen[p], zeilen = (l) => l.map((y) => [y.name, prozentText(y.anteil)]);
        const auswahl = beschreibung(f.i), l = vergleichStadt ? null : legendeAus(f.el.querySelector(".aw-legende"));
        return { vorbild: f.map, rahmen, titel: `${f.i + 1} ${e.name}`,
          zeilen: [...(auswahl.endsWith(`: ${e.name}`) ? [] : [auswahl]), stadtText(x), `${zahl(x.awR.summe.auswahl)} ${x.einheit[x.awR.summe.auswahl === 1 ? 0 : 1]}${x.awR.eng ? ` von ${zahl(x.awR.summe.bezug)}${bezugMerkmale(A_MERKMALE, x.aw.wahl).length ? " mit bestimmbarer Angabe" : ""}` : ""}`].filter(Boolean),
          tabelle: e.spanne.hoch.length ? [{ titel: "Am höchsten", reihen: zeilen(e.spanne.hoch) }, { titel: "Am niedrigsten", reihen: zeilen(e.spanne.tief) }] : [],
          legende: l, bereite: (map) => blattFlaechen(map, x) };
      }), { masse, max: 18 });
      const grund = grundkartenQuellen(felder[0].map);
      const legende = vergleichStadt ? { titel: "Anteil im Stadtteil, verglichen mit dem Anteil in der ganzen Stadt".replace("Stadtteil", stadtteile ? "Stadtteil" : "Sechseck"),
        eintraege: [...STADTFARBEN.map((c, i) => ({ form: "flaeche", farbe: c, text: `${stadtteile && STADTZEICHEN[i] ? STADTZEICHEN[i] + "  " : ""}${STADTTEXT[i]} (${STADTFACH[i]})` })), { form: "schraffur", text: `unter ${MIN_N[z.feld]} Angaben: kein Anteil` }], hinweise: [] } : null;
      // Merkmale aus der Berufsangabe, die in den Ebenen gewählt sind, mit dem Anteil ohne bestimmbare Angabe in der ganzen Stadt
      const fehl = Object.keys(FEHLWERT).filter((k) => an.some((i) => (L[i].aw.wahl[k] || []).length)).map((k) => {
        const { werte, sp } = T.zahl[k], summe = sp.map((x) => x.reduce((p, q) => p + q, 0)), alle = summe.reduce((p, q) => p + q, 0);
        return { titel: K_MERKMALE.find((m) => m.k === k).titel, quoten: [["ganze Stadt", summe[werte.indexOf(FEHLWERT[k])] / alle]] };
      });
      const was = undListe(namenAn), wo = stadtteile ? "nach Stadtteilen" : "nach Sechsecken (rund 200 m)";
      blatt = fasseEin(flaeche, { titel: `${was} ${wo}${vergleichStadt ? " im Vergleich zur ganzen Stadt" : ""}, Essen 1936`, legende, schrift: flaeche.schrift,
        hinweise: hinweisBlock({ fehl, lesehilfe: vergleichStadt ? `Gleiche Farbe heißt gleiches Verhältnis zur Stadt, nicht gleich viele Menschen. ${obergrenzeText(ebenen)}`.trim() : "", stand, datum, adresse: lesbareAdresse(location.href) }),
        quelle: [quellenZeile(QUELLE, TRANSKRIPTION, grund)] });
    }
    await ladeBild(blatt, dateiName("vergleich", namenAn.join(" "), `${heute.getFullYear()}-${zwei(heute.getMonth() + 1)}-${zwei(heute.getDate())}`));
    ansage.sage("Das Bild ist fertig und wird heruntergeladen.");
  } catch (f) {
    console.error("Bildexport fehlgeschlagen", f);
    ansage.sage("Das Bild konnte nicht erstellt werden. Bitte erneut versuchen.");
  } finally { bildLaeuft = false; $("#bild").removeAttribute("aria-disabled"); }
}

// ---- Bedienung ----
document.addEventListener("click", (ev) => {
  const b = (sel) => ev.target.closest(sel);
  let x;
  if (b("#merkliste-auf") || b("#ebene-hinzu")) return merkliste.oeffne();
  if (!T) return;
  if (b("#merken")) return merkliste.merke();
  if (b("#bild")) return bildExport();
  if ((x = b("[data-form]"))) { z.form = x.dataset.form; return neu(); }
  if ((x = b("[data-feld]"))) { z.feld = x.dataset.feld; return neu(); }
  if ((x = b("[data-skala]")) && !x.disabled) { z.skala = x.dataset.skala; return neu(); }
  if ((x = b("[data-ebene-weg]"))) { const i = +x.dataset.ebeneWeg; z = ohneEbene(z, i); L.splice(i, 1); return neu(); }
});
document.addEventListener("change", (ev) => {
  if (!ev.target.matches || !ev.target.matches("[data-sicht]")) return;
  const i = +ev.target.dataset.sicht;
  z.aus = ev.target.checked ? z.aus.filter((j) => j !== i) : [...z.aus, i].sort();
  neu();
});

async function start() {
  zeichneWerkzeug(); zeichneMerkknopf();
  try {
    T = await ladeHaustabelle();
    const [eintraege, hg, kz, grenzen] = await Promise.all([ladeEintraege(T), lader.hauptgruppen().catch(() => null), lader.kennzahlen().catch(() => null), fetch(STADTTEILE_GEO).then((r) => r.json())]);
    E = eintraege; namen = hg || {}; stand = (kz && kz.stand) || ""; geo = grenzen;
    hex = sechsecke(T.lng, T.lat);
    const nr = new Map(geo.features.map((f, i) => [f.properties.id, i])), st = T.code.stadtteil, jeWert = st.werte.map((name) => (nr.has(name) ? nr.get(name) : -1));
    feldStadtteil = new Int32Array(T.n);
    for (let h = 0; h < T.n; h++) feldStadtteil[h] = jeWert[st.nr[h]];
    let w = 180, s = 90, o = -180, n = -90;
    for (let h = 0; h < T.n; h++) { w = Math.min(w, T.lng[h]); o = Math.max(o, T.lng[h]); s = Math.min(s, T.lat[h]); n = Math.max(n, T.lat[h]); }
    stadtRahmen = [[w, s], [o, n]];
    for (const e of z.ebenen) L.push(await rechneEbene(e));
    neu();
  } catch (f) {
    console.error(f);
    $("#leiste").innerHTML = `<div class="hinweis warn">Die Daten des Vergleichs konnten nicht geladen werden. Bitte die Seite neu laden.</div>`;
  }
}
start();
if (new URLSearchParams(location.search).has("debug")) window.__vg = { get z() { return z; }, get L() { return L; }, get U() { return U; }, get karte() { return karte; }, get felder() { return felder; } };
