/* Antacid VR Material Lab — main app (v0.1 scene core) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initExtras, updateExtras } from './extras.js';
import { solvePose, clampCamera, camUI } from './camframe.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const CM = 0.01;
const S = {
  step: 0, done: {}, mode: 'guide', selected: null, selectedPart: null,
  explode: 0, labels: true, xray: false, hands: false, demo: false,
  started: false, paused: false, weight: 0, V: 0, pH: 1, temp: 25,
  bathHot: false, ppe: { goggles: false, gloves: false, coat: false },
  inspected: 0, calibrated: false, buretteFilled: false, recorded: false,
  calcDone: false, cleaned: false, chartMarks: [], flow: 0, drops: [], bubbles: null,
  simXR: false, vr: false, t: 0, events: [], stir: false, targetMass: 0.8, assayChosen: false, indicator: 'methyl', busy: false
};

const LAYOUT = {
  bench:          [0, 0, 0, 0],
  balance:        [-0.88, 0.90, 0.00, 0],
  stirrer:        [0.10, 0.90, 0.05, 0],
  beaker:         [0.10, 0.9490, 0.05, 0],
  burette_stand:  [0.335, 0.90, 0.02, 0],
  burette:        [0.335, 1.03, 0.060, 0],
  bath:           [-0.32, 0.90, -0.05, 0],
  ph_meter:       [0.560, 0.90, 0.13, 0],
  ph_electrode:   [0.712, 0.990, 0.116, 0],
  bottle_hcl:     [-0.70, 0.90, -0.30, 0],
  bottle_naoh:    [-0.60, 0.90, -0.30, 0],
  bottle_sample:  [-0.50, 0.90, -0.30, 0],
  dropper:        [-0.40, 0.90, -0.30, 0],
  wash_bottle:    [-0.30, 0.90, -0.30, 0],
  waste_beaker:   [0.905, 0.90, -0.285, 0],
  tube_rack:      [-1.02, 0.90, -0.30, 0],
  notebook:       [0.855, 0.90, 0.300, 0],
  goggles:        [0.995, 0.90, -0.300, 0],
  gloves:         [1.135, 0.90, -0.300, 0],
  weigh_paper:    [-0.105, 0.90, -0.30, 0],
  spatula:        [-1.12, 0.90, -0.05, 0],
  glass_rod:      [0.285, 0.90, -0.375, 0],
  thermometer:    [0.425, 0.90, -0.375, 0],
  flask:          [0.750, 0.90, 0.05, 0],
  powder_heap:    [-0.04, 0.902, -0.16, 0]
};
const GRAB = new Set(['goggles', 'gloves', 'bottle_hcl', 'bottle_naoh', 'dropper', 'wash_bottle',
  'beaker', 'flask', 'ph_electrode', 'weigh_paper', 'spatula', 'waste_beaker', 'stirrer',
  'notebook', 'thermometer', 'burette', 'tube_rack']);
const MODE_LABEL = { guide: '引导', practice: '练习', exam: '考核', free: '自由' };
const STEP_DEFS = [
  ['穿戴个人防护', '拿起护目镜与手套，靠近头部 / 手部自动佩戴。'],
  ['检查仪器与试剂', '检查天平水平泡；滴定管（酸式看旋塞、碱式看玻璃球）是否漏液；试剂标签与有效期。'],
  ['校准 pH 计', '用 pH 4.00 与 6.86 标准缓冲液两点校准，斜率应在 95%–105%。'],
  ['称量样品', '精密称取样品（0.1 mg 天平），读数记到 0.0001 g。'],
  ['加入人工胃液', '准确加入 100.0 mL 0.1000 mol/L HCl（模拟胃酸，pH ≈ 1.0）。'],
  ['37 °C 恒温水浴', '37 °C 保温 30 min 使抗酸剂反应完全（演示加速为 3 min）；取出煮沸 2 min 驱尽 CO₂ 后冷却。'],
  ['安装 pH 电极', '冷却至室温后插入电极，球泡浸入液面下 2–3 cm，等待读数稳定。'],
  ['滴定至终点', '用 0.1000 mol/L NaOH 经碱式滴定管回滴，甲基橙由红变橙即到终点，临近时逐滴（半滴）加入。'],
  ['记录终点体积', '视线与凹液面最低点相平，初读数与终读数都要读，估读到 0.01 mL。'],
  ['计算抗酸容量', '按每克样品消耗 HCl 的毫摩尔数（mmol/g）计算，平行测定取平均。'],
  ['清洗与废液处理', '清洗烧杯、电极与滴定管，废液倒入废液杯。']
];

const K = { nHCl: 10.0, cNaOH: 0.1, vHCl: 100.0, pKa: 4.0, ka: 1.585e-4, kw: 1e-14, endpoint: 3.5, mass: 0.8, cap: 8.8 };

/* ---------------- chemistry ---------------- */
function capFactor() { return S.bathHot ? 1.0 : 0.8; }
function react() { return clamp((S.temp - 25) / 12, 0, 1); }
function nAcid0() { return Math.max(0.02, K.nHCl - K.mass * K.cap * capFactor() * react()); }
function bufferTotal() { return 1.10 * K.mass * react(); }
function phAt(V) {
  const vt = K.vHCl / 1000 + V / 1000;
  const na = nAcid0() / 1000, nb = K.cNaOH * V / 1000, ct = bufferTotal() / 1000;
  const ka = K.ka, kw = K.kw;
  let lo = 1e-14, hi = 1.0;
  for (let i = 0; i < 56; i++) {
    const h = Math.sqrt(lo * hi);
    const f = h + nb / vt - na / vt - ct * ka / (ka + h) - kw / h;
    if (f > 0) hi = h; else lo = h;
  }
  return clamp(-Math.log10(Math.sqrt(lo * hi)), 0.3, 13.2);
}
function phFull(V) {
  const vt = K.vHCl / 1000 + V / 1000;
  const na = Math.max(0.02, K.nHCl - K.mass * K.cap) / 1000;
  const nb = K.cNaOH * V / 1000, ct = 1.10 * K.mass / 1000;
  const ka = K.ka, kw = K.kw;
  let lo = 1e-14, hi = 1.0;
  for (let i = 0; i < 56; i++) {
    const h = Math.sqrt(lo * hi);
    const f = h + nb / vt - na / vt - ct * ka / (ka + h) - kw / h;
    if (f > 0) hi = h; else lo = h;
  }
  return clamp(-Math.log10(Math.sqrt(lo * hi)), 0.3, 13.2);
}
function computeVend() {
  if (phAt(0) >= K.endpoint) return 0;
  if (phAt(50) < K.endpoint) return 50;
  let lo = 0, hi = 50;
  for (let i = 0; i < 42; i++) { const m = (lo + hi) / 2; if (phAt(m) < K.endpoint) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
function capacityAt(V) { return Math.max(0, (K.nHCl - K.cNaOH * V) / K.mass); }

/* ---------------- tween ---------------- */
const tweens = [];
function tween(dur, fn, ease) {
  const o = { t: 0, dur, fn, ease: ease || ((x) => x * x * (3 - 2 * x)), done: false };
  tweens.push(o);
  return o;
}
function tweenVec(vec, to, dur, onDone) {
  const from = vec.clone();
  const o = tween(dur, (t) => { vec.lerpVectors(from, to, t); });
  if (onDone) o.onDone = onDone;
  return o;
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const p = clamp(tw.t / tw.dur, 0, 1);
    tw.fn(tw.ease(p));
    if (p >= 1) { tweens.splice(i, 1); if (tw.onDone) tw.onDone(); }
  }
}

/* ---------------- renderer ---------------- */
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040a0e);
scene.fog = new THREE.Fog(0x040a0e, 4.5, 11);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.02, 60);
const camState = { theta: 0.02, phi: 0.24, radius: 3.1, target: new THREE.Vector3(0, 1.04, 0.02) };
camera.position.set(0.35, 1.62, 1.7);

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.28;

/* lights */
const key = new THREE.DirectionalLight(0xfff2e0, 1.1);
key.position.set(1.6, 3.4, 2.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -2.2; key.shadow.camera.right = 2.2;
key.shadow.camera.top = 2.2; key.shadow.camera.bottom = -1.2;
key.shadow.camera.near = 0.5; key.shadow.camera.far = 8;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.012;
scene.add(key);
const spot = new THREE.SpotLight(0xfff6e8, 8, 6, 0.85, 0.75, 1.5);
spot.position.set(-0.2, 2.85, 0.55);
spot.target.position.set(0, 1.0, 0);
spot.castShadow = false;
scene.add(spot, spot.target);
const rim = new THREE.PointLight(0x2bd6c2, 2.5, 5, 2);
rim.position.set(-1.4, 1.7, -1.6);
scene.add(rim);
const fill = new THREE.PointLight(0xffb454, 1.5, 4, 2);
fill.position.set(1.6, 1.9, 0.9);
scene.add(fill);
scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x0a1116, 0.28));

/* ---------------- room ---------------- */
function makeFloorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#101a20'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.02})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 1, 1);
  }
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5);
  t.anisotropy = 8;
  return t;
}
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12),
    new THREE.MeshStandardMaterial({ map: makeFloorTexture(), color: 0x8fa8b4, roughness: 0.32, metalness: 0.15 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x14222b, roughness: 0.78, metalness: 0.05 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.4), wallMat);
  back.position.set(0, 1.7, -2.35); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), wallMat);
  left.position.set(-3.8, 1.7, 0); left.rotation.y = Math.PI / 2; scene.add(left);
  const right = left.clone(); right.position.x = 3.8; right.rotation.y = -Math.PI / 2; scene.add(right);
  // tile band
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x233842, roughness: 0.35, metalness: 0.1 }));
  tile.position.set(0, 1.15, -2.34); scene.add(tile);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 6),
    new THREE.MeshStandardMaterial({ color: 0x060c10, roughness: 0.9 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.1; scene.add(ceil);
  // light strips
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xd8f7ff, toneMapped: false });
  for (let i = -1; i <= 1; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.10), stripMat);
    s.position.set(i * 1.55, 3.06, -0.35); scene.add(s);
  }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.4),
    new THREE.MeshBasicMaterial({ color: 0x0a2a33, transparent: true, opacity: 0.35, toneMapped: false }));
  glow.position.set(0, 1.6, -2.33); scene.add(glow);
  // wall screen
  const sc = document.createElement('canvas'); sc.width = 960; sc.height = 540;
  const sg = sc.getContext('2d');
  sg.fillStyle = '#061920'; sg.fillRect(0, 0, 960, 540);
  sg.strokeStyle = 'rgba(65,227,207,.18)'; sg.lineWidth = 1;
  for (let x = 0; x < 960; x += 60) { sg.beginPath(); sg.moveTo(x, 0); sg.lineTo(x, 540); sg.stroke(); }
  for (let y = 0; y < 540; y += 60) { sg.beginPath(); sg.moveTo(0, y); sg.lineTo(960, y); sg.stroke(); }
  sg.fillStyle = '#41e3cf'; sg.font = '600 28px "Microsoft YaHei"'; sg.fillText('抗酸容量测定', 8, 78);
  sg.fillStyle = 'rgba(180,230,240,.55)'; sg.font = '11px monospace'; sg.fillText('ANTACID CAPACITY', 10, 104);
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.87),
    new THREE.MeshBasicMaterial({ map: st, toneMapped: false }));
  screen.position.set(-0.55, 2.02, -2.30); scene.add(screen);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.98, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0b1a22, roughness: 0.4, metalness: 0.5 }));
  frame.position.set(-0.55, 2.02, -2.33); scene.add(frame);
  // cabinet and shelf silhouettes
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.85, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x1d2c34, roughness: 0.55 }));
  cab.position.set(2.15, 0.93, -2.12); cab.castShadow = true; scene.add(cab);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x2b3b44, roughness: 0.5 }));
  shelf.position.set(-2.55, 1.55, -2.12); scene.add(shelf);
  const glow2 = new THREE.PointLight(0x41e3cf, 1.2, 2.2, 2); glow2.position.set(-2.55, 1.7, -1.9); scene.add(glow2);
}
buildRoom();

const edgeMat = new THREE.LineBasicMaterial({ color: 0xa8f2ff, transparent: true, opacity: 0.22, depthWrite: false });
const glassFresnel = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(0xbfeefc) } },
  vertexShader: [
    'varying vec3 vN; varying vec3 vV;',
    'void main(){ vec4 wp = modelMatrix * vec4(position,1.0);',
    'vN = normalize(mat3(modelMatrix) * normal);',
    'vV = normalize(cameraPosition - wp.xyz);',
    'gl_Position = projectionMatrix * viewMatrix * wp; }'
  ].join('\n'),
  fragmentShader: [
    'varying vec3 vN; varying vec3 vV; uniform vec3 uColor;',
    'void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.5);',
    'gl_FragColor = vec4(uColor, f * 0.30); }'
  ].join('\n'),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});

/* ---------------- load kit ---------------- */
const roots = {};
const partsByItem = {};
let kitScene = null;

async function loadKit() {
  const b64 = $('kit').textContent.trim();
  let bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  let buf = bytes.buffer;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    buf = await new Response(stream).arrayBuffer();
  }
  const loader = new GLTFLoader();
  const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
  kitScene = gltf.scene;
  for (const root of [...kitScene.children]) {
    const aid = root.name;
    if (!LAYOUT[aid]) continue;
    const [x, y, z, ry] = LAYOUT[aid];
    root.position.set(x, y, z);
    root.rotation.y = ry;
    root.scale.setScalar(CM);
    root.userData.assetId = aid;
    partsByItem[aid] = [];
    try { root.userData.meta = JSON.parse(root.userData.dsh_asset || '{}'); } catch (e) { root.userData.meta = {}; }
    root.traverse((o) => {
      o.userData.root = root;
      if (o.userData.dsh_part) {
        try { o.userData.part = JSON.parse(o.userData.dsh_part); } catch (e) { o.userData.part = {}; }
        o.traverse((c) => { if (c.isMesh) c.userData.partNode = o; });
        partsByItem[aid].push(o);
      }
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const mat = o.material;
        if (mat) {
          mat.envMapIntensity = 0.55;
          if ('clearcoat' in mat) mat.clearcoat = 0;
          if ('anisotropy' in mat) mat.anisotropy = 0;
          if (mat.transmission > 0) { o.castShadow = false; o.renderOrder = 2; }
          if (mat.name === 'mat_epoxy_top') { mat.roughness = 0.72; mat.metalness = 0.0; mat.envMapIntensity = 0.08; }
          if (mat.name === 'mat_abs_white') { mat.envMapIntensity = 0.3; }
          if (mat.name === 'mat_borosilicate' || mat.name === 'mat_glass_xray' || mat.name === 'mat_amber_glass') {
            mat.thickness = 0.0015;
            mat.ior = 1.47;
            mat.roughness = 0.035;
            mat.transmission = 0.94;
            mat.envMapIntensity = 0.9;
            const eg = new THREE.EdgesGeometry(o.geometry, 38);
            const el = new THREE.LineSegments(eg, edgeMat);
            el.renderOrder = 4; o.add(el);
            const fr = new THREE.Mesh(o.geometry, glassFresnel);
            fr.renderOrder = 3; fr.raycast = () => {}; o.add(fr);
          }
        }
      }
    });
    scene.add(root);
    roots[aid] = root;
    root.updateMatrixWorld(true);
    // hide powder until weighing
    if (aid === 'powder_heap') root.visible = false;
  }
  rootFixups();
  detailUpgrades();
}

/* per-device dynamic screens and liquids */
const devices = {};
function partNode(item, partId) {
  return (partsByItem[item] || []).find((p) => p.userData.part && p.userData.part.part_id === partId) || null;
}
function partMesh(item, name) {
  const r = roots[item]; if (!r) return null;
  let found = null;
  r.traverse((o) => { if (o.name === name) found = o; });
  return found;
}
function bboxOf(obj) { return new THREE.Box3().setFromObject(obj); }

function makeLCD(wcm, hcm, draw, opts = {}) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = Math.round(512 * hcm / wcm);
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wcm, hcm), mat);
  const api = {
    mesh, cv, g, tex, wcm, hcm,
    draw(fn) { g.clearRect(0, 0, cv.width, cv.height); fn(g, cv.width, cv.height); tex.needsUpdate = true; }
  };
  api.draw(draw);
  return api;
}

function updatePhCable() {
  const cable = devices.phCable;
  if (!cable || !roots.ph_electrode) return;
  // 优先用机身背面的出线口标记与电极帽标记（新模型上的锚点）
  let a = devices.phPort ? devices.phPort.getWorldPosition(new THREE.Vector3()) : null;
  let b = devices.phCapPt ? devices.phCapPt.getWorldPosition(new THREE.Vector3()) : null;
  if (!a || !b) {
    const bnc = partNode('ph_meter', 'ph.bnc');
    const cap = partNode('ph_electrode', 'ph_el.cap');
    if (!bnc || !cap) return;
    const ab = bboxOf(bnc), cb = bboxOf(cap);
    if (!a) { a = ab.getCenter(new THREE.Vector3()); a.x = ab.min.x - 0.001; }
    if (!b) { b = cb.getCenter(new THREE.Vector3()); b.y = cb.max.y + 0.0015; }
  }
  if (devices.phCableLast && devices.phCableLast.distanceTo(b) < 0.0015) return;
  devices.phCableLast.copy(b);
  // 背面出线 → 向后上方绕一个弧 → 落到电极帽顶，全程贴着实体
  const p0 = a.clone();
  const back = a.clone().add(new THREE.Vector3(0.004, 0.016, -0.055));
  const peak = new THREE.Vector3(
    Math.min(a.x, b.x) - 0.010,
    Math.max(a.y, b.y) + 0.075,
    Math.min(a.z, b.z) - 0.070
  );
  const drop = b.clone().add(new THREE.Vector3(0.0, 0.045, -0.030));
  const curve = new THREE.CatmullRomCurve3([p0, back, peak, drop, b], false, 'catmullrom', 0.4);
  const geo = new THREE.TubeGeometry(curve, 56, 0.0038, 10, false);
  cable.geometry.dispose();
  cable.geometry = geo;
  devices.phCurve = curve;
}

function rootFixups() {
  // balance LCD overlay
  const bal = roots.balance;
  if (bal) {
    const lcd = makeLCD(10.6, 2.0, (g, w, h) => {
      g.fillStyle = '#071a1d'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(65,227,207,.14)'; g.fillRect(0, 0, w, h * 0.18);
      g.fillStyle = '#8ffff0'; g.font = '600 ' + Math.round(h * 0.62) + 'px "Cascadia Mono",monospace';
      g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillText(S.weight ? S.weight.toFixed(4) : '0.0000', w * 0.80, h * 0.54);
      g.font = '500 ' + Math.round(h * 0.3) + 'px "Cascadia Mono",monospace';
      g.fillStyle = '#5ad8c8'; g.fillText('g', w * 0.92, h * 0.58);
      g.font = '500 ' + Math.round(h * 0.22) + 'px "Cascadia Mono",monospace';
      g.textAlign = 'left'; g.fillStyle = '#3fa79e'; g.fillText('FA2204B', w * 0.04, h * 0.16);
    }, {});
    lcd.mesh.position.set(0.3, 6.55, 16.56);
    lcd.mesh.rotation.x = THREE.MathUtils.degToRad(-12);
    lcd.mesh.renderOrder = 6;
    lcd.mesh.material.depthWrite = false;
    bal.add(lcd.mesh);
    devices.balance = lcd;
  }
  // pH screen
  const ph = roots.ph_meter;
  if (ph) {
    const lcd = makeLCD(8.2, 3.4, (g, w, h) => {
      g.fillStyle = '#061a1d'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#95fff0'; g.font = '600 ' + Math.round(h * 0.56) + 'px "Cascadia Mono",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText((S.calPH ?? S.pH).toFixed(2), w * 0.5, h * 0.52);
      g.font = '500 ' + Math.round(h * 0.16) + 'px "Cascadia Mono",monospace';
      g.fillStyle = '#4fd8c8'; g.fillText('pH', w * 0.15, h * 0.16);
      g.textAlign = 'right'; g.fillText(S.temp.toFixed(1) + ' °C', w * 0.94, h * 0.16);
    });
    lcd.mesh.position.set(0, 12.3, 4.88);
    lcd.mesh.renderOrder = 6;
    lcd.mesh.material.depthWrite = false;
    ph.add(lcd.mesh);
    devices.ph = lcd;
  }
  // bath screen
  const bath = roots.bath;
  if (bath) {
    const lcd = makeLCD(6.4, 2.6, (g, w, h) => {
      g.fillStyle = '#061a1d'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#8ffff0'; g.font = '600 ' + Math.round(h * 0.5) + 'px "Cascadia Mono",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(S.temp.toFixed(1) + ' °C', w * 0.5, h * 0.56);
      g.font = '500 ' + Math.round(h * 0.15) + 'px "Cascadia Mono",monospace';
      g.fillStyle = '#4fd8c8'; g.fillText('SET 37.0', w * 0.5, h * 0.14);
    });
    lcd.mesh.position.set(0, 10.2, 15.56);
    lcd.mesh.renderOrder = 6;
    lcd.mesh.material.depthWrite = false;
    bath.add(lcd.mesh);
    devices.bath = lcd;
  }
  // bath water
  const water = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.05, 20.6),
    new THREE.MeshPhysicalMaterial({ color: 0x4fb9cf, roughness: 0.12, transmission: 0.25, transparent: true, opacity: 0.72, ior: 1.33 }));
  water.position.set(0, 13.6, 0);
  bath.add(water); devices.water = water;
  // beaker liquid (parented, in cm)
  const beaker = roots.beaker;
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(3.34, 3.30, 1, 48),
    new THREE.MeshPhysicalMaterial({ color: 0xf0e8cf, roughness: 0.08, transmission: 0.45, transparent: true, opacity: 0.8, ior: 1.34, thickness: 2 }));
  liq.position.set(0, 0.22 + 0.5, 0);  // scaled per height
  liq.visible = false; liq.castShadow = false; liq.renderOrder = 3;
  beaker.add(liq); devices.beakerLiquid = liq;
  const wb0 = roots.waste_beaker;
  if (wb0) {
    const wbb = bboxOf(wb0), wc = wbb.getCenter(new THREE.Vector3());
    const wl = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.038, 0.052, 28),
      new THREE.MeshPhysicalMaterial({ color: 0xd88a3a, roughness: 0.18, transmission: 0.12, transparent: true, opacity: 0.86, ior: 1.33 }));
    wl.position.set(wc.x, wbb.min.y + 0.028, wc.z); wl.visible = false; wl.castShadow = false; wl.renderOrder = 4;
    scene.add(wl); devices.wasteLiquid = wl;
  }
  const bar = partMesh('beaker', 'stirrer.stir_bar');
  // burette liquid
  const bur = roots.burette;
  const bl = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.60, 1, 32),
    new THREE.MeshPhysicalMaterial({ color: 0x8fd8e8, roughness: 0.05, transmission: 0.15, transparent: true, opacity: 0.52, ior: 1.33 }));
  bl.position.set(0, 0, 0.012); bl.visible = false; bl.castShadow = false; bl.renderOrder = 5;
  bl.material.depthTest = false;
  bur.add(bl); devices.buretteLiquid = bl;
  // 碱式滴定管：橡胶管 + 玻璃球（默认隐藏）
  {
    let bx = 0.335, by = 0.998, bz = 0.060;
    const tipB = partNode('burette', 'burette.tip');
    if (tipB) { const tb = bboxOf(tipB), tc = tb.getCenter(new THREE.Vector3()); bx = tc.x; by = tb.min.y; bz = tc.z; }
    const bg = new THREE.Group();
    const rubber = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.052, 14),
      new THREE.MeshStandardMaterial({ color: 0x171b1d, roughness: .88, metalness: 0 }));
    rubber.position.y = -0.026; bg.add(rubber);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0064, 14, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xd9f3f7, roughness: .05, transmission: .7, transparent: true, opacity: .92, ior: 1.5 }));
    bead.position.y = -0.022; bg.add(bead);
    bg.position.set(bx, by, bz); bg.visible = false;
    scene.add(bg); devices.baseTube = bg; devices.bead = bead;
  }
  // burette meniscus：凹液面（边缘高、中心低），不是平面
  const menPts = [];
  for (let i = 0; i <= 10; i++) {
    const rr = (i / 10) * 0.60;
    menPts.push(new THREE.Vector2(Math.max(0.015, rr), 0.16 * Math.pow(rr / 0.60, 2)));
  }
  const men = new THREE.Mesh(new THREE.LatheGeometry(menPts, 40),
    new THREE.MeshBasicMaterial({ color: 0x8ffff0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false }));
  men.visible = false; men.renderOrder = 6; men.position.z = 0.014;
  men.material.depthTest = false;
  bur.add(men); devices.meniscus = men;
  // bubbles
  const bg = new THREE.SphereGeometry(0.28, 8, 6);
  const bm = new THREE.MeshPhysicalMaterial({ color: 0xcdf6ff, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, ior: 1.33 });
  const inst = new THREE.InstancedMesh(bg, bm, 90);
  inst.visible = false; inst.castShadow = false;
  beaker.add(inst); devices.bubbles = inst;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 90; i++) { dummy.position.set(0, 0.5, 0); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); }
  devices.bubbleSeed = Array.from({ length: 90 }, () => ({ a: Math.random() * TAU, r: Math.random() * 2.6, y: Math.random() * 8, sp: 0.5 + Math.random() }));
}

