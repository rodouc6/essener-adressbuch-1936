// Seitenleiste der Karte mit Mehrfachauswahl (karte.html) als reine HTML-Funktionen ohne DOM.
// S ist der Stand, den neu_app.js bei jedem Zeichnen zusammenstellt:
//   T Haustabelle · R Ergebnis von rechne() · summe Ergebnis von summen() · liste Häuser der Auswahl nach Adresse
//   wahl { Merkmal: [Werte] } · marken Suchmarken · farbe Merkmal der Einfärbung · namen Bezeichnungen der Berufsgruppen
//   offen Schlüssel des ausgeklappten Merkmals · facettensuche Text im Ausklappfeld · listeLaenge Zeilen der Liste
import { esc, schriftFarbe, anzahl } from "./popup.js";
import { EBENEN, FARBEN } from "./konfig.js";
import { hell } from "./kontur.js";
import { falte } from "./schluessel.js";
import { istEinzel, klasseVon, einzelHtml, klasseSchalter, klassenHinweis, bergbauOhneIndustrie, BERGBAU_HINWEIS, EINZEL_HINWEIS } from "./eigentuemer_wahl.js";
import { adresseVon, adressZeile } from "./neu_haustabelle.js";
import { MERKMALE, AUSKLAPPBAR, EINFAERBEN, MAX_GRUPPEN, GRAU, GLEICHSTAND, merkmal, wertText, wertFarbe, mitGruppenfarben } from "./neu_merkmale.js";
import { UEBRIGE } from "./kuchen.js";

export const zahlText = (n) => Number(n).toLocaleString("de-DE");
// Erklärung der beiden CSV-Fassungen (B47), Wortlaut wie auf der bisherigen Karte (sidebar.js).
export const CSV_TITEL = {
  komma: "CSV-Datei, Trenner Komma, Kodierung UTF-8 – für R, Python oder LibreOffice (im Importdialog Komma wählen). Adress-IDs beginnen mit „a:“, damit Tabellenprogramme sie nicht in Zahlen umwandeln.",
  semikolon: "CSV-Datei, Trenner Semikolon, Kodierung UTF-8 – gedacht für Excel mit deutscher Ländereinstellung (dort Standardtrenner). Adress-IDs beginnen mit „a:“, damit Tabellenprogramme sie nicht in Zahlen umwandeln.",
};
export const SUCHART = { person: "Name", strasse: "Straße", beruf: "Beruf", norm: "Beruf", eig: "Eigentümer", rub: "Rubrik" };
// Platzhalter, bis die Einstiege kuratiert sind (Ü4). Der Grendplatz ist hausgenau verortet; mehrere Häuser dort haben alle drei Buchteile.
export const BEISPIELE = [["Krupp", "Name"], ["Grendplatz", "Straße"], ["Bäcker", "Gewerbe"]];

const werteVon = (T, m) => (m.art === "code" ? T.code[m.k] : T.zahl[m.k]).werte;
const ersterPlatz = (m) => (m.art === "code" ? 1 : 0);   // bei Merkmalen mit einem Wert je Haus ist Platz 0 „ohne Angabe“
const wahlVon = (S, m) => S.wahl[m.k] || [];
const filterAktiv = (S) => MERKMALE.some((m) => wahlVon(S, m).length > 0);
const farbfleck = (farbe, text = "") => `<i class="fleck${hell(farbe) ? " hell" : ""}" style="background:${esc(farbe)};color:${schriftFarbe(farbe)}">${text}</i>`;
const markenStil = (farbe) => (farbe ? ` style="background:${esc(farbe)};color:${schriftFarbe(farbe)}"` : "");
const wertAttr = (m, wert) => `data-wert="${esc(m.k)}:${esc(wert)}"`;

// ---- Marken über der Karte: was gerade gilt, jede einzeln abwählbar ----
export function markenHtml(S) {
  const nachSuche = S.farbe === "suche";
  const such = S.marken.map((m, i) => `<span class="marke${nachSuche && i < MAX_GRUPPEN && hell(FARBEN.gruppen[i]) ? " hell" : ""}"${markenStil(nachSuche && i < MAX_GRUPPEN ? FARBEN.gruppen[i] : "")}><small>${esc(SUCHART[m.art] || "Suche")}</small> ${esc(m.text)}` +
    `<button type="button" data-suche-weg="${i}" aria-label="Suche ${esc(m.text)} aufheben">✕</button></span>`);
  const wahl = MERKMALE.flatMap((m) => wahlVon(S, m).map((w) => {
    const farbe = S.farbe === m.k ? wertFarbe(m, w, wahlVon(S, m)) : "";
    return `<span class="marke${farbe && hell(farbe) ? " hell" : ""}"${markenStil(farbe)} title="${esc(m.titel)}"><small>${esc(m.kurz || m.titel)}${istEinzel(m, w) ? ` · ${esc(wertText(m, klasseVon(S.T, w), S.namen))}` : ""}</small> ${esc(wertText(m, w, S.namen))}` +
      `<button type="button" data-weg="${esc(m.k)}:${esc(w)}" aria-label="${esc(m.titel)} ${esc(wertText(m, w, S.namen))} abwählen">✕</button></span>`;
  }));
  const alle = such.concat(wahl);
  return alle.length ? alle.join("") + (alle.length > 1 ? `<button type="button" class="alles-weg" data-alles-weg="1">alles aufheben</button>` : "") : "";
}

