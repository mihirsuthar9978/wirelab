# Repair Bench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a three-level 3D browser game where the player wires a microcontroller, picks code blocks and presses Power to see whether the gadget works.

**Architecture:** the game rules live in `levels.js`, a plain ES module with no DOM or Three.js, so Node can test it. `index.html` holds the Three.js scene, the mouse wiring, the code panel and the Power button. It calls `check()` and plays the effect that comes back.

**Tech Stack:** plain JS (ES modules), Three.js r160 from unpkg through an import map, with OrbitControls. Tests use `node --test` (Node 22, built in, no npm).

**Spec:** `docs/superpowers/specs/2026-12-14-repair-bench-design.md`

## Global Constraints

- Runs in Google Chrome on Linux, opened as `file://…/index.html` or through `python3 -m http.server`.
- No npm dependencies. Three.js comes only from `https://unpkg.com/three@0.160.0/`.
- Every failure result carries a one-line `hint` that names the actual mistake (the spec's anti-goal).
- Not in scope: real C, accurate circuit simulation, scores, saving progress, mobile.

## Review Focus

1. A direct wire from 5V or a pin to GND, with no part between them, gives `effect:'short'` and a hint. It never passes.
2. An LED wired backwards (anode to GND) gives `'led-dark'` with a polarity hint, not a generic failure.
3. An empty program, or the right blocks in the wrong order, fails with a program hint even when the wiring is perfect.
4. A duplicate wire (same two pins, in either order) or a wire from a pin to itself is ignored by `normalizeWires`, so it can't change the result.
5. Extra harmless wires (for example a spare GND to GND) don't break an otherwise correct solution.

---

## Data model (shared by all tasks)

- **Pin id:** a string. Board pins are `'5V' | 'GND' | 'D2' | 'D7' | 'D8' | 'D9' | 'D13'`. Part pins are `'<PART>.<pin>'`: `R1.a`, `R1.b`, `LED.anode`, `LED.cathode`, `BTN.a`, `BTN.b`, `US.vcc`, `US.trig`, `US.echo`, `US.gnd` (the distance sensor), `SV.sig`, `SV.vcc`, `SV.gnd` (the servo).
- **Wire:** `[pinId, pinId]`.
- **Program:** an array of block ids taken from the level's `palette`. The program loops forever, so there's no loop block.
- **Result:** `{ ok: boolean, effect: string, hint: string }`. `hint` is `''` when `ok` is true.
- **Effects:** `'led-blink' | 'led-dark' | 'led-burnt' | 'led-on-press' | 'gate-open' | 'gate-stuck' | 'short'`.

### Task 1: Level 1 rules (blink with resistor) and the wiring helpers

**Files:**
- Create: `levels.js`, `levels.test.mjs`, `.gitignore` (empty is fine)
- Run `git init` in `bench-game/` first.

**Interfaces:**
- Produces:
  - `normalizeWires(wires: [string,string][]): [string,string][]` drops self-wires and duplicates in either order.
  - `nets(wires): string[][]` groups pins that are connected through wires (union-find). Parts don't conduct; only wires join pins.
  - `connected(wires, a: string, b: string): boolean`
  - `LEVELS: Array<{ id: number, title: string, goal: string, parts: string[], palette: {id:string,label:string}[], check(wires, program): Result }>`
  - `check(levelIndex: number, wires, program): Result` normalizes the wires, then calls `LEVELS[levelIndex].check`.

Level 1 data: parts `['R1','LED']`. Palette: `d13_high` "D13 → HIGH", `d13_low` "D13 → LOW", `wait500` "wait 500 ms", `d12_high` "D12 → HIGH".

Level 1 rules, checked in this order:
1. Short: `'5V'` or `'D13'` in the same net as `'GND'` gives `short`, with the hint "Pin wired straight to GND — that's a short circuit."
2. The circuit must be D13 → R1 → LED anode, LED cathode → GND. The resistor may sit on either side of the LED, and its two ends are interchangeable.
   - LED in the path but no resistor gives `led-burnt`, with the hint "No resistor — the LED took too much current."
   - Anode and cathode swapped gives `led-dark`, with the hint "LED is backwards — the long leg (anode) goes toward the pin."
   - Any other incomplete circuit gives `led-dark`, with the hint "The circuit isn't closed — follow it from D13 back to GND."
3. The program must contain `d13_high, wait500, d13_low, wait500` as a subsequence, in that order. Otherwise it fails with `led-dark` and the hint "Program: turn D13 on, wait, off, wait." If the wiring is right but the program has only `d13_high` (no LOW), the result is still a failure: `led-dark` with the same hint, since a steady glow isn't a blink.
4. Pass: `{ok:true, effect:'led-blink', hint:''}`.

- [ ] **Step 1: Write failing tests in `levels.test.mjs`**, using `import { test } from 'node:test'` and `assert/strict`:
  - `normalizeWires drops self and duplicate wires`: `[['D13','R1.a'],['R1.a','D13'],['GND','GND']]` normalizes to a length of 1.
  - `level1 passes` with wires `[['D13','R1.a'],['R1.b','LED.anode'],['LED.cathode','GND']]` and program `['d13_high','wait500','d13_low','wait500']` gives `ok:true, effect:'led-blink'`.
  - `level1 resistor on the cathode side passes`: `[['D13','LED.anode'],['LED.cathode','R1.a'],['R1.b','GND']]` passes.
  - `level1 no resistor` gives `led-burnt`.
  - `level1 LED backwards` gives `led-dark`, and the hint matches `/backwards/`.
  - `level1 direct short` with `[['D13','GND']]` gives `short`.
  - `level1 wrong order program` with `['d13_low','wait500','d13_high']` gives `ok:false`, and the hint matches `/Program/`.
  - `level1 empty program` gives `ok:false`.
  - `level1 extra harmless wire` (the passing set plus `['GND','LED.cathode']` repeated in reverse) still passes.
- [ ] **Step 2:** `cd bench-game && node --test`. Expected: FAIL, because the import of `./levels.js` can't resolve.
- [ ] **Step 3:** Implement the helpers, the Level 1 data and `check` in `levels.js`. Write the subsequence test as one small helper, `hasSeq(program, seq)`.
- [ ] **Step 4:** `node --test`. Expected: all pass.
- [ ] **Step 5:** `git add -A && git commit -m "level 1 rules and wiring helpers"`

### Task 2: Level 2 (button with pull-up) and Level 3 (sensor to servo gate)

**Files:**
- Modify: `levels.js`, `levels.test.mjs`

**Interfaces:**
- Consumes: `connected`, `nets`, `hasSeq` and the `Result` shape from Task 1.
- Produces: `LEVELS[1]`, `LEVELS[2]`.

**Level 2:** parts `['R1','LED','BTN']`. The LED circuit is the same as in Level 1, so reuse the Level 1 circuit check as a function, `ledCircuit(wires): Result|null` (`null` means OK). Palette: `d2_input` "D2 mode INPUT", `d2_pullup` "D2 mode INPUT_PULLUP", `if_low` "if D2 is LOW → D13 HIGH, else LOW", `if_high` "if D2 is HIGH → D13 HIGH, else LOW".
- The button must join D2 and GND (`BTN.a` and `BTN.b` interchangeable). Otherwise the result is `led-dark`, with the hint "Wire the button between D2 and GND."
- `ledCircuit` failure returns its result.
- The program needs `d2_pullup` before `if_low`.
  - `d2_input` instead of `d2_pullup` gives `led-dark`, with the hint "D2 is floating — use INPUT_PULLUP so it reads HIGH when not pressed."
  - `if_high` gives `led-dark`, with the hint "With a pull-up, pressed reads LOW, not HIGH."
- Pass gives `led-on-press`.

**Level 3:** parts `['US','SV']`. Palette: `read_dist` "distance = read sensor (trig D7, echo D8)", `if_close` "if distance < 20 cm → servo 90°, else 0°", `servo90` "servo 90°", `wait500`.
- The wiring must have `US.vcc`–`5V`, `US.gnd`–`GND`, `US.trig`–`D7`, `US.echo`–`D8`, `SV.sig`–`D9`, `SV.vcc`–`5V` and `SV.gnd`–`GND`.
  - `trig` and `echo` swapped gives `gate-stuck`, with the hint "Trig and echo are swapped."
  - A missing power or ground wire gives `gate-stuck`, naming the part: "The distance sensor has no power" or "The servo has no power."
  - A missing signal wire gives `gate-stuck`, naming the signal pin: "The servo signal isn't on D9."
  - The short rule from Level 1 still applies: `'5V'` in the same net as `'GND'` gives `short`.
- The program needs `read_dist` before `if_close`. A program with `servo90` and no `if_close` gives `gate-stuck`, with the hint "The gate must open only when something is close."
- Pass gives `gate-open`.

- [ ] **Step 1: Write failing tests:** for each level, one passing case and one test per hint listed above, each asserting `effect` and a hint regex. Also add `level3 5V to GND short` and `level2 floating pin`.
- [ ] **Step 2:** `node --test`. Expected: the new tests fail.
- [ ] **Step 3:** Implement both levels.
- [ ] **Step 4:** `node --test`. Expected: all pass.
- [ ] **Step 5:** `git commit -am "levels 2 and 3"`

### Task 3: The 3D game page

**Files:**
- Create: `index.html` (all markup, CSS and the scene script, about 400 lines)

**Interfaces:**
- Consumes: `LEVELS` and `check(levelIndex, wires, program)` from `levels.js`.

**Behaviour:**
- **Scene:** a wooden bench plane and a green board box with header pins along one edge (`5V GND D2 D7 D8 D9 D13`, each a small gold box with `userData.pin = id`). The level's parts are made from primitives: the resistor is a beige cylinder with two leads, the LED a dome on the anode and cathode legs, the button a small black box, the sensor a blue box with two silver cylinders, and the servo a dark box with an arm. The gate is a hinged bar on Level 3. Each part pin carries `userData.pin`. Pins have HTML labels (or sprite text) so the player can read them. OrbitControls handle the view, the scene uses a hemisphere light plus a directional light, and it resizes with the window.
- **Wiring:** a raycast click on a pin selects it (highlighted). A click on a second pin adds a wire, drawn as a `TubeGeometry` along a raised curve between the two pins, coloured red for 5V, black for GND, and otherwise a cycling colour. A click on a wire removes it, and Esc cancels a selection.
- **Code panel (HTML, right side):** the level goal text, the palette as buttons that append a block, the program list with a ✕ on each block, and a **Clear** button.
- **Power:** calls `check`, then plays the effect for about 3 seconds:
  - `led-blink`: emissive on and off every 500 ms.
  - `led-on-press`: the LED glows while the player holds the mouse down on the button part.
  - `led-burnt`: a flash, then the LED turns black with a grey smoke puff.
  - `led-dark`: nothing lights.
  - `gate-open`: a "hand" box slides in front of the sensor and the gate rotates 90°.
  - `gate-stuck`: the gate twitches.
  - `short`: the board flashes red.
- **Result line:** ✅ "It works!" plus a **Next level** button, or ❌ plus the `hint`. A level selector (1/2/3) is always visible.

- [ ] **Step 1:** Build the page. Wiring and Power must work on all three levels.
- [ ] **Step 2: Verify it renders.** Run `cd bench-game && python3 -m http.server 8765 &`, then `google-chrome --headless=new --disable-gpu --enable-unsafe-swiftshader --screenshot=/tmp/claude-1000/s/727969188801/scratchpad/shot.png --window-size=1280,800 --virtual-time-budget=5000 http://localhost:8765/`. Look at the PNG: the bench, the board and the parts should all be visible, with no blank canvas.
- [ ] **Step 3: Play each level** in a real Chrome tab (the browser tools, or by hand). Solve each level with its passing wiring from the tests and see the success effect, then make one deliberate mistake per level and see its hint. Check the console for errors.
- [ ] **Step 4:** Add a `README.md` of 3–5 lines on how to start the game and run the tests, then `git add -A && git commit -m "3D game page"`.
