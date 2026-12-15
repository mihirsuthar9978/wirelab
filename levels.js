// Game rules: pure functions, no DOM, so Node can test them.
// A plain script (no export) so index.html works opened straight from disk; it publishes globalThis.Wirelab.
// shortcut: rule-based checks per level, not circuit simulation (per spec); upgrade only if free-form circuits are wanted.

function normalizeWires(wires) {
  const seen = new Set();
  return wires.filter(([a, b]) => {
    const key = [a, b].sort().join('|');
    if (a === b || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Returns same(a, b): true when pins a and b are joined by wires (union-find).
function joiner(wires) {
  const parent = {};
  const find = (p) => (parent[p] ??= p) === p ? p : (parent[p] = find(parent[p]));
  for (const [a, b] of wires) parent[find(a)] = find(b);
  return (a, b) => find(a) === find(b);
}

const connected = (wires, a, b) => joiner(wires)(a, b);

function hasSeq(program, seq) {
  let i = 0;
  for (const step of program) if (step === seq[i]) i++;
  return i === seq.length;
}

const ok = (effect) => ({ ok: true, effect, hint: '' });
const fail = (effect, hint) => ({ ok: false, effect, hint });

// No correct solution ever joins two board pins, so any such join is a mistake worth naming.
const BOARD = ['D2', 'D7', 'D8', 'D9', 'D13', '5V', 'GND'];
function boardJoin(same) {
  for (const [i, a] of BOARD.entries())
    for (const b of BOARD.slice(i + 1))
      if (same(a, b)) return fail('short', `${a} and ${b} are wired together — that's a short circuit.`);
  return null;
}

// D13 → resistor → LED → GND (resistor on either side). null means the circuit is right.
function ledCircuit(same) {
  const joined = boardJoin(same);
  if (joined) return joined;
  for (const pin of ['5V', 'D2', 'D7', 'D8', 'D9'])
    if (['R1.a', 'R1.b', 'LED.anode', 'LED.cathode'].some((p) => same(p, pin)))
      return fail('led-dark', `${pin} is wired into the LED circuit — only D13 and GND belong there.`);
  if (same('LED.anode', 'LED.cathode')) return fail('led-dark', 'The LED is shorted — a wire joins its two legs.');
  const series = (anode, cathode) => ['a', 'b'].some((x) => {
    const r1 = `R1.${x}`, r2 = `R1.${x === 'a' ? 'b' : 'a'}`;
    const before = same('D13', r1) && same(r2, anode) && same(cathode, 'GND') && !same('D13', anode);
    const after = same('D13', anode) && same(cathode, r1) && same(r2, 'GND') && !same(cathode, 'GND');
    return before || after;
  });
  if (series('LED.anode', 'LED.cathode')) return null;
  if (series('LED.cathode', 'LED.anode') || (same('D13', 'LED.cathode') && same('LED.anode', 'GND')))
    return fail('led-dark', 'LED is backwards — the long leg (anode) goes toward the pin.');
  if (same('D13', 'LED.anode') && same('LED.cathode', 'GND'))
    return fail('led-burnt', 'No resistor — the LED took too much current.');
  return fail('led-dark', "The circuit isn't closed — follow it from D13 back to GND.");
}

// Ultrasonic sensor: powered, trig on D7, echo on D8.
function sensorCircuit(same, effect) {
  if (!same('US.vcc', '5V') || !same('US.gnd', 'GND')) return fail(effect, 'The distance sensor has no power.');
  if (same('US.trig', 'D8') && same('US.echo', 'D7')) return fail(effect, 'Trig and echo are swapped.');
  if (!same('US.trig', 'D7') || !same('US.echo', 'D8') || same('D7', 'D8'))
    return fail(effect, "The sensor's trig must go to D7 and echo to D8.");
  return null;
}

function servoCircuit(same) {
  if (!same('SV.vcc', '5V') || !same('SV.gnd', 'GND')) return fail('gate-stuck', 'The servo has no power.');
  if (!same('SV.sig', 'D9')) return fail('gate-stuck', "The servo signal isn't on D9.");
  return null;
}

// Push button between D2 and GND (either leg).
function buttonCircuit(same, effect) {
  const ok = !same('D2', 'GND') &&
    ((same('D2', 'BTN.a') && same('BTN.b', 'GND')) || (same('D2', 'BTN.b') && same('BTN.a', 'GND')));
  return ok ? null : fail(effect, 'Wire the button between D2 and GND.');
}

// Passive buzzer: + leg on D9 (tone needs a PWM pin), − leg on GND.
function buzzerCircuit(same) {
  if (same('BZ.pos', 'GND') && same('BZ.neg', 'D9')) return fail('buzz-silent', 'The buzzer is backwards — + goes to D9.');
  if (!same('BZ.pos', 'D9') || !same('BZ.neg', 'GND')) return fail('buzz-silent', 'Wire the buzzer + to D9 and − to GND.');
  return null;
}

const LEVELS = [
  {
    id: 1,
    title: 'Blink',
    goal: 'Make the LED blink. LEDs need a resistor in series.',
    steps: [
      'Run a wire from D13 to one end of the resistor.',
      "Run the resistor's other end to the LED's long leg (+).",
      "Run the LED's short leg (−) to GND.",
      'Program: D13 HIGH, wait, D13 LOW, wait.',
    ],
    parts: ['R1', 'LED'],
    tips: {
      R1: "One end to D13, the other to the LED's long leg.",
      LED: "Long leg (+) to the resistor, short leg (−) to GND.",
    },
    palette: [
      { id: 'd13_high', label: 'D13 → HIGH' },
      { id: 'd13_low', label: 'D13 → LOW' },
      { id: 'wait500', label: 'wait 500 ms' },
      { id: 'd12_high', label: 'D12 → HIGH' },
    ],
    check(wires, program) {
      const bad = ledCircuit(joiner(wires));
      if (bad) return bad;
      if (program.join() !== 'd13_high,wait500,d13_low,wait500')
        return fail('led-dark', 'Program: turn D13 on, wait, off, wait.');
      return ok('led-blink');
    },
  },
  {
    id: 2,
    title: 'Button light',
    goal: 'Light the LED only while the button is pressed.',
    steps: [
      'Wire the LED like level 1: D13 → resistor → LED + → LED − → GND.',
      'Run one button leg to D2 and the other to GND.',
      'INPUT_PULLUP makes D2 read HIGH until the button pulls it LOW.',
      'Program: set the pin mode first, then the check.',
    ],
    parts: ['R1', 'LED', 'BTN'],
    tips: {
      R1: "One end to D13, the other to the LED's long leg.",
      LED: "Long leg (+) to the resistor, short leg (−) to GND.",
      BTN: "One leg to D2, the other to GND.",
    },
    palette: [
      { id: 'd2_input', label: 'D2 mode INPUT' },
      { id: 'd2_pullup', label: 'D2 mode INPUT_PULLUP' },
      { id: 'if_low', label: 'if D2 is LOW → D13 HIGH, else LOW' },
      { id: 'if_high', label: 'if D2 is HIGH → D13 HIGH, else LOW' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = ledCircuit(same);
      if (bad) return bad;
      const noButton = buttonCircuit(same, 'led-dark');
      if (noButton) return noButton;
      if (program.includes('d2_input'))
        return fail('led-dark', 'D2 is floating — use INPUT_PULLUP so it reads HIGH when not pressed.');
      if (program.includes('if_high')) return fail('led-dark', 'With a pull-up, pressed reads LOW, not HIGH.');
      if (!hasSeq(program, ['d2_pullup', 'if_low']))
        return fail('led-dark', 'Program: set D2 to INPUT_PULLUP first, then check it.');
      return ok('led-on-press');
    },
  },
  {
    id: 3,
    title: 'Auto gate',
    goal: 'Open the gate when something comes closer than 20 cm.',
    steps: [
      'Sensor VCC → 5V and GND → GND. TRIG → D7, ECHO → D8.',
      'Servo VCC → 5V, GND → GND, SIG → D9.',
      'Program: read the distance, then decide the servo angle.',
    ],
    parts: ['US', 'SV'],
    tips: {
      US: "VCC to 5V, TRIG to D7, ECHO to D8, GND to GND.",
      SV: "SIG to D9, VCC to 5V, GND to GND.",
    },
    palette: [
      { id: 'read_dist', label: 'distance = read sensor (trig D7, echo D8)' },
      { id: 'if_close', label: 'if distance < 20 cm → servo 90°, else 0°' },
      { id: 'servo90', label: 'servo 90°' },
      { id: 'wait500', label: 'wait 500 ms' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = boardJoin(same) ?? sensorCircuit(same, 'gate-stuck') ?? servoCircuit(same);
      if (bad) return bad;
      if (program.includes('servo90'))
        return fail('gate-stuck', 'The gate must open only when something is close.');
      if (!hasSeq(program, ['read_dist', 'if_close']))
        return fail('gate-stuck', 'Program: read the distance first, then check it.');
      return ok('gate-open');
    },
  },
  {
    id: 4,
    title: 'Toggle lamp',
    goal: 'One press turns the LED on, the next press turns it off.',
    steps: [
      'Wire the LED and button exactly like level 2.',
      'A toggle reacts to the moment D2 changes from HIGH to LOW, not to holding it.',
      'Buttons bounce for a few milliseconds, so wait briefly after each flip.',
      'Program: pin mode, flip on press, debounce wait.',
    ],
    parts: ['R1', 'LED', 'BTN'],
    tips: {
      R1: "One end to D13, the other to the LED's long leg.",
      LED: "Long leg (+) to the resistor, short leg (−) to GND.",
      BTN: "One leg to D2, the other to GND.",
    },
    palette: [
      { id: 'd2_pullup', label: 'D2 mode INPUT_PULLUP' },
      { id: 'if_low', label: 'if D2 is LOW → D13 HIGH, else LOW' },
      { id: 'on_press_flip', label: 'when D2 goes HIGH → LOW, flip D13' },
      { id: 'wait20', label: 'wait 20 ms (debounce)' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = ledCircuit(same) ?? buttonCircuit(same, 'led-dark');
      if (bad) return bad;
      if (program.includes('if_low')) return fail('led-dark', 'That lights the LED only while held — flip it on each new press instead.');
      if (!hasSeq(program, ['d2_pullup', 'on_press_flip', 'wait20']))
        return fail('led-dark', 'Program: INPUT_PULLUP, flip D13 on each press, then wait so contact bounce is ignored.');
      return ok('led-toggle');
    },
  },
  {
    id: 5,
    title: 'Gate button',
    goal: 'Hold the button to open the gate; let go and it closes.',
    steps: [
      'Button: one leg to D2, the other to GND.',
      'Servo VCC → 5V, GND → GND, SIG → D9.',
      'Program: INPUT_PULLUP first, then the check that drives the servo.',
    ],
    parts: ['BTN', 'SV'],
    tips: {
      BTN: "One leg to D2, the other to GND.",
      SV: "SIG to D9, VCC to 5V, GND to GND.",
    },
    place: { BTN: [-0.2, -1.2] },
    palette: [
      { id: 'd2_pullup', label: 'D2 mode INPUT_PULLUP' },
      { id: 'if_low_servo', label: 'if D2 is LOW → servo 90°, else 0°' },
      { id: 'if_high_servo', label: 'if D2 is HIGH → servo 90°, else 0°' },
      { id: 'servo90', label: 'servo 90°' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = boardJoin(same) ?? buttonCircuit(same, 'gate-stuck') ?? servoCircuit(same);
      if (bad) return bad;
      if (program.includes('servo90')) return fail('gate-stuck', 'The gate must open only while the button is held.');
      if (program.includes('if_high_servo')) return fail('gate-stuck', 'With a pull-up, pressed reads LOW, not HIGH.');
      if (!hasSeq(program, ['d2_pullup', 'if_low_servo']))
        return fail('gate-stuck', 'Program: set D2 to INPUT_PULLUP first, then check it.');
      return ok('gate-on-press');
    },
  },
  {
    id: 6,
    title: 'Parking alarm',
    goal: 'Light the LED when something comes closer than 20 cm.',
    steps: [
      'Sensor VCC → 5V, GND → GND, TRIG → D7, ECHO → D8.',
      'LED: D13 → resistor → LED + → LED − → GND.',
      'Program: read the distance, then switch D13 on it.',
    ],
    parts: ['US', 'R1', 'LED'],
    tips: {
      US: "VCC to 5V, TRIG to D7, ECHO to D8, GND to GND.",
      R1: "One end to D13, the other to the LED's long leg.",
      LED: "Long leg (+) to the resistor, short leg (−) to GND.",
    },
    place: { R1: [0.6, 1.4], LED: [2.6, 1.4] },
    palette: [
      { id: 'read_dist', label: 'distance = read sensor (trig D7, echo D8)' },
      { id: 'if_close_led', label: 'if distance < 20 cm → D13 HIGH, else LOW' },
      { id: 'd13_high', label: 'D13 → HIGH' },
      { id: 'wait500', label: 'wait 500 ms' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = ledCircuit(same) ?? sensorCircuit(same, 'led-dark');
      if (bad) return bad;
      if (program.includes('d13_high')) return fail('led-dark', 'The LED must light only when something is close.');
      if (!hasSeq(program, ['read_dist', 'if_close_led']))
        return fail('led-dark', 'Program: read the distance first, then check it.');
      return ok('led-on-close');
    },
  },
  {
    id: 7,
    title: 'Servo sweep',
    goal: 'Swing the gate open and shut, over and over.',
    steps: [
      'Servo VCC → 5V, GND → GND, SIG → D9.',
      'A servo takes time to reach a new angle, so wait after each one.',
      'Program: one angle, wait, the other angle, wait. It loops forever.',
    ],
    parts: ['SV'],
    tips: {
      SV: "SIG to D9, VCC to 5V, GND to GND.",
    },
    palette: [
      { id: 'servo0', label: 'servo 0°' },
      { id: 'servo90', label: 'servo 90°' },
      { id: 'wait500', label: 'wait 500 ms' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = boardJoin(same) ?? servoCircuit(same);
      if (bad) return bad;
      // The program loops, so starting at either end of the swing is fine.
      const p = program.join();
      if (p === 'servo0,servo90' || p === 'servo90,servo0')
        return fail('gate-stuck', 'The servo needs time to move — wait after each position.');
      if (p !== 'servo0,wait500,servo90,wait500' && p !== 'servo90,wait500,servo0,wait500')
        return fail('gate-stuck', 'Program: one position, wait, the other position, wait.');
      return ok('gate-sweep');
    },
  },
  {
    id: 8,
    title: 'Gate toggle',
    goal: 'One press opens the gate, the next press closes it.',
    steps: [
      'Wire the button and servo like level 5.',
      'Flip the servo on each new press instead of while held.',
      'Program: pin mode, flip on press, debounce wait.',
    ],
    parts: ['BTN', 'SV'],
    tips: {
      BTN: "One leg to D2, the other to GND.",
      SV: "SIG to D9, VCC to 5V, GND to GND.",
    },
    place: { BTN: [-0.2, -1.2] },
    palette: [
      { id: 'd2_pullup', label: 'D2 mode INPUT_PULLUP' },
      { id: 'if_low_servo', label: 'if D2 is LOW → servo 90°, else 0°' },
      { id: 'on_press_flip_servo', label: 'when D2 goes HIGH → LOW, flip servo 0° ↔ 90°' },
      { id: 'wait20', label: 'wait 20 ms (debounce)' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = boardJoin(same) ?? buttonCircuit(same, 'gate-stuck') ?? servoCircuit(same);
      if (bad) return bad;
      if (program.includes('if_low_servo')) return fail('gate-stuck', 'That opens the gate only while held — flip it on each new press instead.');
      if (!hasSeq(program, ['d2_pullup', 'on_press_flip_servo', 'wait20']))
        return fail('gate-stuck', 'Program: INPUT_PULLUP, flip the servo on each press, then wait so contact bounce is ignored.');
      return ok('gate-toggle');
    },
  },
  {
    id: 9,
    title: 'Reverse beeper',
    goal: 'Beep the buzzer when something comes closer than 20 cm.',
    steps: [
      'Sensor VCC → 5V, GND → GND, TRIG → D7, ECHO → D8.',
      'Buzzer + → D9 and − → GND.',
      'A passive buzzer needs a tone (a fast on/off signal) to make sound.',
      'Program: read the distance, then start or stop the tone.',
    ],
    parts: ['US', 'BZ'],
    tips: {
      US: "VCC to 5V, TRIG to D7, ECHO to D8, GND to GND.",
      BZ: "+ to D9, − to GND.",
    },
    palette: [
      { id: 'read_dist', label: 'distance = read sensor (trig D7, echo D8)' },
      { id: 'if_close_tone', label: 'if distance < 20 cm → tone(D9, 2 kHz), else noTone' },
      { id: 'if_close_d9', label: 'if distance < 20 cm → D9 HIGH, else LOW' },
      { id: 'tone_on', label: 'tone(D9, 2 kHz)' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const bad = boardJoin(same) ?? sensorCircuit(same, 'buzz-silent') ?? buzzerCircuit(same);
      if (bad) return bad;
      if (program.includes('tone_on')) return fail('buzz-silent', 'The buzzer must sound only when something is close.');
      if (program.includes('if_close_d9'))
        return fail('buzz-silent', 'A passive buzzer only clicks on a steady HIGH — it needs tone() to make a sound.');
      if (!hasSeq(program, ['read_dist', 'if_close_tone']))
        return fail('buzz-silent', 'Program: read the distance first, then check it.');
      return ok('buzz-on-close');
    },
  },
];


const check = (levelIndex, wires, program) => LEVELS[levelIndex].check(normalizeWires(wires), program);

globalThis.Wirelab = { LEVELS, check, normalizeWires, connected, hasSeq };
