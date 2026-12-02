// Themenbaum in der Sidebar (Spec Themenbaum §2): Oberkategorien als Zeilen (Kästchen = Farbschalter, Pfeil = Klappliste),
// darunter Einzelbezeichnungen als Pills, die einen Vergleich starten. Reine HTML-Funktionen ohne DOM.
import { esc, schriftFarbe, kontrast } from "./popup.js";
import { schalterKlassen } from "./themen.js";
import { anzeigeFuer } from "./kategorien.js";
import { hell } from "./kontur.js";

export const PILLS_KURZ = 15;
const zahlText = (n) => Number(n).toLocaleString("de-DE");
const TOOLTIP = { gemischt: "mehrere Klassen im Haus, keine mit Mehrheit", ungeprueft: "kein geprüfter Wert für dieses Haus",
  unbestimmt: "Bezeichnung lässt die Stellung offen (z. B. „Friseur“ ohne Zusatz)",
  kaufleute: "„Kaufmann“ ohne Zusatz: Angestellter oder Selbständiger, aus der Bezeichnung nicht zu entscheiden" };

// Themenkopf (B34): Titel und „Thema verlassen“ in einer Zeile, Erklärtext auf zwei Zeilen gekürzt (CSS line-clamp) mit
// „mehr“/„weniger“; ausgeklappt folgt die Grundlage. offen = Erklärtext ausgeklappt (Sidebar-Zustand, nicht in der URL).
export function kopfHtml(thema, offen = false) {
  const knopf = thema.text ? `<button class="text-auf" data-text-auf="1" aria-expanded="${offen}" aria-controls="thementext">${offen ? "weniger" : "mehr"}</button>` : "";
  return `<div class="thema"><div class="titelzeile"><b>${esc(thema.titel)}</b><button data-thema-aus="1">Thema verlassen</button></div>` +
    `<p id="thementext" class="thementext${offen ? " offen" : ""}">${esc(thema.text)}</p>${knopf}${offen ? grundlageHtml(thema) : ""}</div>`;
}
export function grundlageHtml(thema) { return thema.grundlage ? `<small class="grundlage">${esc(thema.grundlage)}</small>` : ""; }

function pill(e, vergleich, farben) {
  const i = vergleich.indexOf(e.schluessel);
  const stil = i >= 0 ? ` style="background:${esc(farben[i])};border-color:${esc(farben[i])};color:${schriftFarbe(farben[i])}"` : "";
  const titel = i >= 0 ? "aus dem Vergleich entfernen" : vergleich.length ? "zum Vergleich hinzufügen" : `alle Häuser: ${e.name}`;
  const nr = i >= 0 ? `<b class="nr">${i + 1}</b> ` : "";   // Gruppennummer wie in Leiste und Legende (B42)
  return `<button class="pill-s${i >= 0 && kontrast(farben[i], "#ffffff") < 3 ? " hell" : ""}" data-schluessel="${esc(e.schluessel)}" aria-pressed="${i >= 0}"${stil} title="${esc(titel)}">${nr}${esc(e.name)} <small title="Häuser mit mindestens einer Nennung dieser Bezeichnung">${e.adressen}</small></button>`;
}

