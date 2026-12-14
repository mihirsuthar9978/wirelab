# Repair Bench — design (short)

**Intent:** a 3D browser game, played on a computer, where the player fixes small embedded gadgets by wiring a microcontroller and picking simple code blocks. It's for learning and practising basic embedded wiring by playing.

**Goals**
- A 3D bench with a microcontroller board, the parts and a target gadget. The mouse orbits and zooms the view.
- The player clicks one pin and then another to draw a wire, and clicks a wire to remove it.
- A code panel lets the player pick blocks: `set pin HIGH/LOW`, `wait ms`, `if button pressed`, `read distance`, `servo angle`, `loop`.
- **Power** runs a simple rule check, then shows the result in the scene: the LED glows, stays dark or burns out, and the gate opens. A one-line hint explains a failure.
- Three levels:
  1. Blink an LED, with a resistor.
  2. Switch a light with a button, with a pull-up.
  3. A distance sensor drives a servo that opens a gate.

**Non-goals:** typing real C, accurate circuit simulation, scores, saving progress, multiplayer and mobile.

**Anti-goal:** wiring that looks right but "passes" for the wrong reason. Each level's check has to name the actual mistake.

**Approaches**
- *Three.js in a single HTML file*, opened in Chrome (picked). Nothing to install, and it's quick to change.
- *Godot or Unity:* nicer tools, but they need a big install and build steps a three-level game doesn't need.
- *Plain 2D canvas:* simpler, but it isn't the 3D the user asked for.

**Constraints:** runs in Google Chrome on Linux. Three.js loads from a CDN, so the first play needs internet.

**Left to the builder:** the models (built from simple boxes and cylinders), colours, and the exact hint wording.
