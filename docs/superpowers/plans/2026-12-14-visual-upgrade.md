# Visual Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** give Repair Bench realistic 3D (tone mapping, reflections, soft shadows, bloom, real-looking parts and jumper wires) and a modern panel UI, with gameplay unchanged.

**Architecture:** all Three.js code moves out of `index.html` into `scene.js`, which exposes one `createScene()` API. `index.html` keeps only markup, CSS and the panel logic that calls `check()` from the untouched `levels.js`. The headless play-through scripts move into `tools/` so every task can be checked visually.

**Tech Stack:** Three.js 0.160 from unpkg, using these addons: OrbitControls, CSS2DRenderer, RoomEnvironment, RoundedBoxGeometry, EffectComposer, RenderPass, UnrealBloomPass and OutputPass. Textures are canvas-generated. Checks use `node --test` and Chrome over CDP.

**Spec:** `docs/superpowers/specs/2026-12-14-visual-upgrade-design.md` (the game itself: `docs/superpowers/specs/2026-12-14-repair-bench-design.md`)

## Global Constraints

- `levels.js` and `levels.test.mjs` aren't changed, and `node --test` stays at 34/34.
- No asset files and no new dependencies. Three.js comes only from `https://unpkg.com/three@0.160.0/`.
- `window.game` keeps `addWire, loadLevel, program, power, renderProgram, camera, pinPos, THREE, wires`. Elements `#result`, `#next` and `#status` keep their ids and meanings.
- The Low quality setting turns shadows and bloom off and sets the pixel ratio to 1.
- The pin ids and part ids from the first plan are unchanged.

## Review Focus

1. **Window resize:** the canvas, the labels and the bloom composer all resize, with no stretching or blur.
2. **Switching quality mid-effect** (for example while the LED is blinking) doesn't break the effect or leave shadows half on.
3. **Rapid Power presses and level changes:** effects reset cleanly. No leftover smoke or sparks, and no lingering glow.
4. **Hovering a pin while a wire is selected:** the hover highlight and the selection highlight don't fight. Leaving the pin restores the right state.
5. **The LED is still visibly off when dark:** with bloom and the environment map, an unlit LED must not look lit.

---

### Task 1: Move the 3D code to `scene.js` and render it realistically

**Files:**
- Create: `scene.js`, `tools/playthrough.mjs`, `tools/clicks.mjs` (copied from the scratchpad scripts). The output folder becomes `process.argv[2]`.
- Modify: `index.html`, which keeps the panel logic and imports `createScene`.

**Interfaces:**
- Produces `createScene(container: HTMLElement, { onWiresChanged(): void, onStatus(text: string): void })`, which returns:
  - `loadParts(partIds: string[]): void` clears the wires and parts, then builds the new parts.
  - `addWire(a, b): void`, `clearWires(): void`, `wirePins(): [string,string][]`.
  - `playEffect(effect: string): void`, `resetEffects(): void`.
  - `setQuality('high'|'low'): void`.
  - `camera`, `pinPos(id): Vector3`, `THREE`, `wires` (a getter returning the `{pins, mesh}` array).
- The scene owns picking, hover, selection, button-hold and the render loop.

**What changes in this task:**
- **Renderer:** `ACESFilmicToneMapping` (exposure about 1.0) and soft shadows (`PCFSoftShadowMap`).
- **Lighting and glow:**
  - `scene.environment` comes from `RoomEnvironment` through PMREM.
  - A warm `SpotLight` desk lamp casts shadows (map 2048, softened by radius), plus weak fill light.
  - `EffectComposer` → `RenderPass` → `UnrealBloomPass` (threshold high enough that only emissive parts bloom, about 0.85) → `OutputPass`.
- **Desk:** a canvas wood-grain texture (repeat about 2×1) on a large plane that fades into a dark background with fog.
- **Board:** a rounded box with clearcoat. Its canvas texture has a solder-mask green, faint copper traces, white silkscreen pin names in front of the header, a "REPAIR BENCH" title and mounting holes. The header is a black plastic strip with gold pins. The chip is a rounded box with legs along both sides.
- Parts keep their current shapes in this task. Only the lighting and materials change.

- [ ] **Step 1:** Move the scripts to `tools/`. Run `python3 -m http.server 8765 --bind 127.0.0.1` from the repo, then `node tools/playthrough.mjs <scratch>`. Expected: 7 lines matching the earlier results, and `errors: []`. This is the baseline before the refactor.
- [ ] **Step 2:** Create `scene.js` with the API above, moving the existing code across. Point `index.html` at it.
- [ ] **Step 3:** Re-run `tools/playthrough.mjs` and `tools/clicks.mjs`. Expected: the same 7 results, `errors: []`, wires 1 → 0 on clicks, and the held LED brighter than the released one.
- [ ] **Step 4:** Add the renderer, lighting, bloom, desk and board work. Re-run both scripts. Expected: the same as Step 3. Look at `l1-ok.png`: soft shadows under the parts, a glossy board and visible LED bloom. Look at `l2-released.png`: the LED is clearly unlit (Review Focus 5).
- [ ] **Step 5:** Run `node --test`. Expected: 34 pass. Then `git add -A && git commit -m "scene.js with realistic lighting, bloom, wood desk and PCB"`.