/* 记录本纸面：把台面上的实时读数写上去（只在数值变化时重绘） */
function drawNotebook(force) {
  const nb = devices.notebook; if (!nb) return;
  const cap = (S.calcDone && S.calcCap) ? S.calcCap.toFixed(2) : '—';
  const sig = [S.V.toFixed(2), (S.pH || 0).toFixed(2), (S.temp || 25).toFixed(1), (S.weight || 0).toFixed(4), cap, S.recorded ? 1 : 0, S.indicatorAdded ? 1 : 0].join('|');
  if (!force && sig === S._nbSig) return;
  S._nbSig = sig;
  const { cv, g, tex } = nb, W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#f6f2e7'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#d6cfbd'; g.lineWidth = 2;
  for (let y = 150; y < H - 26; y += 34) { g.beginPath(); g.moveTo(32, y); g.lineTo(W - 32, y); g.stroke(); }
  g.fillStyle = '#243c42'; g.font = '700 30px "Microsoft YaHei",sans-serif';
  g.fillText('实验记录 / LAB NOTEBOOK', 32, 52);
  g.font = '600 19px "Microsoft YaHei",sans-serif'; g.fillStyle = '#536d73';
  g.fillText(`样品：抗酸剂（${S.assayChosen ? '已选' : '未选'}）    指示剂：${S.indicatorAdded ? (S.indicator === 'methyl' ? '甲基橙' : '酚酞') : '未加'}`, 34, 86);
  g.font = '600 15px "Cascadia Mono",monospace'; g.fillStyle = '#7b8c8c';
  g.fillText('测量项', 44, 120); g.fillText('读数', 300, 120); g.fillText('单位', 470, 120);
  g.strokeStyle = '#9faeae'; g.beginPath(); g.moveTo(32, 130); g.lineTo(W - 32, 130); g.stroke();
  const rows = [
    ['滴定体积 V(NaOH)', S.V.toFixed(2), 'mL'],
    ['溶液 pH', (S.pH || 0).toFixed(2), ''],
    ['水浴温度', (S.temp || 25).toFixed(1), '°C'],
    ['称样质量', (S.weight || 0).toFixed(4), 'g'],
    ['抗酸容量', cap, 'mmol/g']
  ];
  g.font = '500 21px "Microsoft YaHei",sans-serif';
  rows.forEach((r, i) => {
    const y = 128 + 34 * (i + 1) - 6;
    g.fillStyle = '#3a5358'; g.fillText(r[0], 44, y);
    g.fillStyle = i === 4 ? '#1d6f63' : '#1b3a41';
    g.font = '700 22px "Cascadia Mono",monospace'; g.fillText(r[1], 300, y);
    g.font = '500 17px "Cascadia Mono",monospace'; g.fillStyle = '#7b8c8c'; g.fillText(r[2], 470, y);
    g.font = '500 21px "Microsoft YaHei",sans-serif';
  });
  g.fillStyle = '#6b7f7f'; g.font = '15px "Microsoft YaHei",sans-serif';
  g.fillText('签名：____________      复核：____________', 34, H - 14);
  tex.needsUpdate = true;
}

function curvedLabel(root, title, sub, bg) {
  if (!root) return;
  const bb = bboxOf(root), size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const sc = root.getWorldScale(new THREE.Vector3());
  const H = Math.min(0.044, size.y * 0.46);
  const yW = bb.min.y + size.y * 0.48;

  /* 量一遍标签高度这一圈：最大/最小半径差得多就是方瓶，差得少就是圆瓶 */
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let rMax = 0, rMin = 1e9, n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 260));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i); o.localToWorld(v);
      if (Math.abs(v.y - yW) > H * 0.45) continue;
      const r = Math.hypot(v.x - c.x, v.z - c.z);
      if (r < 0.0008) continue;
      if (r > rMax) rMax = r;
      if (r < rMin) rMin = r;
      n++;
    }
  });
  if (n < 6 || rMax <= 0) { rMax = Math.max(size.x, size.z) * 0.5; rMin = rMax; }

  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = bg || '#e9e2cf'; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = 'rgba(30,45,50,.55)'; g.lineWidth = 14; g.strokeRect(22, 22, 980, 468);
  g.fillStyle = '#1b2c32'; g.font = '700 92px "Microsoft YaHei","PingFang SC",sans-serif'; g.textAlign = 'center';
  g.fillText(title, 512, 214);
  g.font = '700 58px "Cascadia Mono","Consolas",monospace'; g.fillStyle = '#28424a';
  g.fillText(sub, 512, 320);
  g.font = '34px "Cascadia Mono",monospace'; g.fillStyle = 'rgba(40,66,74,.72)';
  g.fillText('ANTACID CAPACITY LAB', 512, 424);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
  const local = root.worldToLocal(c.clone());
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .72, metalness: .02, side: THREE.DoubleSide });
  let mesh;
  {
    // 按这一圈最近的瓶壁半径包贴：圆瓶就是弧形，方瓶弧长很短、看上去是一张平面贴纸
    const R = rMin + 0.0012;
    const arc = Math.PI * 0.34;                       // ≈61°，正好盖住正面
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(R / sc.x, R / sc.x, H / sc.y, 72, 1, true, -arc / 2, arc), mat);
    mesh.material.side = THREE.FrontSide;
    mesh.position.set(local.x, (yW - root.position.y) / sc.y, local.z);
  }
  root.add(mesh);
  return mesh;
}
function detailUpgrades() {
  // 温度计平放在台面上（原来斜靠在试剂瓶边）
  if (roots.thermometer) {
    const th = roots.thermometer;
    th.rotation.z = Math.PI / 2;
    th.rotation.y = 0.25;
    const bb = bboxOf(th);
    if (isFinite(bb.min.x)) th.position.y += (0.902 - bb.min.y);
  }
  // 丁腈手套：常见深蓝色丁腈，哑光
  if (roots.gloves) {
    // 参照实物：薄丁腈手套，掌心略拱、五指分节微屈、腕口有卷边
    roots.gloves.traverse((o) => { if (o.isMesh) o.visible = false; });
    const gb = bboxOf(roots.gloves), gc = gb.getCenter(new THREE.Vector3());
    const gmat = new THREE.MeshPhysicalMaterial({
      color: 0x2f6fd0, roughness: .62, metalness: 0, clearcoat: .18, clearcoatRoughness: .6,
      sheen: .6, sheenRoughness: .5, sheenColor: new THREE.Color(0x8fc2ff)
    });
    const seg = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
    // 单只：palm 沿 +X，手指朝 +X，拇指在 +Z 侧
    const mkGlove = (flip) => {
      const g = new THREE.Group();
      const s = flip ? -1 : 1;
      // 掌心：扁胶囊，前端略宽
      const palm = seg(0.034, 0.070, gmat);
      palm.rotation.z = Math.PI / 2; palm.scale.set(0.72, 1.02, 1); palm.position.set(0.004, 0, 0);
      g.add(palm);
      // 掌根（腕）
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.052, 20, 1, true), gmat);
      wrist.rotation.z = Math.PI / 2; wrist.position.set(-0.066, 0, 0); wrist.scale.set(0.62, 1, 1); g.add(wrist);
      // 腕口卷边
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0062, 10, 26), gmat);
      cuff.rotation.y = Math.PI / 2; cuff.position.set(-0.092, 0, 0); cuff.scale.set(0.68, 1, 1); g.add(cuff);
      // 四指：近节 + 远节，带一点屈指
      const F = [[-0.028, 0.0072, 0.044, 0.034], [-0.0095, 0.0078, 0.050, 0.038], [0.0095, 0.0076, 0.047, 0.036], [0.028, 0.0068, 0.038, 0.030]];
      for (let i = 0; i < 4; i++) {
        const [zz, rr, l1, l2] = F[i];
        const y0 = -0.002;
        const p1 = seg(rr, l1, gmat);
        p1.rotation.z = Math.PI / 2 - 0.06; p1.position.set(0.052 + l1 / 2, y0, zz * s); g.add(p1);
        const p2 = seg(rr * 0.92, l2, gmat);
        p2.rotation.z = Math.PI / 2 - 0.22; p2.rotation.y = -0.10 * s;
        p2.position.set(0.052 + l1 + Math.cos(0.22) * l2 / 2, y0 - Math.sin(0.22) * l2 / 2, zz * s); g.add(p2);
      }
      // 拇指：两节，朝前下
      const t1 = seg(0.0108, 0.042, gmat);
      t1.rotation.z = 0.55; t1.rotation.x = -0.62 * s; t1.position.set(0.026, -0.008, 0.030 * s); g.add(t1);
      const t2 = seg(0.0098, 0.036, gmat);
      t2.rotation.z = 0.95; t2.rotation.x = -0.55 * s; t2.position.set(0.056, -0.018, 0.046 * s); g.add(t2);
      return g;
    };
    const pair = new THREE.Group();
    const g1 = mkGlove(false), g2 = mkGlove(true);
    g1.position.set(0, 0, -0.052); g2.position.set(0, 0, 0.052);
    g1.rotation.x = 0.06; g2.rotation.x = -0.06; g2.rotation.y = Math.PI;   // 两只掌心相对
    pair.add(g1, g2);
    pair.position.set(gc.x, gb.min.y + 0.020, gc.z);
    pair.rotation.y = 0.18; pair.rotation.x = -0.05;
    scene.add(pair); devices.glovesPair = pair;
    roots.gloves.userData.__proc = pair;
  }
  // 护目镜：参照 3M 一体式护目镜重做（弧形整片镜片 + 软框 + 侧通气孔 + 黑头带）
  if (roots.goggles) {
    const gog = roots.goggles;
    gog.traverse((o) => { if (o.isMesh) o.visible = false; });
    const bb = bboxOf(gog), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf8ff, roughness: .04, metalness: 0, transmission: .96, thickness: .002,
      ior: 1.49, transparent: true, opacity: .38, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide
    });
    const softMat = new THREE.MeshPhysicalMaterial({ color: 0xdfeef4, roughness: .38, metalness: 0, clearcoat: .7, transparent: true, opacity: .62 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: .9, metalness: 0 });
    const gg = new THREE.Group();
    const Rr = 0.088, Hh = 0.048, TH = 2.0;
    // 镜片：一段开口圆柱（贴合面部弧度）
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(Rr, Rr, Hh, 44, 1, true, -TH / 2, TH), lensMat);
    lens.rotation.y = Math.PI / 2; gg.add(lens);
    // 软框：上下两道弧
    const ringGeo = (rad, tube) => new THREE.TorusGeometry(rad, tube, 8, 40, TH);
    const topRing = new THREE.Mesh(ringGeo(Rr, 0.0058), softMat); topRing.rotation.x = Math.PI / 2; topRing.position.y = Hh / 2; gg.add(topRing);
    const botRing = new THREE.Mesh(ringGeo(Rr, 0.0068), softMat); botRing.rotation.x = Math.PI / 2; botRing.position.y = -Hh / 2; gg.add(botRing);
    // 侧边框
    [-1, 1].forEach((sgn) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.012, Hh, 0.008), softMat);
      side.position.set(0, 0, sgn * Rr * Math.sin(TH / 2)); side.rotation.y = sgn * (Math.PI / 2 - TH / 2);
      gg.add(side);
    });
    // 侧通气孔（每侧 3 个）
    const ventMat = new THREE.MeshStandardMaterial({ color: 0xf2fbfe, roughness: .5 });
    [-1, 1].forEach((sgn) => {
      for (let i = 0; i < 3; i++) {
        const v = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0035, 14), ventMat);
        v.rotation.z = Math.PI / 2; v.position.set(0.008 * sgn, -0.008 + i * 0.010, 0.058 * sgn);
        v.rotation.y = sgn * 0.5; gg.add(v);
      }
    });
    // 弹力头带
    const strap = new THREE.Mesh(new THREE.TorusGeometry(Rr * 1.02, 0.0075, 8, 40, Math.PI * 1.02), strapMat);
    strap.rotation.x = Math.PI / 2; strap.rotation.z = Math.PI / 2; strap.position.y = 0.004; strap.scale.set(1, 1, 0.86);
    gg.add(strap);
    // 头带扣
    [-1, 1].forEach((sgn) => {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.014, 0.008), softMat);
      buckle.position.set(0, 0.002, sgn * (Rr + 0.004)); gg.add(buckle);
    });
    gg.position.set(c.x, bb.min.y + Hh / 2 + 0.004, c.z);
    gg.rotation.y = -0.55;
    gg.scale.setScalar(0.62);
    scene.add(gg); devices.gogglesProc = gg;
  }
  // 护目镜：透明镜片 + 深色镜框/头带
  if (roots.goggles) roots.goggles.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const id = (o.userData.part && o.userData.part.part_id) || '';
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (/lens|glass/i.test(id) || /glass|lens/i.test(m.name || '')) {
        m.transparent = true; m.opacity = .28; m.roughness = .06; m.metalness = .05;
        if (m.color) m.color.set(0xa9e5ee);
      } else if (/strap|band|temple/i.test(id)) {
        if (m.color) m.color.set(0x20282b); m.roughness = .8;
      } else if (m.color) { m.color.set(0xc9d3d5); m.roughness = .38; m.metalness = .15; }
    }
  });
  // pH 电极：玻璃球上方白色不透明塑料杆
  if (roots.ph_electrode) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.62, 6.2, 24),
      new THREE.MeshStandardMaterial({ color: 0xf2f3ee, roughness: .48, metalness: .02 }));
    sleeve.position.y = 8.9; roots.ph_electrode.add(sleeve); devices.phSleeve = sleeve;
  }
  // 弧形瓶身标签
  curvedLabel(roots.bottle_hcl, '盐酸 HCl', '0.1000 mol/L', '#e7dfca');
  curvedLabel(roots.bottle_naoh, '氢氧化钠 NaOH', '0.1000 mol/L', '#e8e3d6');
  curvedLabel(roots.bottle_sample, '抗酸样品', 'ANTACID SAMPLE', '#dfe8d9');
  curvedLabel(roots.dropper, '酚酞', '0.5% / 乙醇', '#efe4d0');
  for (const id of ['bottle_hcl', 'bottle_naoh', 'bottle_sample', 'dropper']) {
    const old = partNode(id, id + '.label') || partNode(id, id + '.label_paper');
    if (old) old.visible = false;
  }
  // 实验记录本：和台面上的实时读数同步（纸上写的就是桌子上量到的）
  if (roots.notebook) {
    const cv = document.createElement('canvas'); cv.width = 680; cv.height = 440;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    devices.notebook = { cv, g: cv.getContext('2d'), tex };
    // 嵌进本子的内页：位置与尺寸都取内页本身，纸就躺在内页上，不越出封面
    const page = roots.notebook.getObjectByName('notebody_2') || roots.notebook;
    const pb = bboxOf(page), pc = pb.getCenter(new THREE.Vector3()), ps = pb.getSize(new THREE.Vector3());
    const topY = pb.max.y + 0.0005;
    const pageW = Math.min(ps.x, 0.16) * 0.90, pageD = Math.min(ps.z, 0.22) * 0.86;
    let w = pageW, h = w / (680 / 440);
    if (h > pageD) { h = pageD; w = h * (680 / 440); }
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, roughness: .95, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(pc.x, topY, pc.z);
    plane.renderOrder = 3; scene.add(plane); devices.notebookPlane = plane;
    drawNotebook(true);
  }
  const beaker = roots.beaker;
  // 磁力搅拌子：位于烧杯内部，而不是搅拌器台面下
  if (beaker) {
    const sb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.13, 0.82, 6, 14),
      new THREE.MeshPhysicalMaterial({ color: 0x30383b, roughness: 0.24, metalness: 0.15, clearcoat: 0.4 })
    );
    sb.rotation.z = Math.PI / 2;
    sb.position.set(0, 0.34, 0);
    sb.castShadow = true; sb.material.depthTest = false; sb.renderOrder = 5;
    beaker.add(sb); devices.stirBar = sb;
    const ripple = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 8, 56),
      new THREE.MeshBasicMaterial({ color: 0x9ffff2, transparent: true, opacity: 0.55, depthTest: false, toneMapped: false }));
    ripple.rotation.x = Math.PI / 2; ripple.visible = false; ripple.renderOrder = 7;
    beaker.add(ripple); devices.stirRing = ripple;
    // 涡流锥
    const vor = new THREE.Mesh(
      new THREE.ConeGeometry(2.75, 1.55, 36, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0xf4f0df, roughness: 0.06, transmission: 0.35, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false })
    );
    vor.rotation.x = Math.PI;
    vor.position.set(0, 2.1, 0);
    vor.visible = false;
    beaker.add(vor); devices.vortex = vor;
  }
  // 隐藏原来落在台面上的搅拌子
  const oldBar = partMesh('stirrer', 'stirrer.stir_bar');
  if (oldBar) oldBar.visible = false;

  // 水浴开口密封圈：与烧杯外径对齐
  const bath = roots.bath;
  if (bath) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.95, 3.75, 48),
      new THREE.MeshPhysicalMaterial({ color: 0x11181a, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 14.72, 0);
    bath.add(ring); devices.bathGasket = ring;
    const surf = new THREE.Mesh(new THREE.CircleGeometry(6.0, 48),
      new THREE.MeshPhysicalMaterial({ color: 0x4fb9cf, roughness: .08, transmission: .35, transparent: true, opacity: .38, side: THREE.DoubleSide, depthWrite: false }));
    surf.rotation.x = -Math.PI / 2; surf.position.set(0, 14.35, 0);
    bath.add(surf); devices.bathSurface = surf;
  }

  // pH 计连接线：BNC → 电极帽，动态保持连续
  if (roots.ph_meter && roots.ph_electrode) {
    const oldCable = partNode('ph_electrode', 'ph_el.cable');
    if (oldCable) oldCable.visible = false;
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, .1, .1), new THREE.Vector3(0, .2, 0)
      ]), 24, 0.0035, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x0b1114, roughness: 0.5, metalness: 0.22, emissive: 0x073034, emissiveIntensity: 0.55 })
    );
    cable.castShadow = true;
    scene.add(cable);
    devices.phCable = cable;
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x0d1417, roughness: .45, metalness: .2 }));
    boot.position.set(0, 13.55, 0);
    roots.ph_electrode.add(boot); devices.phBootCap = boot;
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x63f5df, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    capRing.rotation.x = Math.PI / 2; capRing.position.set(0, 13.0, 0);
    roots.ph_electrode.add(capRing); devices.phCapRing = capRing;
    const bb = bboxOf(partNode('ph_meter', 'ph.bnc'));
    const bncBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.014, 12),
      new THREE.MeshStandardMaterial({ color: 0x0b1114, roughness: .5, metalness: .2 }));
    bncBoot.rotation.z = Math.PI / 2; bncBoot.position.copy(bb.getCenter(new THREE.Vector3())); bncBoot.position.x = bb.min.x - 0.004;
    scene.add(bncBoot); devices.phBncBoot = bncBoot;
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x63f5df, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pulse.visible = false; scene.add(pulse); devices.phPulse = pulse;
    devices.phCableLast = new THREE.Vector3(1e9, 1e9, 1e9);
  }

  // 滴瓶：橡胶胶头 + 玻璃滴管 + 瓶口 + 管内指示剂
  if (roots.dropper) {
    const dr = roots.dropper;
    const rubber = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 20, 14),
      new THREE.MeshPhysicalMaterial({ color: 0x7a2f2a, roughness: 0.6, clearcoat: 0.2 })
    );
    rubber.scale.set(1, 1.18, 1);
    rubber.position.set(0, 9.6, 0);
    dr.add(rubber);
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.58, 0.5, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x1b2428, roughness: 0.5 })
    );
    collar.position.set(0, 8.55, 0);
    dr.add(collar);
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.1, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xdff3f4, roughness: 0.05, transmission: 0.5, transparent: true, opacity: 0.6, ior: 1.5 })
    );
    tip.rotation.x = Math.PI;
    tip.position.set(0, 0.35, 0);
    dr.add(tip);
    const ind = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.24, 5.2, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xe8862f, roughness: 0.1, transmission: 0.35, transparent: true, opacity: 0.72 })
    );
    ind.position.set(0, 3.6, 0);
    dr.add(ind); devices.indicatorLiquid = ind;
  }
}

/* ---------------- labels ---------------- */const labelLayer = $('labels');
const labelPool = new Map();
function ensureLabel(key, cls) {
  let el = labelPool.get(key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'lbl ' + (cls || '');
    labelLayer.appendChild(el);
    labelPool.set(key, el);
  }
  return el;
}
function clearLabels() {
  for (const [, el] of labelPool) el.classList.add('hidden');
}
function project(v3) {
  const p = v3.clone().project(camera);
  return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, z: p.z };
}
function updateLabels() {
  if (!S.labels && !S.explode) { clearLabels(); return; }
  const list = [];
  if (S.selected) {
    const aid = S.selected.userData.assetId;
    if (S.labels) list.push({ key: 'item:' + aid, pos: itemAnchor(S.selected), html: `<b>${assetMeta(aid).name_zh}</b>${assetMeta(aid).spec || ''}`, cls: 'item' });
    if (S.explode > 0.05) {
      const prio = { display: 0, control: 1, sensor: 2, door: 3, vessel: 4, scale: 5, support: 6, closure: 7, frame: 8, label: 9 };
      const arr = partsByItem[aid].filter((p) => p.userData.part);
      arr.sort((a, b) => (prio[a.userData.part.role] ?? 9) - (prio[b.userData.part.role] ?? 9));
      for (const p of arr.slice(0, 9)) {
        const meta = p.userData.part;
        const pos = partAnchor(p, meta);
        if (pos) list.push({ key: 'part:' + p.name, pos, html: `<b>${meta.name_zh}</b>`, cls: 'part' });
      }
    }
  }
  const wanted = new Set(list.map((it) => it.key));
  for (const [key, el] of labelPool) if (!wanted.has(key)) el.classList.add('hidden');
  const placed = [];
  for (const it of list) {
    const el = ensureLabel(it.key, it.cls);
    const s = project(it.pos);
    if (s.z > 1 || s.z < -1 || s.x < 20 || s.x > innerWidth - 20 || s.y < 92 || s.y > innerHeight - 90) {
      el.classList.add('hidden'); continue;
    }
    if (placed.some((q) => Math.abs(q.y - s.y) < 24 && Math.abs(q.x - s.x) < 160)) {
      el.classList.add('hidden'); continue;
    }
    placed.push({ x: s.x, y: s.y });
    el.innerHTML = it.html;
    el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    el.classList.remove('hidden');
  }
}
function itemAnchor(root) {
  const bb = bboxOf(root);
  return new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y + 0.015, (bb.min.z + bb.max.z) / 2);
}
function partAnchor(p, meta) {
  const r = p.userData.root; if (!r) return null;
  const a = meta.anchor || [0, 0, 0];
  const v = new THREE.Vector3(a[0], a[1], a[2]);
  // part.position is an explode offset in local cm
  v.add(p.position);
  return v.applyMatrix4(r.matrixWorld);
}
function assetMeta(aid) {
  return (roots[aid] && roots[aid].userData.meta) || { name_zh: aid, name_en: aid, desc: '', spec: '' };
}

