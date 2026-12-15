import { test } from 'node:test';
import assert from 'node:assert/strict';
import './levels.js';
const { normalizeWires, check, LEVELS } = globalThis.Wirelab;

const L1_OK = [['D13', 'R1.a'], ['R1.b', 'LED.anode'], ['LED.cathode', 'GND']];
const BLINK = ['d13_high', 'wait500', 'd13_low', 'wait500'];

test('normalizeWires drops self and duplicate wires', () => {
  assert.equal(normalizeWires([['D13', 'R1.a'], ['R1.a', 'D13'], ['GND', 'GND']]).length, 1);
});

test('level1 passes', () => {
  assert.deepEqual(check(0, L1_OK, BLINK), { ok: true, effect: 'led-blink', hint: '' });
});

test('level1 resistor on the cathode side passes', () => {
  const r = check(0, [['D13', 'LED.anode'], ['LED.cathode', 'R1.a'], ['R1.b', 'GND']], BLINK);
  assert.equal(r.ok, true);
});

test('level1 no resistor', () => {
  const r = check(0, [['D13', 'LED.anode'], ['LED.cathode', 'GND']], BLINK);
  assert.equal(r.ok, false);
  assert.equal(r.effect, 'led-burnt');
});

test('level1 resistor bypassed by a wire counts as no resistor', () => {
  assert.equal(check(0, [...L1_OK, ['D13', 'LED.anode']], BLINK).effect, 'led-burnt');
});

test('level1 LED backwards', () => {
  const r = check(0, [['D13', 'R1.a'], ['R1.b', 'LED.cathode'], ['LED.anode', 'GND']], BLINK);
  assert.equal(r.effect, 'led-dark');
  assert.match(r.hint, /backwards/);
});

test('level1 direct short', () => {
  assert.equal(check(0, [['D13', 'GND']], BLINK).effect, 'short');
});

test('level1 wrong order program', () => {
  const r = check(0, L1_OK, ['d13_low', 'wait500', 'd13_high']);
  assert.equal(r.ok, false);
  assert.match(r.hint, /Program/);
});

test('level1 empty program', () => {
  assert.equal(check(0, L1_OK, []).ok, false);
});

test('level1 steady on is not a blink', () => {
  const r = check(0, L1_OK, ['d13_high']);
  assert.equal(r.ok, false);
  assert.equal(r.effect, 'led-dark');
});

