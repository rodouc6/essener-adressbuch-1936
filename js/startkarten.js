// site/js/startkarten.js — Kärtchen auf der Startseite (Notiz 2026-12-09): einzelne Einträge erscheinen ruhig und leicht
// versetzt auf dem Stadtplan, erst als Lichtpunkt, dann mit Kärtchen daneben, und blenden nach einer Weile wieder aus.
// Nur auf freien Stellen neben Suche, Kacheln und Fußzeile; höchstens drei zugleich (schmal: eins). Ein Klick öffnet den
// Eintrag auf der Karte, Zeiger auf dem Kärtchen hält es fest. Der Knopf „Bewegung anhalten“ friert alles ein (WCAG 2.2.2);
// bei „Bewegung reduzieren“ stehen drei Kärtchen still. Die Ebene ist aria-hidden: Sie wiederholt nur, was die Suche bietet.
import { EBENEN, STARTPLAN } from "./konfig.js";
import { kaertchenLage, punktLage } from "./startplan.js";
import { esc } from "./popup.js";
import { schreibeZustand, STANDARD } from "./zustand.js";

const TAKT = 2600, STREUUNG = 1600;          // Abstand zwischen zwei neuen Kärtchen (ms): 2,6–4,2 s
const STANDZEIT = 8000;                      // so lange bleibt ein Kärtchen voll sichtbar
const NACHLAUF = 2500;                       // nach dem Verlassen mit dem Zeiger
const BLENDE = 1600;                         // Ein-/Ausblenden (= transition in stil.css)
const hoechstens = () => (innerWidth < 700 ? 1 : 3);

function gemischt(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const rechteck = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

export function starteKaertchen(liste, { ebene, knopf, sperren }) {
  if (!liste || !liste.length || !ebene) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stapel = [], aktiv = [], laufend = !still, takt = null;

  const ziehe = () => {
    if (!stapel.length) stapel = gemischt(liste);
    return stapel.pop();
  };

  function verschwinde(k, sofort = false) {
    clearTimeout(k.ende);
    aktiv = aktiv.filter((x) => x !== k);
    k.karte.classList.remove("an");
    setTimeout(() => k.punkt.classList.remove("an"), sofort ? 0 : 500);
    setTimeout(() => { k.punkt.remove(); k.karte.remove(); }, sofort ? 0 : BLENDE + 700);
  }
  const planeEnde = (k, ms) => { clearTimeout(k.ende); if (laufend) k.ende = setTimeout(() => verschwinde(k), ms); };

  function zeigeEins() {
    const frei = sperren().filter((r) => r.w > 0 && r.h > 0);
    for (let versuch = 0; versuch < 30; versuch++) {
      const b = ziehe();
      if (aktiv.some((k) => k.b === b)) continue;
      const p = punktLage(b.lon, b.lat, STARTPLAN, innerWidth, innerHeight);
      if (!p) continue;
      const punkt = document.createElement("span"); punkt.className = "bsp-punkt";
      const karte = document.createElement("a"); karte.className = "bsp-karte"; karte.tabIndex = -1;
      karte.href = "karte.html?" + schreibeZustand({ ...STANDARD, id: `${b.id}.${b.e}`, z: 17, c: [b.lon, b.lat] });
      // Kennzeile in der Farbe des Adressbuchteils (wie die Ebenen der Karte): Einwohner, Eigentümer, Gewerbe.
      const teil = EBENEN[b.teil] ? b.teil : "";
      if (teil) { punkt.classList.add(`teil-${teil}`); karte.classList.add(`teil-${teil}`); }
      karte.innerHTML = `${teil ? `<span class="bsp-teil">${esc(EBENEN[teil])}</span>` : ""}<b>${esc(b.titel)}</b><small>${esc(b.untertitel)}</small>`;
      ebene.append(punkt, karte);
      const r = kaertchenLage(p, karte.offsetWidth, karte.offsetHeight, [...frei, ...aktiv.map((k) => k.rect)], innerWidth, innerHeight);
      if (!r) { punkt.remove(); karte.remove(); continue; }
      punkt.style.left = `${p.x}px`; punkt.style.top = `${p.y}px`;
      karte.style.left = `${r.x}px`; karte.style.top = `${r.y}px`;
      karte.classList.toggle("links", r.seite === "links");
      const k = { b, punkt, karte, rect: r, ende: null };
      aktiv.push(k);
      if (still) { punkt.classList.add("an"); karte.classList.add("an"); return true; }
      requestAnimationFrame(() => requestAnimationFrame(() => punkt.classList.add("an")));
      setTimeout(() => karte.classList.add("an"), 700);
      planeEnde(k, 700 + BLENDE + STANDZEIT);
      karte.addEventListener("mouseenter", () => clearTimeout(k.ende));
      karte.addEventListener("mouseleave", () => planeEnde(k, NACHLAUF));
      return true;
    }
    return false;
  }

  function schritt() {
    if (laufend && !document.hidden && aktiv.length < hoechstens() && zeigeEins() && knopf) knopf.hidden = false;
    clearTimeout(takt);
    if (laufend) takt = setTimeout(schritt, TAKT + Math.random() * STREUUNG);
  }

  if (still) { for (let i = 0; i < hoechstens(); i++) zeigeEins(); return; }

  knopf?.addEventListener("click", () => {
    laufend = !laufend;
    knopf.setAttribute("aria-pressed", String(!laufend));
    knopf.textContent = laufend ? "Bewegung anhalten" : "Bewegung fortsetzen";
    if (laufend) { aktiv.forEach((k) => planeEnde(k, NACHLAUF)); schritt(); }
    else { clearTimeout(takt); aktiv.forEach((k) => clearTimeout(k.ende)); }
  });
  // Neue Fenstergröße oder Scrollen (der Inhalt wandert, die Ebene steht fest): Lagen stimmen nicht mehr — alle weg,
  // der Takt legt neue an.
  let warte = null;
  const raeume = () => { clearTimeout(warte); warte = setTimeout(() => aktiv.slice().forEach((k) => verschwinde(k, true)), 150); };
  addEventListener("resize", raeume);
  addEventListener("scroll", raeume, { passive: true });
  setTimeout(schritt, 1200);   // erst nach dem gestaffelten Aufblenden der Seite
}

