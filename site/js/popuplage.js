// Lage des Popups auf der Karte (B55, B57) als reine Rechnungen ohne DOM. Rechtecke in Bildschirm-px
// { left, top, right, bottom }. frei: die Fläche, die weder Sidebar noch Blatt noch Logozeile verdecken.

// Anker im Sinne von MapLibre („bottom“ = Popup über dem Punkt): bevorzugt über dem Punkt, sonst darunter, sonst auf der
// Seite mit mehr Platz; waagerecht mittig, wenn es passt, sonst zur Seite mit mehr Platz hin.
export function popupAnker(punkt, groesse, frei, abstand = 10) {
  const oben = punkt.y - frei.top, unten = frei.bottom - punkt.y, noetig = groesse.h + abstand;
  const senkrecht = oben >= noetig ? "bottom" : unten >= noetig ? "top" : oben >= unten ? "bottom" : "top";
  const halb = groesse.w / 2;
  if (punkt.x - halb >= frei.left && punkt.x + halb <= frei.right) return senkrecht;
  return senkrecht + (punkt.x - frei.left < frei.right - punkt.x ? "-left" : "-right");
}

// Kleinste Verschiebung v im Bereich [lo, hi] (lo ≤ hi), möglichst 0.
function knapp(lo, hi) { return lo > 0 ? lo : hi < 0 ? hi : 0; }

// Verschiebung [dx, dy] der Karte (map.panBy), damit das Popup ganz in frei liegt. hindernisse.oben (z. B. Maßstab und
// Attribution oben links am Handy) schieben das Popup nach unten, solange es darunter noch Platz hat; hindernisse.rechts
// (Knopfspalte: Zoom, Standort, Ebenen, Legende) schieben es nach links, damit kein Knopf über dem Schließen-Kreuz liegt.
// Die Ränder von frei gehen vor: lieber ein Hindernis über der Popup-Ecke als „Haus im Detail ›“ unter dem Blatt.
export function popupVersatz(rect, frei, hindernisse = {}) {
  const oben = hindernisse.oben || [], rechts = hindernisse.rechts || [];
  let r = { ...rect }, dx = 0, dy = 0;
  for (let k = 0; k < 3; k++) {
    let top = frei.top, right = frei.right;
    for (const h of oben) if (r.left < h.right && r.right > h.left) top = Math.max(top, h.bottom + 4);
    for (const h of rechts) if (r.top < h.bottom && r.bottom > h.top) right = Math.min(right, h.left - 4);
    const w = r.right - r.left, h = r.bottom - r.top;
    const x = w <= right - frei.left ? knapp(r.right - right, r.left - frei.left)
      : w <= frei.right - frei.left ? knapp(r.right - frei.right, r.left - frei.left) : r.left - frei.left;
    const y = h <= frei.bottom - top ? knapp(r.bottom - frei.bottom, r.top - top)
      : h <= frei.bottom - frei.top ? r.bottom - frei.bottom : r.top - frei.top;
    if (!x && !y) break;
    dx += x; dy += y;
    r = { left: r.left - x, right: r.right - x, top: r.top - y, bottom: r.bottom - y };
  }
  return [Math.round(dx), Math.round(dy)];
}
