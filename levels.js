// Game rules: pure functions, no DOM, so Node can test them.
// shortcut: rule-based checks per level, not circuit simulation (per spec); upgrade only if free-form circuits are wanted.

export function normalizeWires(wires) {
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

export const connected = (wires, a, b) => joiner(wires)(a, b);

export function hasSeq(program, seq) {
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

export const LEVELS = [
  {
    id: 1,
    title: 'Blink',
    goal: 'Make the LED blink. LEDs need a resistor in series.',
    parts: ['R1', 'LED'],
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
    parts: ['R1', 'LED', 'BTN'],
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
      const button = !same('D2', 'GND') &&
        ((same('D2', 'BTN.a') && same('BTN.b', 'GND')) || (same('D2', 'BTN.b') && same('BTN.a', 'GND')));
      if (!button) return fail('led-dark', 'Wire the button between D2 and GND.');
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
    parts: ['US', 'SV'],
    palette: [
      { id: 'read_dist', label: 'distance = read sensor (trig D7, echo D8)' },
      { id: 'if_close', label: 'if distance < 20 cm → servo 90°, else 0°' },
      { id: 'servo90', label: 'servo 90°' },
      { id: 'wait500', label: 'wait 500 ms' },
    ],
    check(wires, program) {
      const same = joiner(wires);
      const joined = boardJoin(same);
      if (joined) return joined;
      if (!same('US.vcc', '5V') || !same('US.gnd', 'GND')) return fail('gate-stuck', 'The distance sensor has no power.');
      if (!same('SV.vcc', '5V') || !same('SV.gnd', 'GND')) return fail('gate-stuck', 'The servo has no power.');
      if (same('US.trig', 'D8') && same('US.echo', 'D7')) return fail('gate-stuck', 'Trig and echo are swapped.');
      if (!same('US.trig', 'D7') || !same('US.echo', 'D8') || same('D7', 'D8'))
        return fail('gate-stuck', "The sensor's trig must go to D7 and echo to D8.");
      if (!same('SV.sig', 'D9')) return fail('gate-stuck', "The servo signal isn't on D9.");
      if (program.includes('servo90'))
        return fail('gate-stuck', 'The gate must open only when something is close.');
      if (!hasSeq(program, ['read_dist', 'if_close']))
        return fail('gate-stuck', 'Program: read the distance first, then check it.');
      return ok('gate-open');
    },
  },
];

export const check = (levelIndex, wires, program) => LEVELS[levelIndex].check(normalizeWires(wires), program);