/* ---------------- selection / hover ---------------- */
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-10, -10);
const boxHelper = new THREE.Box3Helper(new THREE.Box3(), 0x41e3cf);
boxHelper.visible = false;
scene.add(boxHelper);
let hovered = null;
const pointerState = { down: false, moved: false, x: 0, y: 0, drag: null, startX: 0, startY: 0 };

function pick(clientX, clientY, onlyInteractive = true) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const h of hits) {
    if (!h.object.isMesh) continue;
    let o = h.object;
    const pn = o.userData.partNode || null;
    if (pn) return { obj: pn, root: pn.userData.root, part: pn.userData.part, point: h.point };
    // unknown meshes: ignore room
  }
  return null;
}
function selectItem(root) {
  S.selected = root; S.selectedPart = null;
  const aid = root.userData.assetId;
  if (!aid) return;
  const meta = root.userData.meta || {};
  $('pName').textContent = meta.name_zh || aid;
  $('pEn').textContent = (meta.name_en || aid).toUpperCase();
  $('pDesc').textContent = meta.desc || '';
  $('pSpec').textContent = (meta.spec || '') + ' · ' + partsByItem[aid].length + ' 个可拆部件';
  $('partMini').textContent = meta.name_zh || aid;
  $('btnSplit').textContent = S.explode > 0.5 ? '组装还原' : '拆解此器材';
  renderPartList(root);
  renderEquipActive(aid);
  toast('已选择：' + (meta.name_zh || aid));
}
function renderPartList(root) {
  const box = $('partList'); if (!box) return;
  box.innerHTML = '';
  if (!root) return;
  const parts = partsByItem[root.userData.assetId] || [];
  if (parts.length < 2) return;
  for (const p of parts) {
    const m = p.userData.part; if (!m) continue;
    const b = document.createElement('button');
    b.textContent = m.name_zh;
    b.title = m.desc;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      selectPart(p);
      focusItem(p, 0.3);
    });
    box.appendChild(b);
  }
}
function selectPart(p) {
  const meta = p.userData.part; if (!meta) return;
  S.selected = p.userData.root; S.selectedPart = p;
  const rootMeta = S.selected.userData.meta || {};
  $('pName').textContent = meta.name_zh;
  $('pEn').textContent = (rootMeta.name_en || '') + ' / ' + meta.part_id;
  $('pDesc').textContent = meta.desc;
  $('pSpec').textContent = (meta.spec ? meta.spec + ' · ' : '') + '作用：' + (meta.role || '结构件');
  $('partMini').textContent = meta.name_zh;
  $('btnSplit').textContent = S.explode > 0.5 ? '组装还原' : '拆解此器材';
  renderEquipActive(S.selected.userData.assetId);
  const bb = bboxOf(p);
  boxHelper.box.copy(bb); boxHelper.visible = true;
  toast(meta.name_zh + ' · ' + (meta.spec || ''));
}
function hover(p) {
  if (hovered === p) return;
  hovered = p;
  canvas.style.cursor = p ? 'pointer' : 'grab';
  if (p && p.userData.part) {
    boxHelper.box.copy(bboxOf(p)); boxHelper.visible = true;
  } else if (!S.selectedPart) boxHelper.visible = false;
}

/* ---------------- explode ---------------- */
const explodeState = { item: null, t: 0, targets: new Map(), dirs: new Map(), active: false };
function computeExplodeDirs(root) {
  const aid = root.userData.assetId;
  const bb = bboxOf(root); const c = bb.getCenter(new THREE.Vector3());
  const arr = [];
  const parts = partsByItem[aid] || [];
  parts.forEach((p, i) => {
    const meta = p.userData.part || {};
    let d = new THREE.Vector3(...(meta.explode || [0, 0, 0]));
    if (d.lengthSq() < 0.001) {
      const pb = bboxOf(p); const pc = pb.getCenter(new THREE.Vector3());
      d = pc.sub(c); d.y = Math.max(0.15, d.y * 0.4); d.normalize().multiplyScalar(6 + (i % 4) * 2);
    }
    d.multiplyScalar(1.9);
    arr.push([p, d]);
  });
  return arr;
}
function setExplode(root, on) {
  if (!root) return;
  explodeState.item = root;
  explodeState.active = on;
  explodeState.t = on ? 1 : 0;
  explodeState.targets = new Map();
  explodeState.dirs = new Map();
  for (const [p, d] of computeExplodeDirs(root)) {
    explodeState.targets.set(p, d);
    explodeState.dirs.set(p, p.position.clone());
  }
  S.explode = on ? 1 : 0;
  $('btnSplit').textContent = on ? '组装还原' : '拆解此器材';
  if (on) {
    toast('已拆解：' + (root.userData.meta || {}).name_zh + '（拖动可看内部，点击零件读说明）');
    setTimeout(() => { const sz = bboxOf(root).getSize(new THREE.Vector3()).length(); focusItem(root, Math.max(1.25, sz * 1.5), 0.04, 0.16); }, 500);
  }
}
function updateExplode(dt) {
  if (!explodeState.item) return;
  const speed = 3.2;
  explodeState.t = clamp(explodeState.t + (explodeState.active ? 1 : -1) * dt * speed, 0, 1);
  const parts = partsByItem[explodeState.item.userData.assetId] || [];
  const n = parts.length || 1;
  parts.forEach((p, i) => {
    const d = explodeState.dirs.get(p);
    const target = explodeState.targets.get(p);
    if (!d || !target) return;
    const stagger = clamp((explodeState.t * n - i) / 3, 0, 1);
    p.position.copy(d).addScaledVector(target, stagger);
  });
}

/* ---------------- UI ---------------- */
function toast(msg, kind) {
  const el = $('toast'); el.textContent = msg;
  el.className = 'on' + (kind ? ' ' + kind : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.className = ''; }, 3200);
}
function buildUI() {
  const sl = $('stepList'); sl.innerHTML = '';
  STEP_DEFS.forEach(([t, h], i) => {
    const el = document.createElement('div');
    el.className = 'step' + (i === 0 ? ' on' : '');
    el.dataset.i = i;
    el.innerHTML = `<div class="n">${String(i + 1).padStart(2, '0')}</div><div><div class="t">${t}</div><div class="s">${h}</div></div>`;
    el.onclick = () => {
      if (S.mode === 'guide' && i > S.step) { toast('请按顺序完成前面的步骤'); return; }
      const wasDone = !!S.done[i];
      S.step = i;
      if (wasDone) {
        // 回点已完成步骤 = 回到该步并重跑（用户要求：操作流程里回点可以重新执行）
        delete S.done[i]; S.epReady = false;
        updateStepUI();
        toast('第 ' + String(i + 1).padStart(2, '0') + ' 步可重新执行', 'good');
        doStep();
        return;
      }
      updateStepUI();
    };
    sl.appendChild(el);
  });
  const el2 = $('equipList'); el2.innerHTML = '';
  const order = ['balance', 'burette_stand', 'burette', 'stirrer', 'bath', 'ph_meter', 'beaker', 'flask',
    'bottle_hcl', 'bottle_naoh', 'bottle_sample', 'dropper', 'wash_bottle', 'waste_beaker', 'tube_rack',
    'notebook', 'goggles', 'gloves', 'spatula', 'weigh_paper', 'glass_rod', 'thermometer', 'ph_electrode', 'bench'];
  for (const aid of order) {
    const r = roots[aid]; if (!r) continue;
    const meta = assetMeta(aid);
    const n = partsByItem[aid].length;
    const row = document.createElement('div');
    row.className = 'eq'; row.dataset.aid = aid;
    row.innerHTML = `<span class="dot"></span><span class="nm">${meta.name_zh}</span><span class="ct">${n} 件</span>`;
    row.onclick = () => { focusItem(r, 0.55); selectItem(r); };
    el2.appendChild(row);
  }
  $('equipCount').textContent = Object.keys(roots).length + ' 件';
  updateStepUI();
}
function renderEquipActive(aid) {
  for (const el of document.querySelectorAll('.eq')) el.style.borderColor = el.dataset.aid === aid ? 'rgba(65,227,207,.55)' : '';
}
function updateStepUI() {
  const [name, hint] = STEP_DEFS[S.step] || STEP_DEFS[0];
  $('stepName').textContent = name;
  $('stepHint').textContent = hint;
  $('stepIdx').textContent = String(S.step + 1).padStart(2, '0') + ' / 11';
  $('tipBody').textContent = hint;
  document.querySelectorAll('.step').forEach((el, i) => {
    el.classList.toggle('on', i === S.step);
    el.classList.toggle('done', !!S.done[i]);
  });
  $('sopCount').textContent = Object.keys(S.done).length + ' / 11';
  { const m = MODE_LABEL[S.mode] || '引导'; const mini = $('sopCountMini'); if (mini) mini.textContent = (S.mode === 'guide' ? '' : m + ' · ') + Object.keys(S.done).length + ' / 11'; }
  $('stepProgress').firstElementChild.style.width = (Object.keys(S.done).length / 11 * 100) + '%';
  $('btnDo').textContent = S.titrating ? '停止滴定' : (S.step === 0 ? '开始实验' : (S.done[S.step] ? '下一步' : '执行本步'));
  $('btnDo').disabled = false;
  $('btnDo').classList.toggle('stop', !!S.titrating);
}

/* ---------------- camera orbit ---------------- */
const camAnim = { active: false };
function updateCamera(dt = 1 / 60) {
  if (S.vr) return;
  // 滚轮缩放带阻尼：不跟手跳动，松手后自己落定
  if (camUI.zoomTo != null) {
    const d = camUI.zoomTo - camState.radius;
    if (Math.abs(d) < 0.0025) { camState.radius = camUI.zoomTo; camUI.zoomTo = null; }
    else camState.radius += d * (1 - Math.exp(-dt * 13));
  }
  camState.phi = clamp(camState.phi, -0.18, 1.09);
  const r = camState.radius;
  camera.position.set(
    camState.target.x + Math.sin(camState.theta) * Math.cos(camState.phi) * r,
    camState.target.y + Math.sin(camState.phi) * r,
    camState.target.z + Math.cos(camState.theta) * Math.cos(camState.phi) * r
  );
  clampCamera(camera.position, camState.target);   // 不穿地面、不穿墙
  camera.lookAt(camState.target);
}
function focusItem(root, radius, theta, phi) {
  const bb = bboxOf(root);
  const c = bb.getCenter(new THREE.Vector3());
  const size = bb.getSize(new THREE.Vector3()).length();
  const from = camState.target.clone(), fromR = camState.radius;
  const fromT = camState.theta, fromP = camState.phi;
  // 原来把目标高度强行抬到 1.02 m，药瓶（中心约 0.97）会被"看穿"，
  // 镜头对着瓶子上方。改成直接用包围盒中心，小件也能对准。
  const to = c.clone();
  const rTo = radius || clamp(size * 1.35, 0.32, 1.8);
  const tTo = theta == null ? 0.06 : theta;
  const pTo = phi == null ? 0.20 : phi;
  // 把目标收进取景框中央，否则选中的器材可能正藏在侧面板后面
  const anchor = Math.max(0.16, size * 0.6);
  const pose = solvePose({
    pos: [to.x + Math.sin(tTo) * Math.cos(pTo) * rTo, to.y + Math.sin(pTo) * rTo, to.z + Math.cos(tTo) * Math.cos(pTo) * rTo],
    target: [to.x, to.y, to.z], fov: camera.fov
  }, new THREE.Box3().setFromCenterAndSize(to, new THREE.Vector3(anchor, anchor, anchor)), { fit: 0, pad: 10 });
  camUI.zoomTo = null;
  const tw = tween(0.6, (t) => {
    camState.target.lerpVectors(from, pose.target, t);
    camState.radius = lerp(fromR, rTo, t);
    camState.theta = lerp(fromT, tTo, t);
    camState.phi = lerp(fromP, pTo, t);
  });
  tw.cam = true;
}
function focusView(pos, targetArr, fov, dur = 0.9) {
  const from = { theta: camState.theta, phi: camState.phi, r: camState.radius, t: camState.target.clone(), fov: camera.fov };
  const target = new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]);
  const dx = pos[0] - targetArr[0], dy = pos[1] - targetArr[1], dz = pos[2] - targetArr[2];
  const r = Math.hypot(dx, dy, dz);
  const to = { theta: Math.atan2(dx, dz), phi: Math.asin(dy / r), r, fov };
  camUI.zoomTo = null;
  const tw = tween(dur, (t) => {
    camState.theta = lerp(from.theta, to.theta, t);
    camState.phi = lerp(from.phi, to.phi, t);
    camState.radius = lerp(from.r, to.r, t);
    camState.target.lerpVectors(from.t, target, t);
    camera.fov = lerp(from.fov, to.fov, t); camera.updateProjectionMatrix();
  });
  tw.cam = true;
}


