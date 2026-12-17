# /// script
# requires-python = ">=3.11"
# dependencies = ["cairosvg>=2.7", "pillow>=10"]
# ///
"""Erzeugt aus site/bilder/favicon.svg (freistehend) und zeichen.svg (mit Grund) die PNGs und das GitHub-Vorschaubild.

Aufruf (aus dem Projektordner):  uv run werkzeuge/favicon_bauen.py

- site/bilder/favicon-32.png   aus favicon.svg: Browser ohne SVG-Favicon
- site/bilder/favicon-180.png  aus zeichen.svg: Startbildschirm von iPhone/iPad (apple-touch-icon; iOS füllt
                               Durchsichtiges schwarz, daher mit Grund)
- site/bilder/symbol-192.png, symbol-512.png  aus zeichen.svg: Android „Zum Startbildschirm“ (site/manifest.webmanifest)
- site/bilder/symbol-maskierbar-512.png        Android-Fassung „maskable“: Grund randlos, Buch in der Schutzzone (Kreis
                               mit 80 % Durchmesser), weil Android das Symbol rund, eckig oder als Tropfen zuschneidet
- site/bilder/vorschaubild.png 1280 × 640, Linkvorschau der Website (og:image in den HTML-Seiten) und des Repos
                               (Repo → Settings → General → Social preview, nur von Hand hochzuladen)

Schrift des Vorschaubilds: Noto Sans (SIL Open Font License), über fc-match gesucht.
"""
import io
import subprocess
from pathlib import Path

import cairosvg
from PIL import Image, ImageDraw, ImageFont

WURZEL = Path(__file__).resolve().parent.parent
FAVICON = WURZEL / "site" / "bilder" / "favicon.svg"
ZEICHEN = WURZEL / "site" / "bilder" / "zeichen.svg"
GRUND, PAPIER, GELB, HELL, GRAU = "#2b2620", "#f4efe4", "#f6c76b", "#ece6d8", "#b9b0a0"


def png(groesse: int, svg: Path = ZEICHEN, text: str | None = None) -> Image.Image:
    quelle = {"bytestring": text.encode()} if text else {"url": str(svg)}
    roh = cairosvg.svg2png(**quelle, output_width=groesse, output_height=groesse)
    return Image.open(io.BytesIO(roh)).convert("RGBA")


def maskierbar() -> str:
    """zeichen.svg mit randlosem Grund; das Buch (halbe Diagonale ≈ 32 Einheiten) auf 0,76 verkleinert, damit es im
    Kreis mit Radius 25,6 (80 % Durchmesser) bleibt."""
    q = ZEICHEN.read_text(encoding="utf-8")
    grund = '<rect width="64" height="64" rx="14" fill="#2b2620"/>'
    if q.count(grund) != 1:
        raise SystemExit("zeichen.svg: Grundfläche nicht gefunden – maskierbar() anpassen.")
    kopf, rumpf = q.split(grund)
    rumpf = rumpf.replace("</svg>", "")
    return (kopf + '<rect width="64" height="64" fill="#2b2620"/>'
            + f'<g transform="translate(32 31.5) scale(0.76) translate(-32 -31.5)">{rumpf}</g></svg>')


def schrift(stil: str, groesse: int) -> ImageFont.FreeTypeFont:
    datei = subprocess.run(["fc-match", "-f", "%{file}", f"Noto Sans:{stil}"], capture_output=True, text=True, check=True).stdout
    if "NotoSans" not in datei:
        raise SystemExit(f"Noto Sans nicht gefunden (fc-match liefert {datei!r}); bitte das Paket fonts-noto-core installieren.")
    return ImageFont.truetype(datei, groesse)


def vorschaubild() -> Image.Image:
    bild = Image.new("RGB", (1280, 640), GRUND)
    zeichen = png(400)
    bild.paste(zeichen, (70, 120), zeichen)
    d = ImageDraw.Draw(bild)
    x = 510
    d.text((x, 168), "Essen 1936", font=schrift("bold", 104), fill=PAPIER)
    d.text((x, 300), "Das Adressbuch auf der Karte", font=schrift("regular", 46), fill=GELB)
    d.text((x, 384), "Über 240.000 Einträge: Einwohner, Eigentümer, Gewerbe", font=schrift("regular", 26), fill=HELL)
    d.text((x, 432), "rodouniklis.github.io/essener-adressbuch-1936", font=schrift("regular", 24), fill=GRAU)
    rechts = max(d.textbbox((x, 0), t, font=f)[2] for t, f in [
        ("Das Adressbuch auf der Karte", schrift("regular", 46)),
        ("Über 240.000 Einträge: Einwohner, Eigentümer, Gewerbe", schrift("regular", 26))])
    assert rechts <= 1280 - 64, f"Text reicht bis x={rechts}, Rand zu schmal"
    return bild


if __name__ == "__main__":
    png(32, FAVICON).save(WURZEL / "site" / "bilder" / "favicon-32.png", optimize=True)
    png(180).save(WURZEL / "site" / "bilder" / "favicon-180.png", optimize=True)
    for n in (192, 512):
        png(n).save(WURZEL / "site" / "bilder" / f"symbol-{n}.png", optimize=True)
    png(512, text=maskierbar()).save(WURZEL / "site" / "bilder" / "symbol-maskierbar-512.png", optimize=True)
    vorschaubild().save(WURZEL / "site" / "bilder" / "vorschaubild.png", optimize=True)
    print("geschrieben: favicon-32/180, symbol-192/512, symbol-maskierbar-512, vorschaubild.png")
