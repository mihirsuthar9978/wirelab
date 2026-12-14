# Repair Bench: visual upgrade (short design)

**Intent:** make the existing game look and feel modern and high quality, something you'd be proud to show. Gameplay, levels and rules stay exactly as they are.

**Goals**
- **Realistic 3D.**
  - Lighting: ACES tone mapping, an environment map for reflections, and a desk-lamp spotlight with soft shadows.
  - Glow: a bloom pass, so a lit LED glows with a halo.
  - The desk is wood grain. The board is a glossy green circuit board with printed labels and traces, gold header pins and a chip with legs.
  - Parts are shaped like the real ones:
    - a resistor with colour bands
    - a clear glass LED with legs
    - a push button
    - a blue distance sensor with silver eyes
    - a servo with a white arm
  - Wires are rubber jumper cables with plug ends.
  - Effects: a soft, curling smoke plume for a burnt LED, and red sparks with a board flash for a short.
- **Hover a pin:** it highlights, and a tag shows its name and role (for example "D13 · digital out").
- **Modern UI.**
  - A dark glass side panel.
  - Level cards: current, done ✓, not yet.
  - The goal written as a mission.
  - Code blocks as colour-coded chips (output blue, wait amber, input green, sensor/servo purple). The program shows as a numbered stack.
  - A large glowing Power button.
  - A result card that slides in: green with Next level, or amber with the hint.
  - A first-time tip with 3 steps that you can dismiss, and a small status toast while wiring.
- **Quality switch** (High/Low) in the panel. Low turns off shadows and bloom for weak laptops.

**Non-goals:** no new levels or mechanics, no rule changes, no saving progress, no mobile layout, no external 3D model files.

**Anti-goals:** it looks better but becomes slow or confusing; any level stops working; the hints get harder to read.

**Approaches**
- *Realistic look built in code, in Three.js* (picked by the user: "modern style, not toy"). The shapes and textures are generated in code from primitives, lathe shapes and canvas textures, so there are no asset files to download.
- *Toy style:* rejected by the user.
- *Downloaded GLB models:* nicer detail, but licensing and file-loading complexity for little gain at this camera distance.

**Constraints:** Chrome on Linux, served by `play.sh`. Three.js 0.160 from unpkg only. `levels.js` and its 34 tests stay untouched. The `window.game` test hook keeps working for the automated play-throughs.

**Left to the builder:** exact colours, textures, block wording style and animation timings.