/* ---------------- pointer ---------------- */
canvas.addEventListener('pointerdown', (e) => {
  pointerState.down = true; pointerState.moved = false;
  // 左键拖动 = 平移视角（上下左右）；Shift+左键 = 旋转
  pointerState.pan = (e.button === 0 && !e.shiftKey);
  pointerState.x = e.clientX; pointerState.y = e.clientY;
  pointerState.startX = e.clientX; pointerState.startY = e.clientY;
  const hit = pick(e.clientX, e.clientY);
  pointerState.drag = null;
  if (hit && S.explode < 0.05) {
    const aid = hit.root.userData.assetId;
    if (GRAB.has(aid) && !S.vr) {
      pointerState.drag = { root: hit.root, base: hit.root.position.clone() };
      // drag plane facing camera
      const n = new THREE.Vector3(); camera.getWorldDirection(n);
      pointerState.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.point);
      pointerState.offset = hit.root.position.clone().sub(hit.point);
      canvas.style.cursor = 'grabbing';
    }
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerState.down) {
    const hit = pick(e.clientX, e.clientY);
    hover(hit ? hit.obj : null);
    return;
  }
  const dx = e.clientX - pointerState.x, dy = e.clientY - pointerState.y;
  pointerState.x = e.clientX; pointerState.y = e.clientY;
  if (Math.abs(e.clientX - pointerState.startX) + Math.abs(e.clientY - pointerState.startY) > 5) pointerState.moved = true;
  if (pointerState.drag && pointerState.moved) {
    if (S.hands) {
      const h = hands.right; h.visible = true; h.g.visible = true;
      h.g.position.copy(pointerState.drag.root.position).add(new THREE.Vector3(0.02, 0.03, 0.03));
      h.g.rotation.set(-1.05, 0.1, 0.1); h.pinch = true;
    }
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const p = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(pointerState.plane, p)) {
      const np = p.add(pointerState.offset);
      np.y = Math.max(0.915, np.y);
      pointerState.drag.root.position.copy(np);
      setDropHint(pointerState.drag.root);
    }
    return;
  }
  if (!pointerState.drag) {
    camUI.userCam = true;            // 手动接管视角后不再自动重新取景
    camUI.zoomTo = null;
    if (pointerState.pan) {
      // 平移：按相机朝向移动目标点，拖动多少走多少
      const k = Math.max(0.0004, camState.radius * 0.00125);
      const rightV = new THREE.Vector3(Math.cos(camState.theta), 0, -Math.sin(camState.theta));
      camState.target.addScaledVector(rightV, -dx * k);
      camState.target.y = clamp(camState.target.y + dy * k, 0.35, 2.2);
      camState.target.x = clamp(camState.target.x, -2.2, 2.2);
      camState.target.z = clamp(camState.target.z, -1.6, 1.6);
    } else {
      camState.theta -= dx * 0.0055;
      camState.phi = clamp(camState.phi + dy * 0.004, -0.12, 1.05);
    }
  }
});
function endPointer(e) {
  if (!pointerState.down) return;
  pointerState.down = false;
  canvas.style.cursor = 'grab';
  hideDropHint();
  if (S.hands) hands.right.pinch = false;
  if (pointerState.drag) {
    const r = pointerState.drag.root;
    r.position.y = Math.max(0.9, r.position.y);
    pointerState.drag = null;
    onDrop(r);
  } else if (!pointerState.moved) {
    const hit = pick(e.clientX, e.clientY);
    if (hit) { if (hit.obj.userData.part) selectPart(hit.obj); }
    else { S.selectedPart = null; boxHelper.visible = false; }
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

/* 双击器材：选中并怼近看（比在右侧清单里找快） */
canvas.addEventListener('dblclick', (e) => {
  const hit = pick(e.clientX, e.clientY);
  if (!hit || !hit.root) return;
  if (!hit.root.userData.assetId) return;
  selectItem(hit.root);
  focusItem(hit.root, 0.42);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camUI.userCam = true;
  const f = Math.exp(e.deltaY * 0.0011);
  const base = camUI.zoomTo != null ? camUI.zoomTo : camState.radius;
  // 进入微观视图后：滚轮就是在溶液里推进/后退，不再受 0.2 m 下限限制
  const inMicro = !!(window.SUPERLAB && window.SUPERLAB.X && window.SUPERLAB.X.microOn);
  if (inMicro) {
    camUI.zoomTo = clamp(base * f, 0.012, 0.55);
    return;
  }
  camUI.zoomTo = clamp(base * f, 0.2, 3.4);
  // 放大时轻轻往光标下的物件靠过去：凑近看凹液面/刻度时更省力
  if (f < 1) {
    const now = performance.now();
    if (now - (camUI.pickT || 0) > 70) {
      camUI.pickT = now;
      const hit = pick(e.clientX, e.clientY);
      if (hit && hit.point && hit.point.y > 0.9) {
        camState.target.lerp(hit.point, clamp((1 - f) * 0.55, 0, 0.06));
        camState.target.y = clamp(camState.target.y, 0.94, 1.62);
      }
    }
  }
}, { passive: false });
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------------- 拖动提示：把「该放哪儿」画出来 ---------------- */
const dropRing = new THREE.Mesh(
  new THREE.RingGeometry(0.095, 0.128, 48),
  new THREE.MeshBasicMaterial({ color: 0x41e3cf, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
);
dropRing.rotation.x = -Math.PI / 2;
dropRing.visible = false;
dropRing.renderOrder = 3;
scene.add(dropRing);
let dropLabel = null;
function bathTop() {
  const b = roots.bath; if (!b) return new THREE.Vector3(-0.32, 1.0, -0.05);
  const bb = bboxOf(b);
  if (!isFinite(bb.min.x)) return new THREE.Vector3(-0.32, 1.0, -0.05);
  const c = bb.getCenter(new THREE.Vector3());
  return new THREE.Vector3(c.x, bb.max.y, c.z);
}
function setDropHint(root) {
  const aid = root && root.userData.assetId;
  if (aid !== 'beaker') { hideDropHint(); return; }
  const tp = bathTop();
  const d = Math.hypot(root.position.x - tp.x, root.position.z - tp.z);
  const near = d < 0.18;
  dropRing.visible = true;
  dropRing.position.set(tp.x, tp.y + 0.004, tp.z);
  dropRing.material.opacity = near ? 0.98 : 0.42;
  dropRing.material.color.set(near ? 0x7dff6a : 0x41e3cf);
  if (!dropLabel) {
    dropLabel = document.createElement('div');
    dropLabel.className = 'lbl dz';
    labelLayer.appendChild(dropLabel);
  }
  dropLabel.textContent = near ? '松手 · 放入 37 °C 水浴' : '拖到这里 · 37 °C 水浴';
  dropLabel.classList.toggle('hot', near);
  const s = project(new THREE.Vector3(tp.x, tp.y + 0.03, tp.z));
  dropLabel.style.left = s.x + 'px';
  dropLabel.style.top = (s.y - 16) + 'px';
  dropLabel.classList.remove('hidden');
}
function hideDropHint() {
  dropRing.visible = false;
  if (dropLabel) dropLabel.classList.add('hidden');
}

function onDrop(root) {
  const aid = root.userData.assetId;
  if (aid === 'beaker') {
    // dropped in bath?
    const tp = bathTop();
    if (Math.hypot(root.position.x - tp.x, root.position.z - tp.z) < 0.18) {
      toast('烧杯已放入 37 °C 水浴，等待反应…');
      S.bathHot = true; S.temp = 37.0; updateMetrics();
      if (devices.bubbles) devices.bubbles.visible = true;
      if (S.step === 5) markStep(5);
    }
  }
  if (aid === 'beaker' && S.step >= 6 && S.step <= 7) {
    const tip = new THREE.Vector3(roots.burette.position.x, 0.945, roots.burette.position.z);
    if (root.position.distanceTo(tip) < 0.12 && !S.titrating) startTitration(false);
  }
  if (aid === 'beaker' && S.step === 10) {
    const wp = roots.waste_beaker.position;
    if (root.position.distanceTo(new THREE.Vector3(wp.x, 0.95, wp.z)) < 0.13) { S.cleaned = true; markStep(10); }
  }
  if (aid === 'weigh_paper') {
    const pan = partNode('balance', 'balance.pan');
    if (pan) {
      const pb = bboxOf(pan).getCenter(new THREE.Vector3());
      if (root.position.distanceTo(new THREE.Vector3(pb.x, root.position.y, pb.z)) < 0.1) {
        root.position.set(pb.x, pb.y + 0.004, pb.z);
        toast('称量纸已放到称盘中央');
      }
    }
  }
}

/* ---------------- HUD ---------------- */
function updateMetrics() {
  $('mPH').textContent = (S.calPH ?? S.pH).toFixed(2);
  $('mVol').textContent = S.V.toFixed(2);
  $('mTemp').textContent = S.temp.toFixed(1);
  $('mMass').textContent = S.weight.toFixed(3);
  $('mVend').textContent = S.Vend ? S.Vend.toFixed(2) : '—';
  $('mCap').textContent = S.calcDone ? (S.calcCap ?? capacityAt(S.V)).toFixed(2) : '—';
  $('liveState').textContent = S.started ? (S.paused ? '已暂停' : '进行中') : '待开始';
}
function curveCompleted() { return !!(S && (S.forceFull || (S.V > 0 && (S.recorded || S.calcDone || S.Vend > 0 || (S.done && (S.done[7] || S.done[8] || S.done[10])))))); }
function drawChart() {
  const cv = $('chart'); const g = cv.getContext('2d');
  const w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,200,220,.14)'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const x = 34 + (w - 48) * i / 4; g.beginPath(); g.moveTo(x, 8); g.lineTo(x, h - 22); g.stroke(); }
  for (let i = 0; i <= 4; i++) { const y = 8 + (h - 30) * i / 4; g.beginPath(); g.moveTo(34, y); g.lineTo(w - 14, y); g.stroke(); }
  const complete = curveCompleted();
  const vmax = complete ? 50 : Math.min(50, Math.max(0, S.V));
  if (vmax > 0.02) {
    // 到达终点后补全到 50 mL：先画完整理论曲线（细），再叠实测段（粗）
    g.beginPath();
    for (let i = 0; i <= 220; i++) {
      const v = vmax * i / 220, ph = phFull(v);
      const x = 34 + (w - 48) * (v / 50);
      const y = 8 + (h - 30) * (1 - clamp((ph - 0.5) / 12.5, 0, 1));
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = complete ? 'rgba(65,227,207,.45)' : 'rgba(65,227,207,.85)';
    g.lineWidth = complete ? 1.2 : 2; g.stroke();
    if (complete && S.V > .02) {
      g.beginPath();
      for (let i = 0; i <= 160; i++) {
        const v = Math.min(S.V, 50) * i / 160, ph = phFull(v);
        const x = 34 + (w - 48) * (v / 50), y = 8 + (h - 30) * (1 - clamp((ph - .5) / 12.5, 0, 1));
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = 'rgba(65,227,207,.95)'; g.lineWidth = 2.2; g.stroke();
    }
  } else if (complete) {
    g.beginPath();
    for (let i = 0; i <= 220; i++) { const v = 50 * i / 220, ph = phFull(v); const x = 34 + (w - 48) * v / 50, y = 8 + (h - 30) * (1 - clamp((ph - .5) / 12.5, 0, 1)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.strokeStyle = 'rgba(65,227,207,.45)'; g.lineWidth = 1.2; g.stroke();
  }
  for (const m of (S.chartMarks || [])) {
    const mx = 34 + (w - 48) * clamp(m.V / 50, 0, 1);
    const my = 8 + (h - 30) * (1 - clamp((m.pH - 0.5) / 12.5, 0, 1));
    g.fillStyle = '#ffb454'; g.beginPath(); g.arc(mx, my, 3.4, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,230,180,.9)'; g.font = '9px monospace'; g.fillText(m.V.toFixed(1) + ' / ' + m.pH.toFixed(2), mx + 5, my - 5);
  }
  if (S.V > 0) {
    const x = 34 + (w - 48) * (S.V / 50);
    const y = 8 + (h - 30) * (1 - clamp((S.pH - 0.5) / 12.5, 0, 1));
    g.fillStyle = '#ffb454'; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(150,200,215,.6)'; g.font = '11px monospace';
  g.fillText('pH', 8, 18); g.fillText('V/mL', w - 54, h - 6);
  g.fillText(K.endpoint.toFixed(2), 6, 8 + (h - 30) * (1 - (K.endpoint - 0.5) / 12.5));
}
function updateHUD() {
  if (devices.balance) devices.balance.draw((g, w, h) => {
    g.fillStyle = '#071a1d'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(65,227,207,.12)'; g.fillRect(0, 0, w, h * 0.18);
    g.fillStyle = '#8ffff0'; g.font = '600 ' + Math.round(h * 0.6) + 'px "Cascadia Mono",monospace';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText(S.weight ? S.weight.toFixed(4) : '0.0000', w * 0.80, h * 0.56);
    g.font = '500 ' + Math.round(h * 0.3) + 'px "Cascadia Mono",monospace'; g.fillStyle = '#5ad8c8';
    g.fillText('g', w * 0.92, h * 0.6);
    g.font = '500 ' + Math.round(h * 0.2) + 'px "Cascadia Mono",monospace'; g.textAlign = 'left'; g.fillStyle = '#3fa79e';
    g.fillText('FA2204B', w * 0.04, h * 0.16);
  });
  if (devices.ph) devices.ph.draw((g, w, h) => {
    g.fillStyle = '#061a1d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#95fff0'; g.font = '600 ' + Math.round(h * 0.54) + 'px "Cascadia Mono",monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((S.calPH ?? S.pH).toFixed(2), w * 0.5, h * 0.54);
    g.font = '500 ' + Math.round(h * 0.16) + 'px "Cascadia Mono",monospace'; g.fillStyle = '#4fd8c8';
    g.fillText('pH', w * 0.14, h * 0.16); g.textAlign = 'right'; g.fillText(S.temp.toFixed(1) + ' °C', w * 0.95, h * 0.16);
  });
  if (devices.bath) devices.bath.draw((g, w, h) => {
    g.fillStyle = '#061a1d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8ffff0'; g.font = '600 ' + Math.round(h * 0.5) + 'px "Cascadia Mono",monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.temp.toFixed(1) + ' °C', w * 0.5, h * 0.56);
    g.font = '500 ' + Math.round(h * 0.15) + 'px "Cascadia Mono",monospace'; g.fillStyle = '#4fd8c8';
    g.fillText('SET 37.0', w * 0.5, h * 0.14);
  });
  drawChart();
  updateMetrics();
}

/* ---------------- animation loop ---------------- */
const clock = new THREE.Clock();
const TURBO = /[?&]turbo=1/.test(location.search);
let renderHook = null;
function renderFrame() {
  if (renderHook) renderHook();
  else renderer.render(scene, camera);
}
function frame() {
  const dt = TURBO ? 1.0 : Math.min(0.05, clock.getDelta());
  if (S.paused) {
    updateCamera(dt);
    updateExtras(0);
    renderFrame();
    return;
  }
  S.t += dt;
  updateTweens(dt);
  updateExplode(dt);
  updateCamera(dt);
  updateExtras(dt);
  if (S.hands || S.simXR) updateSimHands();
  if (S.vr) updateXRHands();
  if (S.vr) updateLocomotion(dt);
  if (S.simXR || S.vr) {
    S.panelT = (S.panelT || 0) + dt;
    if (S.panelT > 0.4) { S.panelT = 0; updateVRPanels(); }
  }
  S._lblT = (S._lblT || 0) + dt;
  if (S._lblT > 0.034) { S._lblT = 0; updateLabels(); }
  // 磁力搅拌子 / 涡流
  if (devices.stirBar) {
    devices.stirBar.rotation.y += dt * (S.stir ? 16 : 0.4);
    if (devices.vortex) {
      const liq = devices.beakerLiquid;
      devices.vortex.visible = !!S.stir && !!liq && liq.visible;
      if (liq) devices.vortex.position.y = liq.position.y + liq.scale.y / 2 - 0.25;
      devices.vortex.rotation.y += dt * 3.2;
    }
    if (devices.stirRing) {
      const liq = devices.beakerLiquid;
      devices.stirRing.visible = !!S.stir && !!liq && liq.visible;
      if (liq) devices.stirRing.position.y = liq.position.y + liq.scale.y / 2 + 0.01;
      devices.stirRing.rotation.z += dt * 4; devices.stirRing.scale.setScalar(1 + Math.sin(performance.now() * 0.004) * 0.04);
    }
  }
  updatePhCable();
  if (devices.phPulse && devices.phCurve) {
    const phShow = !window.SUPERLAB || !window.SUPERLAB.X.inspectOn || window.SUPERLAB.X.inspectAid === 'ph_meter' || window.SUPERLAB.X.inspectAid === 'ph_electrode';
    if (devices.phCable) devices.phCable.visible = phShow;
    if (devices.phBncBoot) devices.phBncBoot.visible = phShow;
    const tt = (performance.now() / 2400) % 1;
    devices.phPulse.position.copy(devices.phCurve.getPointAt(tt));
    devices.phPulse.visible = phShow;
    devices.phPulse.scale.setScalar(0.7 + Math.sin(performance.now() * 0.008) * 0.25);
    if (devices.phCapRing) devices.phCapRing.material.opacity = .45 + Math.sin(performance.now() * 0.004) * .25;
  }
  if (devices.bubbles && devices.bubbles.visible) {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 90; i++) {
      const b = devices.bubbleSeed[i];
      b.y += dt * b.sp * 3;
      if (b.y > 6.5) { b.y = 0; b.r = Math.random() * 2.6; b.a = Math.random() * TAU; }
      dummy.position.set(Math.cos(b.a) * b.r, 0.4 + b.y, Math.sin(b.a) * b.r);
      dummy.scale.setScalar(0.5 + b.sp * 0.5);
      dummy.updateMatrix(); devices.bubbles.setMatrixAt(i, dummy.matrix);
    }
    devices.bubbles.instanceMatrix.needsUpdate = true;
  }
  if (S.titrating && S.titRate > 0) {
    const rate = (S.titRate / 100) * 2.5;
    S.V = Math.min(50, S.V + rate * dt);
    setBuretteVolume(S.V);
    if (window.__PPE_COPIES && window.__PPE_COPIES.length) {   // __ppeSync
    for (const o of window.__PPE_COPIES) { const own = o.userData.__owner; if (own) o.visible = own.visible; }
  }
  S.pH = phAt(S.V);
    S.dropT = (S.dropT || 0) + dt;
    if (S.dropT > 1 / (S.dropRate || 6)) { S.dropT = 0; spawnDrop(); }
    document.getElementById('titVolTxt').textContent = S.V.toFixed(2) + ' mL';
    // 到终点：提示后自动收手停下，底部按钮同步为「停止滴定」→「下一步」
    if (!S._epHit && S.V > 5 && S.pH >= K.endpoint) {
      S._epHit = true;
      S.Vend = S.Vend || S.V;
      S.epReady = true;
      markStep(7);
      // 到终点不收手：切到逐滴慢放，读数继续走，由用户按「停止滴定」决定何时停
      S.titRate = Math.min(S.titRate, 6);
      const trS = document.getElementById('titRate'); if (trS) trS.value = S.titRate;
      const tfS = document.getElementById('titFlowTxt'); if (tfS) tfS.textContent = S.titRate + ' %';
      toast('已到终点：pH ' + S.pH.toFixed(2) + '，消耗 NaOH ' + S.V.toFixed(2) + ' mL；' +
        '曲线标记为终点，读数还在变，按「停止滴定」收手', 'good');
      updateStepUI();
    }
    if (S.V >= 49.97) {                       // 只有滴定管滴空才停
      S.titrating = false; S.titRate = 0;
      const tr = document.getElementById('titRate'); if (tr) tr.value = 0;
      showTitPanel(false);
      toast('滴定管已滴空（50.00 mL）');
      updateStepUI();
    }
  }
  S.pH = phAt(S.V);
  if (devices.beakerLiquid && devices.beakerLiquid.visible) {
    const lv = devices.beakerLiquid;
    const vol = (S.liquidVol || 0) + (S.V || 0);
    if (vol > 0) {
      const want = clamp(vol * 0.0284, 0.06, 8.0);
      lv.scale.y = want;
      lv.position.y = 0.22 + want / 2;
    }
  }
  S._hudT = (S._hudT || 0) + dt;
  if (S._hudT > 0.1) {
    S._hudT = 0; updateHUD(); drawNotebook();
    if (S._uiTit !== S.titrating) { S._uiTit = S.titrating; updateStepUI(); }
    if (S.titrating || S.V > 0) setBuretteVolume(S.V);   // 读数放大镜与滴定体积始终一致
    updatePHLCD();
  }
  renderFrame();
}
renderer.setAnimationLoop(frame);

/* ---------------- buttons ---------------- */
function boot() {
  loadKit().then(() => {
    buildUI();
    updateHUD();
    $('loading').style.opacity = '0';
    setTimeout(() => $('loading').classList.add('hidden'), 500);
    try { initExtras(LAB); } catch (e) { console.error('[EXTRAS]', e); }
    exposeDebug();
    { const d = document.createElement('div'); d.id = 'buildStamp'; d.textContent = 'BUILD 2026-12-07 · R29'; d.style.cssText = 'position:fixed;left:16px;bottom:6px;z-index:99;font:9px monospace;color:rgba(120,200,215,.6);letter-spacing:.08em;pointer-events:none'; document.body.appendChild(d); }
  }).catch((e) => {
    console.error('[KIT]', e);
    $('loading').innerHTML = '<div style="color:#ff9b9b;font:12px monospace;max-width:70vw">资产载入失败：' + e.message + '</div>';
  });
}
document.addEventListener('DOMContentLoaded', () => {});
boot();

$('introStart').onclick = () => { $('intro').style.opacity = '0'; setTimeout(() => $('intro').classList.add('hidden'), 500); S.started = true; };
$('introExplore').onclick = () => { $('intro').style.opacity = '0'; setTimeout(() => $('intro').classList.add('hidden'), 500); S.started = true; selectItem(roots.balance); focusItem(roots.balance, 0.55); };
$('introVR').onclick = () => showHelp('vr');

document.querySelectorAll('#modeSeg button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('#modeSeg button').forEach((x) => x.classList.toggle('on', x === b));
  S.mode = b.dataset.mode;
  document.body.dataset.mode = S.mode;
  updateStepUI();
  const tips = {
    guide: '引导模式：必须按 SOP 顺序完成，点后面的步骤会被拦住',
    practice: '练习模式：可任意跳步，提示常显',
    exam: '考核模式：可任意跳步，已隐藏口头提示，交卷后给分',
    free: '自由模式：全部解锁，任何器材都能点开看'
  };
  toast(tips[S.mode] || ('已切换为' + b.textContent + '模式'));
});
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'pane-' + b.dataset.tab));
});
$('btnSplit').onclick = () => {
  if (!S.selected) { toast('先点击一件器材'); return; }
  setExplode(S.selected, S.explode < 0.5);
};
$('btnFocus').onclick = () => { if (S.selected) focusItem(S.selected, 0.5); };
$('btnExplode').onclick = () => {
  if (!S.selected) { toast('先点击一件器材，或在左侧器材清单选择'); return; }
  setExplode(S.selected, S.explode < 0.5);
};
$('btnLabels').onclick = () => {
  S.labels = !S.labels; $('btnLabels').classList.toggle('on', S.labels);
  if (!S.labels) clearLabels();
  toast(S.labels ? '部件名称已开启' : '部件名称已关闭');
};
$('btnXray').onclick = () => {
  S.xray = !S.xray; $('btnXray').classList.toggle('on', S.xray); applyXray();
  toast(S.xray ? '剖视透视：玻璃件半透明，可看到液柱与电极' : '已恢复实体渲染');
};
$('btnHands').onclick = () => {
  S.hands = !S.hands; $('btnHands').classList.toggle('on', S.hands);
  showHands(S.hands);
  if (S.hands) enableHandsDemo(); else toast('双手已隐藏');
  toast(S.hands ? '双手演示已开启：捏合抓取器材' : '双手演示已关闭');
};
$('btnVR').onclick = () => {
  if (S.simXR) {
    S.simXR = false;
    document.body.classList.remove('simvr');
    $('vrNote').classList.add('hidden');
    showHands(false);
    vrStepPanel.mesh.visible = vrDataPanel.mesh.visible = false;
    camState.target.set(0, 1.04, 0.02); camState.radius = 3.1;
    return;
  }
  enterVR();
};
$('btnHelp').onclick = () => showHelp();
$('btnReset').onclick = () => resetAll();
$('btnDemo').onclick = () => runDemo();
$('btnDo').onclick = () => doStep();
$('titRate').addEventListener('input', (e) => {
  S.titRate = +e.target.value;
  $('titFlowTxt').textContent = S.titRate + ' %';
  if (S.titRate > 0) S.titrating = true;
});

let busy = false;
const BEAKER_HOME = new THREE.Vector3(0.10, 0.9490, 0.05);
const BEAKER_TITRATE = new THREE.Vector3(0.335, 0.9490, 0.060);
const STIRRER_TITRATE = new THREE.Vector3(0.335, 0.900, 0.060);
const BATH_SPOT = new THREE.Vector3(-0.32, 1.047, -0.05);
const ELECTRODE_HOME = new THREE.Vector3(0.712, 0.990, 0.116);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function waitFor(cond, ms) {
  return new Promise((res) => {
    const t0 = performance.now();
    const iv = setInterval(() => {
      if (cond() || performance.now() - t0 > ms) { clearInterval(iv); res(!!cond()); }
    }, 80);
  });
}
function moveTo(obj, to, dur) {
  const from = obj.position.clone();
  return new Promise((res) => {
    const tw = tween(dur || 0.8, (t) => obj.position.lerpVectors(from, to, t));
    tw.onDone = res;
  });
}
/* 绕水浴上空的搬运：先垂直抬起，再从高处掠过，最后落位 */
async function carryOver(obj, target, liftY = 1.17) {
  const from = obj.position.clone();
  const up = new THREE.Vector3(from.x, Math.max(from.y, liftY), from.z);
  const across = new THREE.Vector3(target.x, Math.max(from.y, liftY), target.z);
  await moveTo(obj, up, 0.32);
  await new Promise((res) => {
    const tw = tween(0.62, (t) => {
      const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      obj.position.x = lerp(up.x, across.x, e);
      obj.position.z = lerp(up.z, across.z, e);
      obj.position.y = lerp(up.y, across.y, e) + Math.sin(Math.PI * t) * 0.035;
    });
    tw.onDone = res;
  });
  await moveTo(obj, target, 0.34);
}
function tweenScale(obj, to, dur) {
  const from = obj.scale.clone();
  return new Promise((res) => {
    const tw = tween(dur, (t) => obj.scale.lerpVectors(from, to, t));
    tw.onDone = res;
  });
}
function markStep(i) {
  S.done[i] = true;
  if (S.step === i) S.step = Math.min(10, i + 1);
  updateStepUI();
  toast('步骤完成：' + STEP_DEFS[i][0]);
}
function updatePPE() {
  document.querySelectorAll('#ppeRow span').forEach((el) => el.classList.toggle('on', !!S.ppe[el.dataset.ppe]));
}
function showBeakerLiquid(h) {
  const liq = devices.beakerLiquid; if (!liq) return;
  liq.visible = true;
  liq.material.transmission = 0; liq.material.opacity = .42; liq.material.color.set(0xeadfb6);
  const cm = h == null ? 2.84 : h;
  liq.scale.y = cm;
  liq.position.y = 0.22 + cm / 2;
}
function showBuretteLiquid() {
  const bl = devices.buretteLiquid; if (!bl) return;
  bl.visible = true; setBuretteVolume(S.V);
}
function setBuretteVolume(V) {
  const bl = devices.buretteLiquid, men = devices.meniscus; if (!bl) return;
  const top = 75.5 - V;
  const bottom = 2.6;
  const hgt = Math.max(0.4, top - bottom);
  bl.scale.y = hgt; bl.position.y = (top + bottom) / 2;
  if (men) { men.visible = true; men.position.y = top; }
}
function animateTemp(target) {
  const from = S.temp;
  tween(1.8, (t) => { S.temp = lerp(from, target, t); });
}
function streamAt(pos, height, color, dur) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0016, height, 8),
    new THREE.MeshBasicMaterial({ color: color || 0xe8e0c4, transparent: true, opacity: 0.65, toneMapped: false }));
  m.position.copy(pos);
  scene.add(m);
  setTimeout(() => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }, dur || 900);
  return m;
}
function focusBurette() {
  if (devices.meniscus) {
    const wp = devices.meniscus.getWorldPosition(new THREE.Vector3());
    camState.target.copy(wp);
    camState.radius = 0.36; camState.phi = 0.05; camState.theta = 0.80;
  }
}
function showTitPanel(on) {
  $('titpanel').classList.toggle('hidden', !on);
  if (on) setTimeout(() => { try { $('titpanel').scrollIntoView({ block: 'nearest' }); } catch (_) {} }, 120);
  if (on) { S.titrating = true; S.titRate = 0; $('titRate').value = 0; $('titFlowTxt').textContent = '0 %'; }
}
/* 滴定管出液口（真实几何最低点）与锥形瓶液面 */
function buretteTipWorld() {
  const b = roots.burette;
  if (!b) return new THREE.Vector3(0.335, 1.02, 0.06);
  // 取最靠下的那一块网格（尖嘴）的中心，而不是整根滴定管的包围盒中心
  let best = null;
  b.updateWorldMatrix(true, false);
  b.traverse((o) => {
    if (!o.isMesh) return;
    const bb = new THREE.Box3().setFromObject(o);
    if (!isFinite(bb.min.x)) return;
    if (!best || bb.min.y < best.min.y) best = { min: bb.min.y, cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2, h: bb.max.y - bb.min.y };
  });
  if (!best) { const w = b.getWorldPosition(new THREE.Vector3()); return w; }
  return new THREE.Vector3(best.cx, best.min - 0.0005, best.cz);
}
function beakerSurfaceWorld() {
  const b = roots.beaker;
  const liq = devices.beakerLiquid;
  if (liq && liq.visible) {
    // 液面高度必须取世界包围盒顶面：液柱网格的局部高度不是 1，
    // 旧写法 p.y + scale.y*0.5 会把液面算到半空（滴管被顶到 2 m 高）。
    liq.updateWorldMatrix(true, false);
    const bb = bboxOf(liq);
    const c = bb.getCenter(new THREE.Vector3());
    return new THREE.Vector3(c.x, bb.max.y, c.z);
  }
  if (!b) return new THREE.Vector3(0.1, 0.95, 0.05);
  const bb = bboxOf(b);
  const c = bb.getCenter(new THREE.Vector3());
  return new THREE.Vector3(c.x, bb.min.y + (bb.max.y - bb.min.y) * 0.62, c.z);
}
function spawnDrop() {
  const tip = buretteTipWorld();
  const surf = beakerSurfaceWorld();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.0017, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x9ffff4, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = 9;
  m.position.copy(tip);
  m.scale.set(1, 1.5, 1);                              // 下落时被拉长成水滴
  scene.add(m);
  const from = tip.clone();
  const to = new THREE.Vector3(tip.x, surf.y, tip.z);   // 竖直落下，落点就在管口正下方
  const tw = tween(0.42, (t) => {
    const k = t * t;                                    // 越落越快
    m.position.y = lerp(from.y, to.y, k);
    m.scale.setScalar(1 + t * 0.35);
  });
  tw.onDone = () => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); spawnRipple(to); };
}
function spawnRipple(at) {
  const beaker = roots.beaker, liq = devices.beakerLiquid;
  if (!beaker || !liq || !liq.visible) return;
  const p = at || beakerSurfaceWorld();
  const local = beaker.worldToLocal(p.clone());
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0012, 0.0019, 28),
    new THREE.MeshBasicMaterial({ color: 0xa8fff4, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(local.x, local.y + 0.0008, local.z);
  ring.renderOrder = 8; beaker.add(ring);
  const tw = tween(0.7, (t) => { ring.scale.setScalar(1 + t * 6); ring.material.opacity = .55 * (1 - t); });
  tw.onDone = () => { beaker.remove(ring); ring.geometry.dispose(); ring.material.dispose(); };
}
function startTitration(auto) {
  if (!S.assayChosen) {
    if (auto) {
      S.assayChosen = true; S.assay = { drug: 'combo', indicator: 'methyl', mass: 0.8, cap: 8.8, endpoint: 3.5 };
      S.indicator = 'methyl'; S.targetMass = 0.8; K.cap = 8.8; K.mass = 0.8; K.endpoint = 3.5;
    } else {
      if (window.__openTitGate) window.__openTitGate();
      toast('请先在「滴定前配置」选择样品、滴定试剂与指示剂');
      return;
    }
  }
  if (S.titrating) return;
  S.stir = true;
  // 开滴定前先把锥形瓶挪到管口正下方，液滴才会落进瓶里
  if (roots.beaker) {
    const tip = buretteTipWorld();
    const bb = bboxOf(roots.beaker);
    if (isFinite(bb.min.x)) {
      const c = bb.getCenter(new THREE.Vector3());
      const dx = tip.x - c.x, dz = tip.z - c.z;
      if (Math.hypot(dx, dz) > 0.012) {
        const want = roots.beaker.position.clone().add(new THREE.Vector3(dx, 0, dz));
        moveTo(roots.beaker, want, 0.65);
      }
    }
  }
  toast(S.buretteType === 'base' ? '磁力搅拌器已开启；碱式滴定管：捏玻璃球放液' : '磁力搅拌器已开启；酸式滴定管：打开旋塞放液');
  const isBase = S.buretteType === 'base';
  if (devices.baseTube) devices.baseTube.visible = false;   // 橡胶管会垂进杯口挡视线，直接不显示
  if (partsByItem.burette) for (const p of partsByItem.burette) {
    const pid = (p.userData.part && p.userData.part.part_id) || '';
    if (/stopcock|cock/i.test(pid)) p.visible = !isBase;
  }
  if (roots.stirrer) moveTo(roots.stirrer, STIRRER_TITRATE, 0.7);
  moveTo(roots.beaker, BEAKER_TITRATE, 0.7);
  if (roots.ph_electrode) {
    const e = roots.ph_electrode;
    moveTo(e, new THREE.Vector3(e.position.x, 1.23, e.position.z), 0.42).then(() =>
      moveTo(e, new THREE.Vector3(0.352, 1.23, 0.085), 0.45)).then(() =>
      moveTo(e, new THREE.Vector3(0.352, 0.982, 0.085), 0.65));
  }
  if (roots.beaker) focusItem(roots.beaker, 0.72);
  if (!S.indicatorAdded) {
    S.indicatorAdded = true;
    if (devices.beakerLiquid) devices.beakerLiquid.material.color.set(0xeef6f8);   // 加酸后保持无色
  }
  showBuretteLiquid();
  if (devices.beakerLiquid) { devices.beakerLiquid.visible = true; devices.beakerLiquid.material.transmission = 0; devices.beakerLiquid.material.opacity = .46; devices.beakerLiquid.material.color.set(0xf2e2b8); }
  showTitPanel(true);
  if (!auto) { S.titRate = 18; $('titRate').value = 18; $('titFlowTxt').textContent = '18 %'; }
  updateStepUI();
  if (auto) { S.titRate = 55; $('titRate').value = 55; $('titFlowTxt').textContent = '55 %'; }
  toast('滴定开始：开旋塞放液，接近 pH ' + K.endpoint.toFixed(2) + ' 时逐滴加入');
}
async function doStep() {
  if (!S.started) { S.started = true; toast('实验开始：请先完成个人防护'); $('btnDo').textContent = '执行本步'; return; }
  // 滴定进行中：这颗按钮就是「停止滴定」，点一下立刻停
  if (S.titrating) {
    S.titrating = false; S.titRate = 0;
    const tr = document.getElementById('titRate'); if (tr) tr.value = 0;
    showTitPanel(false);
    updateStepUI();
    toast('已停止滴定：V = ' + S.V.toFixed(2) + ' mL' + (S.Vend ? '（终点 ' + S.Vend.toFixed(2) + ' mL 已记录）' : ''));
    return;
  }
  if (busy) {
    // 演示还没放完就点了「下一步」：立刻跳到下一步，不再等动画
    S.skipDemo = true;
    const nx = Math.min(10, S.step + 1);
    markStep(S.step);
    S.step = nx; S.skipDemo = false;
    updateStepUI();
    toast('已跳过演示，进入第 ' + String(nx + 1).padStart(2, '0') + ' 步', 'good');
    return;
  }
  const i = S.step;
  if (S.done[i]) { if (i < 10) { S.step = i + 1; updateStepUI(); } return; }
  busy = true; S.busy = true; $('btnDo').disabled = true; $('btnDo').textContent = '执行中…';
  try { await runStep(i, false); } catch (e) { console.error(e); toast('步骤执行失败：' + e.message, 'bad'); }
  busy = false; S.busy = false; $('btnDo').disabled = false; updateStepUI();
}
async function pourIntoBeaker(color = 0xf0e8cf) {
  const beaker = roots.beaker, bottle = roots.bottle_hcl;
  if (!beaker || !bottle) return;
  const home = bottle.position.clone(), rot = bottle.rotation.clone();
  const pourPose = new THREE.Vector3(beaker.position.x - 0.175, beaker.position.y + 0.07, beaker.position.z);
  await carryOver(bottle, pourPose, 1.18);
  await new Promise((res) => { const tw = tween(0.55, (t) => { bottle.rotation.z = -1.38 * t; }); tw.onDone = res; });
  const mouth = bottle.localToWorld(new THREE.Vector3(0, 17.8, 0));
  const top = beaker.position.y + 0.035;
  const height = Math.max(0.02, mouth.y - top);
  streamAt(new THREE.Vector3(mouth.x, (mouth.y + top) / 2, mouth.z), height, color, 2200);
  const liq = devices.beakerLiquid;
  if (liq) {
    liq.visible = true;
    const from = liq.scale.clone();
    await new Promise((res) => { const tw = tween(1.0, (t) => { liq.scale.y = lerp(from.y, 2.84, t); liq.position.y = 0.22 + liq.scale.y / 2; }); tw.onDone = res; });
  }
  await sleep(350);
  await new Promise((res) => { const tw = tween(0.45, (t) => { bottle.rotation.z = -1.38 * (1 - t); }); tw.onDone = res; });
  await carryOver(bottle, home, 1.18);
  bottle.rotation.copy(rot);
}

/* 装电极前：蒸馏水冲洗球泡，再用滤纸吸干，避免残留液稀释样品 */
async function rinseElectrode() {
  const el = roots.ph_electrode;
  if (!el) return;
  const tip = el.position.clone();
  toast('蒸馏水冲洗电极球泡，再用滤纸轻轻吸干——残留水会稀释样品');
  streamAt(new THREE.Vector3(tip.x, tip.y + 0.075, tip.z), 0.08, 0xd8ecf2, 1500);
  await sleep(520);
  const drops = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.0021, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xcdeeff, roughness: .12, transparent: true, opacity: .92 }));
    m.position.set(tip.x + (Math.random() - .5) * 0.026, tip.y + 0.07, tip.z + (Math.random() - .5) * 0.026);
    scene.add(m); drops.push(m);
  }
  const t0 = performance.now();
  await new Promise((res) => {
    let done = false;
    const finish = () => { if (!done) { done = true; res(); } };
    setTimeout(finish, 1400);                       // 兜底：rAF 被节流也不会卡住流程
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 1200);
      drops.forEach((m, i) => {
        const kk = Math.min(1, k * 1.15 + i * 0.035);
        m.position.y = lerp(tip.y + 0.07, tip.y - 0.035, kk);
      });
      if (k < 1) requestAnimationFrame(step); else finish();
    };
    step();
  });
  drops.forEach((m) => { scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.0025, 18),
    new THREE.MeshStandardMaterial({ color: 0xf8f8f3, roughness: .95 }));
  paper.rotation.z = Math.PI / 2;
  paper.position.set(tip.x - 0.05, tip.y + 0.006, tip.z);
  scene.add(paper);
  for (let i = 0; i < 2; i++) {
    const a0 = paper.position.x;
    tween(0.4, (t) => { paper.position.x = lerp(a0, tip.x + 0.004, t); });
    await sleep(430);
    const a1 = paper.position.x;
    tween(0.4, (t) => { paper.position.x = lerp(a1, tip.x - 0.05, t); });
    await sleep(430);
  }
  scene.remove(paper); paper.geometry.dispose(); paper.material.dispose();
  toast('球泡已冲洗并吸干，插入样品液');
  await sleep(180);
}
async function runStep(i, auto) {
  if (i === 0) {
    S.ppe = { goggles: true, gloves: true, coat: true }; updatePPE();
    for (const id of ['goggles', 'gloves']) if (roots[id]) roots[id].visible = false;
    toast('护目镜、丁腈手套、白大衣已佩戴；接触盐酸前防护不可少。');
    await sleep(500); markStep(0);
  } else if (i === 1) {
    if (!auto && window.SUPERLAB && window.SUPERLAB.startInspect) { window.SUPERLAB.startInspect(); return; }
    const seq = [['balance', '天平水平泡居中，防风罩开合正常'], ['burette', '滴定管无气泡，PTFE 旋塞灵活'], ['bottle_hcl', '试剂标签清晰，浓度 0.1000 mol/L']];
    for (const [aid, msg] of seq) {
      if (roots[aid]) focusItem(roots[aid], aid === 'balance' ? 0.95 : (aid === 'burette' ? 1.2 : 0.42));
      toast(msg); await sleep(1100);
    }
    S.inspected = 3; markStep(1);
  } else if (i === 2) {
    if (!auto && window.SUPERLAB && window.SUPERLAB.startCalibration) { window.SUPERLAB.startCalibration(); return; }
    if (roots.ph_meter) focusItem(roots.ph_meter, 0.5);
    toast('用 pH 4.00 与 6.86 缓冲液两点校准：斜率 99.2%，零点偏移 +0.01');
    await sleep(1300); S.calibrated = true; markStep(2);
  } else if (i === 3) {
    // 先看整体，再切近景；多余器材后移
    const moved = [];
    const park = (id, p) => { const r = roots[id]; if (r) { moved.push([r, r.position.clone()]); moveTo(r, p, .55); } };
    if (roots.balance) focusView([-1.28, 1.58, 1.58], [-0.88, 1.00, 0.04], 34, 0.8);
    park('tube_rack', new THREE.Vector3(-1.10, 0.90, -0.48));
    park('bottle_hcl', new THREE.Vector3(-0.86, 0.90, -0.42));
    park('bottle_naoh', new THREE.Vector3(-0.76, 0.90, -0.42));
    park('bottle_sample', new THREE.Vector3(-0.64, 0.90, -0.42));
    await sleep(700);
    if (roots.balance) focusView([-1.05, 1.02, 0.70], [-0.88, 0.962, 0.14], 28, 0.8);
    const door = partNode('balance', 'balance.door_left');
    if (door) tween(0.5, (t) => { door.position.x = -8 * t; });
    await sleep(560);
    const pan = partNode('balance', 'balance.pan');
    if (pan && roots.weigh_paper) {
      const pb = bboxOf(pan); const c = pb.getCenter(new THREE.Vector3()); const top = pb.max.y;
      await moveTo(roots.weigh_paper, new THREE.Vector3(c.x, top + 0.0015, c.z), 0.8);
      // 药勺：从样品瓶上方移到称量纸，再回位
      const sp = roots.spatula;
      if (sp) {
        const home = sp.position.clone();
        const sb = bboxOf(roots.bottle_sample);
        await moveTo(sp, new THREE.Vector3(sb.getCenter(new THREE.Vector3()).x, sb.max.y + 0.06, sb.getCenter(new THREE.Vector3()).z), .55);
        await moveTo(sp, new THREE.Vector3(c.x, top + 0.075, c.z), .65);
        tween(.3, (t) => { sp.rotation.z = -0.35 * t; });
        await sleep(450);
        await moveTo(sp, home, .55);
        sp.rotation.z = 0;
      }
      if (roots.powder_heap) {
        roots.powder_heap.visible = true;
        roots.powder_heap.position.set(c.x, top + 0.0035, c.z);
        roots.powder_heap.scale.setScalar(0.0025);
        await tweenScale(roots.powder_heap, new THREE.Vector3(0.01, 0.01, 0.01), 0.6);
      }
    }
    if (door) tween(0.5, (t) => { door.position.x = -8 * (1 - t); });
    await sleep(480);
    const from = S.weight, target = S.targetMass || 0.8;
    await new Promise((res) => { const tw = tween(1.2, (t) => { S.weight = lerp(from, target, t); }); tw.onDone = res; });
    S.weight = target; toast('读数稳定：' + target.toFixed(4) + ' g（已扣除称量纸）');
    await Promise.all(moved.map(([r, p0]) => moveTo(r, p0, .6)));
    markStep(3);
  } else if (i === 4) {
    await sleep(300);
    if (roots.bottle_hcl) {
      const bp = roots.bottle_hcl.position;
      focusView([bp.x + 0.46, bp.y + 0.38, bp.z + 0.62], [bp.x, bp.y + 0.10, bp.z], 30, 0.75);
      await sleep(780);
    }
    const pouring = pourIntoBeaker(0xeef6f8);   // 盐酸本身无色：只带一点水感，不变色
    await sleep(1250);
    if (roots.beaker) focusView([0.95, 1.56, 0.96], [0.145, 1.03, 0.065], 31, 1.0);
    await pouring;
    S.liquidVol = 100; toast('已加入 100.0 mL 0.1000 mol/L HCl（人工胃液）');
    if (devices.bubbles) { devices.bubbles.visible = true; }
    if (roots.beaker) focusView([0.62, 1.34, 0.60], [0.11, 1.02, 0.06], 28, 0.8);
    await sleep(820);
    await addIndicator();
    markStep(4);
  } else if (i === 5) {
    if (roots.bath) focusView([0.25, 1.62, 1.05], [-0.28, 1.02, -0.05], 34, 0.9);
    const lid = partNode('bath', 'bath.lid');
    if (lid) tween(0.7, (t) => { lid.position.z = 30 * t; });
    await sleep(700);
    {
      const home = roots.beaker.position.clone();
      await moveTo(roots.beaker, new THREE.Vector3(home.x, home.y + 0.15, home.z), 0.55);
      await moveTo(roots.beaker, new THREE.Vector3(BATH_SPOT.x, BATH_SPOT.y + 0.20, BATH_SPOT.z), 0.85);
      await moveTo(roots.beaker, BATH_SPOT, 0.55);
    }
    animateTemp(37);
    if (devices.bubbles) devices.bubbles.visible = true;
    await sleep(2300);
    S.bathHot = true;
    {
      await moveTo(roots.beaker, new THREE.Vector3(BATH_SPOT.x, BATH_SPOT.y + 0.20, BATH_SPOT.z), 0.55);
      await moveTo(roots.beaker, new THREE.Vector3(BEAKER_HOME.x, BEAKER_HOME.y + 0.15, BEAKER_HOME.z), 0.85);
      await moveTo(roots.beaker, BEAKER_HOME, 0.55);
    }
    if (lid) tween(0.6, (t) => { lid.position.z = 30 * (1 - t); });
    toast('37 °C 水浴 3 min（已加速）：反应充分，冷却后滴定');
    markStep(5);
  } else if (i === 6) {
    if (roots.beaker) focusView([0.95, 1.48, 0.95], [0.15, 0.99, 0.06], 34, 0.9);
    if (roots.ph_electrode) {
      await moveTo(roots.ph_electrode, new THREE.Vector3(0.118, 1.22, 0.075), 0.55);
      try { await rinseElectrode(); } catch (_) {}
      // 球泡必须真正浸入液面以下：电极本体只有 ~0.15 m，落到 y=0.957 时球泡约在液面下 2.5 cm
      await moveTo(roots.ph_electrode, new THREE.Vector3(0.118, 0.952, 0.058), 0.8);
      roots.ph_electrode.rotation.z = 0;   // 竖直插入，不歪
    }
    S.electrodeIn = true;
    toast('电极球泡已用蒸馏水冲洗、滤纸吸干，插入后浸入液面下 2.5 cm；读数稳定后开始滴定');
    await sleep(600); markStep(6);
  } else if (i === 7) {
    if (!S.buretteFilled) { S.buretteFilled = true; showBuretteLiquid(); setBuretteVolume(0); }
    startTitration(auto);
    if (auto) await waitFor(() => !!S.done[7], 120000);
    else return;
  } else if (i === 8) {
    S.Vend = S.V; S.recorded = true;
    if (roots.burette_stand) { roots.burette_stand.visible = false; setTimeout(() => { if (roots.burette_stand) roots.burette_stand.visible = true; }, 2200); }
    focusBurette();
    await sleep(900);
    toast('终点读数：' + S.V.toFixed(2) + ' mL（视线与凹液面最低点相平）');
    markStep(8);
  } else if (i === 9) {
    if (roots.beaker) focusView([0.95, 1.55, 1.05], [0.10, 0.98, 0.05], 34, 0.9);
    $('modalBody').innerHTML = `<div class="tgate"><div><h2>抗酸容量计算</h2><div class="sub">MANUAL CALCULATION · 输入测量值后提交</div></div>
      <div class="gr"><label>n(HCl)₀ / mmol</label><input id="calcHCl" type="number" step="0.01" value="${K.nHCl.toFixed(2)}"></div>
      <div class="gr"><label>V(NaOH) / mL</label><input id="calcV" type="number" step="0.01" value="${S.V.toFixed(2)}"></div>
      <div class="gr"><label>样品质量 / g</label><input id="calcM" type="number" step="0.0001" value="${(S.weight || K.mass).toFixed(4)}"></div>
      <div class="gr"><label>c(NaOH) / mol·L⁻¹</label><input id="calcC" type="number" step="0.0001" value="${K.cNaOH.toFixed(4)}"></div>
      <div class="mass"><span>抗酸容量</span><b id="calcOut">—</b><span>mmol/g</span></div>
      <div class="warn" id="calcHint">按公式 (n(HCl)₀ − c(NaOH)×V) / m 计算；保留两位小数。</div>
      <div class="acts"><button class="btn ghost" data-close="1">稍后</button><button class="btn primary" id="calcGo">计算并提交</button></div></div>`;
    $('modal').classList.add('on');
    $('modalBody').querySelectorAll('[data-close]').forEach((b) => b.onclick = () => $('modal').classList.remove('on'));
    let calcStage = 0;   // 0=未算 1=已算待提交
    $('calcGo').onclick = () => {
      const n0 = +$('calcHCl').value, V = +$('calcV').value, m = +$('calcM').value, c = +$('calcC').value;
      if (!(n0 > 0) || !(V > 0) || !(m > 0) || !(c > 0)) { $('calcHint').textContent = '请输入全部测量值（均需大于 0）。'; return; }
      const used = c * V, left = n0 - used, cap = Math.max(0, left / m);
      if (calcStage === 0) {
        // 第一次：只计算并显示结果，不提交
        calcStage = 1;
        $('calcOut').textContent = cap.toFixed(2);
        $('calcHint').textContent = `n(NaOH)=${used.toFixed(2)} mmol，剩余 HCl=${left.toFixed(2)} mmol；参考值 ${K.cap.toFixed(2)} mmol/g，相对误差 ${(Math.abs(cap - K.cap) / K.cap * 100).toFixed(1)}%。 再点一次「提交」才会记录。`;
        $('calcGo').textContent = '提交';
        return;
      }
      S.calcDone = true; S.calcCap = cap;
      $('calcOut').textContent = cap.toFixed(2);
      $('calcHint').textContent = `n(NaOH)=${used.toFixed(2)} mmol，剩余 HCl=${left.toFixed(2)} mmol；参考值 ${K.cap.toFixed(2)} mmol/g，相对误差 ${(Math.abs(cap - K.cap) / K.cap * 100).toFixed(1)}%。`;
      markStep(9); updateHUD();
      toast('计算已提交：' + cap.toFixed(2) + ' mmol/g');
      setTimeout(() => { const m2 = $('modal'); if (m2) m2.classList.remove('on'); }, 420);
    };
    await sleep(400);
  } else if (i === 10) {
    const wb = roots.waste_beaker;
    const wc = wb ? bboxOf(wb).getCenter(new THREE.Vector3()) : new THREE.Vector3(0.90, 0.95, -0.28);
    // 先给远景交代位置，再切倾倒特写
    focusView([0.55, 1.45, 0.62], [0.72, 0.98, -0.16], 34, 0.8);
    await sleep(650);
    const pourOver = new THREE.Vector3(wc.x - 0.085, 1.14, wc.z);
    // 从上方过去：先抬高，再平移到废液杯上方，最后压低到杯口
    await moveTo(roots.beaker, new THREE.Vector3(roots.beaker.position.x, 1.10, roots.beaker.position.z), 0.55);
    await moveTo(roots.beaker, new THREE.Vector3(pourOver.x, 1.10, pourOver.z), 0.9);
    focusView([wc.x - 0.44, 1.38, wc.z + 0.46], [wc.x - 0.02, 1.06, wc.z], 32, 0.95);
    await moveTo(roots.beaker, pourOver, 0.5);
    tween(0.7, (t) => { roots.beaker.rotation.z = -1.05 * t; });
    await sleep(520);
    {
      const bb = bboxOf(roots.beaker);
      // 杯口最低点（倾倒时像水一样从嘴边流出，不是凭空一道水柱）
      const mouthW = new THREE.Vector3(bb.max.x - 0.006, bb.max.y - 0.010, (bb.min.z + bb.max.z) / 2);
      const target = new THREE.Vector3(wc.x - 0.02, wc.y + 0.035, wc.z);
      streamAt(mouthW, Math.max(0.02, mouthW.y - target.y), 0xdfeef6, 1500);
      focusView([mouthW.x - 0.26, mouthW.y + 0.16, mouthW.z + 0.30], [mouthW.x - 0.02, mouthW.y - 0.09, mouthW.z], 28, 1.0);
    }
    if (devices.wasteLiquid) {
      devices.wasteLiquid.visible = true;
      devices.wasteLiquid.scale.set(0.9, 0.2, 0.9);
      tween(1.4, (t) => { devices.wasteLiquid.scale.set(lerp(0.9, 1, t), lerp(0.2, 1, t), lerp(0.9, 1, t)); });
    }
    // 烧杯里的液体跟着倒出去（前后变化要看得见）
    if (devices.beakerLiquid) {
      const lv = devices.beakerLiquid;
      const y0 = lv.scale.y;
      tween(1.5, (t) => { lv.scale.y = lerp(y0, 0.05, t); lv.position.y = 0.22 + Math.max(0.02, lv.scale.y) / 2; })
        .onDone = () => { lv.visible = false; };
    }
    await sleep(1600);
    if (devices.bubbles) devices.bubbles.visible = false;
    if (roots.ph_electrode) {
      await moveTo(roots.ph_electrode, new THREE.Vector3(roots.ph_electrode.position.x, 1.24, roots.ph_electrode.position.z), 0.55);
      await moveTo(roots.ph_electrode, ELECTRODE_HOME, 0.7);
    }
    await sleep(600);
    tween(0.7, (t) => { roots.beaker.rotation.z = -1.05 * (1 - t); });
    // 倒完废液：烧杯落在台面上（不是悬在空中），不再放回磁力搅拌器
    await moveTo(roots.beaker, new THREE.Vector3(0.30, 0.9005, -0.12), 0.9);
    S.cleaned = true; toast('废液已倒入废液杯；烧杯冲洗后放到台面后方晾置（不再回磁力搅拌器）');
    markStep(10);
  }
  updateStepUI();
}
function applyInstrumentTextures() {
  const T = window.__TEX;
  if (!T || !THREE || !scene) return;
  const loader = new THREE.TextureLoader();
  const mk = (uri, rep) => {
    const t = loader.load(uri);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = 4;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const tex = { steel: mk(T.steel, 1.9), powder: mk(T.powder, 1.15), alu: mk(T.alu, 1.9) };
  const plan = {
    mat_aluminium_brushed: [tex.alu, { rough: .34, metal: 1, bump: .0009 }],
    mat_steel_304:         [tex.steel, { rough: .36, metal: 1, bump: .0009 }],
    mat_abs_white:         [tex.powder, { rough: .62, metal: 0, bump: .0014 }],
    mat_abs_grey:          [tex.powder, { rough: .66, metal: 0, bump: .0014 }]
  };
  const done = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m || done.has(m.uuid)) continue;
      const hit = plan[m.name];
      if (!hit) continue;
      done.add(m.uuid);
      m.map = hit[0]; m.bumpMap = hit[0]; m.bumpScale = hit[1].bump;
      m.roughness = hit[1].rough; m.metalness = hit[1].metal;
      m.needsUpdate = true;
    }
  });
  S.texApplied = done.size;
  if (S.texApplied) toast('已应用实拍材质贴图：' + S.texApplied + ' 个材质');
}
/* 真实复合 pH 电极：Φ12 × 120 mm，球泡在原点，向上伸出玻璃管、帽、加液塞与电缆 */
function buildPHElectrode() {
  const g = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0xa9dcef, roughness: .22, metalness: 0, transparent: true, opacity: .78, depthWrite: false, side: THREE.DoubleSide, emissive: 0x123240, emissiveIntensity: .55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f8f9, roughness: .55, metalness: 0 });
  const innerSol = new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: .3, metalness: 0, transparent: true, opacity: .55 });
  const agcl = new THREE.MeshStandardMaterial({ color: 0x8d9aa1, roughness: .35, metalness: .9 });
  const band = new THREE.MeshStandardMaterial({ color: 0x2b7fc4, roughness: .5, metalness: 0 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: .45, metalness: 0 });
  const cable = new THREE.MeshStandardMaterial({ color: 0xb9c3c9, roughness: .8, metalness: 0 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.SphereGeometry(0.006, 24, 16), glass, 0, 0.006, 0);                       // 球泡 Φ12
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.098, 24, 1, true), glass, 0, 0.061, 0);  // 玻璃外管
  add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.052, 16), white, 0, 0.047, 0);         // 内部参比管
  add(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 14), innerSol, 0, 0.030, 0);         // 内参比液
  add(new THREE.CylinderGeometry(0.0007, 0.0007, 0.062, 8), agcl, 0, 0.062, 0);           // Ag/AgCl 接线
  const ring = add(new THREE.TorusGeometry(0.0052, 0.0011, 8, 24), white, 0, 0.019, 0);   // 环形参比接头
  ring.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.006, 24), band, 0, 0.086, 0);          // 色环
  add(new THREE.CylinderGeometry(0.0072, 0.0072, 0.014, 24), white, 0, 0.117, 0);         // 电极帽
  const plug = add(new THREE.CylinderGeometry(0.0026, 0.0026, 0.005, 12), orange, 0.0058, 0.100, 0); // 加液塞
  plug.rotation.z = Math.PI / 2;
  /* 电极本体不再自带垂下的线头：导线由 updatePhCable 从机身背面接过来，止于帽顶 */
  /* 去掉悬空的 BNC 接头：电极线止于夹口，由机身背面的出线口接出 */
  return g;
}
/* 台式 pH 计的折叠电极支架（参考实物：立柱 + 双节臂 + 电极夹） */
function buildPHStand() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: .62, metalness: 0 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf07d24, roughness: .5, metalness: 0 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x9fb0ba, roughness: .45, metalness: .5 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.010, 0.012, 0.10, 16), white, 0.560, 1.030, -0.160);   // 立柱
  add(new THREE.SphereGeometry(0.011, 16, 12), white, 0.560, 1.082, -0.160);              // 立柱顶球
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.030, 12), orange, 0.560, 1.070, -0.160, Math.PI / 2);  // 转轴
  // 上臂：立柱顶 → 电极上方
  const arm1 = add(new THREE.BoxGeometry(0.115, 0.012, 0.014), white, 0.600, 1.100, -0.140);
  arm1.rotation.y = -0.5;
  add(new THREE.BoxGeometry(0.012, 0.012, 0.012), orange, 0.588, 1.100, -0.152);
  // 下臂：电极夹
  const arm2 = add(new THREE.BoxGeometry(0.070, 0.010, 0.012), white, 0.628, 1.108, -0.126);
  arm2.rotation.y = -0.25;
  const clamp = add(new THREE.TorusGeometry(0.0092, 0.0030, 8, 20), white, 0.612, 1.100, -0.120);
  clamp.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.006, 14), orange, 0.612, 1.104, -0.120);
  return g;
}
function applyPHStand() {
  if (!roots.ph_meter || S.phStand) return;
  S.phStand = true;
  scene.add(buildPHStand());
  // 注意：stirrerbody 是搅拌器外壳，隐藏它会把内部拨盘、螺钉暴露出来（看起来像散架），不能动
  scene.traverse((o) => { if (o.isMesh && /stirrerbody/.test(o.name || '')) o.visible = true; });
}
/* 台式 pH 计：白色面板 + 蓝色底壳 + LCD + 五键 + 折叠电极臂（参照实物照片） */
function phRoundRect(w, d, r) {
  const sh = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  sh.moveTo(x + r, y);
  sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r);
  sh.lineTo(x + w, y + d - r); sh.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  sh.lineTo(x + r, y + d); sh.quadraticCurveTo(x, y + d, x, y + d - r);
  sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
  return sh;
}
function phSlab(w, d, h, r, bev) {
  const geo = new THREE.ExtrudeGeometry(phRoundRect(w, d, r), {
    depth: Math.max(0.0005, h - bev * 2), bevelEnabled: true,
    bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 18
  });
  geo.rotateX(-Math.PI / 2);      // BufferGeometry 没有 rotation 属性，必须用 rotateX
  geo.translate(0, bev, 0);
  geo.computeVertexNormals();
  return geo;
}
/* 台式 pH 计：严格按实物结构——蓝底白面机身、内凹 LCD、四蓝键+橙圆键、右侧立柱双节折叠臂 */
function phBeam(g, mat, p1, p2, w, h, depth) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, depth), mat);
  m.position.set((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2);
  m.rotation.z = Math.atan2(dy, dx);
  g.add(m);
  return m;
}
function buildPHMeter() {
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xfafdfe, roughness: .40, metalness: 0, clearcoat: .7, clearcoatRoughness: .2 });
  const blue = new THREE.MeshPhysicalMaterial({ color: 0x1b4a8c, roughness: .34, metalness: .06, clearcoat: .55, clearcoatRoughness: .2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a252d, roughness: .5, metalness: .3 });
  const orange = new THREE.MeshPhysicalMaterial({ color: 0xf1802a, roughness: .32, metalness: 0, clearcoat: .65 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, metalness: 0, transparent: true, opacity: .16, clearcoat: 1 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; g.add(m); return m; };
  // 机身：蓝底（下沿包边）+ 白色面板（略前低后高）
  add(phSlab(0.206, 0.162, 0.028, 0.016, 0.004), blue, 0, 0, 0);
  add(phSlab(0.202, 0.158, 0.014, 0.015, 0.003), shell, 0, 0.026, 0);
  // 面板整块开窗（四边无缝），屏幕沉进 14 mm 深的井里，侧看也成立体凹口
  const OX = -0.012, OZ = 0.020, IW = 0.128, ID = 0.072, PTOP = 0.040, WELL = 0.026;
  add(phSlab(0.190, 0.057, 0.008, 0.008, 0.0015), shell, 0, 0.032, -0.0445);
  add(phSlab(0.190, 0.017, 0.008, 0.005, 0.0015), shell, 0, 0.032, 0.0645);
  add(phSlab(0.023, 0.146, 0.008, 0.005, 0.0015), shell, -0.0835, 0.032, 0.004);
  add(phSlab(0.039, 0.146, 0.008, 0.005, 0.0015), shell, 0.0755, 0.032, 0.004);
  add(phSlab(IW + 0.004, ID + 0.004, 0.003, 0.002, 0.0006), dark, OX, WELL, OZ);
  add(phSlab(IW, 0.002, PTOP - WELL, 0.001, 0.0004), dark, OX, WELL, OZ + ID / 2 - 0.001);
  add(phSlab(IW, 0.002, PTOP - WELL, 0.001, 0.0004), dark, OX, WELL, OZ - ID / 2 + 0.001);
  add(phSlab(0.002, ID, PTOP - WELL, 0.001, 0.0004), dark, OX + IW / 2 - 0.001, WELL, OZ);
  add(phSlab(0.002, ID, PTOP - WELL, 0.001, 0.0004), dark, OX - IW / 2 + 0.001, WELL, OZ);
  add(phSlab(IW - 0.008, ID - 0.008, 0.003, 0.002, 0.0004), dark, OX, WELL + 0.0025, OZ);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 272;
  const c2 = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const lcdMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .5, roughness: .55 });
  // 屏幕抬到面板平面（平铺），不再陷在 14 mm 深井里
  // 屏幕按实物前倾约 10°，并整体放大到占满面板
  const lcd0 = add(new THREE.PlaneGeometry(0.122, 0.064), lcdMat, OX, 0.0372, OZ);
  lcd0.rotation.x = -0.17;
  devices.phLCD = { cv, c2, tex };
  add(new THREE.BoxGeometry(0.126, 0.0012, 0.070), glassMat, OX, 0.0342, OZ);
  // 按键：左四蓝键、中橙圆键、右两蓝键
  const kGeo = new THREE.BoxGeometry(0.021, 0.007, 0.013);
  [-0.078, -0.056, -0.034, -0.012].forEach((x) => {
    add(kGeo, blue, x, 0.0415, 0.062, -0.05);
    add(new THREE.BoxGeometry(0.018, 0.004, 0.010), blue, x, 0.0455, 0.062, -0.05);
  });
  add(new THREE.CylinderGeometry(0.0098, 0.0108, 0.008, 20), orange, 0.016, 0.0435, 0.066, Math.PI * 0.05);
  [0.046, 0.072].forEach((x) => {
    add(kGeo, blue, x, 0.0415, 0.060, -0.05);
    add(new THREE.BoxGeometry(0.018, 0.004, 0.010), blue, x, 0.0455, 0.060, -0.05);
  });
  // 右侧立柱
  add(new THREE.CylinderGeometry(0.0105, 0.0125, 0.150, 20), shell, 0.092, 0.101, -0.030);
  add(new THREE.SphereGeometry(0.0118, 18, 14), shell, 0.092, 0.176, -0.030);
  add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.030, 16), orange, 0.092, 0.166, -0.030, 0, 0, 0).rotation.z = Math.PI / 2;
  // 双节臂：立柱顶 → 肘 → 电极夹（实物：上节长、下节短，橙色转轴）
  const P0 = [0.092, 0.196, -0.030], P1 = [0.148, 0.238, -0.018], P2 = [0.152, 0.198, -0.014];
  phBeam(g, shell, P0, P1, 0.016, 0.013, 0.014);
  phBeam(g, shell, P1, P2, 0.015, 0.012, 0.013);
  add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.026, 18), orange, P1[0], P1[1], P1[2], Math.PI / 2);
  add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.024, 16), orange, P0[0], P0[1], P0[2], Math.PI / 2);
  // 电极夹 + 透明保护套
  add(new THREE.BoxGeometry(0.026, 0.016, 0.026), shell, 0.152, 0.196, -0.014);
  const clamp = add(new THREE.TorusGeometry(0.0094, 0.0036, 10, 22), shell, 0.152, 0.184, -0.014);
  clamp.rotation.x = Math.PI / 2;
  const capMat = new THREE.MeshPhysicalMaterial({ color: 0xe2f4fc, roughness: .05, metalness: 0, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 });
  add(new THREE.CylinderGeometry(0.0076, 0.0076, 0.044, 20, 1, true), capMat, 0.152, 0.096, -0.014);
  add(new THREE.TorusGeometry(0.0076, 0.0014, 8, 20), orange, 0.152, 0.074, -0.014, Math.PI / 2);
  // 后背出线口 + 线缆（从机子后面引到电极）
  add(new THREE.CylinderGeometry(0.0052, 0.0052, 0.014, 12), dark, 0.030, 0.062, -0.086, Math.PI / 2, 0, 0);
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xb9c3c9, roughness: .85, metalness: 0 });
  const rc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.030, 0.062, -0.088),
    new THREE.Vector3(0.020, 0.104, -0.102),
    new THREE.Vector3(-0.004, 0.142, -0.106)
  ]);
  add(new THREE.TubeGeometry(rc, 18, 0.0019, 8, false), cableMat, 0, 0, 0);
  return g;
}
/* 台面分区：称量 / 水浴 / 滴定，三块半透明标线 + 文字 */
/* A/B 批补充器材：洗耳球、滴管架、烧杯夹、废液桶 */
function addExtraTools() {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: .85, metalness: 0 });
  const plastic = new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: .55, metalness: 0 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc3ccd2, roughness: .3, metalness: .85 });
  const pe = new THREE.MeshStandardMaterial({ color: 0xe7ecef, roughness: .6, metalness: 0, transparent: true, opacity: .92 });
  const mk = (g, m, x, y, z, rx, rz) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; if (rz) o.rotation.z = rz; scene.add(o); return o; };
  // 洗耳球：椭球 + 锥形嘴
  const bulb = new THREE.Group();
  const b0 = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.020, 0.006, 18), rubber); b0.position.y = 0.003; bulb.add(b0);
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16), rubber); b1.scale.set(1, 1.05, 1); b1.position.y = 0.030; bulb.add(b1);
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.012, 0.030, 14), rubber); b2.position.set(0, 0.060, 0); b2.rotation.z = 0.35; bulb.add(b2);
  bulb.position.set(0.005, 0.900, -0.300); scene.add(bulb); roots.suction_bulb = bulb;
  // 滴管架：底板 + 立柱 + 带孔横板（4 孔）
  const rack = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.008, 0.05), plastic); base.position.y = 0.004; rack.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 10), steel); post.position.set(0, 0.074, 0); rack.add(post);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.006, 0.045), plastic); plate.position.set(0, 0.145, 0); rack.add(plate);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0068, 0.0016, 8, 16), plastic);
    ring.rotation.x = Math.PI / 2; ring.position.set(-0.033 + i * 0.022, 0.149, 0); rack.add(ring);
  }
  rack.position.set(0.115, 0.900, -0.300); scene.add(rack); roots.dropper_rack = rack;
  // 烧杯夹：两片弧形夹臂 + 双臂手柄（夹臂与手柄连成一件，不再像断开的钩子）
  const tongs = new THREE.Group();
  {
    const R = 0.028, ARC = Math.PI * 1.72;
    const ringGeo = new THREE.TorusGeometry(R, 0.0034, 10, 40, ARC);
    ringGeo.rotateX(-Math.PI / 2);                      // 几何体直接躺平，避免欧拉角拧歪
    const ring = new THREE.Mesh(ringGeo, steel); ring.position.y = 0.014; tongs.add(ring);
    // 开口两端各伸出一条手柄，向上外张后再并拢
    const ends = [0, ARC].map((a) => new THREE.Vector3(Math.cos(a) * R, 0.014, -Math.sin(a) * R));
    for (const e2 of ends) {
      const mid = new THREE.Vector3(e2.x * 1.12, 0.030, e2.z * 1.12);
      const top = new THREE.Vector3(e2.x * 1.18, 0.056, e2.z * 1.18);
      const curve = new THREE.CatmullRomCurve3([e2, mid, top]);
      tongs.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.0032, 8, false), steel));
    }
    const grip = new THREE.CatmullRomCurve3(ends.map((e2) => new THREE.Vector3(e2.x * 1.18, 0.056, e2.z * 1.18)));
    tongs.add(new THREE.Mesh(new THREE.TubeGeometry(grip, 12, 0.0030, 8, false), steel));
  }
  tongs.position.set(0.290, 0.900, -0.300); scene.add(tongs); roots.beaker_tongs = tongs;
  // 废液桶：桶身 + 盖 + 液位
  const bin = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.20, 26), pe); body.position.y = 0.10; bin.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.016, 26), plastic); lid.position.y = 0.208; bin.add(lid);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.012, 16), plastic); knob.position.y = 0.222; bin.add(knob);
  const waste = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.062, 0.09, 24), new THREE.MeshStandardMaterial({ color: 0xd9e6e2, roughness: .25, transparent: true, opacity: .55 }));
  waste.position.y = 0.048; bin.add(waste);
  bin.position.set(1.05, 0.900, -0.300); scene.add(bin); roots.waste_bin = bin;
  // 新增器材补中文名与 assetId（缺 meta 会显示英文 id，检查清单里也会露馅）
  const NAMED = {
    graduated_cylinder: ['量筒', 'GRADUATED CYLINDER'],
    suction_bulb: ['洗耳球', 'PIPET BULB'],
    dropper_rack: ['滴管架', 'DROPPER RACK'],
    beaker_tongs: ['烧杯夹', 'BEAKER TONGS'],
    waste_bin: ['废液桶', 'WASTE BIN']
  };
  for (const id in NAMED) {
    const r = roots[id]; if (!r) continue;
    r.userData.meta = Object.assign({}, r.userData.meta, { name_zh: NAMED[id][0], name_en: NAMED[id][1] });
    r.userData.assetId = id;
  }
}
/* C 批：给玻璃器皿加环境反射（不做 transmission，避免部分设备上玻璃变"隐形"） */
function applyGlassEnv() {
  if (!renderer || !THREE.PMREMGenerator) return 0;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b2a33);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), new THREE.MeshBasicMaterial({ color: 0xdff2ff }));
  strip.position.set(0, 4, -3); envScene.add(strip);
  const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(5, 2), new THREE.MeshBasicMaterial({ color: 0x8fd0ff }));
  strip2.position.set(-4, 2, 2); strip2.rotation.y = Math.PI / 2.4; envScene.add(strip2);
  const env = pmrem.fromScene(envScene, 0.02).texture;
  let n = 0;
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (!m || !/borosilicate|glass/i.test(m.name || '')) continue;
      m.envMap = env; m.envMapIntensity = 1.5;
      m.roughness = 0.06; m.metalness = 0.08;
      m.transparent = true; m.opacity = Math.min(m.opacity ?? 1, 0.28);
      m.depthWrite = false; m.side = THREE.DoubleSide;
      m.needsUpdate = true; n++;
    }
  });
  S.glassEnv = n;
  return n;
}
function addBenchZones() {
  const zones = [
    { t: '称量区 · WEIGHING', x: -0.88, z: 0.02, w: 0.56, d: 0.42, c: '#63f5df' },
    { t: '水浴区 · 37°C BATH', x: -0.30, z: -0.04, w: 0.46, d: 0.40, c: '#7fd0ff' },
    { t: '滴定区 · TITRATION', x: 0.285, z: 0.05, w: 0.52, d: 0.40, c: '#ffb86b' }
  ];
  for (const z of zones) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
    const g2 = cv.getContext('2d');
    g2.clearRect(0, 0, 512, 384);
    g2.strokeStyle = z.c; g2.lineWidth = 3; g2.setLineDash([16, 12]); g2.globalAlpha = 0.55;
    g2.strokeRect(14, 14, 484, 356);
    g2.setLineDash([]);
    g2.globalAlpha = 0.85; g2.fillStyle = z.c;
    g2.font = '600 30px sans-serif'; g2.textAlign = 'center';
    g2.fillText(z.t, 256, 352);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.d),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .75, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(z.x, 0.9012, z.z);
    m.renderOrder = 2;
    scene.add(m);
  }
  // 100 mL 量筒（流程上缺的量具）：玻璃筒 + 白色刻度条 + 六角底座
  const cyl = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0xd9eff8, roughness: .1, metalness: 0, transparent: true, opacity: .30, depthWrite: false, side: THREE.DoubleSide });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.30, 28, 1, true), glass);
  tube.position.y = 0.16; cyl.add(tube);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.012, 24), glass);
  base.position.y = 0.006; cyl.add(base);
  const scale = document.createElement('canvas'); scale.width = 160; scale.height = 640;
  const g3 = scale.getContext('2d');
  g3.clearRect(0, 0, 160, 640);
  for (let i = 0; i <= 100; i += 2) {
    const y = 628 - i * 6.0;
    const major = i % 10 === 0, mid = i % 10 === 5;
    g3.fillStyle = '#f4fbff'; g3.globalAlpha = major ? 1 : (mid ? .9 : .68);
    const w = major ? 62 : (mid ? 40 : 22);
    g3.fillRect(6, y, w, major ? 3 : 2);
    if (major) {
      g3.globalAlpha = 1; g3.fillStyle = '#ffffff';
      g3.font = 'bold 26px "Cascadia Mono",monospace'; g3.textAlign = 'left';
      g3.fillText(String(i), 76, y + 9);
    }
  }
  const stex = new THREE.CanvasTexture(scale); stex.colorSpace = THREE.SRGBColorSpace;
  stex.anisotropy = 4;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.020, 0.268), new THREE.MeshBasicMaterial({ map: stex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  strip.position.set(0, 0.161, 0.0169); cyl.add(strip);
  cyl.position.set(-0.190, 0.90, -0.300);
  scene.add(cyl);
  roots.graduated_cylinder = cyl;
  setTimeout(() => {
    if (roots.waste_bin && !roots.waste_bin.__binMoved) {
      roots.waste_bin.__binMoved = true;
      roots.waste_bin.position.x = 1.16; roots.waste_bin.position.z = 0.40;
    }
  }, 2600);
  // 废液桶从后排右侧挪到右前角：后排那一片留给手套/护目镜/废液杯
  if (roots.waste_bin) { roots.waste_bin.position.x = 1.16; roots.waste_bin.position.z = 0.40; }
}
function updatePHLCD() {
  const d = devices.phLCD; if (!d) return;
  const S2 = S, g = d.c2;
  const grd = g.createLinearGradient(0, 0, 0, 272); grd.addColorStop(0, '#d6e4c0'); grd.addColorStop(1, '#a6bd88');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 272);
  g.fillStyle = '#17241b'; g.textAlign = 'center';
  const txt = (S2.pH || 7).toFixed(2);
  g.font = 'bold 104px monospace';
  g.fillText(txt, 256, 168);
  const mv = Math.round((7 - (S2.pH || 7)) * 58.2);
  g.font = '30px monospace'; g.textAlign = 'left';
  g.fillText('pH', 26, 48); g.textAlign = 'right'; g.fillText('mV ' + (mv > 0 ? '+' : '') + mv, 486, 52);
  g.textAlign = 'center'; g.fillText((S2.temp || 25).toFixed(1) + ' °C', 256, 244);
  d.tex.needsUpdate = true;
}
function stopcockShot() {
  const sc = partNode('burette', 'burette.stopcock');
  if (!sc) return;
  const bb = bboxOf(sc), c = bb.getCenter(new THREE.Vector3());
  // 特写滴定管活塞：侧前方贴近，看得见旋塞转动
  focusView([c.x + 0.13, c.y + 0.075, c.z + 0.17], [c.x, c.y, c.z], 26, 0.75);
  try { sc.rotation.y += 0.5; } catch (_) {}
}

