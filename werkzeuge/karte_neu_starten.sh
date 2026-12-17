#!/usr/bin/env bash
# Startet den kleinen Server für die neue Fassung der Karte (site/karte.html) und öffnet sie im Browser.
#   bash werkzeuge/karte_neu_starten.sh [Port]     (ohne Angabe: 8768)
# Beenden: Strg+C in diesem Fenster. Läuft der Server schon, wird nur die Seite geöffnet.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8768}"
SEITE="http://localhost:${PORT}/site/karte.html"
for f in site/daten/haeuser.json site/daten/haeuser.bin; do
  if [ ! -f "$f" ]; then
    echo "Es fehlt $f (Haustabelle). Erzeugen mit:  python3 -m pipeline.lib.haustabelle"
    exit 1
  fi
done
oeffnen() { (xdg-open "$SEITE" >/dev/null 2>&1 || true) & }
if curl -s -o /dev/null "$SEITE"; then
  echo "Der Server läuft schon. Seite: $SEITE"; oeffnen; exit 0
fi
echo "Neue Karte: $SEITE"
echo "Beenden mit Strg+C."
(sleep 1; oeffnen) &
exec python3 werkzeuge/serve.py "$PORT"