// ---- Filterblock: Buchteile als Schalter, die übrigen Merkmale öffnen das Ausklappfeld ----
export function merkmaleHtml(S) {
  const t = merkmal("teil");
  return `<div class="mzeile"><span class="mgruppe" id="buchteile-titel">Buchteile</span>` +
    S.T.zahl.teil.werte.map((w) => `<button type="button" class="pill ${esc(w)}" ${wertAttr(t, w)} aria-pressed="${wahlVon(S, t).includes(w)}">${esc(t.text[w])}</button>`).join("") + `</div>` +
    `<div class="mzeile"><span class="mgruppe">Filtern nach</span>` + AUSKLAPPBAR.map((m) => {
      const n = wahlVon(S, m).length;
      return `<button type="button" class="merkmal${n ? " aktiv" : ""}${S.offen === m.k ? " offen" : ""}" data-merkmal="${esc(m.k)}" aria-expanded="${S.offen === m.k}" aria-controls="ausklapp">${esc(m.titel)}${n ? ` <b>${n}</b>` : ""} <span class="pfeil" aria-hidden="true">›</span></button>`;
    }).join("") + `</div>`;
}
export function einfaerbenHtml(S) {
  return EINFAERBEN.filter((k) => k !== "suche" || S.marken.length).map((k) =>
    `<button type="button" data-farbe="${esc(k)}" aria-pressed="${S.farbe === k}">${k === "suche" ? "Suche" : k ? esc(merkmal(k).kurz || merkmal(k).titel) : "einheitlich"}</button>`).join("");
}

