// Drives the game in headless Chrome over CDP: solves each level, makes one mistake per level, screenshots.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const OUT = process.argv[2];
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--remote-debugging-port=9333', '--window-size=1280,800', `--user-data-dir=${OUT}/prof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2000);
const [tab] = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).filter((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waits = {}; const errors = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id) waits[d.id]?.(d);
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waits[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.result.value;
const shot = async (name) => writeFileSync(`${OUT}/${name}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));

await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' });
await sleep(4000);

const runs = [
  ['l1-ok', 0, [['D13', 'R1.a'], ['R1.b', 'LED.anode'], ['LED.cathode', 'GND']], ['d13_high', 'wait500', 'd13_low', 'wait500'], 300],
  ['l1-burnt', 0, [['D13', 'LED.anode'], ['LED.cathode', 'GND']], ['d13_high', 'wait500', 'd13_low', 'wait500'], 1200],
  ['l2-ok', 1, [['D13', 'R1.a'], ['R1.b', 'LED.anode'], ['LED.cathode', 'GND'], ['D2', 'BTN.a'], ['BTN.b', 'GND']], ['d2_pullup', 'if_low'], 300],
  ['l2-floating', 1, [['D13', 'R1.a'], ['R1.b', 'LED.anode'], ['LED.cathode', 'GND'], ['D2', 'BTN.a'], ['BTN.b', 'GND']], ['d2_input', 'if_low'], 300],
  ['l3-ok', 2, [['US.vcc', '5V'], ['US.gnd', 'GND'], ['US.trig', 'D7'], ['US.echo', 'D8'], ['SV.sig', 'D9'], ['SV.vcc', '5V'], ['SV.gnd', 'GND']], ['read_dist', 'if_close'], 2500],
  ['l3-swapped', 2, [['US.vcc', '5V'], ['US.gnd', 'GND'], ['US.trig', 'D8'], ['US.echo', 'D7'], ['SV.sig', 'D9'], ['SV.vcc', '5V'], ['SV.gnd', 'GND']], ['read_dist', 'if_close'], 1500],
  ['l3-short', 2, [['5V', 'GND']], [], 300],
];
for (const [name, lvl, wires, prog, wait] of runs) {
  const r = await ev(`(() => { game.loadLevel(${lvl}); for (const [a,b] of ${JSON.stringify(wires)}) game.addWire(a,b);
    game.program.push(...${JSON.stringify(prog)}); game.renderProgram(); const r = game.power();
    return { ...r, wires: game.wires.length, result: document.getElementById('result').textContent, next: !document.getElementById('next').hidden }; })()`);
  await sleep(wait);
  await shot(name);
  console.log(name, JSON.stringify(r));
}
// Rapid re-power: burnt then OK must leave no smoke or sparks behind (Review Focus 3).
console.log('leftovers after burnt→ok and short→ok:', await ev(`(() => { const out = [];
  game.loadLevel(0); for (const [a,b] of [['D13','LED.anode'],['LED.cathode','GND']]) game.addWire(a,b);
  game.program.push('d13_high','wait500','d13_low','wait500'); game.power();
  game.loadLevel(0); for (const [a,b] of [['D13','R1.a'],['R1.b','LED.anode'],['LED.cathode','GND']]) game.addWire(a,b);
  game.program.push('d13_high','wait500','d13_low','wait500'); game.power(); out.push(game.debugCounts());
  game.loadLevel(2); game.addWire('5V','GND'); game.power(); const during = game.debugCounts();
  game.loadLevel(2); out.push(game.debugCounts()); return JSON.stringify({ after: out, duringShort: during }); })()`));
// Level switching must not leave labels from earlier levels behind.
console.log('labels in DOM after level 3:', await ev(`document.querySelectorAll('.labels .part').length`));
console.log('errors:', JSON.stringify(errors));
ws.close(); chrome.kill();
