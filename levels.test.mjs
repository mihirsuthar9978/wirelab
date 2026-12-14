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