// ---- Legende in der Leiste: Farbe, Name, Zahl der Häuser; jede Zeile ist zugleich der Schalter für diesen Wert ----
// Zeile zu den grauen Häusern: in der Leiste, sobald etwas ausgeblendet wäre; im Bild (restBild gesetzt) nur, wenn sie zu sehen sind.
export function restZeile(S) {
  if (!S.T || !S.R || !S.R.treffer || S.R.treffer.length >= S.T.n || S.restBild === false) return "";
  return `<div class="klein restzeile"><span class="restpunkt"></span> übriges Haus des Adressbuchs${S.restBild ? "" : ", nah herangezoomt"}</div>`;
}
const FORMZEILE = `<div class="klein formzeile"><span class="form voll"></span> hausgenau verortet <span class="form ungenau"></span> nur straßengenau oder nach dem Stadtplan 1935</div>`;
// Zeile für Häuser, in denen zwei oder mehr Werte (Suchen) gleich häufig sind; nur, wenn es welche gibt.
const gleichstandHtml = (S, was) => (S.gleichstand ? `<div class="lzeile fest"><span></span>${farbfleck(GLEICHSTAND)}<span class="lt">${was}</span><span class="lz">${zahlText(S.gleichstand)}</span></div>` : "");
// S.nah: im Bild steht nur, was zur gezeigten Ansicht gehört (true = Kuchen, false = Punkte); in der Leiste fehlt es, dort steht beides.
export function legendeHtml(S) {
  const groesse = `<div class="klein">Größe: ${S.marken.length ? "Treffer der Suche im Haus" : "Einträge im Haus"}.</div>`;
  if (S.farbe === "suche") {
    if (!S.marken.length) return `<div class="klein">Noch nichts gesucht. Mehrere Suchen lassen sich mit dem + in den Vorschlägen nebeneinanderstellen.</div>` + FORMZEILE + restZeile(S);
    return `<h2>Suche</h2>` + S.marken.map((m, i) => `<div class="lzeile fest"><span></span>${farbfleck(i < MAX_GRUPPEN ? FARBEN.gruppen[i] : GRAU, i + 1)}<span class="lt">${esc(m.text)}</span><span class="lz">${zahlText(S.R.jeMarke[i])}</span></div>`).join("") +
      gleichstandHtml(S, "gleich viele Treffer mehrerer Suchen") +
      (S.marken.length > 1 ? `<div class="klein"><span class="ringmuster"></span> dunkler Rand: mehrere Suchen im selben Haus</div>` : "") +
      `<div class="klein">Zahl = Häuser. Weitere Suche dazustellen: + in den Vorschlägen.</div>` + groesse + FORMZEILE + restZeile(S);
  }
  if (!S.farbe) {
    const teile = wahlVon(S, merkmal("teil"));
    const farbe = S.marken.length ? FARBEN.neutral : teile.length === 1 ? FARBEN[teile[0]] : FARBEN.neutral;
    return `<div class="lzeile fest"><span></span>${farbfleck(farbe)}<span class="lt">Haus der Auswahl</span><span></span></div>` + groesse + FORMZEILE + restZeile(S);
  }
  const m = merkmal(S.farbe), wahl = wahlVon(S, m), zahl = S.R.zahl[m.k], werte = werteVon(S.T, m), gruppen = mitGruppenfarben(m, wahl);
  let reihen = [];
  if (!gruppen) {
    for (let c = ersterPlatz(m); c < zahl.length; c++) if (zahl[c] || wahl.includes(werte[c])) reihen.push(werte[c]);
    // Rangmerkmal in der Reihenfolge des Rangs, sonst nach Häufigkeit
    if (!m.rang) reihen.sort((a, b) => zahl[werte.indexOf(b)] - zahl[werte.indexOf(a)]);
  } else reihen = [...wahl];
  const einer = wahl.length === 1 && m.art === "zahl" ? `Farbe: Häuser mit mindestens einem Eintrag „${esc(wertText(m, wahl[0], S.namen))}“. Wer sonst noch im Haus verzeichnet ist, zeigt sie nicht.` : "";
  const regel = einer || (gruppen
    ? (!wahl.length ? `Noch keine ${esc(m.titel)} gewählt. Bis zu fünf Werte wählen, dann erscheint jeder in eigener Farbe: <button type="button" class="textknopf" data-merkmal="${esc(m.k)}">${esc(m.titel)} wählen ›</button>`
      : wahl.length > MAX_GRUPPEN ? "Mehr als fünf gewählt: Die ersten fünf haben eine eigene Farbe, die übrigen sind grau." : m.art === "code" ? "Farbe: Eigentümer des Hauses. Ein einzeln gewählter geht seiner Klasse vor." : "Farbe: häufigste der gewählten Gruppen im Haus.")
    : m.art === "code" ? ""
      : wahl.length ? "Farbe: häufigster der gewählten Werte im Haus."
        : m.hausklasse ? "Farbe: Stellung der Mehrheit (über die Hälfte) der Personen im Haus, deren Beruf zugeordnet ist."
          : m.rang ? "Farbe: höchste Gruppe im Haus." : "Farbe: häufigster Wert im Haus.");
  const mehrFarben = !gruppen && m.gruppenBisFuenf ? `<div class="klein">15 Farben lassen sich nicht alle sicher unterscheiden (geprüft). Bei ein bis fünf gewählten Branchen gelten die geprüften Gruppenfarben.</div>` : "";
  // Klassen des Hauses, die kein wählbarer Wert sind (Stellung ohne Wahl)
  const klassen = m.hausklasse && !wahl.length
    ? `<div class="lzeile fest"><span></span>${farbfleck(m.farbe.gemischt)}<span class="lt">mehrere Stellungen, keine Mehrheit</span><span></span></div>` +
      `<div class="lzeile fest"><span></span>${farbfleck(m.farbe.ungeprueft)}<span class="lt">ohne zugeordneten Beruf</span><span></span></div>` : "";
  return `<h2>${esc(m.titel)}</h2>` + (regel && !S.nah ? `<div class="klein">${regel}</div>` : "") + mehrFarben +
    (bergbauOhneIndustrie(m, wahl) ? `<div class="klein">${BERGBAU_HINWEIS}</div>` : "") +
    (S.nah && wahl.length ? `<div class="lzeile fest"><span></span>${farbfleck(UEBRIGE)}<span class="lt">übrige eingetragene Personen</span><span></span></div>` : "") +
    reihen.map((w, i) => `<button type="button" class="lzeile${wahl.includes(w) ? " gewaehlt" : ""}" ${wertAttr(m, w)} aria-pressed="${wahl.includes(w)}" title="Anklicken: Wert wählen oder abwählen">` +
      `<span class="kasten" aria-hidden="true">${wahl.includes(w) ? "✓" : ""}</span>${farbfleck(wertFarbe(m, w, wahl), gruppen && i < MAX_GRUPPEN ? i + 1 : "")}` +
      `<span class="lt">${esc(wertText(m, w, S.namen))}</span><span class="lz">${zahlText(istEinzel(m, w) ? (S.einzelZahl && S.einzelZahl.get(w)) || 0 : zahl[werte.indexOf(w)])}</span></button>`).join("") + (S.nah ? "" : klassen + gleichstandHtml(S, wahl.length ? "gleich viele der gewählten Werte" : "mehrere Werte gleich häufig")) +
    (wahl.length > 1 && !S.nah ? `<div class="klein"><span class="ringmuster"></span> dunkler Rand: mehrere der gewählten Werte im selben Haus</div>` : "") +
    (m.person && reihen.length && S.nah !== false ? `<div class="klein">${S.nah ? "Ein Kuchenstück = eine eingetragene Person" : "<b>Nah herangezoomt</b> wird aus jedem Punkt ein Kuchen: ein Stück je eingetragener Person"}${wahl.length ? ", hellgrau = keiner der gewählten Werte" : ""}. Häuser an derselben Stelle sind zusammengezählt.</div>` : "") +
    (reihen.length ? `<div class="klein">Zahl = Häuser, in denen der Wert vorkommt, ${S.nah ? "in der ganzen Auswahl, nicht nur im Ausschnitt" : "bei sonst gleicher Auswahl"}.</div>` : "") + groesse + FORMZEILE + restZeile(S);
}

