import { Lader } from "./daten.js";
import { vorschlaege } from "./suche.js";
import { esc } from "./popup.js";
import { schreibeZustand, STANDARD, vorschlagZustand } from "./zustand.js";
import { setzeFaksimileLinks } from "./luecke.js";
import { Combobox, vorschlaegeHtml, vorschlagAnsage } from "./combobox.js";
import { Ansage } from "./meldungen.js";
import { rechteck, starteKaertchen } from "./startkarten.js";

const lader = new Lader();
const suche = document.getElementById("suche");
const box = document.getElementById("vorschlaege");
let liste = [];
let letzterQuery = "";
// Links „im Faksimile ansehen“ (Lücke H–J, B73) bekommen ihr Ziel aus der Faksimile-Tabelle; ohne sie bleiben sie Text.
lader.faksimile().then((f) => setzeFaksimileLinks(document, f)).catch((fehler) => console.error("Startseite: Faksimile-Tabelle fehlt", fehler));

// Statusregion (B61) für die Zahl der Vorschläge; fehlt sie (alte index.html aus dem Cache), bleibt es still.
const ansage = new Ansage(document.getElementById("ansage"));
// Combobox wie auf der Karte (B59): Pfeiltasten markieren, Enter folgt dem Link des Vorschlags, Escape schließt die Liste.
function schliesse() { box.hidden = true; cb.aktualisiere(); ansage.vergiss("vorschlaege"); }
const cb = new Combobox(suche, box, { escape: true, schliesse });

// Dieselben Gruppen wie auf der Karte (combobox.js, sonst bliebe bei „Baugeschäft“ eine leere Liste offen, B08); jeder Vorschlag
// ist ein Link auf die Karte. Personen führen „alle n anzeigen“ auf die Karte (volle Personensuche dort); Straßen/Firmen/Berufe
// laden stattdessen die eigene Gruppe hier auf der Startseite ungekürzt nach (Spec §6).
function zeige(g) {
  const r = vorschlaegeHtml(g, { ziel: (v) => `karte.html?${vorschlagZustand(v)}`,
    alleZiel: (k) => (k === "personen" ? `karte.html?q=${encodeURIComponent(letzterQuery)}` : null) });
  liste = r.liste;
  box.innerHTML = r.html; box.hidden = !r.html;
  cb.aktualisiere();
  if (r.liste.length) ansage.sage(vorschlagAnsage(r.liste.length), { art: "vorschlaege", nurNeu: true }); else ansage.vergiss("vorschlaege");
}

box.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-alle]");
  if (!el) return;
  ev.preventDefault();
  zeige(await vorschlaege(letzterQuery, lader, { [el.dataset.alle]: true }));
});

let timer = null;
suche.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    letzterQuery = suche.value;
    const g = await vorschlaege(suche.value, lader);
    zeige(g);
    // Lücke H–J (B01, B09): Regel wie in der Trefferliste der Karte (suche.js hinweisHJ), nicht mehr nur bei 0 Personen.
    document.getElementById("hinweis-hj").hidden = !(g.hinweisHJ && suche.value.trim().length >= 2);
  }, 120);
});
suche.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.defaultPrevented && suche.value.trim()) location.href = "karte.html?" + schreibeZustand({ ...STANDARD, q: suche.value.trim() });
});
// composedPath (B04): das Klickziel kann beim Nachladen einer Gruppe schon aus der Liste entfernt sein.
document.addEventListener("click", (ev) => { if (!ev.composedPath().some((n) => n.classList && n.classList.contains("suchfeld"))) schliesse(); });

// Top-level await: ein Ladefehler (z. B. Netz weg) darf die Seite nicht leer/kaputt lassen — die
// Suchleiste und die statischen Kacheln bleiben auch dann nutzbar.
try {
  const kz = await lader.kennzahlen();
  if (kz) {
    const t = kz.eintraege_je_teil;
    // Einleitung: Gesamtzahl auf Zehntausend gerundet aus den Kennzahlen, damit der Satz nicht veraltet.
    const rund = document.getElementById("eintraege-rund");
    if (rund && kz.eintraege) rund.textContent = (Math.round(kz.eintraege / 10000) * 10000).toLocaleString("de-DE");
    const verortet = (kz.stufen.haus + kz.stufen.strasse + kz.stufen.stadtplan).toFixed(0);
    // Datenstand (Tag des Exports, karte_export.py) dezent in der Fußzeile; ohne Feld bleibt sie wie bisher.
    const stand = document.getElementById("stand");
    if (stand && /^\d{4}-\d{2}-\d{2}$/.test(kz.stand || "")) {
      const [j, m, t] = kz.stand.split("-").map(Number);
      stand.textContent = ` · Datenstand ${new Date(j, m - 1, t).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}`;
    }
    document.getElementById("zahlen").innerHTML = [[t.I, "Einträge im Einwohnerverzeichnis"], [t.II, "Eigentümereinträge"], [t.III, "Einträge im Branchenverzeichnis"], [verortet + " %", "verortet"]]
      .map(([n, l]) => `<div><b>${typeof n === "number" ? n.toLocaleString("de-DE") : n}</b><small>${l}</small></div>`).join("");
  }
  const st = await lader.stadtteile();
  if (st) {
    const k = document.getElementById("kachel-stadtteil");
    k.href = "#"; k.addEventListener("click", (ev) => {
      ev.preventDefault();
      k.outerHTML = `<div class="kachel"><b>Stadtteil</b><select id="st-wahl"><option value="">wählen …</option>${st.map((s) => `<option value="${esc(s.name)}">${esc(s.name)} (${s.zeilen})</option>`).join("")}</select></div>`;
      document.getElementById("st-wahl").addEventListener("change", (e) => {
        if (!e.target.value) return;
        const s = st.find((x) => x.name === e.target.value);
        location.href = "karte.html?" + schreibeZustand({ ...STANDARD, stadtteil: e.target.value, z: 14, c: [s.lon, s.lat] });
      });
    });
  }
  // Die Schlaglichter-Kachel steht immer; solange kein Kapitel freigegeben ist, führt sie in die
  // Vorschau und sagt das. Ein fehlendes perspektiven/index.json (noch kein Export) darf die
  // Startseite nicht stören.
  try {
    const p = await lader.perspektivenIndex();
    if (!(p && p.some((k) => k.freigegeben))) {
      const k = document.getElementById("kachel-schlaglichter");
      k.href = "schlaglichter.html?vorschau=1";
      k.querySelector("small").textContent += " (Vorschau, Texte sind Platzhalter)";
    }
  } catch (fehler) {
    console.error("Startseite: Schlaglichter-Index konnte nicht geladen werden", fehler);
  }
} catch (fehler) {
  console.error("Startseite: Kennzahlen/Kacheln konnten nicht geladen werden", fehler);
}



// Kärtchen auf dem Stadtplan (Notiz 2026-12-09): gesperrt sind die sichtbaren Blöcke der Seite, die Fußzeile und der Knopf.
lader.startseite().then((liste) => starteKaertchen(liste, {
  ebene: document.getElementById("beispiele"), knopf: document.getElementById("bewegung"),
  sperren: () => [...document.querySelectorAll(".startseite main > *:not([hidden]), .startseite footer, #bewegung:not([hidden])")].map(rechteck),
})).catch((fehler) => console.error("Startseite: Kärtchen", fehler));
