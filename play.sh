#!/bin/sh
# Browsers won't load ES modules from file://, so serve the folder locally.
cd "$(dirname "$0")" || exit 1
python3 -m http.server 8765 --bind 127.0.0.1 &
sleep 1
xdg-open http://127.0.0.1:8765/
echo "Playing at http://127.0.0.1:8765/ — press Ctrl+C to stop the server."
wait
