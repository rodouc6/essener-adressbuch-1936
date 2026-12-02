// Zitat einer Fundstelle (B46): Quelle mit Teil und Seite, Eintrag im Wortlaut der Transkription, Faksimile, Transkription
// (Urheber und Lizenz), Karte, Abrufdatum.
// Rein, ohne DOM; die Hausansicht (sidebar.js) legt den Text in die Zwischenablage.
import { EBENEN } from "./konfig.js";

// Titel, Verlag und Kartenname wie auf Über-Seite, Impressum und in CITATION.cff.
export const QUELLE = "Essener Adreßbuch 1936 (Verlag August Scherl)";
export const KARTE = "Essen 1936 – Das Adressbuch auf der Karte";
// Wer den Wortlaut erfasst hat und unter welcher Lizenz (Impressum, Über-Seite): CC BY-SA verlangt die Namensnennung auch im Zitat.
export const TRANSKRIPTION = "Verein für Computergenealogie, CC BY-SA 4.0";

// Eintrag aus den Feldern der Transkription, ohne zugeordnete Normen: Firmenzeile (Teil III) bzw. Name, Vorname; dann Beruf
// und Stand. Die Seite im Faksimile bleibt der Beleg für den genauen Druck.
export function eintragText(e) {
  const name = e.teil === "III" && e.firma ? e.firma : [e.name, e.vorname].filter(Boolean).join(", ") || e.firma || "";
  return [name, e.beruf, e.stand].filter(Boolean).join(", ");
}

// e: Eintrag (Hausscherbe); adresse: Adresse 1936 wie in der Hausansicht; faksimile: URL des Seitenbilds oder null;
// karte: URL des Hauses mit Eintrag; datum: Date des Abrufs. Die Seite steht wie in der Hausansicht („Seite I-265“).
export function zitatText({ e, adresse = "", faksimile = null, karte = "", datum = new Date() }) {
  const teil = EBENEN[e.teil] ? `Teil ${e.teil} (${EBENEN[e.teil]})` : e.teil ? `Teil ${e.teil}` : "";
  const fundstelle = [QUELLE, teil, e.seite ? `Seite ${e.seite}` : ""].filter(Boolean).join(", ");
  const eintrag = [eintragText(e), adresse].filter(Boolean).join(", ");
  return `${fundstelle}: ${eintrag}. Faksimile: ${faksimile || "im Digitalisat nicht vorhanden"}. ` +
    `Transkription: ${TRANSKRIPTION}. Karte: ${KARTE}, ${karte}. Abgerufen am ${datum.toLocaleDateString("de-DE")}.`;
}
