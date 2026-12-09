// site/js/startplan.js — Geometrie der Kärtchen auf der Startseite (Notiz 2026-12-09): wo ein Eintrag auf dem per
// background-size: cover beschnittenen Startbild liegt und wo sein Kärtchen Platz hat. Rein, ohne DOM (node:test).

/** WGS84 → Web-Mercator (EPSG:3857), Meter. */
export function merkator(lon, lat) {
  return [lon * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 6378137];
}

/** Lage eines Punkts in Pixeln des Fensters (breite × hoehe), oder null, wenn er außerhalb des sichtbaren Bilds liegt. */
export function punktLage(lon, lat, plan, breite, hoehe) {
  const [x0, y0, x1, y1] = plan.bbox3857;
  const [x, y] = merkator(lon, lat);
  const fx = (x - x0) / (x1 - x0), fy = (y1 - y) / (y1 - y0);
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  // cover: das Bild wird so skaliert, dass es das Fenster ganz füllt; der Überstand wird nach ankerX/ankerY verteilt.
  const s = Math.max(breite / plan.seitenverhaeltnis, hoehe);
  const bw = s * plan.seitenverhaeltnis, bh = s;
  const px = (breite - bw) * plan.ankerX + fx * bw, py = (hoehe - bh) * plan.ankerY + fy * bh;
  if (px < 0 || px > breite || py < 0 || py > hoehe) return null;
  return { x: px, y: py };
}

const ueberlappt = (a, b, rand) => a.x < b.x + b.w + rand && b.x < a.x + a.w + rand && a.y < b.y + b.h + rand && b.y < a.y + a.h + rand;

/** Rechteck für ein Kärtchen (w × h) neben dem Punkt: rechts davon, sonst links; null, wenn beides mit einem
 *  gesperrten Rechteck (Inhalt der Seite, andere Kärtchen) kollidiert oder aus dem Fenster ragt. */
export function kaertchenLage(punkt, w, h, gesperrt, breite, hoehe, { abstand = 14, rand = 16 } = {}) {
  for (const seite of ["rechts", "links"]) {
    const r = { x: seite === "rechts" ? punkt.x + abstand : punkt.x - abstand - w, y: punkt.y - h / 2, w, h, seite };
    if (r.x < rand || r.y < rand || r.x + w > breite - rand || r.y + h > hoehe - rand) continue;
    const punktfeld = { x: punkt.x - 6, y: punkt.y - 6, w: 12, h: 12 };
    if (gesperrt.some((g) => ueberlappt(r, g, rand) || ueberlappt(punktfeld, g, 4))) continue;
    return r;
  }
  return null;
}