// ---- Ausklappfeld: alle Werte eines Merkmals als Schalter mit Zahl ----
export function ausklappHtml(S) {
  const m = merkmal(S.offen);
  if (!m) return "";
  const zahl = S.R.zahl[m.k], wahl = wahlVon(S, m), werte = werteVon(S.T, m), q = falte((S.facettensuche || "").trim());
  let reihen = [];
  for (let c = ersterPlatz(m); c < zahl.length; c++) reihen.push(c);
  if (q) reihen = reihen.filter((c) => falte(wertText(m, werte[c], S.namen)).includes(q));
  if (m.rang) reihen.sort((a, b) => a - b);
  else reihen.sort((a, b) => (wahl.includes(werte[b]) - wahl.includes(werte[a])) || (zahl[b] - zahl[a]) || wertText(m, werte[a], S.namen).localeCompare(wertText(m, werte[b], S.namen), "de"));
  if (zahl.length > 21) reihen = reihen.filter((c) => zahl[c] > 0 || wahl.includes(werte[c]));   // lange Listen: Werte ohne Häuser weglassen
  const gruppen = mitGruppenfarben(m, wahl);
  return `<div class="akopf"><h2 id="ausklapp-titel" tabindex="-1">${esc(m.titel)}</h2><button type="button" class="zu" data-ausklapp-zu="1" aria-label="Feld schließen">✕</button></div>` +
    `<p class="klein">${esc(m.hinweis || "")}${m.einzeln && S.einzelZahlen ? ` ${EINZEL_HINWEIS}` : ""}</p>` +
    (m.suche ? `<input type="search" id="facettensuche" placeholder="${esc(m.titel)} suchen …" value="${esc(S.facettensuche || "")}" autocomplete="off" aria-label="${esc(m.titel)} suchen">` : "") +
    `<div class="azeile"><span class="klein">Zahl = Häuser bei sonst gleicher Auswahl</span>${wahl.length ? `<button type="button" data-leeren="${esc(m.k)}">Auswahl leeren</button>` : ""}</div>` +
    `<div class="werte">` + (reihen.length ? reihen.map((c) => {
      const w = werte[c], an = wahl.includes(w), fleck = (gruppen ? an : true) && (S.farbe === m.k || !gruppen);
      const pille = `<button type="button" class="wert${an ? " gewaehlt" : ""}${zahl[c] ? "" : " null"}" ${wertAttr(m, w)} aria-pressed="${an}">` +
        `${fleck ? farbfleck(wertFarbe(m, w, wahl)) : ""}${esc(wertText(m, w, S.namen))} <small>${zahlText(zahl[c])}</small></button>`;
      if (!m.einzeln || !S.einzelZahlen || q) return pille + klassenHinweis(m, w);
      const offen = S.klasse === w;
      return `<span class="klassenzeile">${pille}${klasseSchalter(S.T, w, offen)}</span>` + (offen ? einzelHtml(S.T, { klasse: w, wahl, zahlen: S.einzelZahlen, farbfleck: (n) => (S.farbe === m.k ? farbfleck(wertFarbe(m, n, wahl)) : "") }) : "") + klassenHinweis(m, w);
    }).join("") : m.einzeln ? "" : `<div class="klein">Kein Wert passt zu „${esc(S.facettensuche || "")}“.</div>`) +
    (m.einzeln && S.einzelZahlen && q ? einzelHtml(S.T, { q: S.facettensuche, wahl, zahlen: S.einzelZahlen }) : "") + `</div>` +
    `<div class="afuss"><span><b>${zahlText(S.R.treffer.length)}</b> ${S.R.treffer.length === 1 ? "Haus" : "Häuser"} in der Auswahl</span><button type="button" class="fertig" data-ausklapp-zu="1">Fertig</button></div>`;
}