test('level1 incomplete circuit', () => {
  const r = check(0, [['D13', 'R1.a'], ['R1.b', 'LED.anode']], BLINK);
  assert.equal(r.effect, 'led-dark');
  assert.match(r.hint, /isn't closed/);
});

test('level1 extra harmless wire', () => {
  assert.equal(check(0, [...L1_OK, ['GND', 'LED.cathode']], BLINK).ok, true);
});

const L2_OK = [...L1_OK, ['D2', 'BTN.a'], ['BTN.b', 'GND']];
const L2_PROG = ['d2_pullup', 'if_low'];

test('level2 passes', () => {
  assert.deepEqual(check(1, L2_OK, L2_PROG), { ok: true, effect: 'led-on-press', hint: '' });
});

test('level2 button missing', () => {
  const r = check(1, L1_OK, L2_PROG);
  assert.equal(r.effect, 'led-dark');
  assert.match(r.hint, /between D2 and GND/);
});

test('level2 D2 wired straight to GND is a short, named', () => {
  const r = check(1, [...L1_OK, ['D2', 'GND']], L2_PROG);
  assert.equal(r.effect, 'short');
  assert.match(r.hint, /D2.*GND/);
});

test('level2 floating pin', () => {
  assert.match(check(1, L2_OK, ['d2_input', 'if_low']).hint, /floating/);
});

test('level2 wrong level check', () => {
  assert.match(check(1, L2_OK, ['d2_pullup', 'if_high']).hint, /pressed reads LOW/);
});

test('level2 blocks in wrong order', () => {
  assert.match(check(1, L2_OK, ['if_low', 'd2_pullup']).hint, /Program/);
});

test('level2 LED circuit still checked', () => {
  assert.equal(check(1, [['D13', 'LED.anode'], ['LED.cathode', 'GND'], ['D2', 'BTN.a'], ['BTN.b', 'GND']], L2_PROG).effect, 'led-burnt');
});

const L3_OK = [
  ['US.vcc', '5V'], ['US.gnd', 'GND'], ['US.trig', 'D7'], ['US.echo', 'D8'],
  ['SV.sig', 'D9'], ['SV.vcc', '5V'], ['SV.gnd', 'GND'],
];
const L3_PROG = ['read_dist', 'if_close'];
const without = (pair) => L3_OK.filter((w) => w !== pair);

test('level3 passes', () => {
  assert.deepEqual(check(2, L3_OK, L3_PROG), { ok: true, effect: 'gate-open', hint: '' });
});

test('level3 trig and echo swapped', () => {
  const w = [...without(L3_OK[2]).filter((x) => x !== L3_OK[3]), ['US.trig', 'D8'], ['US.echo', 'D7']];
  const r = check(2, w, L3_PROG);
  assert.equal(r.effect, 'gate-stuck');
  assert.match(r.hint, /swapped/);
});

test('level3 sensor unpowered', () => {
  assert.match(check(2, without(L3_OK[0]), L3_PROG).hint, /distance sensor has no power/);
});

test('level3 servo unpowered', () => {
  assert.match(check(2, without(L3_OK[6]), L3_PROG).hint, /servo has no power/);
});

test('level3 servo signal missing', () => {
  assert.match(check(2, without(L3_OK[4]), L3_PROG).hint, /isn't on D9/);
});

test('level3 always-open servo', () => {
  const r = check(2, L3_OK, ['read_dist', 'servo90']);
  assert.equal(r.effect, 'gate-stuck');
  assert.match(r.hint, /only when something is close/);
});

test('level3 5V to GND short', () => {
  assert.equal(check(2, [...L3_OK, ['5V', 'GND']], L3_PROG).effect, 'short');
});

test('level3 empty program', () => {
  assert.match(check(2, L3_OK, []).hint, /Program/);
});

// Final review findings: extra wires that used to pass.
const fails = (lvl, wires, prog, effect, hint) => {
  const r = check(lvl, wires, prog);
  assert.equal(r.ok, false, JSON.stringify(r));
  if (effect) assert.equal(r.effect, effect);
  if (hint) assert.match(r.hint, hint);
};

test('LED shorted across itself fails', () => {
  fails(0, [...L1_OK, ['LED.anode', 'LED.cathode']], BLINK, 'led-dark', /LED is shorted/);
  fails(0, [['D13', 'LED.anode'], ['LED.cathode', 'R1.a'], ['R1.b', 'GND'], ['LED.anode', 'LED.cathode']], BLINK, 'led-dark', /LED is shorted/);
});

test('5V wired into the LED circuit fails', () => {
  fails(0, [...L1_OK, ['5V', 'LED.anode']], BLINK, null, /5V/);
  fails(0, [['D13', 'LED.anode'], ['LED.cathode', 'R1.a'], ['R1.b', 'GND'], ['5V', 'LED.cathode']], BLINK, null, /5V/);
});

test('level2 extra joins on D2 fail', () => {
  fails(1, [...L2_OK, ['D2', '5V']], L2_PROG, 'short', /D2|5V/);
  fails(1, [...L2_OK, ['D2', 'D13']], L2_PROG, 'short', /D2|D13/);
  fails(1, [...L2_OK, ['D2', 'LED.anode']], L2_PROG, null, /D2/);
  fails(1, [...L2_OK, ['BTN.a', 'BTN.b']], L2_PROG, 'short', /D2.*GND/);
});

test('level3 pins joined to each other fail', () => {
  fails(2, [...L3_OK, ['D7', 'D9']], L3_PROG, 'short', /D7.*D9/);
  fails(2, [...L3_OK, ['US.echo', 'SV.sig']], L3_PROG, 'short');
  fails(2, [...L3_OK, ['D13', 'D9']], L3_PROG, 'short');
  fails(2, [...L3_OK, ['D13', 'GND']], L3_PROG, 'short');
  fails(2, [...L3_OK, ['US.trig', 'US.echo']], L3_PROG, 'short', /D7.*D8/);
});

test('level1 unused pin to GND fails', () => {
  fails(0, [...L1_OK, ['D2', 'GND']], BLINK, 'short');
});

test('D13 to 5V names 5V, not GND', () => {
  fails(0, [['D13', '5V']], BLINK, 'short', /5V/);
});

test('level1 program must be exactly on, wait, off, wait', () => {
  fails(0, L1_OK, ['d13_high', 'd13_low', 'wait500', 'd13_low', 'wait500'], 'led-dark', /Program/);
  fails(0, L1_OK, ['d13_high', 'wait500', 'd13_low', 'd13_high', 'wait500'], 'led-dark', /Program/);
});

const BTN = [['D2', 'BTN.a'], ['BTN.b', 'GND']];
const TOGGLE = ['d2_pullup', 'on_press_flip', 'wait20'];

test('level4 toggle passes', () => {
  assert.deepEqual(check(3, [...L1_OK, ...BTN], TOGGLE), { ok: true, effect: 'led-toggle', hint: '' });
});

test('level4 hold-only program and missing debounce fail', () => {
  fails(3, [...L1_OK, ...BTN], ['d2_pullup', 'if_low'], 'led-dark', /only while held/);
  fails(3, [...L1_OK, ...BTN], ['d2_pullup', 'on_press_flip'], 'led-dark', /Program/);
  fails(3, L1_OK, TOGGLE, 'led-dark', /between D2 and GND/);
});

const SERVO = [['SV.sig', 'D9'], ['SV.vcc', '5V'], ['SV.gnd', 'GND']];
const L5_PROG = ['d2_pullup', 'if_low_servo'];

test('level5 gate button passes', () => {
  assert.deepEqual(check(4, [...BTN, ...SERVO], L5_PROG), { ok: true, effect: 'gate-on-press', hint: '' });
});

test('level5 mistakes fail', () => {
  fails(4, SERVO, L5_PROG, 'gate-stuck', /between D2 and GND/);
  fails(4, [...BTN, ...SERVO.slice(1)], L5_PROG, 'gate-stuck', /isn't on D9/);
  fails(4, [...BTN, ...SERVO], ['d2_pullup', 'servo90'], 'gate-stuck', /only while the button/);
  fails(4, [...BTN, ...SERVO], ['d2_pullup', 'if_high_servo'], 'gate-stuck', /pressed reads LOW/);
  fails(4, [...BTN, ...SERVO, ['D2', 'D9']], L5_PROG, 'short');
});

const SENSOR = L3_OK.slice(0, 4);
const L6_PROG = ['read_dist', 'if_close_led'];

test('level6 parking alarm passes', () => {
  assert.deepEqual(check(5, [...SENSOR, ...L1_OK], L6_PROG), { ok: true, effect: 'led-on-close', hint: '' });
});

test('level6 mistakes fail', () => {
  fails(5, SENSOR, L6_PROG, 'led-dark', /isn't closed/);
  fails(5, [...SENSOR.slice(1), ...L1_OK], L6_PROG, 'led-dark', /no power/);
  fails(5, [...SENSOR, ...L1_OK], ['read_dist', 'd13_high'], 'led-dark', /only when something is close/);
  fails(5, [...SENSOR, ['D13', 'LED.anode'], ['LED.cathode', 'GND']], L6_PROG, 'led-burnt');
});

test('level7 sweep passes from either end', () => {
  assert.equal(check(6, SERVO, ['servo0', 'wait500', 'servo90', 'wait500']).effect, 'gate-sweep');
  assert.equal(check(6, SERVO, ['servo90', 'wait500', 'servo0', 'wait500']).ok, true);
});

test('level7 mistakes fail', () => {
  fails(6, SERVO, ['servo0', 'servo90'], 'gate-stuck', /needs time/);
  fails(6, SERVO, ['servo90', 'wait500'], 'gate-stuck', /Program/);
  fails(6, SERVO.slice(1), ['servo0', 'wait500', 'servo90', 'wait500'], 'gate-stuck', /isn't on D9/);
});

const L8_PROG = ['d2_pullup', 'on_press_flip_servo', 'wait20'];

test('level8 gate toggle passes', () => {
  assert.deepEqual(check(7, [...BTN, ...SERVO], L8_PROG), { ok: true, effect: 'gate-toggle', hint: '' });
});

test('level8 mistakes fail', () => {
  fails(7, [...BTN, ...SERVO], ['d2_pullup', 'if_low_servo'], 'gate-stuck', /only while held/);
  fails(7, [...BTN, ...SERVO], ['d2_pullup', 'on_press_flip_servo'], 'gate-stuck', /Program/);
  fails(7, SERVO, L8_PROG, 'gate-stuck', /between D2 and GND/);
});

const BUZZ = [['BZ.pos', 'D9'], ['BZ.neg', 'GND']];
const L9_PROG = ['read_dist', 'if_close_tone'];

test('level9 reverse beeper passes', () => {
  assert.deepEqual(check(8, [...SENSOR, ...BUZZ], L9_PROG), { ok: true, effect: 'buzz-on-close', hint: '' });
});

test('level9 mistakes fail', () => {
  fails(8, [...SENSOR, ['BZ.pos', 'GND'], ['BZ.neg', 'D9']], L9_PROG, 'buzz-silent', /backwards/);
  fails(8, SENSOR, L9_PROG, 'buzz-silent', /\+ to D9/);
  fails(8, [...SENSOR.slice(1), ...BUZZ], L9_PROG, 'buzz-silent', /no power/);
  fails(8, [...SENSOR, ...BUZZ], ['read_dist', 'if_close_d9'], 'buzz-silent', /tone\(\)/);
  fails(8, [...SENSOR, ...BUZZ], ['read_dist', 'tone_on'], 'buzz-silent', /only when something is close/);
  fails(8, [...SENSOR, ...BUZZ, ['D9', 'GND']], L9_PROG, 'short');
});

test('every level has instructions', () => {
  for (const L of LEVELS) assert.ok(L.steps?.length >= 2, `level ${L.id} has no steps`);
});

test('every level part has a tip beside it', () => {
  for (const L of LEVELS) for (const p of L.parts) assert.ok(L.tips?.[p], `level ${L.id} part ${p} has no tip`);
});
