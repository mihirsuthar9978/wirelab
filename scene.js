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
function dispose(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
  });
}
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
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillText('INDUS WIRELAB', px(-5.4), pz(-1.05));
    g.font = '28px system-ui, sans-serif';
    g.fillText('DEV BOARD  rev B', px(-5.4), pz(-0.8));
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
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.45, 1.4);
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
  scene.add(at(rbox(0.45, 0.16, 0.18, metal(0xd0d0d0, 0.45), 0.06), -2.35, 0.24, -0.9));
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

  const tube = (pts, r, m) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 8), m);
  const lathe = (pts, m, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m);
  const leadM = metal(0xc9ccd1, 0.3);

  const BUILD = {
    R1(g) {
      g.position.set(0.8, 0, -1.2);
      // Dog-bone body along x, colour bands 220 Ω ±5 %: red red brown gold.
      const body = new THREE.Group();
      body.add(lathe([[0, -0.45], [0.1, -0.45], [0.15, -0.41], [0.158, -0.3], [0.12, -0.18], [0.12, 0.18], [0.158, 0.3], [0.15, 0.41], [0.1, 0.45], [0, 0.45]],
        mat(0xb59c74, { roughness: 0.7 })));
      [[-0.3, 0.161, mat(0xa81e18, { roughness: 0.5 })], [-0.1, 0.124, mat(0xa81e18, { roughness: 0.5 })],
        [0.07, 0.124, mat(0x5a3214, { roughness: 0.5 })], [0.3, 0.161, metal(0xd4a84b, 0.3)]].forEach(([y, r, m]) =>
        body.add(at(cyl(r, r, 0.07, m, 32), 0, y, 0)));
      body.rotation.z = -Math.PI / 2;
      body.position.y = 0.3;
      g.add(body);
      for (const s of [-1, 1]) g.add(tube([[s * 0.44, 0.3, 0], [s * 0.7, 0.3, 0], [s * 0.8, 0.22, 0], [s * 0.8, 0.0, 0]], 0.018, leadM));
      g.add(label('R1 · 220 Ω', 'part', 0.75));
      addPin('R1.a', g, -0.8, 0.3, 0, 'a');
      addPin('R1.b', g, 0.8, 0.3, 0, 'b');
    },
    LED(g) {
      g.position.set(2.8, 0, -1.2);
      fx.led = g;
      // Anode is the longer, bent leg; cathode side of the rim is flat.
      g.add(tube([[-0.1, 0.5, 0], [-0.1, 0.3, 0], [-0.25, 0.14, 0], [-0.25, 0.0, 0]], 0.018, leadM));
      g.add(tube([[0.1, 0.5, 0], [0.1, 0.25, 0], [0.25, 0.12, 0], [0.25, 0.02, 0]], 0.018, leadM));
      fx.ledMat = new THREE.MeshPhysicalMaterial({
        color: 0xff2a2a, roughness: 0.08, transmission: 0.55, thickness: 0.4, ior: 1.5, emissive: 0xff1a10, emissiveIntensity: 0,
      });
      const dome = [[0, 0.46], [0.26, 0.46], [0.26, 0.53], [0.22, 0.53], [0.22, 0.86]];
      for (let a = 1; a <= 12; a++) dome.push([0.22 * Math.cos((a / 12) * Math.PI / 2), 0.86 + 0.22 * Math.sin((a / 12) * Math.PI / 2)]);
      const bulb = lathe(dome, fx.ledMat);
      bulb.castShadow = false;
      g.add(bulb);
      g.add(at(box(0.08, 0.06, 0.08, metal(0x777777)), 0, 0.62, 0)); // the die, seen through the glass
      fx.ledLight = at(new THREE.PointLight(0xff3020, 0, 4, 2), 0, 0.85, 0);
      g.add(fx.ledLight);
      g.add(label('LED · long leg = +', 'part', 1.35));
      addPin('LED.anode', g, -0.25, 0.05, 0, '+');
      addPin('LED.cathode', g, 0.25, 0.05, 0, '−');
    },
    BTN(g) {
      g.position.set(1.2, 0, 1.3);
      const base = at(rbox(0.7, 0.25, 0.7, mat(0x1b1b1d, { roughness: 0.5 }), 0.05), 0, 0.125, 0);
      const plate = at(rbox(0.62, 0.03, 0.62, metal(0xb5b9bf, 0.3), 0.01), 0, 0.26, 0);
      fx.cap = at(cyl(0.2, 0.21, 0.14, mat(0xd8342c, { roughness: 0.35 }), 32), 0, 0.34, 0);
      base.userData.button = fx.cap.userData.button = true;
      fx.buttonParts = [base, fx.cap];
      g.add(base, plate, fx.cap, label('BUTTON · hold me', 'part', 0.75));
      for (const s of [-1, 1]) g.add(tube([[s * 0.3, 0.06, 0], [s * 0.55, 0.06, 0]], 0.02, leadM));
      addPin('BTN.a', g, -0.55, 0.12, 0, 'a');
      addPin('BTN.b', g, 0.55, 0.12, 0, 'b');
    },
    US(g) {
      g.position.set(1.5, 0, -1);
      fx.sensor = g;
      const face = canvasTexture(512, 210, (c, w, h) => {
        c.fillStyle = '#1d5fb8'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e8f0ff'; c.font = 'bold 20px system-ui, sans-serif'; c.textAlign = 'center';
        c.fillText('T', 105, 30); c.fillText('R', 407, 30);
        c.font = '18px system-ui, sans-serif';
        ['VCC', 'TRIG', 'ECHO', 'GND'].forEach((t, i) => c.fillText(t, 81 + i * 117, 196));
        c.fillText('ULTRASONIC · 2–400 cm', 256, 30);
      });
      g.add(at(rbox(2.2, 0.9, 0.06, mat(0xffffff, { map: face, roughness: 0.45 }), 0.02), 0, 0.6, 0));
      const grill = canvasTexture(128, 128, (c) => {
        c.fillStyle = '#3a3d42'; c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#9aa0a8';
        for (let x = 4; x < 128; x += 8) for (let y = 4; y < 128; y += 8) c.fillRect(x, y, 4, 4);
      });
      for (const x of [-0.5, 0.5]) {
        g.add(at(cyl(0.27, 0.27, 0.3, metal(0xc9cdd2, 0.35), 40), x, 0.62, 0.18).rotateX(Math.PI / 2));
        g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.23, 40), mat(0xffffff, { map: grill, roughness: 0.6 })), x, 0.62, 0.335));
      }
      g.add(at(rbox(2.0, 0.14, 0.14, mat(0x111111, { roughness: 0.6 }), 0.03), 0, 0.12, 0.08));
      for (let i = 0; i < 4; i++) g.add(at(box(0.04, 0.04, 0.26, metal(0xe2b24f, 0.25)), -0.75 + i * 0.5, 0.1, 0.24));
      g.add(label('DISTANCE SENSOR', 'part', 1.3));
      [['vcc', 'VCC'], ['trig', 'TRIG'], ['echo', 'ECHO'], ['gnd', 'GND']].forEach(([p, t], i) =>
        addPin(`US.${p}`, g, -0.75 + i * 0.5, 0.1, 0.35, t));
    },
    BZ(g) {
      g.position.set(1.5, 0, 1.4);
      // Passive piezo buzzer: black can with a sound hole, + marked on top.
      fx.buzzer = at(new THREE.Group(), 0, 0, 0);
      fx.buzzer.add(at(cyl(0.38, 0.38, 0.45, mat(0x141414, { roughness: 0.55 }), 40), 0, 0.3, 0));
      fx.buzzer.add(at(cyl(0.07, 0.07, 0.01, mat(0x000000), 20), 0, 0.53, 0));
      g.add(fx.buzzer);
      for (const x of [-0.12, 0.12]) g.add(tube([[x, 0.08, 0], [x * 2.5, 0.05, 0], [x * 3.5, 0.05, 0]], 0.018, leadM));
      // Sound rings, scaled and faded by the buzz effect.
      fx.rings = [0, 1, 2].map(() => {
        const r = at(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.02, 8, 48),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0 })), 0, 0.56, 0);
        r.rotation.x = Math.PI / 2;
        g.add(r);
        return r;
      });
      g.add(label('BUZZER · passive', 'part', 1.05));
      addPin('BZ.pos', g, -0.42, 0.05, 0, '+');
      addPin('BZ.neg', g, 0.42, 0.05, 0, '−');
    },
    SV(g) {
      g.position.set(1.5, 0, 1.6);
      const blue = mat(0x2346a8, { roughness: 0.45 });
      g.add(at(rbox(1.1, 0.6, 0.55, blue, 0.06), 0, 0.3, 0));
      g.add(at(rbox(1.5, 0.06, 0.55, blue, 0.02), 0, 0.44, 0));
      g.add(at(cyl(0.15, 0.15, 0.12, mat(0xd0d0d0, { roughness: 0.65 })), 0.25, 0.66, 0));
      fx.horn = at(new THREE.Group(), 0.25, 0.74, 0);
      fx.horn.add(at(rbox(0.8, 0.05, 0.16, mat(0xd9d9d9, { roughness: 0.65 }), 0.02), 0.3, 0, 0));
      g.add(fx.horn, label('SERVO', 'part', 1.05));
      // Three-core lead: signal orange, power red, ground brown.
      [0xf08a24, 0xd83a2e, 0x5b3a26].forEach((c, i) =>
        g.add(tube([[-0.3 + i * 0.08, 0.15, -0.28], [-0.4 + i * 0.25, 0.1, -0.38], [-0.55 + i * 0.55, 0.1, -0.45]], 0.025, mat(c, { roughness: 0.6 }))));
      [['sig', 'SIG'], ['vcc', 'VCC'], ['gnd', 'GND']].forEach(([p, t], i) =>
        addPin(`SV.${p}`, g, -0.55 + i * 0.55, 0.1, -0.45, t));
      // Barrier gate: grey post, striped boom.
      g.add(at(rbox(0.24, 1, 0.24, metal(0x8d939b, 0.45), 0.04), 2.1, 0.5, 0));
      const stripes = canvasTexture(512, 32, (c) => {
        for (let x = -32; x < 512; x += 64) {
          c.fillStyle = '#f5c400'; c.fillRect(x, 0, 32, 32);
          c.fillStyle = '#16181c'; c.fillRect(x + 32, 0, 32, 32);
        }
      });
      fx.gate = at(new THREE.Group(), 2.1, 0.92, 0);
      fx.gate.add(at(box(2.4, 0.14, 0.14, mat(0xffffff, { map: stripes, roughness: 0.4 })), 1.25, 0, 0));
      fx.gate.add(at(box(0.3, 0.2, 0.2, metal(0x55595f, 0.5)), -0.15, 0, 0));
      g.add(fx.gate, label('GATE', 'part', 1.45).translateX(3.1));
    },
  };

  // ---------- wires ----------
  let wires = []; // { pins: [a, b], mesh, parts }
  const WIRE_COLORS = [0x2f8cff, 0x2fbf71, 0xf08a24, 0x9b59d0, 0x18b8a6, 0xf2c230];
  let colorI = 0;
  const pinPos = (id) => pinMeshes.find((m) => m.userData.pin === id).getWorldPosition(new THREE.Vector3());

  function addWire(a, b) {
    if (a === b || wires.some((w) => w.pins.includes(a) && w.pins.includes(b))) return;
    const p = pinPos(a), q = pinPos(b);
    const lift = 0.6 + p.distanceTo(q) * 0.15;
    const top = (v) => v.clone().setY(v.y + 0.3); // cable leaves the top of the plug housing
    const curve = new THREE.CatmullRomCurve3([
      top(p), p.clone().setY(p.y + 0.3 + lift * 0.5), p.clone().lerp(q, 0.5).setY(Math.max(p.y, q.y) + 0.3 + lift),
      q.clone().setY(q.y + 0.3 + lift * 0.5), top(q),
    ]);
    const color = [a, b].includes('5V') ? 0xd83a2e : [a, b].includes('GND') ? 0x1c1c1f : WIRE_COLORS[colorI++ % WIRE_COLORS.length];
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.035, 10, false), mat(color, { roughness: 0.6 }));
    mesh.userData.wire = true;
    // Plug housings are not pickable, so a pin under a plug can still take another wire.
    const plugs = [p, q].map((v) => at(rbox(0.11, 0.28, 0.11, mat(0x141414, { roughness: 0.5 }), 0.02), v.x, v.y + 0.16, v.z));
    const parts = [mesh, ...plugs];
    parts.forEach((o) => { o.castShadow = o.receiveShadow = true; scene.add(o); });
    wires.push({ pins: [a, b], mesh, parts });
    updateTips();
    onWiresChanged();
  }
  function removeWire(w) {
    w.parts.forEach((o) => { scene.remove(o); dispose(o); });
    wires = wires.filter((x) => x !== w);
    updateTips();
    onWiresChanged();
  }
  function clearWires() { [...wires].forEach(removeWire); }

  // ---------- tips beside parts ----------
  // Each tip counts how many of its part's legs have a wire. It never says whether the wiring is right; Power does that.
  let tips = []; // { id, el }
  function updateTips() {
    const used = new Set(wires.flatMap((w) => w.pins));
    for (const { id, el } of tips) {
      const pins = pinMeshes.map((m) => m.userData.pin).filter((p) => p.startsWith(`${id}.`));
      const n = pins.filter((p) => used.has(p)).length;
      el.classList.toggle('wired', n === pins.length);
      el.lastChild.textContent = n === pins.length ? `✓ all ${n} legs wired` : `${n}/${pins.length} legs wired`;
    }
  }
  function addTip(id, g, text) {
    const el = document.createElement('div');
    el.className = 'tip';
    el.append(Object.assign(document.createElement('span'), { textContent: text }), document.createElement('b'));
    const o = new CSS2DObject(el);
    o.position.y = new THREE.Box3().setFromObject(g).max.y - g.position.y + 0.95;
    g.add(o);
    tips.push({ id, el });
  }

  // ---------- picking and hover ----------
  const ROLE = {
    '5V': 'power', GND: 'ground', D2: 'digital in', D7: 'digital out', D8: 'digital in', D9: 'PWM out', D13: 'digital out',
    'R1.a': 'resistor end', 'R1.b': 'resistor end', 'LED.anode': 'LED + (long leg)', 'LED.cathode': 'LED − (short leg)',
    'BTN.a': 'button leg', 'BTN.b': 'button leg', 'US.vcc': 'sensor power', 'US.trig': 'trigger in', 'US.echo': 'echo out',
    'US.gnd': 'sensor ground', 'SV.sig': 'servo signal', 'SV.vcc': 'servo power', 'SV.gnd': 'servo ground',
    'BZ.pos': 'buzzer + (tone pin)', 'BZ.neg': 'buzzer −',
  };
  const tag = document.createElement('div');
  tag.className = 'hovertag';
  tag.hidden = true;
  view.appendChild(tag);
  const SELECT = 0x9a6a00, HOVER = 0x24507a;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt = null, selected = null, hovered = null, buttonHeld = false;
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...pinMeshes, ...wires.map((w) => w.mesh), ...(fx.buttonParts ?? [])], false)[0];
    if (e.pointerType !== 'touch' || hit?.object.userData.pin || hit?.object.userData.button) return hit;
    // Fingers are wider than pins: on touch, take the nearest pin within 28 px of the tap.
    let best = null, bestD = 28;
    for (const m of pinMeshes) {
      const v = m.getWorldPosition(new THREE.Vector3()).project(camera);
      const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - e.clientX, r.top + (1 - v.y) / 2 * r.height - e.clientY);
      if (d < bestD) { best = m; bestD = d; }
    }
    return best ? { object: best } : hit;
  }
  const glow = (m) => m.material.emissive.setHex(m === selected ? SELECT : m === hovered ? HOVER : 0);
  function select(m) {
    const old = selected;
    selected = m;
    if (old) glow(old);
    if (m) glow(m);
    onStatus(m ? `Wire from ${m.userData.pin} — now click another pin (Esc to cancel).` : null);
  }
  function hover(m, e) {
    if (m !== hovered) {
      const old = hovered;
      hovered = m;
      if (old?.userData.pin) glow(old);
      if (m?.userData.pin) glow(m);
    }
    tag.hidden = !m?.userData.pin;
    if (!tag.hidden) {
      const r = view.getBoundingClientRect();
      tag.textContent = `${m.userData.pin} · ${ROLE[m.userData.pin]}`;
      tag.style.left = `${e.clientX - r.left + 14}px`;
      tag.style.top = `${e.clientY - r.top + 14}px`;
    }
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
    if (moved > (e.pointerType === 'touch' ? 12 : 5) || e.target !== renderer.domElement) return;
    const o = pick(e)?.object;
    if (e.pointerType === 'touch') hover(o?.userData.pin ? o : null, e); // no hover on touch: show the pin's tag on tap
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
    const o = pick(e)?.object ?? null;
    renderer.domElement.style.cursor = o ? 'pointer' : '';
    hover(o, e);
  });
  // Touch fires pointerleave right after every tap, which would hide the tag the tap just showed.
  renderer.domElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hover(null); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') select(null); });
  // A hold can end without a pointerup (alt-tab, touch cancel).
  const release = () => { buttonHeld = false; controls.enabled = true; downAt = null; };
  addEventListener('blur', release);
  addEventListener('pointercancel', release);

  // ---------- effects ----------
  const puff = canvasTexture(128, 128, (c) => {
    const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 128, 128);
  });
  let effect = null, t0 = 0, smoke = [], sparks = null, toggled = false, wasHeld = false;
  function setLed(v) { fx.ledMat.emissiveIntensity = v * 6; fx.ledLight.intensity = v * 6; }
  function resetEffects() {
    effect = null;
    toggled = wasHeld = false;
    if (fx.ledMat) { fx.ledMat.color.setHex(0xff2a2a); fx.ledMat.transmission = 0.55; setLed(0); }
    if (fx.gate) { fx.gate.rotation.z = 0; fx.horn.rotation.y = 0; }
    fx.rings?.forEach((r) => { r.material.opacity = 0; });
    if (fx.buzzer) fx.buzzer.position.x = 0;
    fx.hand.visible = false;
    board.material.emissive.setHex(0);
    smoke.forEach((s) => { scene.remove(s); s.material.dispose(); });
    smoke = [];
    if (sparks) { scene.remove(sparks); dispose(sparks); sparks = null; }
  }
  function playEffect(name) {
    resetEffects();
    effect = name;
    t0 = performance.now();
    if (name === 'led-burnt') {
      smoke = Array.from({ length: 12 }, (_, i) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0x3c3c3c, transparent: true, depthWrite: false, opacity: 0 }));
        s.userData = { delay: i * 0.16, seed: Math.random() * 6 };
        scene.add(s);
        return s;
      });
    }
    if (name === 'short') {
      const n = 30, pos = new Float32Array(n * 3);
      sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
        size: 0.18, color: new THREE.Color(6, 3.5, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sparks.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      sparks.userData.vel = Array.from({ length: n }, () => {
        const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
        return [Math.cos(a) * s, 2.5 + Math.random() * 3, Math.sin(a) * s];
      });
      scene.add(sparks);
    }
  }
  function tickEffect() {
    const t = performance.now() - t0, ts = t / 1000;
    // The hand is what the distance sensor sees, so it only appears in front of one.
    const slideHand = () => { if (fx.sensor) { fx.hand.visible = true; fx.hand.position.z = 4 - Math.min(t / 1000, 1) * 3.8; } };
    const swing = (e) => { fx.gate.rotation.z = e * Math.PI / 2; fx.horn.rotation.y = e * Math.PI / 2; };
    // Step the gate toward open or shut a little each frame, like a real servo.
    const ease = (open) => swing(THREE.MathUtils.clamp(fx.gate.rotation.z / (Math.PI / 2) + (open ? 0.06 : -0.06), 0, 1));
    if (fx.cap) fx.cap.position.y = buttonHeld ? 0.3 : 0.34;
    switch (effect) {
      case 'led-blink': setLed(Math.floor(t / 500) % 2 === 0 ? 1 : 0); break;
      case 'led-on-press': setLed(buttonHeld ? 1 : 0); break;
      case 'led-toggle':
        if (buttonHeld && !wasHeld) toggled = !toggled;
        wasHeld = buttonHeld;
        setLed(toggled ? 1 : 0);
        break;
      case 'led-on-close': slideHand(); setLed(t > 1000 ? 1 : 0); break;
      case 'gate-on-press': ease(buttonHeld); break;
      case 'gate-sweep': ease(Math.floor(t / 1000) % 2 === 0); break;
      case 'gate-toggle':
        if (buttonHeld && !wasHeld) toggled = !toggled;
        wasHeld = buttonHeld;
        ease(toggled);
        break;
      case 'buzz-on-close':
        slideHand();
        if (t < 1000) break;
        // Beep 200 ms on, 200 ms off: rings spread while on, the can shivers.
        fx.buzzer.position.x = Math.floor(t / 200) % 2 === 0 ? Math.sin(t) * 0.015 : 0;
        fx.rings.forEach((r, i) => {
          const k = ((t / 600) + i / 3) % 1;
          r.scale.setScalar(1 + k * 1.6);
          r.material.opacity = (1 - k) * 0.8;
        });
        break;
      case 'led-burnt':
        if (t < 250) setLed(3);
        else { setLed(0); fx.ledMat.color.setHex(0x3a1a10); fx.ledMat.transmission = 0; }
        smoke.forEach((s) => {
          const age = ts - s.userData.delay;
          if (age < 0) return;
          const { x, z } = fx.led.position;
          s.position.set(x + Math.sin(age * 2 + s.userData.seed) * 0.15 * age, 1.15 + age * 0.55, z + Math.cos(age * 1.5 + s.userData.seed) * 0.1 * age);
          s.scale.setScalar(0.45 + age * 0.8);
          s.material.opacity = Math.max(0, 0.8 * (1 - age / 2.8));
        });
        break;
      case 'gate-open': {
        slideHand();
        const k = Math.min(Math.max((t - 1000) / 700, 0), 1);
        const e = k * k * (3 - 2 * k); // ease in-out
        swing(e);
        break;
      }
      case 'gate-stuck':
        slideHand();
        fx.gate.rotation.z = t > 1000 && t < 2200 ? 0.12 * Math.abs(Math.sin(t / 60)) : 0;
        break;
      case 'short': {
        board.material.emissive.setHex(0xff1a00);
        board.material.emissiveIntensity = t < 1500 ? (Math.floor(t / 150) % 2) * 0.6 : 0;
        if (sparks) {
          const pos = sparks.geometry.attributes.position;
          sparks.userData.vel.forEach(([vx, vy, vz], i) =>
            pos.setXYZ(i, -3.5 + vx * ts, 0.55 + vy * ts - 4.9 * ts * ts, 1.3 + vz * ts));
          pos.needsUpdate = true;
          sparks.material.opacity = Math.max(0, 1 - ts / 1.2);
        }
        break;
      }
    }
  }

  // ---------- parts, quality, loop ----------
  // place: optional { partId: [x, z] } so a level can move a part out of another's way.
  function loadParts(ids, place = {}, tipText = {}) {
    clearWires();
    select(null);
    // CSS2D labels only leave the DOM when removed themselves, not with their parent.
    const lbls = [];
    partsGroup.traverse((o) => o.isCSS2DObject && lbls.push(o));
    lbls.forEach((o) => o.removeFromParent());
    dispose(partsGroup);
    partsGroup.clear();
    for (const k of Object.keys(fx)) if (k !== 'hand') delete fx[k];
    pinMeshes = [...boardPins];
    tips = [];
    for (const id of ids) {
      const g = new THREE.Group();
      BUILD[id](g);
      if (place[id]) g.position.set(place[id][0], 0, place[id][1]);
      partsGroup.add(g);
      g.updateMatrixWorld(true);
      if (tipText[id]) addTip(id, g, tipText[id]);
    }
    shadows();
    scene.updateMatrixWorld();
    resetEffects();
    updateTips();
    levelBox = new THREE.Box3().setFromObject(board).union(new THREE.Box3().setFromObject(partsGroup));
    frame();
  }
  // Centre the view on the board plus the level's parts, far enough back that their width fits this screen's shape.
  let levelBox = null, framedWidth = 0;
  function frame() {
    if (!levelBox) return;
    framedWidth = view.clientWidth;
    const halfW = levelBox.getSize(new THREE.Vector3()).x / 2 * 1.06;
    const tanHalfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const dist = Math.max(13.5, halfW / tanHalfH + 1);
    controls.maxDistance = Math.max(22, dist * 1.3);
    const off = camera.position.clone().sub(controls.target).setLength(dist);
    // Spend any leftover orbit/pan momentum first, or damping drifts the new framing.
    controls.enableDamping = false;
    controls.update();
    controls.target.set(levelBox.getCenter(new THREE.Vector3()).x, 0, 0);
    camera.position.copy(controls.target).add(off);
    controls.update();
    controls.enableDamping = true;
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
    // Reframe when the width changes (rotation, window resize), not when a phone's address bar only changes the height.
    if (w !== framedWidth) frame();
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
    debugCounts: () => ({ smoke: smoke.length, sparks: sparks ? 1 : 0, held: buttonHeld, ...renderer.info.memory }),
    partPins: () => pinMeshes.filter((m) => !boardPins.includes(m)).map((m) => m.userData.pin),
    pinGlow: (id) => pinMeshes.find((m) => m.userData.pin === id).material.emissive.getHex(),
    wirePins: () => wires.map((w) => w.pins),
    get wires() { return wires; },
  };
}
