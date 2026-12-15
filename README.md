# Indus Wirelab

**Play it:** https://mihirsuthar9978.github.io/wirelab/

A 3D game in the browser: wire a microcontroller, choose code blocks, then press **Power** to see whether the gadget works. It has nine levels: blink an LED, a button with a pull-up, a distance sensor that opens a servo gate, a toggle lamp with debounce, a button-held gate, a parking alarm, a servo sweep, a gate toggle, and a reverse beeper with a passive buzzer. Each level lists its steps under the mission. It works on desktop, tablet and phone.

- **Controls (desktop):** click a pin, then another pin, to run a wire. Click a wire to remove it. Drag to rotate, scroll to zoom, and hover a pin to see what it does.
- **Controls (touch):** tap a pin, then another pin. Tap a wire to remove it. Drag to rotate, pinch to zoom, and tap a pin to see its name.
- **Graphics quality:** the switch is at the bottom of the panel. Low turns off shadows and glow. Phones and tablets start on Low.
- **Run it locally:** open `index.html` in a browser (double-click it). There is no server and no build step. It needs internet, because Three.js loads from unpkg.
- **Test the rules:** `node --test` (Node 22 or later).

Files: `index.html` (page and panel), `scene.js` (3D scene), `levels.js` (level rules), `levels.test.mjs` (rule tests). `scene.js` and `levels.js` are plain scripts, not modules, because browsers block local module files when a page is opened from disk.

Sister site: [Indus Microatlas](https://mihirsuthar9978.github.io/microatlas/), a catalog of boards, sensors and protocols.
