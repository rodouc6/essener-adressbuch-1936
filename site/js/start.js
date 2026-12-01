import { Lader } from "./daten.js";
import { vorschlaege } from "./suche.js";
import { esc, teilUntertitel } from "./popup.js";
import { schreibeZustand, STANDARD } from "./zustand.js";
import { setzeFaksimileLinks } from "./luecke.js";

const lader = new Lader();
const suche = document.getElementById("suche");
const box = document.getElementById("vorschlaege");
let liste = [];
let letzterQuery = "";
// Links „im Faksimile ansehen“ (Lücke H–J, B73) bekommen ihr Ziel aus der Faksimile-Tabelle; ohne sie bleiben sie Text.
lader.faksimile().then((f) => setzeFaksimileLinks(document, f)).catch((fehler) => console.error("Startseite: Faksimile-Tabelle fehlt", fehler));

function zielUrl(v) {
  let z;
  if (v.art === "person" || v.art === "firma") z = { ...STANDARD, q: v.text, id: v.adressId + (v.eintragId ? "." + v.eintragId : "") };
  else if (v.art === "beruf") z = { ...STANDARD, beruf: v.beruf };
  // v.art === "strasse": v.text trägt den Ort in Klammern ("Name (Ort)") — für den q-Parameter
  // den reinen Namen verwenden, sonst findet ihn app.js' Straßenindex-Abgleich nicht exakt
  // (Task 14 Amendment 1).
  else z = { ...STANDARD, q: v.name };
  return "karte.html?" + schreibeZustand(z);
}

// Personen führen "alle n anzeigen" auf die Karte (volle Personensuche dort); Straßen/Firmen/Berufe
// laden stattdessen die eigene Gruppe hier auf der Startseite ungekürzt nach (Spec §6).
function alleZeile(art, gesamt) {
  if (art === "personen") return `<a class="eintrag alle" href="karte.html?q=${encodeURIComponent(letzterQuery)}">alle ${gesamt} anzeigen</a>`;
  return `<div class="eintrag alle" data-alle="${art}">alle ${gesamt} anzeigen</div>`;
}

function zeige(g) {
  liste = [];
  if (!g || g.gesamt === 0) { box.hidden = true; return; }
  let html = "";
  for (const [k, titel] of [["personen", "Personen"], ["strassen", "Straßen"], ["firmen", "Firmen"], ["berufe", "Berufe"]]) {
    if (!g[k].length) continue;
    html += `<div class="gruppe">${titel}</div>`;
    for (const v of g[k]) { html += `<a class="eintrag" href="${zielUrl(v)}">${esc(v.text)}<small>${esc(teilUntertitel(v))}</small></a>`; liste.push(v); }
    const gesamt = g[`gesamt_${k}`] ?? g[k].length;
    if (gesamt > g[k].length) html += alleZeile(k, gesamt);
  }
  box.innerHTML = html; box.hidden = false;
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
  if (ev.key === "Enter" && suche.value.trim()) location.href = "karte.html?" + schreibeZustand({ ...STANDARD, q: suche.value.trim() });
});
// composedPath (B04): das Klickziel kann beim Nachladen einer Gruppe schon aus der Liste entfernt sein.
document.addEventListener("click", (ev) => { if (!ev.composedPath().some((n) => n.classList && n.classList.contains("suchfeld"))) box.hidden = true; });

// Top-level await: ein Ladefehler (z. B. Netz weg) darf die Seite nicht leer/kaputt lassen — die
// Suchleiste und die statischen Kacheln bleiben auch dann nutzbar.
try {
  const kz = await lader.kennzahlen();
  if (kz) {
    const t = kz.eintraege_je_teil;
    const verortet = (kz.stufen.haus + kz.stufen.strasse + kz.stufen.stadtplan).toFixed(0);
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


