// Regression checks for the final-review findings. Prints PASS/FAIL per check.
import { spawn } from 'node:child_process';
const OUT = process.argv[2];
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--remote-debugging-port=9336', '--window-size=1280,800', `--user-data-dir=${OUT}/prof4`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2000);
const [tab] = (await (await fetch('http://127.0.0.1:9336/json/list')).json()).filter((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waits = {};
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id) waits[d.id]?.(d); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waits[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result;
  if (r.exceptionDetails) return `ERROR ${r.exceptionDetails.exception?.description?.split('\n')[0]}`;
  return r.result.value;
};
const mouse = (x, y, type, button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: button === 'right' ? 2 : 1, clickCount: 1 });
const toScreen = (v3) => `(() => { const v = ${v3}.project(game.camera); const r = document.querySelector('#view canvas').getBoundingClientRect();
  return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; })()`;
const report = (name, ok, detail) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' });
await sleep(4000);

report('#next in DOM before first Power', await ev(`!!document.getElementById('next')`), '');

// GPU leak: geometries and textures after 3 vs 30 level loads, with a wire and a short each time.
const cycle = (n) => ev(`(() => { for (let i = 0; i < ${n}; i++) { game.loadLevel(i % 3); game.addWire('5V','GND'); game.power(); } game.loadLevel(0);
  const m = game.debugCounts(); return [m.geometries, m.textures]; })()`);
const a = await cycle(3), b = await cycle(30);
report('no GPU growth over level loads', typeof a?.[0] === 'number' && b[0] === a[0] && b[1] === a[1], `geometries/textures after 3: ${a}  after 33: ${b}`);

// Quality: a wire added on Low must cast and receive shadows once back on High.
const sh = await ev(`(() => { game.setQuality('low'); game.loadLevel(0); game.addWire('D13','R1.a'); game.setQuality('high');
  const m = game.wires[0].mesh; return [m.castShadow, m.receiveShadow]; })()`);
report('wire added on Low casts shadows on High', Array.isArray(sh) && sh[0] && sh[1], JSON.stringify(sh));

// Framing after a right-drag pan: the next level opens where a fresh load puts it.
await ev(`game.loadLevel(1)`); await sleep(300);
const fresh = await ev(toScreen(`game.pinPos('D13')`));
await mouse(600, 500, 'mousePressed', 'right');
for (let i = 1; i <= 10; i++) { await mouse(600 + i * 20, 500 + i * 10, 'mouseMoved', 'right'); await sleep(20); }
await mouse(800, 600, 'mouseReleased', 'right'); await sleep(300);
await ev(`game.loadLevel(1)`); await sleep(300);
const after = await ev(toScreen(`game.pinPos('D13')`));
const drift = Math.hypot(after[0] - fresh[0], after[1] - fresh[1]);
report('level reframes after pan', drift < 3, `D13 moved ${drift.toFixed(1)}px`);

// Button held, then the window loses focus: the hold must end.
await ev(`game.loadLevel(1)`); await sleep(300);
const btn = await ev(toScreen(`new game.THREE.Vector3(1.2, 0.34, 1.3)`));
await mouse(btn[0], btn[1], 'mousePressed'); await sleep(100);
const heldBefore = await ev(`game.debugCounts().held`);
await ev(`window.dispatchEvent(new Event('blur'))`); await sleep(100);
const heldAfter = await ev(`game.debugCounts().held`);
await mouse(btn[0], btn[1], 'mouseReleased');
report('blur releases the bench button', heldBefore === true && heldAfter === false, `held before blur ${heldBefore}, after ${heldAfter}`);

// Contrast of muted text on the panel surface.
const ratio = await ev(`(() => { const cs = getComputedStyle(document.documentElement);
  const lum = (hex) => { const c = hex.trim().match(/\\w\\w/g).map((h) => parseInt(h, 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const a = lum(cs.getPropertyValue('--text-3')), b = lum(cs.getPropertyValue('--surface'));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); })()`);
report('muted text contrast ≥ 4.5', ratio >= 4.5, ratio.toFixed(2) + ':1');

// Keyboard focus survives picking a level and pressing Next.
const f1 = await ev(`(() => { const b = document.querySelectorAll('.lvl')[2]; b.focus(); b.click(); const a = document.activeElement;
  return a.classList.contains('lvl') && a.getAttribute('aria-current') === 'true'; })()`);
report('focus stays on chosen level card', f1, '');
const f2 = await ev(`(() => { game.loadLevel(0); for (const [a,b] of [['D13','R1.a'],['R1.b','LED.anode'],['LED.cathode','GND']]) game.addWire(a,b);
  game.program.push('d13_high','wait500','d13_low','wait500'); game.power(); const n = document.getElementById('next'); n.focus(); n.click();
  const a = document.activeElement; return a.classList.contains('lvl') && a.getAttribute('aria-current') === 'true'; })()`);
report('focus lands on new level after Next', f2, '');
ws.close(); chrome.kill();
