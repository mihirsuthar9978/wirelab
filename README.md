# Indus Wirelab

**Play it:** https://mihirsuthar9978.github.io/wirelab/

A 3D game in the browser: wire a microcontroller, choose code blocks, then press **Power** to see whether the gadget works. It has three levels: blink an LED, a button with a pull-up, and a distance sensor that opens a servo gate. It works on desktop, tablet and phone.

- **Controls (desktop):** click a pin, then another pin, to run a wire. Click a wire to remove it. Drag to rotate, scroll to zoom, and hover a pin to see what it does.
- **Controls (touch):** tap a pin, then another pin. Tap a wire to remove it. Drag to rotate, pinch to zoom, and tap a pin to see its name.
- **Graphics quality:** the switch is at the bottom of the panel. Low turns off shadows and glow. Phones and tablets start on Low.
- **Run it locally:** `./play.sh` serves this folder on http://127.0.0.1:8765/ and opens it. It needs internet, because Three.js loads from unpkg.
- **Test the rules:** `node --test` (Node 22 or later).

Files: `index.html` (page and panel), `scene.js` (3D scene), `levels.js` (level rules), `levels.test.mjs` (rule tests).

Sister site: [Indus Microatlas](https://mihirsuthar9978.github.io/microatlas/), a catalog of boards, sensors and protocols.
