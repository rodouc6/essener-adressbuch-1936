// Der gesamte Zustand der Kartenseite liegt in der URL (Spec §4): reproduzierbare Links.
export const STANDARD = Object.freeze({
  q: "", ebene: ["I", "II", "III"], stadtteil: "", praez: ["haus", "strasse", "stadtplan"], beruf: "", vergleich: [],
  thema: "", klassen: "", vorschlaege: "", id: "", karte: "positron", plan: 0, zechen: 0, z: null, c: null,
  // Roh-String der Ansicht (Spec §8); dekodiert wird erst in app.js über ansicht.js.
  ansicht: "",
  // Liste der Adressen eines Kartenpunkts ohne verortbare Hausnummer (B16): eine Adress-ID auf dem Punkt.
  stapel: "",
});
const EBENEN = ["I", "II", "III"];
const PRAEZ = ["haus", "strasse", "stadtplan"];
const KARTEN = ["positron", "liberty"];

function liste(wert, erlaubt, standard) {
  if (wert === null) return [...standard];
  const l = wert.split(",").filter((x) => erlaubt.includes(x));
  return l.length ? l : [...standard];
}

function zahl(wert, min, max, standard) {
  if (wert === null) return standard;
  const n = Number(wert);
  if (Number.isNaN(n)) return standard;
  return Math.min(Math.max(n, min), max);
}

// Vergleich (Spec Themenbaum §3): höchstens fünf typisierte Schlüssel eig:<Name> | norm:<ohdab_id> | rub:<Rubrik>, Trenner |.
export const MAX_VERGLEICH = 5;
const TYPEN = ["eig", "norm", "rub"];
export function schluessel(s) {
  const i = String(s).indexOf(":");
  return i < 0 ? { typ: "", wert: String(s) } : { typ: s.slice(0, i), wert: s.slice(i + 1) };
}
export function schluesselliste(wert) {
  if (!wert) return [];
  const aus = [];
  for (const t of Array.isArray(wert) ? wert : String(wert).split("|")) {
    const s = String(t).trim();
    const { typ, wert: w } = schluessel(s);
    if (TYPEN.includes(typ) && w.trim() && !aus.includes(s)) aus.push(s);
  }
  return aus.slice(0, MAX_VERGLEICH);
}
// Alte Links (eigentuemer=a|b, ohdab=id) werden gelesen, aber nicht mehr geschrieben.
function vergleichAus(p) {
  const neu = schluesselliste(p.get("vergleich"));
  if (neu.length) return neu;
  const alt = (p.get("eigentuemer") || "").split("|").filter((n) => n.trim()).map((n) => `eig:${n.trim()}`);
  if (p.get("ohdab")) alt.push(`norm:${p.get("ohdab")}`);
  return schluesselliste(alt);
}

function stapelId(wert) {
  const s = String(wert || "").trim().replace(/^a:/, "");
  return /^[0-9a-f]{6,40}$/i.test(s) ? s : "";
}

export function liesZustand(search) {
  const p = new URLSearchParams((search || "").replace(/^\?/, ""));
  const c = p.get("c") ? p.get("c").split(",").map(Number) : null;
  return {
    q: p.get("q") || "",
    ebene: liste(p.get("ebene"), EBENEN, STANDARD.ebene),
    stadtteil: p.get("stadtteil") || "",
    praez: liste(p.get("praez"), PRAEZ, STANDARD.praez),
    beruf: p.get("beruf") || "",
    vergleich: vergleichAus(p),
    thema: p.get("thema") || "",
    klassen: p.get("klassen") || "",
    // B35: "aus" blendet im Thema Berufe Häuser aus, deren Farbe zum Teil auf Vorschlägen der Automatik beruht
    vorschlaege: p.get("vorschlaege") === "aus" ? "aus" : "",
    ansicht: p.get("ansicht") || "",
    // Nur eine Adress-ID (Hexziffern, „a:“ aus der CSV wird übergangen); alles andere wäre kein Kartenpunkt.
    stapel: stapelId(p.get("stapel")),
    id: p.get("id") || "",
    karte: KARTEN.includes(p.get("karte")) ? p.get("karte") : STANDARD.karte,
    plan: zahl(p.get("plan"), 0, 1, 0),
    zechen: p.get("zechen") === "1" ? 1 : 0,
    // Zoom auf den Bereich der Karte begrenzt, Koordinaten nur, wenn sie eine gültige Länge/Breite sind —
    // MapLibre wirft sonst im Konstruktor und die Seite bleibt tot.
    z: p.get("z") && Number.isFinite(Number(p.get("z"))) ? Math.min(Math.max(Number(p.get("z")), 9), 18) : null,
    c: c && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90 ? c : null,
  };
}