// ---- Startzustand: Einstiege statt einer Liste aller Häuser ----
export function einstiegHtml(S) {
  const st = S.T.code.stadtteil, zahl = S.R.zahl.stadtteil;
  const groesste = st.werte.map((name, c) => [name, zahl[c]]).filter((x, c) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<div class="einstieg">` +
    `<section><h2>Suchen</h2><p>Name, Straße, Stadtteil, Firma, Beruf, Rubrik oder Zeche ins Feld oben. Zum Beispiel:</p><p>` +
      BEISPIELE.map(([t, a]) => `<button type="button" class="wahlknopf" data-beispiel="${esc(t)}">${esc(t)} <small>${esc(a)}</small></button>`).join(" ") + `</p></section>` +
    `<section><h2>Einen Stadtteil ansehen</h2><p>` + groesste.map(([name]) => `<button type="button" class="wahlknopf" data-wert="stadtteil:${esc(name)}">${esc(name)}</button>`).join(" ") +
      ` <button type="button" class="textknopf" data-merkmal="stadtteil">alle Stadtteile ›</button></p></section>` +
    `<section><h2>Die Karte filtern und einfärben</h2><p>Nach Stadtteil, Stellung im Beruf, Berufsgruppe, Bergbau, Eigentümer oder Branche.</p>` +
      `<p><button type="button" class="wahlknopf" data-filter-auf="1">Filter zeigen ›</button></p></section>` +
    (S.gemerkt ? `<section><h2>Merkliste</h2><p><button type="button" class="wahlknopf" data-merkliste="1">${zahlText(S.gemerkt)} gemerkte ${S.gemerkt === 1 ? "Auswahl" : "Auswahlen"} ›</button></p></section>` : "") +
    `<section><h2>Lesen</h2><p><a href="schlaglichter.html">Schlaglichter</a> · <a href="ueber.html">Über das Projekt</a></p></section>` +
    `<p class="klein">Die Karte zeigt alle ${zahlText(S.T.n)} verorteten Häuser des Adressbuchs. Ein Punkt ist ein Haus; ein Klick öffnet seine Einträge.</p></div>`;
}

// ---- Ergebnis: Summe, Hinweise, Legende, Liste ----
// Anfang einer Hauszeile: Adresse von 1936 groß, darunter Stadtteil und, wenn sie abweicht, die heutige Adresse.
function hausZeile(T, h) {
  const a = adresseVon(T, h), st = T.code.stadtteil;
  return `<span><b>${esc(a.text)}</b><small>${esc(st.werte[st.nr[h]] || "ohne Stadtteil")}${a.heute ? ` · heute ${esc(a.heute)}` : ""}`;
}
export function listeHtml(S) {
  const inAuswahl = S.inAuswahl;
  const personen = S.marken.some((m) => m.personen) ? S.marken.flatMap((m) => m.personen || []).filter((p) => inAuswahl.has(p.h)) : null;
  const mehr = (n) => (n > S.listeLaenge ? `<button type="button" class="mehr" data-mehr="1">weitere ${Math.min(50, n - S.listeLaenge)} von ${zahlText(n - S.listeLaenge)}</button>` : "");
  if (personen) {
    return `<h2 id="liste">Treffer</h2>` + personen.slice(0, S.listeLaenge).map((p) => `<button type="button" class="zeile" data-haus="${p.h}" data-eintrag="${esc(p.eintragId)}">` +
      `<i class="teilpunkt" style="background:${FARBEN[p.teil] || FARBEN.neutral}" title="${esc(EBENEN[p.teil] || "")}"></i>` +
      `<span><b>${esc(p.text)}</b><small>${esc([EBENEN[p.teil], p.beruf, adressZeile(S.T, p.h)].filter(Boolean).join(" · "))}</small></span></button>`).join("") + mehr(personen.length);
  }
  const gesucht = S.marken.length > 0, stufe = S.T.code.stufe;
  const teile = wahlVon(S, merkmal("teil")).map((w) => S.T.zahl.teil.werte.indexOf(w)).filter((c) => c >= 0);
  const teilSp = (teile.length ? teile : [0, 1, 2]).map((c) => S.T.zahl.teil.sp[c]);
  return `<h2 id="liste">Häuser</h2>` + [...S.liste.subarray(0, S.listeLaenge)].map((h) => {
    let n = 0;
    if (gesucht) for (const m of S.marken) n += m.n[h]; else for (const s of teilSp) n += s[h];
    const ungenau = stufe.werte[stufe.nr[h]] !== "haus";
    return `<button type="button" class="zeile" data-haus="${h}"><span class="form ${ungenau ? "ungenau" : "voll"}" title="${ungenau ? "nur straßengenau oder nach dem Stadtplan 1935 verortet" : "hausgenau verortet"}"></span>` +
      hausZeile(S.T, h) + ` · ${zahlText(n)} ${gesucht ? "Treffer" : n === 1 ? "Eintrag" : "Einträge"}</small></span></button>`;
  }).join("") + mehr(S.liste.length);
}

// ---- Null Treffer: sagen, woran es liegt, und Auswege anbieten (Prüfszenarien S02, S03, S07, S15) ----
// Enter sucht einen Personennamen. Findet sich keiner, bringt die Marke die Hilfe aus suche.js mit (m.leer = { varianten,
// woerter, andere }): Vorschläge anderer Art (Straße, Rubrik, Beruf, Eigentümer, Firma), ähnliche Schreibweisen, einzelne
// Wörter. data-hilfe-wahl wählt einen Vorschlag, data-hilfe-q sucht den Namen neu (neu_app.js).
const EIN_BEGRIFF = "Die Suche nimmt einen Begriff auf einmal: einen Namen, eine Straße, eine Firma, einen Beruf oder eine Rubrik. Zwei Angaben verbinden: erst suchen, dann mit „Filtern und einfärben“ eingrenzen.";
export function leerHtml(S) {
  if (!S.marken.length) return `<div class="hinweis warn">Kein Haus erfüllt alle gewählten Merkmale zugleich. Einen Wert an den Marken über der Karte abwählen.</div>`;
  if (S.R.trefferOhneFilter) return `<div class="hinweis warn">Keine Treffer in dieser Auswahl. Ohne die Filter gibt es ${zahlText(S.R.trefferOhneFilter)} Treffer: Filter an den Marken über der Karte aufheben.</div>`;
  const m = S.marken.length === 1 ? S.marken[0] : null, h = m && m.art === "person" ? m.leer : null;
  if (!h) return `<div class="hinweis warn">Keine Treffer. ${EIN_BEGRIFF}</div>`;
  // Zwei Angaben vermutet die Meldung nur, wenn die Eingabe mehrere Wörter hat und als Ganzes zu nichts anderem passt
  // („Krupp Bergmann“, nicht „Eltingstraße 60“).
  const q = m.wert, mehrereWoerter = /\S\s+\S/.test(q.trim()) && !h.andere.length;
  const knopf = (x) => `<button type="button" class="wahlknopf" data-hilfe-q="${esc(x.q)}">${esc(x.q)} <small>${anzahl(x.n, "Treffer", "Treffer")}</small></button>`;
  return `<div class="leer"><p><b>Keine Person mit dem Namen „${esc(q)}“.</b> Enter sucht nach Personen.</p>` +
    (h.andere.length ? `<p>Gemeint war vielleicht:</p><ul class="wahlliste">` + h.andere.map((v, i) =>
      `<li><button type="button" class="treffer" data-hilfe-wahl="${i}"><b>${esc(v.text)}</b><small>${esc(v.gruppe)} · ${esc(v.untertitel)}</small></button></li>`).join("") + `</ul>` : "") +
    (h.varianten.length ? `<p>Ähnliche Schreibweise mit Treffern: ${h.varianten.map(knopf).join(" ")}</p>` : "") +
    (h.woerter.length ? `<p>Nur ein Wort als Nachname suchen: ${h.woerter.map(knopf).join(" ")}</p>` : "") +
    (mehrereWoerter ? `<p>${EIN_BEGRIFF}</p>` : "") +
    `<p class="tipps">Tipps: Nur den Anfang des Nachnamens eingeben (z. B. „Kanneng“). Umlaute dürfen als ä oder ae stehen, ß als ss. ` +
      `Vornamen stehen im Adressbuch oft abgekürzt („Wilh.“) oder nur als Anfangsbuchstabe („W.“) – dann nur den Nachnamen suchen.</p></div>`;
}
// Hinweis auf die Lücke H–J: Er hängt am Anfangsbuchstaben der Eingabe. Passt zu einer Namenssuche ohne Treffer etwas anderes
// (eine Straße, eine Rubrik), war kein Name gemeint, und der Hinweis führte in die Irre („Hermannstraße 60“).
export function zeigeHinweisHJ(S) {
  return S.marken.some((m) => m.hinweisHJ && !(m.leer && m.leer.andere.length));
}

// Kasten zur Lücke H–J über der Trefferliste (Christos 2026-12-14, S01.F4): was fehlt, was das für diese Treffer heißt, und der
// Weg zu den Originalseiten. S.hjBild: Adresse der ersten fehlenden Seite im Faksimile oder null.
export function hjKasten(S) {
  const personen = S.marken.flatMap((m) => m.personen || []), ausI = personen.some((p) => p.teil === "I");
  return `<div class="luecke-hj" role="note"><b>Hier fehlt ein Teil des Buches.</b> Im Einwohnerverzeichnis sind die Seiten 186–258 nicht transkribiert, also fast alle Nachnamen mit H, I und J. ` +
    (personen.length ? `Die Treffer stammen deshalb ${ausI ? "fast nur" : "nur"} aus dem Eigentümer- und dem Gewerbeverzeichnis. ` : "Wer hier nicht gefunden wird, kann trotzdem im Buch stehen. ") +
    (S.hjBild ? `<a href="${esc(S.hjBild)}" target="_blank" rel="noopener">Fehlende Seiten im Faksimile ansehen ›</a>` : "") + `</div>`;
}

export function ergebnisHtml(S) {
  const gesucht = S.marken.length > 0, mitFilter = filterAktiv(S), n = S.R.treffer.length, fremd = S.marken.reduce((s, m) => s + (m.fremd || 0), 0);
  const haeuser = `<b>${zahlText(n)}</b> ${n === 1 ? "Haus" : "Häuser"}`, haeusern = `<b>${zahlText(n)}</b> ${n === 1 ? "Haus" : "Häusern"}`;
  const summe = gesucht
    ? `<b>${zahlText(S.summe.sucheTreffer)}</b> Treffer in ${haeusern}` + (mitFilter && S.R.trefferOhneFilter !== S.summe.sucheTreffer ? `<span class="klein"> · ohne die Filter wären es ${zahlText(S.R.trefferOhneFilter)} Treffer</span>` : "")
    : `${haeuser} mit <b>${zahlText(S.summe.eintraege)}</b> ${S.summe.eintraege === 1 ? "Eintrag" : "Einträgen"}` +
      (S.summe.personMerkmal ? `<span class="klein"> · darunter ${zahlText(S.summe.einwohner)} ${S.summe.einwohner === 1 ? "eingetragene Person" : "eingetragene Personen"} mit ${S.wahl[S.summe.personMerkmal.k].length === 1 ? "dem gewählten Wert" : "einem der gewählten Werte"} (${esc(S.summe.personMerkmal.kurz || S.summe.personMerkmal.titel)})</span>` : "");
  const leer = n ? "" : leerHtml(S);
  return `<div class="summe" id="summe">${summe}</div>` + leer +
    (zeigeHinweisHJ(S) ? hjKasten(S) : "") +
    (fremd ? `<div class="klein">${zahlText(fremd)} weitere Treffer liegen in Einträgen ohne Kartenpunkt (nicht verortet).</div>` : "") +
    (gesucht && mitFilter ? `<div class="klein">Die Suche findet Einträge; die Filter bestimmen, in welchen Häusern.</div>` : "") +
    (S.summe.zweiPersonenmerkmale ? `<div class="hinweis warn">Mehrere Merkmale der Einwohner zugleich gewählt: Die Karte zeigt Häuser, in denen jedes vorkommt, nicht unbedingt bei derselben Person.</div>` : "") +
    `<section class="legende-in-leiste" aria-label="Legende">${legendeHtml(S)}</section>` +
    (n && S.auswertung !== undefined ? `<p class="uebergabezeile"><a class="uebergabe" href="auswertung.html${S.auswertung ? "?" + esc(S.auswertung) : ""}" target="_blank" rel="noopener">Diese Auswahl auswerten ›</a> ` +
      `<span class="klein">Anteile, Flächenkarte, Tabellen (neuer Tab)</span></p>` : "") +
    (n ? `<div class="merkzeile"><span class="klein">Diese Karte:</span> <button type="button" data-merken="1" title="Auswahl mit Namen und Notiz in die Merkliste legen">Merken</button> ` +
      `<button type="button" data-bild="1" title="Kartenbild mit Legende, Maßstab und Quellenangabe als PNG">Als Bild</button> ` +
      `<button type="button" class="textknopf" data-merkliste="1">Merkliste${S.gemerkt ? ` (${zahlText(S.gemerkt)})` : ""} ›</button></div>` : "") +
    (n ? `<div class="exportzeile"><span class="klein">Auswahl als Datei:</span> <button type="button" data-export="komma" title="${esc(CSV_TITEL.komma)}">CSV</button> ` +
      `<button type="button" data-export="semikolon" title="${esc(CSV_TITEL.semikolon)}">CSV für Excel</button> <a class="klein spaltenhilfe" href="ueber.html#daten" target="_blank" rel="noopener">Was steht in den Spalten?</a></div>` + listeHtml(S) : "");
}

// Mehrere Adressen auf einem Kartenpunkt: warum sie zusammenliegen, hängt an der Verortung jeder einzelnen (B16).
// Gibt { ungenau, genau } zurück: wie viele der Häuser nicht hausgenau bzw. hausgenau verortet sind.
export function punktArt(T, haeuser) {
  const stufe = T.code.stufe, haus = stufe.werte.indexOf("haus");
  const genau = haeuser.filter((h) => stufe.nr[h] === haus).length;
  return { genau, ungenau: haeuser.length - genau };
}
export function punktSatz(T, haeuser) {
  const a = punktArt(T, haeuser);
  if (!a.genau) return "Diese Adressen sind nur straßengenau oder nach dem Stadtplan 1935 verortet; die Karte zeigt sie am selben Ort.";
  if (!a.ungenau) return "Diese Adressen sind hausgenau verortet und liegen auf der heutigen Karte an derselben Stelle.";
  return "Diese Adressen liegen auf der Karte an derselben Stelle; ein Teil ist nur straßengenau verortet (gestrichelter Kreis).";
}
// Liste der Häuser auf einem Kartenpunkt.
export function punktListeHtml(S, haeuser) {
  const teilSp = S.T.zahl.teil.sp, stufe = S.T.code.stufe;
  return `<button type="button" class="zurueck" data-zurueck="1">‹ zurück</button><h2 tabindex="-1">${zahlText(haeuser.length)} Adressen an diesem Kartenpunkt</h2>` +
    `<div class="klein">${punktSatz(S.T, haeuser)}${S.nurAuswahl ? " Gezeigt sind die Adressen der aktuellen Auswahl." : ""}</div>` +
    haeuser.map((h) => { const n = teilSp[0][h] + teilSp[1][h] + teilSp[2][h]; return `<button type="button" class="zeile" data-haus="${h}"><span class="form ${stufe.werte[stufe.nr[h]] === "haus" ? "voll" : "ungenau"}"></span>` + hausZeile(S.T, h) +
      ` · ${zahlText(n)} ${n === 1 ? "Eintrag" : "Einträge"}</small></span></button>`; }).join("");
}

// ---- Vorschläge der Suche (suche.js): Gruppen mit Zahl; „+“ stellt eine weitere Suche daneben ----
export function vorschlaegeHtml(g, q) {
  const liste = [];
  const gruppe = (titel, eintraege, gesamt) => (eintraege.length ? `<div role="group" aria-label="${titel}"><div class="vgruppe" aria-hidden="true">${titel}${gesamt > eintraege.length ? ` <small>${eintraege.length} von ${zahlText(gesamt)}</small>` : ""}</div>` + eintraege.map((v) => {
    const i = liste.push(v) - 1, haus = v.art === "person" || v.art === "firma" || v.art === "haus";
    return `<div class="vzeile"><button type="button" role="option" id="vs-${i}" aria-selected="false" tabindex="-1" class="vwahl" data-vorschlag="${i}"><b>${esc(v.text)}</b>${v.untertitel ? `<small>${esc(v.art === "person" && EBENEN[v.teil] ? `${EBENEN[v.teil]} · ${v.untertitel}` : v.untertitel)}</small>` : ""}</button>` +
      (haus || v.nr || v.art === "zeche" ? "" : `<button type="button" role="option" id="vs-plus-${i}" aria-selected="false" tabindex="-1" class="vplus" data-vorschlag-plus="${i}" title="Zur Auswahl hinzufügen (Vergleich, höchstens fünf)" aria-label="${esc(v.text)} zur Auswahl hinzufügen">+</button>`) + `</div>`;
  }).join("") + `</div>` : "");
  const html = gruppe("Häuser", (g.haeuser || []).slice(0, 6), (g.haeuser || []).length) + gruppe("Stadtteile und Zechen", g.orte || [], g.gesamt_orte) + gruppe("Personen", g.personen.slice(0, 5), g.gesamt_personen) + gruppe("Straßen", g.strassen.slice(0, 4), g.gesamt_strassen) + gruppe("Firmen", g.firmen.slice(0, 3), g.gesamt_firmen) +
    gruppe("Berufe", g.berufe.slice(0, 4), g.gesamt_berufe) + gruppe("Eigentümer", g.eigentuemer.slice(0, 3), g.gesamt_eigentuemer) + gruppe("Rubriken", g.rubriken.slice(0, 4), g.gesamt_rubriken);
  return { liste, html: (g.gesamt_personen ? `<button type="button" role="option" id="vs-alle" aria-selected="false" tabindex="-1" class="valle" data-alle-personen="1">Alle ${zahlText(g.gesamt_personen)} Personen zu „${esc(q)}“ ›</button>` : "") +
    (html || `<div class="vgruppe">Keine Vorschläge. Enter sucht nach Personen.</div>`) +
    (g.hinweisHJ ? `<div class="vhinweis">Einwohner mit H, I und J fehlen in der Transkription von Teil I.</div>` : "") };
}