/* ---------------- Blender 资产：丁腈手套 / 护目镜 / pH 计 ---------------- */
function attachPPE(tries) {
  tries = tries || 0;
  const b64 = window.__PPE_B64__;
  if (!b64 || typeof atob !== 'function') return;
  if (!roots.ph_meter || !devices.phLCD || !roots.gloves || !roots.goggles) {
    if (tries < 30) setTimeout(() => attachPPE(tries + 1), 600);
    return;
  }
  if (roots.ph_meter.userData.__ppe) return;
  try {
    const bin = atob(b64);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    new GLTFLoader().parse(buf.buffer, '', (gltf) => {
      const src = gltf.scene;
      const take = (name) => { const o = src.getObjectByName(name); if (o && o.parent) o.parent.remove(o); return o; };
      const toWorld = (root) => root.getWorldPosition(new THREE.Vector3());
      const put = (obj, root, off, rotY, rotX) => {
        if (!obj) return obj;
        scene.add(obj);
        const w = toWorld(root);
        obj.position.set(w.x + (off ? off[0] : 0), w.y + (off ? off[1] : 0), w.z + (off ? off[2] : 0));
        obj.scale.setScalar(1);
        obj.rotation.set(rotX || 0, rotY || 0, 0);
        obj.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
        obj.userData.__owner = root;
        root.attach(obj);            // 挂到器材根下：显隐/包围盒/检查聚焦都跟着走
        root.userData.__ppeVisual = obj;
        return obj;
      };
      // ---- pH 计机体：只取机身/面板/按键，支臂与电极仍用程序化（要和动画联动）----
      const pm = take('PPE_PHMeter');
      if (pm && roots.ph_meter) {
        const keepArm = /^PH_(Post|PostCap|Joint|Arm|Clamp|El)/;
        const kill = [];
        pm.traverse((n) => { if (n.name && keepArm.test(n.name)) kill.push(n); });
        // 记录电极夹的世界位置，供程序化支臂对齐（不强制）
        kill.forEach((n) => { n.visible = false; });
        const r = roots.ph_meter;
        put(pm, r, [0, 0.0, 0], 0, 0);
        let lcd = pm.getObjectByName('PH_LCD');
        if (!lcd) pm.traverse((n) => { if (!lcd && n.isMesh && /lcd/i.test(n.name || '')) lcd = n; });
        // 电极对准 Blender 支架的开口夹
        try {
          let clip = pm.getObjectByName('PH_HoldClip');
          if (!clip) pm.traverse((n) => { if (!clip && /HoldClip/.test(n.name || '')) clip = n; });
          if (clip) {
            const cw = clip.getWorldPosition(new THREE.Vector3());
            const e = roots.ph_electrode;
            e.rotation.set(0, 0, 0);
            e.position.set(cw.x, cw.y, cw.z);
            e.updateMatrixWorld(true);
            // 让电极“杆身”穿过夹环：取包围盒，把夹环放在杆身上部 1/3 处，球泡留在下方
            const bb = new THREE.Box3().setFromObject(e);
            if (isFinite(bb.min.y)) {
              const h = bb.max.y - bb.min.y;
              e.position.y += (cw.y - (bb.min.y + h * 0.70));
            }
            e.position.x = cw.x; e.position.z = cw.z;
            ELECTRODE_HOME.copy(e.position);
            window.__PH_CLIP = cw;
            console.log('[ph] electrode home ->', e.position.x.toFixed(3), e.position.y.toFixed(3), e.position.z.toFixed(3));
          }
        } catch (_) {}
        // 在 GLB 的屏框上贴一块实时画布（数字随 pH 变化），保证与机身严格对齐
        const bezel = pm.getObjectByName('PH_Bezel') || (() => { let f = null; pm.traverse((n) => { if (!f && n.isMesh && /bezel/i.test(n.name || '')) f = n; }); return f; })();
        if (bezel && devices.phLCD) {
          const scr = new THREE.Mesh(
            new THREE.PlaneGeometry(0.106, 0.060),
            new THREE.MeshBasicMaterial({ map: devices.phLCD.tex, toneMapped: false, side: THREE.DoubleSide })
          );
          scr.rotation.x = -Math.PI / 2;      // 面朝上
          scr.position.set(0, 0.0032, 0);      // 沿屏框厚度方向略微抬起
          bezel.add(scr);
          devices.phLCDScreen = scr;
        }
        if (lcd && lcd.material) lcd.material.toneMapped = false;
        // 支架已改为 Blender 建模（PH_Hold*），此处不再生成

        // 隐藏旧的程序化机体
        const isUnder = (n, anc) => { let q = n; while (q) { if (q === anc) return true; q = q.parent; } return false; };
        const vis = r.userData.__ppeVisual;
        r.traverse((n) => { if (n.isMesh && !isUnder(n, vis)) n.visible = false; });
      }
      window.__PPE_LOG = window.__PPE_LOG || [];
      window.__PPE_LOG.push('afterMeter', !!src.getObjectByName('PPE_Gloves'), !!src.getObjectByName('PPE_Goggles'));
      // ---- 手套 ----
      const gl = (()=>{ try { return take('PPE_Gloves'); } catch(e){ window.__PPE_ERR='take gloves '+e; return null; } })();
      if (gl && roots.gloves) {
        put(gl, roots.gloves, [-0.055, 0.004, 0], 0.10, -0.05);
        if (devices.glovesPair) devices.glovesPair.visible = false;
        roots.gloves.traverse((n) => { if (n.isMesh) n.visible = false; });
        devices.glovesGLB = gl;
      }
      // ---- 护目镜 ----
      // 护目镜的各零件可能被导到不同父节点下，直接按名字把所有 Gog_/Lens 网格收成一组
      const gparts = [];
      src.traverse((n) => { if (n.isMesh && /^(Gog_|Lens)/i.test(n.name || '')) gparts.push(n); });
      const gg = (() => {
        if (!gparts.length) return null;
        const grp = new THREE.Group();
        scene.add(grp);
        gparts.forEach((mm) => grp.attach(mm));
        return grp;
      })();
      if (gg && roots.goggles) {
        // 平放在后排，和手套分开（避开废液杯/废液桶）
        const gput = put(gg, roots.goggles, [-0.135, 0.030, 0.320], -0.42, -0.22);
        if (gput) gput.scale.setScalar(0.88);
        if (devices.gogglesProc) devices.gogglesProc.visible = false;
        roots.goggles.traverse((n) => { if (n.isMesh) n.visible = false; });
        devices.gogglesGLB = gg;
        // 用 Blender 自带材质（Alpha 0.88 的淡蓝镜片），只补双面渲染
        gg.traverse((n) => {
          if (!n.isMesh) return;
          const nm = (n.name || '') + '|' + ((n.material && n.material.name) || '');
          if (/lens/i.test(nm) && n.material) { n.material.side = THREE.DoubleSide; n.material.needsUpdate = true; }
        });
      }
      window.__PPE_LOG.push('done');
    }, (err) => { window.__PPE_ERR = String(err); console.warn('[ppe] parse failed', err); });
  } catch (e) { console.warn('[ppe]', e); }
}

