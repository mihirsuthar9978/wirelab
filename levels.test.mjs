import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWires, check } from './levels.js';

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

test('level2 D2 wired straight to GND is not a button', () => {
  assert.match(check(1, [...L1_OK, ['D2', 'GND']], L2_PROG).hint, /between D2 and GND/);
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
