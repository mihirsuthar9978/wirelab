// All Three.js code: scene, parts, wires, picking, effects. index.html drives it through createScene().
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------- small helpers ----------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, ...extra });
const metal = (color, roughness = 0.3) => mat(color, { metalness: 1, roughness });
const rbox = (w, h, d, m, r = Math.min(w, h, d) * 0.2) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m);
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, seg = 24) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
function at(o, x, y, z) { o.position.set(x, y, z); return o; }
function label(text, cls, y) {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  const o = new CSS2DObject(el);
  o.position.y = y;
  return o;
}
function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function woodTexture() {
  return canvasTexture(1024, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#5a3a22');
    grad.addColorStop(1, '#4a2f1b');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // Long wavy grain lines, plus a few darker knots of tone.
    for (let i = 0; i < 260; i++) {
      const y0 = Math.random() * h, amp = 2 + Math.random() * 6, f = 0.004 + Math.random() * 0.01, ph = Math.random() * 6;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '30,16,6' : '120,80,45'},${0.08 + Math.random() * 0.18})`;
      g.lineWidth = 0.6 + Math.random() * 2.2;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * f + ph) * amp);
      g.stroke();
    }
    // Planks.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < h; y += h / 4) g.fillRect(0, y, w, 2);
  }, [3, 3]);
}

const BOARD = { x: -3.5, w: 6, d: 3.5 };
const HEADER = ['5V', 'GND', 'D2', 'D7', 'D8', 'D9', 'D13'];
const headerX = (i) => -5.9 + i * 0.8;

function pcbTexture() {
  const W = 1536, H = 896;
  const px = (x) => ((x - (BOARD.x - BOARD.w / 2)) / BOARD.w) * W; // world x → canvas x
  const pz = (z) => ((z + BOARD.d / 2) / BOARD.d) * H; //            world z → canvas y
  return canvasTexture(W, H, (g) => {
    g.fillStyle = '#0d5a2c';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4000; i++) { // solder-mask speckle
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
      g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    // Copper traces under the mask: chip → each header pin.
    g.strokeStyle = '#1c7a3f';
    g.lineWidth = 9;
    g.lineCap = g.lineJoin = 'round';
    HEADER.forEach((_, i) => {
      const x = px(headerX(i)), cx = px(-4.1 + i * 0.2);
      g.beginPath();
      g.moveTo(cx, pz(0.45));
      g.lineTo(cx, pz(0.7 + (i % 3) * 0.08));
      g.lineTo(x, pz(0.95));
      g.lineTo(x, pz(1.3));
      g.stroke();
    });
    g.lineWidth = 14;
    g.beginPath(); g.moveTo(px(-5.7), pz(0.15)); g.lineTo(px(-4.9), pz(0.15)); g.lineTo(px(-4.45), pz(-0.3)); g.stroke();
    // Mounting holes.
    for (const [x, z] of [[-6.25, -1.5], [-0.75, -1.5], [-6.25, 1.5], [-0.75, 1.5]]) {
      g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(px(x), pz(z), 26, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(px(x), pz(z), 15, 0, 7); g.fill();
    }
    // Silkscreen.
    g.fillStyle = '#e8efe9';
    g.strokeStyle = '#e8efe9';
    g.lineWidth = 3;
    g.font = 'bold 44px system-ui, sans-serif';
    g.fillText('REPAIR BENCH', px(-6.1), pz(-1.05));
    g.font = '28px system-ui, sans-serif';
    g.fillText('DEV BOARD  rev B', px(-6.1), pz(-0.8));
    g.font = 'bold 30px system-ui, sans-serif';
    g.textAlign = 'center';
    HEADER.forEach((id, i) => g.fillText(id, px(headerX(i)), pz(1.66)));
    g.strokeRect(px(-6.2), pz(1.08), px(-0.8) - px(-6.2), pz(1.52) - pz(1.08));
    g.strokeRect(px(-4.45), pz(-1.35), px(-2.55) - px(-4.45), pz(0.55) - pz(-1.35));
  });
}

function chipTexture() {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#151515';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#8a8a8a';
    g.font = 'bold 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('RB-MCU', 128, 120);
    g.font = '22px system-ui, sans-serif';
    g.fillText('16 MHz · 2026', 128, 158);
    g.beginPath(); g.arc(36, 36, 12, 0, 7); g.fill();
  });
}

// ---------- scene ----------
export function createScene(view, { onWiresChanged, onStatus }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  view.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  view.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f16);
  scene.fog = new THREE.Fog(0x0b0f16, 16, 34);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(-1.2, 8.5, 10.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-1.2, 0, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minDistance = 4;
  controls.maxDistance = 22;

  // Desk lamp key light, cool fill, faint ambient.
  const lamp = new THREE.SpotLight(0xffe0b5, 130, 0, 0.75, 0.65, 2);
  lamp.position.set(-3, 10, 5);
  lamp.target.position.set(-1, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 4;
  lamp.shadow.camera.near = 3;
  lamp.shadow.camera.far = 25;
  scene.add(lamp, lamp.target);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.35);
  fill.position.set(8, 6, -6);
  scene.add(fill, new THREE.AmbientLight(0xffffff, 0.08));

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let high = true;

  const desk = new THREE.Mesh(new THREE.PlaneGeometry(44, 30), mat(0xffffff, { map: woodTexture(), roughness: 0.72 }));
  desk.rotation.x = -Math.PI / 2;
  desk.receiveShadow = true;
  scene.add(desk);

  const board = at(rbox(BOARD.w, 0.16, BOARD.d, new THREE.MeshPhysicalMaterial({
    map: pcbTexture(), roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.25,
  }), 0.06), BOARD.x, 0.09, 0);
  scene.add(board);
  const chip = at(rbox(1.6, 0.14, 1.6, mat(0xffffff, { map: chipTexture(), roughness: 0.45 }), 0.03), -3.5, 0.24, -0.4);
  scene.add(chip);
  const legM = metal(0xc8c8c8, 0.35);
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    scene.add(at(box(0.08, 0.04, 0.22, legM), -4.1 + i * 0.17, 0.19, -0.4 + s * 0.88));
    scene.add(at(box(0.22, 0.04, 0.08, legM), -3.5 + s * 0.88, 0.19, -1 + i * 0.17));
  }
  // Board furniture: USB socket, crystal, caps, power LED.
  scene.add(at(rbox(0.9, 0.4, 0.75, metal(0x9da1a8, 0.35), 0.05), -6.15, 0.37, 0.15));
  scene.add(at(rbox(0.45, 0.16, 0.18, metal(0xd0d0d0, 0.2), 0.06), -2.35, 0.24, -0.9));
  for (const [x, z] of [[-2.3, 0.3], [-2.3, 0.55], [-4.7, 0.3]]) scene.add(at(rbox(0.16, 0.1, 0.09, mat(0xb98a4e, { roughness: 0.5 }), 0.02), x, 0.22, z));
  scene.add(at(rbox(0.14, 0.08, 0.1, mat(0x22ff66, { emissive: 0x22ff66, emissiveIntensity: 2.5 }), 0.02), -1.1, 0.21, -1.35));
  // Black header strip; the gold posts on it are the clickable pins.
  scene.add(at(rbox(5.4, 0.24, 0.34, mat(0x111111, { roughness: 0.6 }), 0.04), -3.5, 0.29, 1.3));

  let pinMeshes = [];
  const goldM = () => metal(0xe2b24f, 0.22);
  function addPin(id, parent, x, y, z, text, m = metal(0xbfc3c8, 0.25), geo = new THREE.SphereGeometry(0.11, 20, 14)) {
    const p = at(new THREE.Mesh(geo, m), x, y, z);
    p.userData.pin = id;
    p.add(label(text, 'pin', 0.32));
    parent.add(p);
    pinMeshes.push(p);
  }
  HEADER.forEach((id, i) => addPin(id, scene, headerX(i), 0.5, 1.3, id, goldM(), new THREE.BoxGeometry(0.2, 0.2, 0.2)));
  const boardPins = [...pinMeshes];

  const fx = { hand: at(rbox(0.5, 0.7, 0.3, mat(0xe0b08a, { roughness: 0.6 }), 0.12), 1.5, 0.6, 4) };
  fx.hand.visible = false;
  scene.add(fx.hand);
  const partsGroup = new THREE.Group();
  scene.add(partsGroup);

  const BUILD = {
    R1(g) {
      g.position.set(0.8, 0, -1.2);
      g.add(at(cyl(0.02, 0.02, 1.6, metal(0x999999)), 0, 0.3, 0).rotateZ(Math.PI / 2));
      g.add(at(cyl(0.14, 0.14, 0.9, mat(0xd9c49a)), 0, 0.3, 0).rotateZ(Math.PI / 2));
      [[-0.2, 0xcc2222], [0, 0xcc2222], [0.2, 0x6b3e1f]].forEach(([x, c]) =>
        g.add(at(cyl(0.147, 0.147, 0.06, mat(c)), x, 0.3, 0).rotateZ(Math.PI / 2)));
      g.add(label('R1 220Ω', 'part', 0.8));
      addPin('R1.a', g, -0.8, 0.3, 0, 'a');
      addPin('R1.b', g, 0.8, 0.3, 0, 'b');
    },
    LED(g) {
      g.position.set(2.8, 0, -1.2);
      g.add(at(cyl(0.025, 0.025, 0.6, metal(0x999999)), -0.25, 0.3, 0), at(cyl(0.025, 0.025, 0.45, metal(0x999999)), 0.25, 0.25, 0));
      fx.ledMat = mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 0, transparent: true, opacity: 0.9 });
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.35, 20), fx.ledMat), 0, 0.72, 0));
      g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12), fx.ledMat), 0, 0.9, 0));
      fx.ledLight = at(new THREE.PointLight(0xff3030, 0, 5), 0, 1, 0);
      g.add(fx.ledLight);
      g.add(label('LED (long leg = +)', 'part', 1.4));
      addPin('LED.anode', g, -0.25, 0.05, 0, '+');
      addPin('LED.cathode', g, 0.25, 0.05, 0, '−');
    },
    BTN(g) {
      g.position.set(1.2, 0, 1.3);
      const base = at(box(0.7, 0.25, 0.7, mat(0x222222)), 0, 0.125, 0);
      const cap = at(cyl(0.18, 0.18, 0.15, mat(0xdd3333)), 0, 0.32, 0);
      base.userData.button = cap.userData.button = true;
      fx.buttonParts = [base, cap];
      g.add(base, cap, label('BUTTON (hold me)', 'part', 0.7));
      addPin('BTN.a', g, -0.55, 0.12, 0, 'a');
      addPin('BTN.b', g, 0.55, 0.12, 0, 'b');
    },
    US(g) {
      g.position.set(1.5, 0, -1);
      g.add(at(box(2.2, 0.9, 0.15, mat(0x1565c0)), 0, 0.55, 0));
      [-0.45, 0.45].forEach((x) => g.add(at(cyl(0.25, 0.25, 0.3, metal(0xcccccc)), x, 0.6, 0.15).rotateX(Math.PI / 2)));
      g.add(label('DISTANCE SENSOR', 'part', 1.3));
      [['vcc', 'VCC'], ['trig', 'TRIG'], ['echo', 'ECHO'], ['gnd', 'GND']].forEach(([p, t], i) =>
        addPin(`US.${p}`, g, -0.75 + i * 0.5, 0.1, 0.35, t));
    },
    SV(g) {
      g.position.set(1.5, 0, 1.6);
      g.add(at(box(1.1, 0.6, 0.55, mat(0x333a44)), 0, 0.3, 0));
      fx.horn = at(box(0.8, 0.06, 0.15, mat(0xffffff)), 0.2, 0.65, 0);
      g.add(fx.horn, label('SERVO', 'part', 1));
      [['sig', 'SIG'], ['vcc', 'VCC'], ['gnd', 'GND']].forEach(([p, t], i) =>
        addPin(`SV.${p}`, g, -0.55 + i * 0.55, 0.1, -0.45, t));
      g.add(at(box(0.2, 1, 0.2, mat(0x777777)), 2.1, 0.5, 0));
      fx.gate = at(new THREE.Group(), 2.1, 0.9, 0);
      fx.gate.add(at(box(2.4, 0.15, 0.15, mat(0xffcc00)), 1.2, 0, 0));
      g.add(fx.gate, label('GATE', 'part', 1.4).translateX(3.1));
    },
  };

  // ---------- wires ----------
  let wires = []; // { pins: [a, b], mesh }
  const WIRE_COLORS = [0x2e86de, 0x27ae60, 0xe67e22, 0x8e44ad, 0x16a085, 0xf1c40f];
  let colorI = 0;
  const pinPos = (id) => pinMeshes.find((m) => m.userData.pin === id).getWorldPosition(new THREE.Vector3());

  function addWire(a, b) {
    if (a === b || wires.some((w) => w.pins.includes(a) && w.pins.includes(b))) return;
    const p = pinPos(a), q = pinPos(b);
    const lift = 0.6 + p.distanceTo(q) * 0.15;
    const curve = new THREE.CatmullRomCurve3([
      p, p.clone().setY(p.y + lift * 0.6), p.clone().lerp(q, 0.5).setY(Math.max(p.y, q.y) + lift), q.clone().setY(q.y + lift * 0.6), q,
    ]);
    const color = [a, b].includes('5V') ? 0xe74c3c : [a, b].includes('GND') ? 0x222222 : WIRE_COLORS[colorI++ % WIRE_COLORS.length];
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 8, false), mat(color, { roughness: 0.55 }));
    mesh.castShadow = true;
    mesh.userData.wire = true;
    scene.add(mesh);
    wires.push({ pins: [a, b], mesh });
    onWiresChanged();
  }
  function removeWire(w) {
    scene.remove(w.mesh);
    w.mesh.geometry.dispose();
    wires = wires.filter((x) => x !== w);
    onWiresChanged();
  }
  function clearWires() { [...wires].forEach(removeWire); }

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt = null, selected = null, buttonHeld = false;
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects([...pinMeshes, ...wires.map((w) => w.mesh), ...(fx.buttonParts ?? [])], false)[0];
  }
  function select(m) {
    selected?.material.emissive.setHex(0);
    selected = m;
    m?.material.emissive.setHex(0x886600);
    onStatus(m ? `Wire from ${m.userData.pin} — now click another pin (Esc to cancel).` : null);
  }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downAt = [e.clientX, e.clientY];
    if (pick(e)?.object.userData.button) { buttonHeld = true; controls.enabled = false; }
  });
  addEventListener('pointerup', (e) => {
    buttonHeld = false;
    controls.enabled = true;
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 5 || e.target !== renderer.domElement) return;
    const o = pick(e)?.object;
    if (o?.userData.pin) {
      if (!selected) return select(o);
      const a = selected.userData.pin;
      select(null);
      addWire(a, o.userData.pin);
    } else if (o?.userData.wire) {
      removeWire(wires.find((w) => w.mesh === o));
    } else if (!o?.userData.button) {
      select(null);
    }
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    renderer.domElement.style.cursor = pick(e) ? 'pointer' : '';
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') select(null); });

  // ---------- effects ----------
  let effect = null, t0 = 0, smoke = [];
  function setLed(v) { fx.ledMat.emissiveIntensity = v * 2; fx.ledLight.intensity = v * 8; }
  function resetEffects() {
    effect = null;
    if (fx.ledMat) { fx.ledMat.color.setHex(0xff2020); setLed(0); }
    if (fx.gate) { fx.gate.rotation.z = 0; fx.horn.rotation.y = 0; }
    fx.hand.visible = false;
    board.material.emissive.setHex(0);
    smoke.forEach((s) => scene.remove(s));
    smoke = [];
  }
  function playEffect(name) {
    resetEffects();
    effect = name;
    t0 = performance.now();
    if (name === 'led-burnt') {
      const p = new THREE.Vector3(2.8, 1, -1.2);
      smoke = Array.from({ length: 6 }, (_, i) =>
        at(new THREE.Mesh(new THREE.SphereGeometry(0.15 + i * 0.03, 12, 8), mat(0x888888, { transparent: true, opacity: 0.6 })),
          p.x + (Math.random() - 0.5) * 0.3, p.y + i * 0.15, p.z));
      smoke.forEach((s) => scene.add(s));
    }
  }
  function tickEffect() {
    const t = performance.now() - t0;
    const slideHand = () => { fx.hand.visible = true; fx.hand.position.z = 4 - Math.min(t / 1000, 1) * 3.8; };
    switch (effect) {
      case 'led-blink': setLed(Math.floor(t / 500) % 2 === 0 ? 1 : 0); break;
      case 'led-on-press': setLed(buttonHeld ? 1 : 0); break;
      case 'led-burnt':
        if (t < 250) setLed(3); else { setLed(0); fx.ledMat.color.setHex(0x222222); }
        smoke.forEach((s) => { s.position.y += 0.01; s.material.opacity = Math.max(0, 0.6 - t / 4000); });
        break;
      case 'gate-open': {
        slideHand();
        const k = Math.min(Math.max((t - 1000) / 700, 0), 1);
        fx.gate.rotation.z = k * Math.PI / 2;
        fx.horn.rotation.y = k * Math.PI / 2;
        break;
      }
      case 'gate-stuck':
        slideHand();
        fx.gate.rotation.z = t > 1000 && t < 2200 ? 0.12 * Math.abs(Math.sin(t / 60)) : 0;
        break;
      case 'short':
        board.material.emissive.setHex(0xff0000);
        board.material.emissiveIntensity = t < 1500 ? Math.floor(t / 150) % 2 : 0;
        break;
    }
  }

  // ---------- parts, quality, loop ----------
  function loadParts(ids) {
    clearWires();
    select(null);
    // CSS2D labels only leave the DOM when removed themselves, not with their parent.
    const lbls = [];
    partsGroup.traverse((o) => o.isCSS2DObject && lbls.push(o));
    lbls.forEach((o) => o.removeFromParent());
    partsGroup.clear();
    for (const k of Object.keys(fx)) if (k !== 'hand') delete fx[k];
    pinMeshes = [...boardPins];
    for (const id of ids) {
      const g = new THREE.Group();
      BUILD[id](g);
      partsGroup.add(g);
    }
    shadows();
    scene.updateMatrixWorld();
    resetEffects();
  }
  function shadows() {
    scene.traverse((o) => { if (o.isMesh && o !== desk) o.castShadow = o.receiveShadow = true; });
  }
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    renderer.setPixelRatio(high ? Math.min(devicePixelRatio, 2) : 1);
    renderer.setSize(w, h);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function setQuality(q) {
    high = q === 'high';
    renderer.shadowMap.enabled = high;
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }
  addEventListener('resize', resize);
  resize();
  shadows();
  renderer.setAnimationLoop(() => {
    tickEffect();
    controls.update();
    if (high) composer.render(); else renderer.render(scene, camera);
    labels.render(scene, camera);
  });

  return {
    loadParts, addWire, clearWires, playEffect, resetEffects, setQuality, pinPos, camera, THREE,
    wirePins: () => wires.map((w) => w.pins),
    get wires() { return wires; },
  };
}