// opt: { klassen (URL-String), vergleich (Schlüssel), farben, offen (Oberkategorie-ID | null), alle (ID, deren Liste voll gezeigt wird | null) }
export function baumHtml(thema, liste, opt) {
  const an = new Set(schalterKlassen(thema, opt.klassen || ""));
  const namen = anzeigeFuer(thema.farbe?.feld);
  const werte = thema.farbe?.werte || {}, sonst = thema.farbe?.sonst || "#c8c8c8";
  const ober = new Map((liste?.oberkategorien || []).map((o) => [o.id, o]));
  const mitSchalter = !!thema.schalter;
  // Ohne Schalter (Kategorien-Thema, Review-Minor): dieselben Zeilen ohne Kästchen, Farbschlüssel aus farbe.werte + ungeprüft
  const klassen = mitSchalter ? thema.schalter.klassen || [] : [...Object.keys(werte), "ungeprueft"];
  const alleAn = an.size === klassen.length, alleAus = an.size === 0;
  let html = `<div class="baum">` + (thema.legende ? `<div class="zeile klein legende-satz">${esc(thema.legende)}</div>` : "");
  if (mitSchalter) {
    html += `<div class="zeile alle-klassen"><button data-alle-an="1"${alleAn ? " disabled" : ""}>alle an</button>` +
      `<button data-alle-aus="1"${alleAus ? " disabled" : ""}>alle aus</button><small>Punkt anklicken = nur diese Klasse</small></div>`;
  }
  // Bedeutung der Zahlen (B33); Bergbau färbt nach der höchsten eingeschalteten Gruppe, die Zahl gilt für „alle an“.
  // Aktiver Filter (B30): die Zahlen im Baum und an den Pills kommen aus der Themenliste und gelten für die ganze Stadt — kurz
  // gesagt, damit der Baum nicht nach unten rutscht (B34); der Filter selbst steht darunter.
  const stadtweit = opt.filter ? `<span class="filter-satz" title="${esc(`Filter: ${opt.filter}. Er wirkt auf Karte, Trefferliste, Vergleich und CSV, nicht auf die Zahlen im Themenbaum.`)}"> – stadtweit, der Filter gilt hier nicht</span>` : "";
  if (liste && (liste.oberkategorien || []).some((o) => o.farbig != null)) {
    html += `<div class="zeile klein zahl-satz">Zahl = Häuser in dieser Farbe${thema.schalter?.praefix ? ", wenn alle Klassen an sind" : ""}${stadtweit}</div>`;
  } else if (stadtweit) html += `<div class="zeile klein zahl-satz">Zahlen im Baum${stadtweit}</div>`;
  for (const k of klassen) {
    const o = ober.get(k);
    // B33: eine Zählweise für alle Zeilen — Häuser in dieser Farbe (farbig; ältere Datenpakete ohne farbig: mindestens ein Eintrag)
    const zahl = o ? (o.farbig ?? o.adressen) : k === "gemischt" && liste ? liste.gemischt : k === "ungeprueft" && liste ? liste.ungeprueft : null;
    const name = thema.schalter?.namen?.[k] || namen[k] || k;
    const tip = TOOLTIP[k] ? ` title="${esc(TOOLTIP[k])}"` : "";
    const auf = !!(o && o.eintraege.length);
    const offen = auf && opt.offen === k;
    const zahlTitel = o && o.farbig != null ? `${zahlText(o.farbig)} Häuser in dieser Farbe; ${zahlText(o.adressen)} Häuser mit mindestens einem Eintrag dieser Gruppe`
      : o ? "Häuser mit mindestens einem Eintrag dieser Gruppe" : "Häuser in dieser Farbe";
    const zahlHtml = zahl == null ? "" : ` <small title="${esc(zahlTitel)}">${zahlText(zahl)}</small>`;
    const farbe = werte[k] || sonst, punktKlasse = hell(farbe) ? "punkt hell" : "punkt";   // helle Farbe mit dunklem Rand wie auf der Karte (B18)
    if (!mitSchalter) { html += `<div class="zeile ober"><span class="${punktKlasse}" style="background:${esc(farbe)}"></span> ${esc(name)}${zahlHtml}</div>`; continue; }
    const nur = `nur ${name} zeigen`;
    html += `<div class="zeile ober"><label class="schalter"${tip}><input type="checkbox" id="klasse-${esc(k)}" data-klasse="${esc(k)}"${an.has(k) ? " checked" : ""}></label>` +
      `<button class="${punktKlasse}" data-nur="${esc(k)}" style="background:${esc(farbe)}" title="${esc(nur)}" aria-label="${esc(nur)}"></button>` +
      `<label class="schalter name" for="klasse-${esc(k)}"${tip}> ${esc(name)}${zahlHtml}</label>` +
      (auf ? `<button class="auf" data-auf="${esc(k)}" aria-expanded="${offen}" aria-label="${offen ? "zuklappen" : "aufklappen"}">${offen ? "▾" : "▸"}</button>` : "") + `</div>`;
    if (offen) {
      const voll = opt.alle === k;
      const teil = voll ? o.eintraege : o.eintraege.slice(0, PILLS_KURZ);
      html += `<div class="pills-s">${teil.map((e) => pill(e, opt.vergleich || [], opt.farben || [])).join("")}` +
        (voll || o.eintraege.length <= PILLS_KURZ ? "" : `<button class="alle" data-alle="${esc(k)}">alle ${o.eintraege.length} anzeigen</button>`) + `</div>`;
    }
  }
  if (mitSchalter && alleAus) html += `<div class="zeile klein">Keine Klasse gewählt – alle Adressen in Grundfarbe.</div>`;
  if (liste && typeof liste.handgeprueft_anteil === "number") {
    html += `<div class="zeile klein">Stellung handgeprüft bei ${Math.round(liste.handgeprueft_anteil * 100)} % der Nennungen mit geprüftem Beruf, sonst Vorschlag der Automatik.</div>`;
  }
  // B35: Häuser ausblenden, deren Farbe zum Teil auf Vorschlägen beruht (Zahl aus der Themenliste, ältere Datenpakete ohne Zahl)
  if (thema.vorschlag && thema.vorschlag.feld) {
    const n = liste && typeof liste.mit_vorschlag === "number" ? ` (${zahlText(liste.mit_vorschlag)} Häuser)` : "";
    html += `<label class="zeile klein vorschlag-schalter"><input type="checkbox" data-vorschlaege="1"${opt.vorschlaege === "aus" ? " checked" : ""}> Häuser mit Vorschlägen der Automatik ausblenden${n}</label>`;
  }
  return html + `</div>`;
}