function applyPHMeter() {
  const root = roots.ph_meter;
  if (!root || root.userData.__realMeter) return;
  root.userData.__realMeter = true;
  root.traverse((o) => { if (o.isMesh) o.visible = false; });
  const g = buildPHMeter();
  const ws = root.getWorldScale(new THREE.Vector3());
  g.scale.setScalar(1 / Math.max(1e-6, ws.x || 1));
  // 背面出线口锚点：导线从这里出，不从正面/侧面乱穿
  // 机身背面接线柱：导线从这里接出，端子上有个金属头
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0078, 0.012, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e2a33, roughness: .35, metalness: .75 }));
  post.position.set(0.030, 0.046, -0.086); post.rotation.x = Math.PI / 2; g.add(post);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.008, 14),
    new THREE.MeshStandardMaterial({ color: 0xd8552f, roughness: .4, metalness: .3 }));
  knob.position.set(0.030, 0.046, -0.079); knob.rotation.x = Math.PI / 2; g.add(knob);
  const port = new THREE.Object3D();
  port.position.set(0.030, 0.046, -0.074);
  g.add(port); devices.phPort = port;
  if (devices.phBncBoot) devices.phBncBoot.visible = false;
  root.add(g);
  devices.phMeterGroup = g;
  S.phMeterReal = true;
  // 清掉旧 pH 计遗留的接头/残线：直接挂在场景根上、落在机身附近、深色小件，全部收掉
  {
    const mb = new THREE.Box3().setFromObject(root).expandByScalar(0.34);
    const stray = [];
    scene.children.slice().forEach((o) => {
      if (!o || !o.isMesh || o === root || !o.visible) return;
      if (o.userData && o.userData.meta) return;              // 有名有姓的器材不动
      const b2 = new THREE.Box3().setFromObject(o);
      if (!isFinite(b2.min.x) || !mb.intersectsBox(b2)) return;
      const sz = b2.getSize(new THREE.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) > 0.12) return;
      const mt = o.material;
      if (!mt || !mt.color) return;
      const c = mt.color; if (c.r + c.g + c.b > 0.75) return;  // 只清深色件
      stray.push(o);
    });
    stray.forEach((o) => { o.visible = false; });
    // 再扫一遍：旧接头可能挂在别的根或晚于本函数加入场景，按位置+颜色兜底清掉
    setTimeout(() => {
      const hub = new THREE.Vector3(0.628, 1.028, 0.085), gone = [];
      scene.traverse((o) => {
        if (!o || !o.isMesh || !o.visible) return;
        if (o.userData && o.userData.meta) return;
        const b3 = new THREE.Box3().setFromObject(o);
        if (!isFinite(b3.min.x)) return;
        const c3 = b3.getCenter(new THREE.Vector3());
        if (c3.distanceTo(hub) > 0.13) return;
        const s3 = b3.getSize(new THREE.Vector3());
        if (Math.max(s3.x, s3.y, s3.z) > 0.075) return;
        const mt = o.material; if (!mt || !mt.color) return;
        // 旧接头就是这个深灰 #0b1114，小件、贴着机背悬空
        if (mt.color.getHexString() !== '0b1114') return;
        gone.push(o);
      });
      gone.forEach((o) => { o.visible = false; });
      console.log('[ph] stray connectors hidden:', gone.length);
    }, 1800);
    setTimeout(() => {
      scene.traverse((o) => {
        if (!o || !o.isMesh || !o.visible) return;
        const mt = o.material; if (!mt || !mt.color || mt.color.getHexString() !== '0b1114') return;
        const b4 = new THREE.Box3().setFromObject(o); if (!isFinite(b4.min.x)) return;
        const s4 = b4.getSize(new THREE.Vector3());
        if (Math.max(s4.x, s4.y, s4.z) < 0.075) o.visible = false;
      });
      // 最后一刀：机身立柱根部的深色小残件（不挂在任何器材根下）一并清掉
      const hub2 = new THREE.Vector3(0.628, 1.016, 0.090);
      scene.traverse((o) => {
        if (!o || !o.isMesh || !o.visible) return;
        if (o.userData && o.userData.meta) return;
        const b5 = new THREE.Box3().setFromObject(o); if (!isFinite(b5.min.x)) return;
        const c5 = b5.getCenter(new THREE.Vector3());
        if (c5.distanceTo(hub2) > 0.11) return;
        const s5 = b5.getSize(new THREE.Vector3());
        if (Math.max(s5.x, s5.y, s5.z) > 0.06) return;
        const mt = o.material; if (!mt || !mt.color) return;
        if (mt.color.r + mt.color.g + mt.color.b > 1.05) return;
        o.visible = false;
      });
    }, 4200);
    setTimeout(() => {
      scene.traverse((o) => {
        if (!o || !o.isMesh || !o.visible) return;
        if (o.userData && o.userData.meta && o.userData.meta.assetId === 'ph_meter') return;
        const mt = o.material; if (!mt || !mt.color) return;
        const bb = new THREE.Box3().setFromObject(o); if (!isFinite(bb.min.x)) return;
        const c6 = bb.getCenter(new THREE.Vector3()), s6 = bb.getSize(new THREE.Vector3());
        if (Math.hypot(c6.x - 0.63, c6.z - 0.10) > 0.20 || c6.y < 1.0 || c6.y > 1.15) return;
        const hex = mt.color.getHexString();
        // 机顶的黑块（旧接头座）与悬空的细残线
        if (hex === '0b1114' && Math.max(s6.x, s6.y, s6.z) > 0.09 && Math.max(s6.x, s6.y, s6.z) < 0.32) { o.visible = false; return; }
        if (Math.max(s6.x, s6.y, s6.z) < 0.095 && Math.min(s6.x, s6.y, s6.z) < 0.0022 && hex !== 'ff7a1a') { o.visible = false; return; }
      });
    }, 5200);
  }
}
function applyPHElectrode() {
  const root = roots.ph_electrode;
  if (!root || root.userData.__real) return;
  root.userData.__real = true;
  root.traverse((o) => { if (o.isMesh) o.visible = false; });
  const g = buildPHElectrode();
  // 电极根节点带 0.01 缩放（GLB 以厘米建模），新模型按米建，需放大 100 倍
  const ws = root.getWorldScale(new THREE.Vector3());
  const k = 1 / Math.max(1e-6, ws.x || 1);
  g.scale.setScalar(k);
  const capPt = new THREE.Object3D();
  capPt.position.set(0, 0.124, 0);
  g.add(capPt); devices.phCapPt = capPt;
  root.add(g);
  S.phElectrodeReal = true;
}
function applyXray() {
  scene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m.name || !/glass|borosilicate|amber/i.test(m.name)) continue;
      if (S.xray) {
        if (m.userData.orig === undefined) m.userData.orig = { transmission: m.transmission, opacity: m.opacity, transparent: m.transparent };
        m.transmission = 0.15; m.opacity = 0.32; m.transparent = true; m.depthWrite = false;
      } else if (m.userData.orig) {
        m.transmission = m.userData.orig.transmission; m.opacity = m.userData.orig.opacity;
        m.transparent = m.userData.orig.transparent; m.depthWrite = true;
      }
    }
  });
}
function clearCamTweens() { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].cam) tweens.splice(i, 1); }
function resetAll() { location.reload(); }

