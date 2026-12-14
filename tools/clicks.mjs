// Real mouse clicks: pin → pin adds a wire, click on the wire removes it, button hold lights the LED on level 2.
import { spawn } from 'node:child_process';
const OUT = process.argv[2];
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--remote-debugging-port=9334', '--window-size=1280,800', `--user-data-dir=${OUT}/prof2`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2000);
const [tab] = (await (await fetch('http://127.0.0.1:9334/json/list')).json()).filter((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waits = {};
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id) waits[d.id]?.(d); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waits[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;
const toScreen = (v3) => `(() => { const v = ${v3}.project(game.camera); const r = document.querySelector('#view canvas').getBoundingClientRect();
  return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; })()`;
const mouse = async ([x, y], type) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const click = async (p) => { await mouse(p, 'mousePressed'); await mouse(p, 'mouseReleased'); await sleep(100); };
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' });
await sleep(4000);
await click(await ev(toScreen(`game.pinPos('D13')`)));
const d13 = await ev(toScreen(`game.pinPos('D13')`));
await mouse([d13[0] + 3, d13[1] + 2], 'mouseMoved'); await sleep(150);
console.log('hover tag:', await ev(`(() => { const t = document.querySelector('.hovertag'); return t.hidden ? 'hidden' : t.textContent; })()`));
console.log('status after first click:', await ev(`document.getElementById('status').textContent`));
const r1a = await ev(toScreen(`game.pinPos('R1.a')`));
await mouse(d13, 'mouseMoved'); await sleep(100);
const onSel = await ev(`game.pinGlow('D13')`);
await mouse(r1a, 'mouseMoved'); await sleep(100);
const hov = await ev(`game.pinGlow('R1.a')`), selKept = await ev(`game.pinGlow('D13')`);
await mouse([20, 500], 'mouseMoved'); await sleep(100);
console.log('glow: selected+hovered', onSel.toString(16), '| hovered other', hov.toString(16), '| selected kept', selKept.toString(16),
  '| after leaving', (await ev(`game.pinGlow('R1.a')`)).toString(16), (await ev(`game.pinGlow('D13')`)).toString(16));
await click(await ev(toScreen(`game.pinPos('R1.a')`)));
console.log('wires after pin→pin:', await ev(`JSON.stringify(game.wires.map(w => w.pins))`));
await click(await ev(toScreen(`game.wires[0].mesh.geometry.parameters.path.getPoint(0.5)`)));
console.log('wires after clicking the wire:', await ev(`game.wires.length`));
// Level 2: solve, power, then hold the button with the mouse.
await ev(`(() => { game.loadLevel(1); for (const [a,b] of [['D13','R1.a'],['R1.b','LED.anode'],['LED.cathode','GND'],['D2','BTN.a'],['BTN.b','GND']]) game.addWire(a,b);
  game.program.push('d2_pullup','if_low'); game.renderProgram(); game.power(); })()`);
const btn = await ev(toScreen(`new game.THREE.Vector3(1.2, 0.32, 1.3)`));
await sleep(200);
await mouse(btn, 'mousePressed'); await sleep(300);
await send('Page.captureScreenshot').then((r) => import('node:fs').then((fs) => fs.writeFileSync(`${OUT}/l2-held.png`, Buffer.from(r.result.data, 'base64'))));
await mouse(btn, 'mouseReleased'); await sleep(300);
await send('Page.captureScreenshot').then((r) => import('node:fs').then((fs) => fs.writeFileSync(`${OUT}/l2-released.png`, Buffer.from(r.result.data, 'base64'))));
ws.close(); chrome.kill();
