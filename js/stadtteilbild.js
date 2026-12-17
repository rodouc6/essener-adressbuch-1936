// Bild der Karte bei zwei bis vier gewählten Stadtteilen: je Stadtteil ein Kartenfeld im gleichen Maßstab, darunter die Anteile
// als Balken mit dem Wert der ganzen Stadt (Entscheidung Christos 2026-12-17, S05.F4). Rein bis auf zeichneFelder.
import { rechne, werteVon } from "./neu_auswahl.js";
import { wertFarbe, wertText } from "./neu_merkmale.js";
import { kartenblatt, fuegeZusammen, RAND } from "./bild.js";
import { schriftFuer } from "./blatthinweise.js";

export const MAX_FELDER = 4;
// Merkmale mit Balken und der Wert, der „nicht bestimmbar“ heißt und aus dem Nenner fällt (gültige Prozente wie in der Auswertung).
export const FEHLWERT = { stellung: "unbestimmt", hgruppe: "ungeprueft" };

// Zwei Felder nebeneinander, weitere darunter: So bleibt die Schrift auf A4 hochkant lesbar, und
// zwei Stadtteile passen mit allen Hinweisen auf eine Seite.
export const feldMasse = () => ({ b: 400, h: 350, spalten: 2 });

// Rahmen [[West, Süd], [Ost, Nord]] einer GeoJSON-Fläche.
export function rahmenVon(geometrie) {
  let w = 180, s = 90, o = -180, n = -90;
  const gehe = (k) => { if (typeof k[0] === "number") { w = Math.min(w, k[0]); o = Math.max(o, k[0]); s = Math.min(s, k[1]); n = Math.max(n, k[1]); } else k.forEach(gehe); };
  gehe(geometrie.coordinates);
  return [[w, s], [o, n]];
}
const my = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2;
const latVon = (y) => (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - Math.PI / 2) * 180 / Math.PI;
// Die größte Zoomstufe, bei der jeder Rahmen in ein Feld von b × h Punkten passt (Kacheln von 512 Punkten), höchstens `max`.
export function gemeinsamerZoom(rahmen, b, h, rand = 18, max = 15.5) {
  const passt = ([[w, s], [o, n]]) => Math.min(Math.log2((b - 2 * rand) / (512 * (o - w) / 360)), Math.log2((h - 2 * rand) / (512 * (my(s) - my(n)))));
  return Math.min(max, ...rahmen.map(passt));
}
export const mitteVon = ([[w, s], [o, n]]) => [(w + o) / 2, latVon((my(s) + my(n)) / 2)];

// Verteilung des Farbmerkmals unter den eingetragenen Personen eines Stadtteils (stadtteil null = ganze Stadt). Die gewählten
// Werte des Merkmals selbst bleiben außer Acht, sonst wäre ihr Anteil immer 100 %; alle anderen Filter gelten.
// Gibt { summe, n: { wert: Zahl } } ohne den Fehlwert zurück, dazu fehl (Personen ohne bestimmbare Angabe) und haeuser.
export function verteilungIn(T, merkmale, wahl, marken, m, stadtteil) {
  const R = rechne(T, merkmale, { ...wahl, [m.k]: [], stadtteil: stadtteil === null ? [] : [stadtteil] }, marken);
  const werte = werteVon(T, m), sp = T.zahl[m.k].sp, n = {};
  let summe = 0, fehl = 0;
  werte.forEach((w, c) => {
    if (!w) return;
    let z = 0;
    for (const h of R.treffer) z += sp[c][h];
    if (w === FEHLWERT[m.k]) { fehl = z; return; }
    n[w] = z; summe += z;
  });
  return { summe, n, fehl, haeuser: R.treffer.length };
}
// Balken je Feld: die gewählten Werte, ohne Wahl alle in der Reihenfolge ihrer Häufigkeit in der Stadt (in jedem Feld dieselbe).
export function balkenFuer(m, gewaehlt, hier, stadt, namen = {}) {
  const werte = gewaehlt.length ? gewaehlt.filter((w) => w in stadt.n) : Object.keys(stadt.n).filter((w) => stadt.n[w]).sort((a, b) => stadt.n[b] - stadt.n[a]);
  return werte.map((w) => ({ text: kurzText(m, w, namen), farbe: wertFarbe(m, w, gewaehlt), anteil: hier.summe ? hier.n[w] / hier.summe : 0, stadt: stadt.summe ? stadt.n[w] / stadt.summe : 0 }));
}

// Kurze Namen für die Balken; die vollen stehen in der Legende.
const KURZ = { selbstaendige: "Selbständige", freie_berufe: "Freie Berufe", unternehmer: "Unternehmer", kaufleute: "Kaufleute", ohne_erwerb: "Ohne Erwerbsberuf" };
export const kurzText = (m, w, namen) => (m.k === "stellung" && KURZ[w]) || wertText(m, w, namen);

// Zweite, unsichtbare Karten mit Stil und Symbolen einer sichtbaren, in fester Größe und hoher Auflösung, damit das Blatt nicht vom
// Fenster abhängt. felder: [{ vorbild, rahmen, bereite(map), titel, zeilen, balken, tabelle, legende }]. Felder mit demselben Vorbild
// teilen sich eine Karte. Alle haben denselben Maßstab. Gibt die Zeichenfläche zurück; .schrift = Vergrößerung für den Rest des Blatts.
const DICHTE = 3;
export async function zeichneFelder(felder, { ohneEbenen = [], masse = feldMasse(felder.length), max = 15.5 } = {}) {
  const { b, h, spalten } = masse, sp = Math.min(spalten, felder.length), schrift = schriftFuer(sp * (b + 2 * RAND));
  const zoom = gemeinsamerZoom(felder.map((f) => f.rahmen), b, h, 18, max), blaetter = [];
  let map = null, kasten = null, vorbild = null;
  const weg = () => { if (map) map.remove(); if (kasten) kasten.remove(); map = kasten = null; };
  try {
    for (const f of felder) {
      if (f.vorbild !== vorbild) {
        weg(); vorbild = f.vorbild;
        kasten = document.createElement("div");
        kasten.style.cssText = `position:fixed;left:-10000px;top:0;width:${b}px;height:${h}px`;
        kasten.setAttribute("aria-hidden", "true");
        document.body.appendChild(kasten);
        const stil = vorbild.getStyle(), quelle = vorbild;
        stil.layers = stil.layers.filter((l) => !ohneEbenen.includes(l.id));
        for (const id of ohneEbenen) delete stil.sources[id];
        map = new maplibregl.Map({ container: kasten, style: stil, center: mitteVon(f.rahmen), zoom, pixelRatio: DICHTE, interactive: false, attributionControl: false, fadeDuration: 0 });
        map.on("styleimagemissing", (e) => { const i = quelle.getImage(e.id); if (i && !map.hasImage(e.id)) map.addImage(e.id, i.data, { sdf: i.sdf, pixelRatio: i.pixelRatio }); });
        await new Promise((ok, fehler) => { map.once("load", ok); setTimeout(() => fehler(new Error("Die Karte für das Bild lädt nicht")), 20000); });
      }
      if (f.bereite) f.bereite(map);
      map.jumpTo({ center: mitteVon(f.rahmen), zoom });
      blaetter.push(await kartenblatt({ map, titel: f.titel, zeilen: f.zeilen, legende: f.legende || null, quelle: [], grundkarte: false, balken: f.balken || null, tabelle: f.tabelle || [], schrift }));
    }
    const flaeche = fuegeZusammen(blaetter, { spalten: sp });
    flaeche.schrift = schrift;
    return flaeche;
  } finally { weg(); }
}