/* ---------------- hands (WebXR + simulation) ---------------- */
const skinMat = new THREE.MeshPhysicalMaterial({ color: 0xd9a184, roughness: 0.58, clearcoat: 0.1, clearcoatRoughness: 0.6 });
const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1f7a8c, roughness: 0.45, metalness: 0.15 });
const handGeo = new THREE.SphereGeometry(1, 14, 10);
const boneGeo = new THREE.CylinderGeometry(0.0055, 0.0045, 1, 8);
const JOINTS = {
  wrist: [0, 0, 0.03],
  'thumb-metacarpal': [-0.030, 0.002, -0.012],
  'thumb-phalanx-proximal': [-0.043, 0.000, -0.036],
  'thumb-phalanx-distal': [-0.049, -0.002, -0.054],
  'thumb-tip': [-0.052, -0.003, -0.068],
  'index-finger-metacarpal': [-0.021, 0.002, -0.048],
  'index-finger-phalanx-proximal': [-0.023, 0.003, -0.073],
  'index-finger-phalanx-intermediate': [-0.024, 0.004, -0.090],
  'index-finger-phalanx-distal': [-0.025, 0.004, -0.103],
  'index-finger-tip': [-0.026, 0.004, -0.113],
  'middle-finger-metacarpal': [-0.002, 0.003, -0.050],
  'middle-finger-phalanx-proximal': [-0.002, 0.004, -0.077],
  'middle-finger-phalanx-intermediate': [-0.002, 0.005, -0.095],
  'middle-finger-phalanx-distal': [-0.002, 0.005, -0.108],
  'middle-finger-tip': [-0.002, 0.005, -0.119],
  'ring-finger-metacarpal': [0.017, 0.002, -0.047],
  'ring-finger-phalanx-proximal': [0.019, 0.003, -0.072],
  'ring-finger-phalanx-intermediate': [0.020, 0.004, -0.088],
  'ring-finger-phalanx-distal': [0.021, 0.004, -0.100],
  'ring-finger-tip': [0.022, 0.004, -0.109],
  'pinky-finger-metacarpal': [0.034, 0.001, -0.041],
  'pinky-finger-phalanx-proximal': [0.037, 0.002, -0.062],
  'pinky-finger-phalanx-intermediate': [0.039, 0.003, -0.075],
  'pinky-finger-phalanx-distal': [0.040, 0.003, -0.085],
  'pinky-finger-tip': [0.041, 0.003, -0.092]
};
const CHAINS = [
  ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  ['wrist', 'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  ['wrist', 'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ['wrist', 'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  ['wrist', 'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip']
];

function buildHand(side) {
  const g = new THREE.Group();
  g.name = 'hand_' + side;
  const flip = side === 'left' ? -1 : 1;
  const joints = {}, spheres = {}, bones = [];
  for (const [name, p] of Object.entries(JOINTS)) {
    const s = new THREE.Mesh(handGeo, skinMat);
    const isTip = /tip$/.test(name);
    const r = name === 'wrist' ? 0.0135 : (isTip ? 0.0072 : (name.includes('metacarpal') ? 0.0095 : 0.0082));
    s.scale.setScalar(r);
    s.position.set(p[0] * flip, p[1], p[2]);
    s.castShadow = true;
    g.add(s);
    joints[name] = new THREE.Vector3(p[0] * flip, p[1], p[2]);
    spheres[name] = s;
  }
  for (const chain of CHAINS) {
    for (let i = 0; i < chain.length - 1; i++) {
      const b = new THREE.Mesh(boneGeo, skinMat);
      b.castShadow = true;
      g.add(b);
      bones.push([chain[i], chain[i + 1], b]);
    }
  }
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.03, 0.088), skinMat);
  palm.position.set(0, 0.002, -0.018); palm.castShadow = true; g.add(palm);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.028, 18, 1, true), cuffMat);
  cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0, 0.048); g.add(cuff);
  // wrist band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.005, 8, 24), new THREE.MeshStandardMaterial({ color: 0x41e3cf, emissive: 0x1a4a44, roughness: 0.4 }));
  band.position.set(0, 0, 0.04); g.add(band);
  g.visible = false;
  scene.add(g);
  return { side, g, joints, spheres, bones, palm, cuff, band, visible: false, pinch: false, wasPinch: false, grab: null, xr: null, mode: 'sim', quat: new THREE.Quaternion(), xAxis: new THREE.Vector3(1,0,0), ctrl: null, startRoll: 0 };
}
const hands = { left: buildHand('left'), right: buildHand('right') };