function gleich(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function schreibeZustand(z) {
  const p = new URLSearchParams();
  for (const k of Object.keys(STANDARD).sort()) {
    const w = z[k];
    if (gleich(w, STANDARD[k]) || w === null || w === "") continue;
    p.set(k, Array.isArray(w) ? w.join(k === "vergleich" ? "|" : ",") : String(w));
  }
  // URLSearchParams kodiert Komma, Pipe und Doppelpunkt; für lesbare Links (c=7.06,51.49; vergleich=eig:A|norm:B) zurücknehmen.
  return p.toString().replace(/%2C/g, ",").replace(/%7C/g, "|").replace(/%3A/g, ":");
}

// Kartenzustand zu einem Vorschlag der Startseite (Link auf karte.html). B08: Eigentümer, Rubriken und geprüfte Berufe öffnen
// wie auf der Karte einen Vergleich mit einer Gruppe — vorher landete „Bergmann“ (geprüfter Beruf) als Personensuche auf der
// Karte, Eigentümer und Rubriken gab es auf der Startseite gar nicht.
export function vorschlagZustand(v) {
  let z;
  if (v.art === "person" || v.art === "firma") z = { ...STANDARD, q: v.text, id: v.adressId + (v.eintragId ? "." + v.eintragId : "") };
  else if (v.art === "stadtteil") z = { ...STANDARD, stadtteil: v.name };
  else if (v.art === "zeche") return new URLSearchParams({ zechen: "1", zeche: v.name }).toString();   // neu_app.js fährt hin und öffnet das Fenster
  else if (v.art === "beruf") z = { ...STANDARD, beruf: v.beruf };
  else if (v.art === "eigentuemer") z = { ...STANDARD, vergleich: [`eig:${v.name}`] };
  else if (v.art === "rubrik") z = { ...STANDARD, vergleich: [`rub:${v.name}`] };
  else if (v.art === "ohdab") z = { ...STANDARD, vergleich: [`norm:${v.ohdab}`] };
  // Straße mit Stadtteil („Name (Ort)“, ggf. mit Hausnummer, B10/B03): die Karte trifft genau diese Straße.
  else z = { ...STANDARD, q: v.text || v.name };
  return schreibeZustand(z);
}

export function zustandGleich(a, b) {
  return schreibeZustand(a) === schreibeZustand(b);
}

// Startstufe des Blatts am Handy (B58): bei Suche, Vergleich, Beruf, Thema, Haus oder Stadtteil „halb“, sonst „griff“; am
// Laptop immer „halb“ (dort ohne Wirkung). Dieselbe Regel steht als Inline-Skript in karte.html, damit das Blatt
// schon vor dem Laden der Module in der Endstufe steht und nicht springt — bei Änderungen beide anpassen.
export function startStufe(z, mobil) {
  if (!mobil) return "halb";
  // stadtteil (B68): die Zeile mit Stadtteilname und Hinweis steht im Blatt und soll gleich sichtbar sein; ebenso der Kopf
  // einer Ansicht (B48), der sagt, was die Karte einfärbt.
  return z.q || z.thema || z.beruf || (z.vergleich && z.vergleich.length) || z.id || z.stadtteil || z.ansicht || z.stapel ? "halb" : "griff";
}
