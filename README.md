# Indus Wirelab

A 3D game in the browser: wire a microcontroller, choose code blocks, then press **Power** to see whether the gadget works. It has three levels: blink an LED, a button with a pull-up, and a distance sensor that opens a servo gate.

- **Play:** run `./play.sh`. It serves this folder on http://127.0.0.1:8765/ and opens it. The page loads Three.js from unpkg, so it needs internet.
- **Test the rules:** run `node --test` (needs Node 22 or later).
- **Controls:** click a pin, then another pin, to add a wire. Click a wire to remove it. Drag to rotate and scroll to zoom.
- **Visual checks** (with `./play.sh` running): `node tools/playthrough.mjs <out-dir>`, `node tools/clicks.mjs <out-dir>` and `node tools/ui.mjs <out-dir>`. They drive headless Chrome, print the results and save screenshots.
- **Slow computer?** Set Graphics quality to Low at the bottom of the panel. It turns off shadows and glow.