### Task 2: Realistic parts, jumper wires, effects and pin hover

**Files:** Modify `scene.js`.

**Interfaces:** consumes Task 1's `createScene` internals. No API change.

**Parts** (each keeps its existing pin ids and positions to within ±0.1):
- **R1:** a dog-bone `LatheGeometry` body in beige with 4 bands (red, red, brown, gold for 220 Ω) and silver leads bending down into the pins.
- **LED:** a red `MeshPhysicalMaterial` with transmission and roughness about 0.1, a lathe dome with a rim, a longer anode leg, and a flat on the cathode side.
- **BTN:** a black rounded base with 4 legs and a round cap that dips 0.04 while it's held.
- **US:** a blue PCB with silkscreen labels, two silver mesh cylinders, and a 4-pin header.
- **SV:** a dark-blue rounded body with mounting tabs and a white horn arm, connected to the gate.
- **Gate:** a striped yellow and black boom on a post.

**Wires:** a rubber tube (radius 0.035, roughness about 0.6), with a black plastic Dupont housing at each end. The curve sags slightly in the middle. Colours stay as now: red for 5V, black for GND, otherwise the palette.

**Effects:**
- LED glow drives the emissive colour plus the point light, so it blooms.
- Burnt LED: the dome turns dark brown and 12 soft smoke sprites (canvas radial-gradient texture) rise, spread and fade over about 3 seconds.
- Short: 30 spark points burst from the board with gravity over about 1 second, while the board flashes red.
- Gate open and gate stuck keep their timings.

**Hover:** hovering a pin raises its emissive level and shows an HTML tag near the cursor with the pin's name and role. Board roles are 5V power, GND ground, D2 digital in, D7 digital out, D8 digital in, D9 PWM out, D13 digital out. Part pins use their labels. The selected pin keeps its yellow highlight while hovered, and the hover never clears it (Review Focus 4).

- [ ] **Step 1:** Build the parts and wires. Re-run both tools. Expected: the same results as in Task 1, Step 3. Look at the screenshots of all three levels: the parts read as real components and the labels don't overlap.
- [ ] **Step 2:** Build the effects and the hover. Re-run the tools. Look at `l1-burnt.png` (smoke) and `l3-short.png` (sparks and red board). In `tools/playthrough.mjs`, add a run that powers L1 burnt, immediately powers L1 OK, and checks that no smoke or sparks are left: `game.debugCounts()` returns `{smoke, sparks}`, and both are 0 after a reset (Review Focus 3). Expose `debugCounts` on `window.game`.
- [ ] **Step 3:** Run `node --test` (34), then `git commit -am "realistic parts, jumper wires, smoke, sparks, pin hover tags"`.

### Task 3: Modern panel UI

**Files:** Modify `index.html` (CSS, markup, panel logic).

**Interfaces:** consumes `createScene` and `LEVELS`/`check`. Keeps `#result`, `#next` and `#status`.

**What's in it:**
- **Panel:** about 380 px wide, dark glass (translucent with backdrop blur) over a dimmed edge of the scene. It uses a system UI font stack, 8 px spacing steps, one accent colour (cyan, `#22d3ee`) plus green, amber and red for results, and visible focus rings for keyboard use.
- **Header:** a small chip icon with the title "Repair Bench".
- **Level cards:** three cards in a row showing the number, title and state (current, done ✓, or upcoming). "Done" is kept in memory for this session only.
- **Mission card:** the goal text under a "Mission" eyebrow label.
- **Blocks:** chips coloured by kind (blue for output `d13_*`, amber for `wait*`, green for input `d2_*` and `if_*`, purple for `read_dist`, `if_close` and `servo90`). Clicking one adds it, with a short pop animation.
- **Program:** a stack of numbered blocks in the same colours, each with a ✕ that has an `aria-label`. When empty it shows "Add blocks from above — the program loops forever."
- **Power:** a full-width button with a gradient and glow, and a pulse while the effect plays.
- **Result card (`#result`):** slides in. On success it's green with "It works!" and the `#next` button inside it. On failure it's amber with ❌ and the hint.
- **Status (`#status`):** a floating toast at the top of the scene showing the wiring messages from `onStatus`.
- **First-time tip:** an overlay card on the scene with 3 numbered steps (wire, add blocks, Power) and a "Got it" button, shown once per page load.
- **Quality:** a High/Low segmented control in the panel footer that calls `setQuality`.

- [ ] **Step 1:** Build the panel. Re-run both tools, updating any selector that changed. Expected: the same game results and `errors: []`.
- [ ] **Step 2:** Take screenshots at 1280×800 and 1920×1080, plus one after resizing from 1280 to 1600 using CDP `Emulation.setDeviceMetricsOverride` (Review Focus 1). Look at them: the panel is readable, the scene isn't stretched, and the labels line up.
- [ ] **Step 3:** In `tools/playthrough.mjs`, add a check that toggles quality to Low and back to High while L1 blinks, with no errors and the LED still blinking (Review Focus 2).
- [ ] **Step 4:** Run `node --test` (34), update the README controls line if needed, and `git commit -am "modern panel UI and quality switch"`.