function updateHandBones(h) {
  for (const [a, b, mesh] of h.bones) {
    const pa = h.spheres[a].position, pb = h.spheres[b].position;
    const d = new THREE.Vector3().subVectors(pb, pa);
    const len = d.length();
    mesh.position.copy(pa).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    mesh.scale.set(1, Math.max(0.001, len), 1);
  }
}
function updateSimHands() {
  const t = S.t;
  for (const side of ['left', 'right']) {
    const h = hands[side];
    if (!h.visible) continue;
    const base = side === 'left' ? new THREE.Vector3(-0.30, 1.16, 0.55) : new THREE.Vector3(0.20, 1.16, 0.58);
    const bob = Math.sin(t * 0.8 + (side === 'left' ? 0 : 1.4)) * 0.006;
    h.g.position.set(base.x + Math.sin(t * 0.4 + (side === 'left' ? 1 : 2)) * 0.01, base.y + bob, base.z);
    h.g.scale.setScalar(1.0);
    h.g.rotation.set(-0.12, side === 'left' ? 0.18 : -0.18, side === 'left' ? -0.08 : 0.08);
    h.quat.copy(h.g.quaternion); h.xAxis.set(1, 0, 0).applyQuaternion(h.quat);
    const pinch = h.pinch;
    if (pinch) {
      const mid = h.spheres['thumb-tip'].position.clone().add(h.spheres['index-finger-tip'].position).multiplyScalar(0.5);
      h.spheres['thumb-tip'].position.lerp(mid, 0.75);
      h.spheres['index-finger-tip'].position.lerp(mid, 0.75);
      h.spheres['thumb-phalanx-distal'].position.lerp(mid, 0.35);
      h.spheres['index-finger-phalanx-distal'].position.lerp(mid, 0.35);
    } else {
      for (const n of ['thumb-tip', 'thumb-phalanx-distal', 'index-finger-tip', 'index-finger-phalanx-distal']) {
        const basep = JOINTS[n];
        h.spheres[n].position.set(basep[0] * (side === 'left' ? -1 : 1), basep[1], basep[2]);
      }
    }
    updateHandBones(h);
  }
}
function showHands(on) {
  for (const side of ['left', 'right']) {
    const h = hands[side];
    h.visible = on; h.g.visible = on;
    if (on) { h.mode = 'sim'; h.cuff.visible = true; h.band.visible = false; }
  }
}
function pinchDistance(h) {
  const a = h.spheres['thumb-tip'].getWorldPosition(new THREE.Vector3());
  const b = h.spheres['index-finger-tip'].getWorldPosition(new THREE.Vector3());
  return a.distanceTo(b);
}
function handPalm(h) { return h.spheres['wrist'].getWorldPosition(new THREE.Vector3()); }
function nearestGrabbable(p, maxD = 0.18) {
  let best = null, bestD = maxD;
  for (const aid of GRAB) {
    const r = roots[aid];
    if (!r || !r.visible) continue;
    const bb = bboxOf(r);
    const d = bb.distanceToPoint(p);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}
function handRoll(h) {
  const y = new THREE.Vector3(0, 1, 0).applyQuaternion(h.quat);
  const x = h.xAxis.clone().projectOnPlane(y);
  const up = new THREE.Vector3(0, 1, 0).projectOnPlane(y);
  if (x.lengthSq() < 1e-6 || up.lengthSq() < 1e-6) return 0;
  x.normalize(); up.normalize();
  return Math.atan2(new THREE.Vector3().crossVectors(up, x).dot(y), up.dot(x));
}
function controlNear(p) {
  const sc = partNode('burette', 'burette.stopcock');
  if (sc && bboxOf(sc).distanceToPoint(p) < 0.15) return { type: 'stopcock', part: sc };
  const kn = partNode('bath', 'bath.knob');
  if (kn && bboxOf(kn).distanceToPoint(p) < 0.12) return { type: 'knob', part: kn };
  const dr = partNode('balance', 'balance.door_left');
  if (dr && bboxOf(dr).distanceToPoint(p) < 0.11) return { type: 'door', part: dr };
  return null;
}
function panelNear(p) {
  if (!vrStepPanel.mesh.visible) return false;
  return p.distanceTo(vrStepPanel.mesh.position) < 0.36;
}
async function pourHCl() {
  if (S.acidAdded || S.pouring) return;
  S.pouring = true; S.acidAdded = true;
  try { await pourIntoBeaker(0xeef6f8); } finally { S.pouring = false; }
  toast('已用双手倾倒 100.0 mL HCl（人工胃液）');
  if (S.step === 4) markStep(4);
}
/* 胶头滴管：从滴瓶里拔出来、悬在液面上方、一点一点往下滴 */
function makePipette() {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdff0f4, transparent: true, opacity: .42, roughness: .06, metalness: 0,
    transmission: .55, ior: 1.5, thickness: .01, side: THREE.DoubleSide
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x2b3134, roughness: .88, metalness: .02 });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.0015, 0.088, 16), glass);
  tube.position.y = -0.044;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0030, 0.014, 16), glass);
  neck.position.y = 0.004;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.0106, 18, 14), rubber);
  bulb.scale.set(1, .9, 1); bulb.position.y = 0.018;
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0012, 0.036, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8862f, roughness: .3, metalness: 0 }));
  liquid.position.y = -0.052;
  g.add(tube, neck, bulb, liquid);
  g.visible = false;
  g.userData = { bulb, liquid };
  scene.add(g);
  return g;
}
function indicatorTint(ind, pH) {
  if (ind === 'phenolphthalein') return pH >= 8.2 ? (pH >= 10 ? 0xd6406f : 0xe98fb0) : 0xdff1f4;
  return pH < 3.1 ? 0xc22a2e : (pH <= 4.4 ? 0xe8802f : 0xf2c744);
}
async function addIndicator() {
  if (S.indicatorAdded || S.indicating) return;
  S.indicatorAdded = true; S.indicating = true;
  const beaker = roots.beaker, dr = roots.dropper;
  if (!beaker || !dr) { S.indicating = false; return; }
  if (!devices.pipette) devices.pipette = makePipette();
  const p = devices.pipette, liq = p.userData.liquid, bulb = p.userData.bulb;
  const surf = beakerSurfaceWorld();
  const drBB = bboxOf(dr);
  const mouth = new THREE.Vector3(
    (drBB.min.x + drBB.max.x) / 2, drBB.max.y + 0.004, (drBB.min.z + drBB.max.z) / 2
  );
  const hover = new THREE.Vector3(surf.x + 0.013, surf.y + 0.088 + 0.015, surf.z + 0.010);
  p.visible = true;
  p.position.copy(mouth);
  p.scale.setScalar(0.001);
  await new Promise((res) => { const tw = tween(0.34, (t) => { p.scale.setScalar(lerp(0.001, 1, t)); }); tw.onDone = res; });
  // 取出：竖直向上拔出瓶口 → 越过台面 → 再落到杯口上方（不能平着直接横移过来）
  {
    const lift = mouth.clone(); lift.y += 0.085;
    await new Promise((res) => { const tw = tween(0.42, (t) => { p.position.lerpVectors(mouth, lift, t); }); tw.onDone = res; });
    const above = new THREE.Vector3(hover.x, lift.y, hover.z);
    await new Promise((res) => { const tw = tween(0.6, (t) => { p.position.lerpVectors(lift, above, t); }); tw.onDone = res; });
    await new Promise((res) => { const tw = tween(0.38, (t) => { p.position.lerpVectors(above, hover, t); }); tw.onDone = res; });
    p.rotation.z = 0.06;
  }
  // 两滴：胶头一捏、尖嘴处凝出一滴、竖直落下去
  for (let i = 0; i < 2; i++) {
    await new Promise((res) => { const tw = tween(0.16, (t) => { bulb.scale.set(1 - t * 0.22, 0.9 * (1 - t * 0.18), 1 - t * 0.22); }); tw.onDone = res; });
    const tipW = p.localToWorld(new THREE.Vector3(0, -0.088, 0));
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.0019, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xe8862f, roughness: .22, transparent: true, opacity: .95 }));
    drop.position.copy(tipW);
    scene.add(drop);
    await new Promise((res) => {
      const from = tipW.clone(), to = new THREE.Vector3(tipW.x, surf.y + 0.002, tipW.z);
      const tw = tween(0.34, (t) => { drop.position.lerpVectors(from, to, t * t); drop.scale.setScalar(1 + t * 0.3); });
      tw.onDone = res;
    });
    scene.remove(drop); drop.geometry.dispose(); drop.material.dispose();
    spawnRipple(new THREE.Vector3(tipW.x, surf.y, tipW.z));
    liq.scale.y = Math.max(0.35, liq.scale.y * 0.55);
    await new Promise((res) => { const tw = tween(0.2, (t) => { bulb.scale.set(0.78 + t * 0.22, 0.74 + t * 0.16, 0.78 + t * 0.22); }); tw.onDone = res; });
    await sleep(220);
  }
  const bl = devices.beakerLiquid;
  const pHnow = (S.V > 0.001 && typeof phAt === 'function') ? phAt(S.V) : (S.pH || 1.0);
  const indName = S.indicator === 'methyl' ? '甲基橙' : '酚酞';
  const tint = indicatorTint(S.indicator, pHnow);
  if (bl) {
    bl.material.color.set(tint);
    if (S.indicator === 'phenolphthalein' && pHnow < 8.2) { bl.material.transparent = true; bl.material.opacity = 0.55; }
    else { bl.material.transparent = false; bl.material.opacity = 1; }
  }
  S.indicatorShown = pHnow;
  await sleep(260);
  await new Promise((res) => {                        // 收回去
    const from = p.position.clone(), back = mouth.clone();
    const tw = tween(0.7, (t) => { p.position.lerpVectors(from, back, t); });
    tw.onDone = res;
  });
  p.visible = false;
  S.indicating = false;
  toast(S.indicator === 'phenolphthalein'
    ? (pHnow >= 8.2 ? '已加入 2 滴酚酞：溶液显粉红色' : '已加入 2 滴酚酞：溶液不显色（pH 偏低）')
    : '已加入 2 滴甲基橙：溶液显' + (pHnow < 3.1 ? '红色' : (pHnow <= 4.4 ? '橙色' : '黄色')) + '（pH ' + pHnow.toFixed(2) + '）');
}
function fillBuretteHand() {
  if (S.buretteFilled) return;
  S.buretteFilled = true; showBuretteLiquid(); setBuretteVolume(0);
  toast('滴定管已加入 0.1000 mol/L NaOH，排尽尖嘴气泡');
}
function scoopSample() {
  if (!roots.weigh_paper || !roots.powder_heap) return;
  const pan = partNode('balance', 'balance.pan');
  if (!pan) return;
  const pb = bboxOf(pan); const c = pb.getCenter(new THREE.Vector3());
  if (roots.weigh_paper.position.distanceTo(c) > 0.08) return;
  roots.powder_heap.visible = true;
  roots.powder_heap.position.set(c.x, pb.max.y + 0.0035, c.z);
  roots.powder_heap.scale.setScalar(0.01);
  const target = S.targetMass || 0.8;
  S.weight = target;
  toast('已用称量纸称取 ' + target.toFixed(4) + ' g 样品');
  if (S.step === 3) markStep(3);
}
function handPinchStart(h) {
  h.pinch = true;
  h.startRoll = handRoll(h);
  h.ctrl = null;
  const p = handPalm(h);
  if (panelNear(p)) { if (!S.titrating) doStep(); toast('已用手点击世界面板：执行本步'); return; }
  const cp = controlNear(p);
  if (cp) {
    if (cp.type === 'stopcock') {
      h.ctrl = 'stopcock';
      if (!S.titrating) startTitration(false);
      toast('捏住旋塞：转腕放液，松手即关');
      return;
    }
    if (cp.type === 'knob') {
      animateTemp(37); S.bathHot = true;
      toast('手腕旋转水浴旋钮 → 37 °C');
      if (S.step === 5) markStep(5);
      return;
    }
    if (cp.type === 'door') {
      cp.part.position.x = cp.part.position.x < -4 ? 0 : -8;
      toast('已用手滑动防风罩玻璃门');
      return;
    }
  }
  const target = nearestGrabbable(p, 0.22);
  if (target) {
    h.grab = {
      root: target,
      offset: target.position.clone().sub(p),
      quat0: target.quaternion.clone(),
      hand0: h.quat.clone()
    };
    if (target.userData.assetId === 'goggles' && camera.position.distanceTo(p) < 0.45) {
      wear('goggles'); h.grab = null; return;
    }
    if (target.userData.assetId === 'gloves' && camera.position.distanceTo(p) < 0.45) {
      wear('gloves'); h.grab = null; return;
    }
    toast('抓住：' + (target.userData.meta || {}).name_zh);
  }
}
function handPinchEnd(h) {
  h.pinch = false;
  if (h.ctrl === 'stopcock') {
    h.ctrl = null; S.titRate = 0; S.titrating = false;
    const slider = $('titRate'); if (slider) slider.value = 0;
    const t = $('titFlowTxt'); if (t) t.textContent = '0 %';
    toast('旋塞已关闭');
    return;
  }
  if (h.grab) {
    const r = h.grab.root; h.grab = null;
    r.position.y = Math.max(0.9, r.position.y);
    onDrop(r);
  }
}
function updateHandGrab(h) {
  if (!h.grab) return;
  const p = handPalm(h);
  const np = p.clone().add(h.grab.offset);
  np.y = Math.max(0.915, np.y);
  h.grab.root.position.copy(np);
  if (h.grab.hand0) {
    const dq = h.quat.clone().multiply(h.grab.hand0.clone().invert());
    h.grab.root.quaternion.copy(dq.multiply(h.grab.quat0));
  }
  const aid = h.grab.root.userData.assetId;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(h.grab.root.quaternion);
  const tilt = Math.acos(clamp(up.y, -1, 1));
  if (tilt < 1.0) return;
  const b = roots.beaker.position;
  if (aid === 'bottle_hcl' && h.grab.root.position.distanceTo(b) < 0.30) pourHCl();
  if (aid === 'bottle_naoh' && h.grab.root.position.distanceTo(new THREE.Vector3(0.335, 1.65, -0.056)) < 0.45) fillBuretteHand();
  if (aid === 'dropper' && h.grab.root.position.distanceTo(b) < 0.25) toast('已滴加 2 滴酚酞指示剂');
  if (aid === 'wash_bottle' && h.grab.root.position.distanceTo(b) < 0.28) toast('用洗瓶冲洗杯壁与瓶口');
  if (aid === 'bottle_sample') {
    const pan = partNode('balance', 'balance.pan');
    if (pan) {
      const pb = bboxOf(pan);
      if (roots.weigh_paper.position.distanceTo(pb.getCenter(new THREE.Vector3())) < 0.09) scoopSample();
    }
  }
}
function wear(id) {
  S.ppe[id] = true; updatePPE();
  if (S.ppe.goggles && S.ppe.gloves) { S.ppe.coat = true; updatePPE(); }
  if (S.step === 0 && S.ppe.goggles && S.ppe.gloves) markStep(0);
  if (roots[id]) roots[id].visible = false;
  toast(id === 'goggles' ? '已佩戴护目镜' : '已戴上丁腈手套');
}
function updateLocomotion(dt) {
  const session = renderer.xr.getSession();
  if (!session || !xr.rig) return;
  for (const src of session.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const ax = gp.axes || [];
    if (ax.length >= 4) {
      xr.rig.position.x = clamp(xr.rig.position.x + ax[2] * dt * 0.8, -1.2, 1.2);
      xr.rig.position.z = clamp(xr.rig.position.z + ax[3] * dt * 0.8, -0.4, 1.8);
    }
    if (gp.buttons && gp.buttons[4]) {
      if (!src._aPressed) { src._aPressed = true; if (!S.titrating) doStep(); }
    } else src._aPressed = false;
  }
}
function updateXRHands() {
  for (const side of ['left', 'right']) {
    const h = hands[side];
    if (!h.xr) continue;
    h.cuff.visible = false; h.band.visible = false;
    const joints = h.xr.joints;
    if (!joints || !joints.wrist) continue;
    for (const name of Object.keys(JOINTS)) {
      const j = joints[name];
      if (!j) continue;
      const wp = j.getWorldPosition(new THREE.Vector3());
      h.spheres[name].position.copy(wp);
      h.joints[name].copy(wp);
    }
    // palm orientation
    updateHandBones(h);
    const wrist = h.spheres.wrist.position;
    const mid = h.spheres['middle-finger-metacarpal'].position;
    const idx = h.spheres['index-finger-metacarpal'].position;
    const pnk = h.spheres['pinky-finger-metacarpal'].position;
    const yAxis = new THREE.Vector3().subVectors(mid, wrist).normalize();
    const xAxis = new THREE.Vector3().subVectors(idx, pnk).normalize();
    const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
    xAxis.crossVectors(yAxis, zAxis).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    h.quat.setFromRotationMatrix(m); h.xAxis.copy(xAxis);
    h.palm.quaternion.setFromRotationMatrix(m);
    h.palm.position.copy(wrist).addScaledVector(yAxis, 0.035);
    const was = h.wasPinch;
    h.pinch = pinchDistance(h) < 0.022;
    if (h.pinch && !was) handPinchStart(h);
    if (!h.pinch && was) handPinchEnd(h);
    h.wasPinch = h.pinch;
    updateHandGrab(h);
    applyHandControl(h);
  }
}
function applyHandControl(h) {
  if (!(h.pinch && h.ctrl === 'stopcock')) return;
  let d = Math.abs(handRoll(h) - h.startRoll);
  if (d > Math.PI) d = Math.PI * 2 - d;
  const rate = clamp(Math.round(d / 1.2 * 100), 0, 100);
  S.titRate = rate; S.titrating = rate > 0;
  const sl = document.getElementById('titRate'); if (sl) sl.value = rate;
  const tf = document.getElementById('titFlowTxt'); if (tf) tf.textContent = rate + ' %';
}

/* ---------------- world panels ---------------- */
function makeWorldPanel(w, h) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w);
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, cv, g, tex, w, h, buttons: [] };
}
const vrStepPanel = makeWorldPanel(0.55, 0.34);
const vrDataPanel = makeWorldPanel(0.36, 0.27);
function drawPanel(panel, fn) {
  panel.g.clearRect(0, 0, panel.cv.width, panel.cv.height);
  fn(panel.g, panel.cv.width, panel.cv.height);
  panel.tex.needsUpdate = true;
}
function updateVRPanels() {
  const show = S.simXR || S.vr;
  vrStepPanel.mesh.visible = show;
  vrDataPanel.mesh.visible = show;
  if (!show) return;
  const [name, hint] = STEP_DEFS[S.step] || STEP_DEFS[0];
  drawPanel(vrStepPanel, (g, w, h) => {
    g.fillStyle = 'rgba(5,18,25,.92)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(65,227,207,.55)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#41e3cf'; g.font = '600 30px "Microsoft YaHei",sans-serif';
    g.fillText('步骤 ' + String(S.step + 1).padStart(2, '0') + ' / 11', 40, 64);
    g.fillStyle = '#ffffff'; g.font = '600 42px "Microsoft YaHei",sans-serif';
    g.fillText(name, 40, 130);
    g.fillStyle = '#a9cbd6'; g.font = '26px "Microsoft YaHei",sans-serif';
    wrapText(g, hint, 40, 185, w - 80, 38, 4);
    g.fillStyle = 'rgba(65,227,207,.16)'; g.fillRect(40, h - 100, w - 80, 66);
    g.strokeStyle = 'rgba(65,227,207,.6)'; g.strokeRect(40, h - 100, w - 80, 66);
    g.fillStyle = '#dffcf6'; g.font = '600 30px "Microsoft YaHei",sans-serif';
    g.textAlign = 'center'; g.fillText((S.simXR ? '按 Enter 执行本步 · Esc 退出 VR 模拟' : '捏合抓取 · 扳机执行本步'), w / 2, h - 56);
    g.textAlign = 'left';
    vrStepPanel.buttons = [{ x0: 40, y0: h - 100, x1: w - 40, y1: h - 34, action: 'step' }];
  });
  drawPanel(vrDataPanel, (g, w, h) => {
    g.fillStyle = 'rgba(5,18,25,.9)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,220,240,.25)'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#8fb3c2'; g.font = '22px monospace'; g.fillText('LIVE DATA / 实时', 28, 42);
    const rows = [['pH', S.pH.toFixed(2)], ['V(NaOH) / mL', S.V.toFixed(2)], ['T / °C', S.temp.toFixed(1)], ['m / g', S.weight.toFixed(3)], ['V_end / mL', S.Vend ? S.Vend.toFixed(2) : '—'], ['容量 / mmol·g⁻¹', S.calcDone ? capacityAt(S.V).toFixed(2) : '—']];
    let y = 92;
    for (const [k, v] of rows) {
      g.fillStyle = '#8fb3c2'; g.font = '23px "Microsoft YaHei",monospace'; g.fillText(k, 28, y);
      g.fillStyle = '#8ffff0'; g.font = '600 28px monospace'; g.textAlign = 'right'; g.fillText(v, w - 28, y);
      g.textAlign = 'left'; y += 40;
    }
  });
  vrStepPanel.mesh.position.set(-0.28, 1.43, 0.12);
  vrDataPanel.mesh.position.set(0.42, 1.39, 0.12);
  vrStepPanel.mesh.lookAt(0.0, 1.34, 1.25);
  vrDataPanel.mesh.lookAt(0.0, 1.34, 1.25);
}
function wrapText(g, text, x, y, maxW, lh, maxLines) {
  let line = '', lines = [];
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW) { lines.push(line); line = ch; } else line += ch;
  }
  if (line) lines.push(line);
  lines = lines.slice(0, maxLines);
  lines.forEach((l, i) => g.fillText(l, x, y + i * lh));
}

/* ---------------- XR session ---------------- */
const xr = { session: null, rig: null, controllers: [], panels: [], started: false };
async function enterVR() {
  if (!navigator.xr || !navigator.xr.isSessionSupported) return startVRSim('未检测到 WebXR：进入 VR 模拟视角（含双手）');
  let ok = false;
  try { ok = await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { ok = false; }
  if (!ok) return startVRSim('本设备不支持 immersive-vr：进入 VR 模拟视角（含双手）');
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
    });
    await setupXR(session);
  } catch (e) {
    startVRSim('VR 启动失败（' + e.message + '），已回退为模拟视角');
  }
}
async function setupXR(session) {
  xr.session = session;
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);
  S.vr = true; document.body.classList.add('vr');
  if (xr.rig) scene.remove(xr.rig);
  xr.rig = new THREE.Group();
  xr.rig.position.set(0.06, 0, 1.02);
  xr.rig.add(camera);
  camera.position.set(0, 0, 0);
  scene.add(xr.rig);
  for (const side of ['left', 'right']) {
    const h = hands[side]; h.mode = 'xr'; h.visible = false; h.g.visible = false;
  }
  const hL = renderer.xr.getHand(0), hR = renderer.xr.getHand(1);
  scene.add(hL, hR);
  hands.left.xr = hL; hands.right.xr = hR;
  hL.addEventListener('connected', () => { hands.left.g.visible = true; hands.left.visible = true; });
  hR.addEventListener('connected', () => { hands.right.g.visible = true; hands.right.visible = true; });
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    c.addEventListener('selectstart', () => {
      const h = hands.right;
      const wp = c.getWorldPosition(new THREE.Vector3());
      h.g.position.set(0, 0, 0);
      h.spheres.wrist.position.copy(wp);
      c.getWorldQuaternion(h.quat);
      h.xAxis.set(1, 0, 0).applyQuaternion(h.quat);
      h.pinch = true;
      handPinchStart(h);
    });
    c.addEventListener('selectend', () => { handPinchEnd(hands.right); });
    c.addEventListener('connected', (e) => { c.userData.input = e.data; });
    scene.add(c);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -0.4)]),
      new THREE.LineBasicMaterial({ color: 0x41e3cf, transparent: true, opacity: 0.6 }));
    c.add(line);
    xr.controllers.push(c);
  }
  session.addEventListener('end', () => {
    S.vr = false; document.body.classList.remove('vr');
    if (xr.rig) { xr.rig.remove(camera); scene.remove(xr.rig); xr.rig = null; }
    camera.position.set(0.35, 1.62, 1.7);
    camState.target.set(0, 1.04, 0.02); camState.radius = 3.1; camState.theta = 0.02; camState.phi = 0.24;
    renderer.xr.setSession(null);
    hands.left.xr = hands.right.xr = null;
    for (const h of [hands.left, hands.right]) { h.g.visible = false; h.visible = false; }
    vrStepPanel.mesh.visible = vrDataPanel.mesh.visible = false;
  });
  updateVRPanels();
  toast('VR 会话已建立：捏合抓取，转腕开旋塞');
}
function startVRSim(msg) {
  toast(msg);
  $('intro').classList.add('hidden');
  $('vrNote').classList.remove('hidden');
  S.simXR = true; S.started = true; document.body.classList.add('simvr');
  camState.target.set(0.02, 1.24, 0.02);
  camState.radius = 1.22; camState.theta = 0.02; camState.phi = 0.16;
  showHands(true);
  updateVRPanels();
}
function enableHandsDemo() {
  showHands(true);
  toast('双手已显示：拖动器材时右手会跟随抓取（捏合手势）');
}
async function runDemo() {
  if (busy) return;
  S.started = true;
  for (let i = S.step; i <= 10; i++) {
    if (S.done[i]) continue;
    if (i === 7 && !S.buretteFilled) { S.buretteFilled = true; showBuretteLiquid(); }
    await runStep(i, true);
    await sleep(650);
  }
  toast('全流程演示完成：可查看右侧曲线与抗酸容量结果');
}
function showHelp(kind) {
  const body = $('modalBody');
  if (kind === 'vr') {
    body.innerHTML = `<h2>VR 双手操作 · 设备与手势</h2>
      <p>本页使用 <code>WebXR immersive-vr</code> + <code>hand-tracking</code>。在 Meta Quest 2/3 的浏览器中通过 <code>localhost</code> 或 HTTPS 打开，点击右上角「VR」即可进入。</p>
      <h3>双手手势</h3>
      <ul><li><b>捏合</b>（拇指尖 + 食指尖）＝ 抓取 / 放开</li><li><b>握住旋塞并转腕</b> ＝ 开/关滴定管、调节温度旋钮</li><li><b>倾斜瓶身</b> ＝ 倾倒盐酸 / 指示剂</li><li><b>把护目镜靠近头部</b> ＝ 自动佩戴；手套靠近手部同理</li><li><b>双手端烧杯</b> ＝ 移入水浴 / 移到滴定管下</li></ul>
      <h3>手柄</h3><p>扳机＝执行当前步骤 / 抓取；摇杆移动与瞬移仍在完善中；握把＝重置视角。</p>
      <h3>无头显？</h3><p>点击「VR」会进入第一人称 VR 模拟：显示真实视角与双手骨架，可用鼠标/键盘完成同样的抓取与旋塞操作，用于课前演示与截图。</p>`;
  } else {
    body.innerHTML = `<h2>操作说明 / 教学提示</h2>
      <p>本平台将 Blender 实物资产按真实尺寸（1 BU = 1 cm）放入实验台。点击任意器材或部件读取名称、规格与作用。</p>
      <h3>桌面端</h3><ul><li>左键拖拽空白处旋转视角，滚轮缩放，右键拖拽平移</li><li>点击器材选中；再次点击「拆解」把零件按装配方向分离</li><li>拖动器材可搬运：称量纸→天平、烧杯→水浴、烧杯→滴定管下</li><li>空格暂停/继续，R 重置</li></ul>
      <h3>评价点</h3><ul><li>未戴护目镜接触盐酸 → 安全扣分</li><li>俯视/仰视读数 → 体积偏差，容量偏差</li><li>滴定过量 → 终点误差，容量偏大</li></ul>`;
  }
  $('modal').classList.add('on');
}
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => $('modal').classList.remove('on'));
$('modal').onclick = (e) => { if (e.target.id === 'modal') $('modal').classList.remove('on'); };

/* ---------------- debug hooks ---------------- */
const LAB = {
  THREE, S, scene, camera, renderer, roots, partsByItem, devices, camState, canvas,
  K, STEP_DEFS, phAt, phFull, capacityAt, computeVend, $,
  tween, tweenVec, toast, focusItem, focusBurette, startTitration, runStep, doStep, runDemo, runStepFlow: runStep,
  pourHCl, addIndicator, spawnDrop,
  markStep, updateStepUI, updateHUD, updateMetrics, showTitPanel, showHelp,
  setBuretteVolume, showBeakerLiquid, showBuretteLiquid, animateTemp, stopcockShot, updatePPE,
  setExplode, selectItem, selectPart, applyXray, resetAll, partNode, bboxOf, pick,
  setRenderHook(fn) { renderHook = fn; },
  clearCamTweens,
  isXR() { return !!(S.vr || renderer.xr.isPresenting); }
};
window.LAB = LAB;
function exposeDebug() {
  window.__APP__ = {
    S, roots, partsByItem, devices, camera, scene, renderer, camState, THREE,
    handPinchStart, handPinchEnd, updateHandGrab, applyHandControl, handRoll, hands, partNode, bboxOf, pourHCl, fillBuretteHand,
    select(aid) { if (roots[aid]) { selectItem(roots[aid]); focusItem(roots[aid], 0.5); } },
    explode(aid, on) { if (roots[aid]) { selectItem(roots[aid]); setExplode(roots[aid], on); } },
    step(i) { S.step = i; updateStepUI(); },
    doStep, setTemp: animateTemp, showBeakerLiquid, showBuretteLiquid, setBuretteVolume,
    runDemo, runStep, startTitration, focusItem, showHands, enterVR, updateVRPanels, vrStepPanel, vrDataPanel,
    screenshotReady: true,
    stats() { return { assets: Object.keys(roots).length, parts: Object.values(partsByItem).reduce((a, b) => a + b.length, 0), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }
  };
}
































window.addEventListener('load', () => setTimeout(() => { try { applyInstrumentTextures(); } catch (_) {} try { attachPPE(); } catch (_) {} }, 1500));

window.addEventListener('load', () => setTimeout(() => { try { applyPHMeter(); applyPHElectrode(); addBenchZones(); addExtraTools(); applyGlassEnv(); } catch (_) {} }, 1800));
