/* ============================================================
   超级实验室 · 扩展层
   渲染升级 / 电影机位 / 统一 Shell / 药片资产 / 插件系统
   ============================================================ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { DRUGS, DRUG_ORDER, CASES, PLUGINS, SHOTS, STORIES, theoCapacity } from './data.js';
import { buildWorkspace, buildPlugin } from './workspaces.js';
import { solvePose, unionBox, camUI } from './camframe.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const fmt = (v, n = 2) => (v === null || v === undefined || !isFinite(v)) ? '—' : (+v).toFixed(n);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeInOut = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/* 电影感缓动：起落更软、中段更快，长距离运镜不会「弹」 */
const easeCine = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrapPi = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

const X = {
  inited: false, ctx: null, S: null, started: false,
  quality: 'balanced', explicitQ: false, frames: 0, fps: 0, fpsT: 0, lowT: 0,
  composer: null, passes: null, renderer: null,
  shot: 0, shotToken: 0, touring: false, tourToken: 0, tourStart: 0, tourTotal: 0,
  ws: null, wsTab: null, wsRefresh: null,
  drug: 'combo', pills: {}, tray: null, marker: null,
  microOn: false, ions: null, ionGroup: null,
  story: null, storyKey: null, storyBeat: 0, storyPaused: false, storyT: 0, storyLast: 0, storyHidden: [],
  lensOn: false, manualLens: false, lastSel: null, weighBusy: false, doorOpen: false,
  stream: null, liquidTint: null, ctrlTip: null, surface: null,
  inspectOn: false, inspectIdx: 0, inspectVisited: {}, inspectTimers: [], triOn: false, triT: 0,
  bigMarkers: [], bigOpen: false, forceFull: false, titCine: false, calDemo: false,
  whiteboard: null, wbCanvas: null, wbTex: null, wbT: 0,
  hist: [], lastV: -1, lastSample: 0, lastRefresh: 0,
  principleDone: false, introAuto: true, pillTip: null, raycaster: new THREE.Raycaster(), pointer: new THREE.Vector2(),
  plugin: 'reading', enabled: {}, lastPillHover: 0, dust: null, dustData: null,
  audio: null
};

/* ---------------- 小工具 ---------------- */
function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
}
function store(k, v) {
  try { if (v === undefined) return localStorage.getItem('superlab.' + k); localStorage.setItem('superlab.' + k, v); } catch (e) { }
  return null;
}
function download(name, text, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { }
    ta.remove(); return ok;
  }
}

/* ============================================================
   渲染：PBR 环境 + 后处理
   ============================================================ */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 0.85 }, uGrain: { value: 0.010 }, uAberr: { value: 0.0009 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes;
    uniform float uVignette; uniform float uGrain; uniform float uAberr;
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv; vec2 d = uv - .5; float r2 = dot(d,d);
      vec2 off = d * uAberr * (0.35 + r2 * 2.0);
      vec3 c;
      c.r = texture2D(tDiffuse, uv + off).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv - off).b;
      float vig = smoothstep(1.05, .28, length(d) * 1.22);
      c *= mix(1.0, vig, uVignette);
      float n = fract(sin(dot(uv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - .5) * uGrain;
      c = mix(c, c * vec3(.985, 1.012, 1.028), .45);
      gl_FragColor = vec4(c, 1.0);
    }`
};

function makeStudioEnv(renderer) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#10232c'); grd.addColorStop(.42, '#183b45'); grd.addColorStop(.55, '#0c1c23'); grd.addColorStop(1, '#03070a');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  const soft = (x, y, rw, rh, a, tint) => {
    const rg = g.createRadialGradient(x, y, 0, x, y, Math.max(rw, rh));
    rg.addColorStop(0, `rgba(${tint},${a})`); rg.addColorStop(.45, `rgba(${tint},${a * .35})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(x, y); g.scale(rw / Math.max(rw, rh), rh / Math.max(rw, rh)); g.translate(-x, -y);
    g.fillStyle = rg; g.fillRect(x - rw, y - rh, rw * 2, rh * 2); g.restore();
  };
  soft(290, 150, 150, 110, .85, '255,238,214');
  soft(760, 190, 190, 120, .55, '170,225,255');
  soft(520, 470, 420, 80, .10, '120,220,235');
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  pm.compileEquirectangularShader();
  const rt = pm.fromEquirectangular(tex);
  tex.dispose(); pm.dispose();
  return rt.texture;
}

function initRender(ctx) {
  const { renderer, scene, camera } = ctx;
  X.renderer = renderer;
  renderer.toneMappingExposure = 0.90;
  scene.environment = makeStudioEnv(renderer);
  scene.environmentIntensity = 0.55;

  const w = innerWidth, h = innerHeight;
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.20, 0.58, 0.98);
  const grade = new ShaderPass(GradeShader);
  grade.material.uniforms.uRes.value.set(w, h);
  const output = new OutputPass();
  const smaa = new SMAAPass(w, h);
  [renderPass, bloom, grade, output, smaa].forEach((p) => composer.addPass(p));

  X.composer = composer;
  X.passes = { renderPass, bloom, grade, output, smaa };
  ctx.setRenderHook(() => {
    if (X.quality === 'speed' || ctx.isXR()) { renderer.render(scene, camera); return; }
    composer.render();
  });
  addEventListener('resize', () => {
    const W = innerWidth, H = innerHeight;
    composer.setSize(W, H);
    grade.material.uniforms.uRes.value.set(W, H);
    X.passes.bloom.setSize(W, H);
    X.passes.smaa.setSize(W, H);
  });

  const q = new URLSearchParams(location.search).get('q');
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  const soft = /swiftshader|llvmpipe|software/i.test(gpu);
  X.explicitQ = !!q;
  setQuality(q && ['cinema', 'balanced', 'speed'].includes(q) ? q : (soft ? 'speed' : 'cinema'), true);
}

function setGlassLite(on) {
  const { scene } = X.ctx;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !(m.transmission > 0 || /glass|borosilicate/i.test(m.name || ''))) continue;
      if (!m.userData._glassOrig) m.userData._glassOrig = {
        transmission: m.transmission, opacity: m.opacity, transparent: m.transparent,
        depthWrite: m.depthWrite, roughness: m.roughness, envMapIntensity: m.envMapIntensity
      };
      const g = m.userData._glassOrig;
      if (on) {
        m.transmission = 0; m.opacity = Math.min(g.opacity, .34); m.transparent = true;
        m.depthWrite = false; m.roughness = Math.max(.04, g.roughness); m.envMapIntensity = Math.max(g.envMapIntensity, 1.1);
      } else {
        m.transmission = g.transmission; m.opacity = g.opacity; m.transparent = g.transparent;
        m.depthWrite = g.depthWrite; m.roughness = g.roughness; m.envMapIntensity = g.envMapIntensity;
      }
      m.needsUpdate = true;
    }
  });
}

function setQuality(mode, silent) {
  X.quality = mode;
  const p = X.passes;
  if (!p) return;
  const dpr = mode === 'cinema' ? Math.min(devicePixelRatio || 1, 2) : mode === 'balanced' ? 1 : .85;
  const { renderer } = X;
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  X.composer.setPixelRatio(dpr);
  X.composer.setSize(innerWidth, innerHeight);
  p.renderPass.enabled = true;
  p.bloom.enabled = mode !== 'speed';
  p.smaa.enabled = mode === 'cinema';
  renderer.toneMappingExposure = mode === 'cinema' ? 0.95 : mode === 'balanced' ? 0.92 : 0.88;
  setGlassLite(mode !== 'cinema');
  const dir = X.ctx.scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  if (dir && dir.shadow.mapSize.x !== (mode === 'speed' ? 1024 : 2048)) {
    dir.shadow.mapSize.set(mode === 'speed' ? 1024 : 2048, mode === 'speed' ? 1024 : 2048);
    if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; }
  }
  const label = { cinema: '电影级', balanced: '均衡', speed: '极速' }[mode];
  if ($('qualityLabel')) $('qualityLabel').textContent = label;
  document.querySelectorAll('#qualityMenu [data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === mode));
  if (!silent) { const c = X.ctx; c.toast('画质：' + label + (mode === 'speed' ? '（关闭后处理与实时折射）' : '')); }
}

/* ============================================================
   场景升级：接触阴影 / 体积光 / 浮尘 / 墙体细节
   ============================================================ */
function radialTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, inner); rg.addColorStop(.55, inner.replace(/[\d.]+\)$/, '0.45)')); rg.addColorStop(1, outer);
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function addContactShadows(ctx) {
  const { scene, roots, bboxOf } = ctx;
  const map = radialTex('rgba(0,0,0,0.62)', 'rgba(0,0,0,0)');
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: .55, color: 0x000000 });
  const ok = ['balance', 'stirrer', 'burette_stand', 'burette', 'bath', 'ph_meter', 'tube_rack', 'notebook', 'flask', 'thermometer', 'glass_rod', 'goggles', 'gloves', 'spatula', 'waste_beaker'];
  for (const id of ok) {
    const r = roots[id]; if (!r) continue;
    const bb = bboxOf(r); if (!isFinite(bb.min.x)) continue;
    const c = bb.getCenter(new THREE.Vector3());
    const s = bb.getSize(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.x, 0.9012, c.z);
    m.scale.set(Math.max(s.x, s.z) * 1.75, Math.max(s.x, s.z) * 1.45, 1);
    m.renderOrder = 1;
    scene.add(m);
  }
}

function addLightCone(ctx) {
  const { scene } = ctx;
  const spot = scene.children.find((o) => o.isSpotLight);
  if (!spot) return;
  const geo = new THREE.ConeGeometry(0.92, 1.92, 40, 1, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xfff3dc) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor;
      void main(){ float a = pow(clamp(vUv.y,0.0,1.0), 2.6) * 0.075; a *= smoothstep(0.0,0.25,vUv.x)*smoothstep(1.0,0.75,vUv.x); gl_FragColor=vec4(uColor,a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  });
  const cone = new THREE.Mesh(geo, mat);
  cone.position.set(spot.position.x, 1.94, spot.position.z);
  cone.renderOrder = 2;
  scene.add(cone);
}

function addDust(ctx) {  const { scene } = ctx;
  const N = 380;
  const pos = new Float32Array(N * 3);
  const data = [];
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - .5) * 5.2;
    const y = 0.95 + Math.random() * 1.95;
    const z = (Math.random() - .5) * 3.0;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    data.push({ x, y, z, s: .15 + Math.random() * .6, p: Math.random() * 6.28 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(220,245,255,.95)'); rg.addColorStop(.4, 'rgba(190,235,250,.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.PointsMaterial({ map: tex, size: .012, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbfe9f5, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  X.dust = pts; X.dustData = data;
}

/* 3D 微观粒子：真实球棍结构模型（H₃O⁺ / OH⁻ / H₂O / Na⁺ / Cl⁻ / M²⁺） */
const MICRO_COLOR = { O: 0xd8392a, H: 0xffffff, Na: 0x9a63ff, Cl: 0x22b862, M: 0xde8514, bond: 0x8aa0ad };

function microPaint(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, c = new THREE.Color(color);
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
function microAtom(r, color, at) {
  const g = new THREE.SphereGeometry(r, 20, 14);
  g.translate(at[0], at[1], at[2]);
  return microPaint(g, color);
}
function microBond(a, b, r, color) {
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const d = vb.clone().sub(va), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 8, 1, false);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = va.add(vb).multiplyScalar(.5);
  g.translate(m.x, m.y, m.z);
  return microPaint(g, color);
}
function microMerge(parts) {
  let total = 0;
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += n;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
function microMolecule(kind) {
  const C = MICRO_COLOR, rO = .00098, rH = .00056, L = .00152, rB = .00042;
  if (kind === 'hydronium') {
    const parts = [microAtom(rO, C.O, [0, 0, 0])];
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944, h = [Math.cos(a) * L * .92, -L * .4, Math.sin(a) * L * .92];
      parts.push(microAtom(rH, C.H, h));
      parts.push(microBond([0, 0, 0], h, rB, C.bond));
    }
    return microMerge(parts);
  }
  if (kind === 'hydroxide') {
    const h = [0, L, 0];
    return microMerge([microAtom(rO, C.O, [0, 0, 0]), microAtom(rH, C.H, h), microBond([0, 0, 0], h, rB, C.bond)]);
  }
  if (kind === 'water') {
    const a = 104.5 * Math.PI / 360;
    const h1 = [Math.sin(a) * L, Math.cos(a) * L, 0], h2 = [-Math.sin(a) * L, Math.cos(a) * L, 0];
    return microMerge([microAtom(rO, C.O, [0, 0, 0]), microBond([0, 0, 0], h1, rB, C.bond), microBond([0, 0, 0], h2, rB, C.bond),
      microAtom(rH, C.H, h1), microAtom(rH, C.H, h2)]);
  }
  if (kind === 'cl') return microAtom(.0012, C.Cl, [0, 0, 0]);
  if (kind === 'm') return microAtom(.0011, C.M, [0, 0, 0]);
  return microAtom(.00102, C.Na, [0, 0, 0]);
}

function buildIons(ctx) {
  const group = new THREE.Group();
  group.visible = false;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .33, metalness: .06, envMapIntensity: .5 });
  const make = (kind, count) => {
    const m = new THREE.InstancedMesh(microMolecule(kind), mat, count);
    m.frustumCulled = false; m.renderOrder = 9;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  };
  const hyd = make('hydronium', 34), oh = make('hydroxide', 30), wat = make('water', 18);
  const na = make('na', 16), cl = make('cl', 16), mm = make('m', 10);
  // 每个微粒头顶挂一个离子符号，看到球就知道是哪种离子
  const label = (text, color, n) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g0 = cv.getContext('2d');
    g0.font = 'bold 58px "Segoe UI","Microsoft YaHei",sans-serif';
    g0.textAlign = 'center'; g0.textBaseline = 'middle';
    g0.lineWidth = 12; g0.strokeStyle = 'rgba(2,10,14,.92)'; g0.strokeText(text, 64, 66);
    g0.fillStyle = color; g0.fillText(text, 64, 66);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const arr = [];
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
      sp.scale.setScalar(0.0030); sp.visible = false; sp.renderOrder = 12;
      group.add(sp); arr.push(sp);
    }
    return arr;
  };
  hyd.userData.labels = label('H₃O⁺', '#ffb0a2', 34);
  oh.userData.labels = label('OH⁻', '#9fd8ff', 30);
  wat.userData.labels = label('H₂O', '#dff3ff', 18);
  na.userData.labels = label('Na⁺', '#ffe08f', 16);
  cl.userData.labels = label('Cl⁻', '#a8ffd2', 16);
  mm.userData.labels = label('M', '#c9b8ff', 10);
  const mkData = (n, r) => Array.from({ length: n }, () => {
    const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * r;
    return {
      x: Math.cos(a) * rr, z: Math.sin(a) * rr, y: .004 + Math.random() * .026,
      p: Math.random() * 6.283, s: .4 + Math.random(),
      rx: Math.random() * 6.283, ry: Math.random() * 6.283, rz: Math.random() * 6.283,
      vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5, vz: (Math.random() - .5) * .4
    };
  });
  // 杯内补两盏小灯：保证球棍模型在液面以下仍能看清元素配色
  const lamp = new THREE.PointLight(0xd9f6ff, .55, .11, 2); lamp.position.set(0, .016, 0);
  const lamp2 = new THREE.PointLight(0x9ff0dd, .22, .09, 2); lamp2.position.set(.012, .030, -.008);
  group.add(lamp, lamp2);
  X.ions = {
    H: hyd, OH: oh, W: wat, NA: na, CL: cl, MM: mm,
    hd: mkData(34, .026), od: mkData(30, .026), cd: mkData(18, .024),
    nd: mkData(16, .028), ld: mkData(16, .028), md: mkData(10, .02)
  };
  X.ionGroup = group;
  ctx.scene.add(group);
}

function updateIons(dt) {
  if (!X.ionGroup) return;
  const on = X.microOn;
  X.ionGroup.visible = on;
  if (!on) return;
  const ctx = X.ctx, S = ctx.S, t = S.t;
  const b = ctx.roots.beaker; if (!b) return;
  // 每帧跟着烧杯走：烧杯一旦被移动（滴定/水浴），离子云不能留在原地
  const bb = new THREE.Box3().setFromObject(b);
  const p0 = b.getWorldPosition(new THREE.Vector3());
  if (!isFinite(bb.min.x)) return;
  const bc = bb.getCenter(new THREE.Vector3());
  const bs = bb.getSize(new THREE.Vector3());
  const innerR = Math.min(bs.x, bs.z) * 0.5 - 0.0025;      // 杯子内径（留出玻璃壁）
  const floorY = bb.min.y + 0.0022;
  const topY = bb.min.y + bs.y * 0.72;                     // 液面以下
  X.ionGroup.position.set(bc.x, floorY, bc.z);
  const R = Math.max(0.012, innerR), H = Math.max(0.012, topY - floorY);
  // 站在微观里看：除了跟着滴定体积变，还会自己演一遍「H₃O⁺ 变少、OH⁻ 变多」
  X.microT = (X.microT || 0) + dt;
  const progV = clamp((S.V - 4) / 25, 0, 1);
  const progA = clamp(X.microT / 16, 0, 1) * 0.88;
  const prog = Math.max(progV, progA);
  const counts = {
    h: Math.max(3, Math.round(34 * (1 - prog * .82))),
    o: Math.round(30 * (.18 + .82 * Math.min(1, (S.V + 6) / 32))),
    w: Math.round(18 * clamp(prog * 1.15, 0, 1))
  };
  const dummy = new THREE.Object3D();
  const place = (mesh, data, n) => {
    mesh.count = n;
    for (let i = 0; i < n; i++) {
      const d = data[i];
      d.x += Math.sin(t * 1.6 + d.p) * .00006 * d.s;
      d.z += Math.cos(t * 1.3 + d.p * 1.7) * .00006 * d.s;
      d.y += Math.sin(t * 1.1 + d.p * .7) * .000035;
      const rr = Math.hypot(d.x, d.z);
      if (rr > R * 0.94) { d.x *= R * 0.94 / rr; d.z *= R * 0.94 / rr; }
      d.y = clamp(d.y, 0.0035, Math.max(0.008, H));
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rx + t * d.vx, d.ry + t * d.vy, d.rz + t * d.vz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    const L = mesh.userData.labels;
    if (L) {
      for (let i = 0; i < L.length; i++) {
        const on = i < n && data[i] && (i % 3 === 0);   // 每三个标一个，避免文字糊满画面
        L[i].visible = !!on;
        if (on) L[i].position.set(data[i].x, data[i].y + 0.0021, data[i].z);
      }
    }
  };
  /* H₃O⁺ 与 OH⁻ 相遇：闪一下，同时中和生成水 */
  if (!X.flashTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d');
    const rg = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(230,255,255,1)'); rg.addColorStop(.35, 'rgba(150,240,255,.75)'); rg.addColorStop(1, 'rgba(150,240,255,0)');
    g2.fillStyle = rg; g2.fillRect(0, 0, 64, 64);
    X.flashTex = new THREE.CanvasTexture(c);
  }
  X.rxT = (X.rxT || 0) + dt;
  if (!X.flashes) X.flashes = [];
  if (X.rxT > 0.42) {
    X.rxT = 0;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.flashTex, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.position.set((Math.random() - .5) * R * 1.3, 0.006 + Math.random() * H * 0.7, (Math.random() - .5) * R * 1.3);
    sp.scale.setScalar(.004);
    X.ionGroup.add(sp); X.flashes.push({ sp, t: 0 });
  }
  for (let fi = X.flashes.length - 1; fi >= 0; fi--) {
    const f = X.flashes[fi]; f.t += dt;
    const k = f.t / .45;
    f.sp.scale.setScalar(.004 + k * .022);
    f.sp.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) { X.ionGroup.remove(f.sp); f.sp.material.dispose(); X.flashes.splice(fi, 1); }
  }
  place(X.ions.H, X.ions.hd, counts.h);
  place(X.ions.OH, X.ions.od, counts.o);
  place(X.ions.W, X.ions.cd, counts.w);
  place(X.ions.NA, X.ions.nd, X.ions.nd.length);
  place(X.ions.CL, X.ions.ld, X.ions.ld.length);
  place(X.ions.MM, X.ions.md, X.ions.md.length);
  X.ions.W.visible = counts.w > 0;
}

function upgradeRoom(ctx) {
  const { scene } = ctx;
  // 墙体/地台材质
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material; if (!m || Array.isArray(m)) return;
    if (m.name === 'mat_abs_white') { m.color = new THREE.Color(0xd7e2e6); m.roughness = .52; }
    if (m.name === 'mat_epoxy_top') {
      m.roughness = 0.30; m.metalness = 0.16; m.envMapIntensity = 0.75;
      if ('clearcoat' in m) { m.clearcoat = 0.55; m.clearcoatRoughness = 0.28; }
    }
    if (o.geometry && o.geometry.type === 'PlaneGeometry') {
      const p = o.geometry.parameters || {};
      if (p.width === 12 && p.height === 12) {
        m.roughness = 0.24; m.metalness = 0.32; m.envMapIntensity = 0.85; m.color = new THREE.Color(0x7f9aa8);
      } else if (p.width === 8 && p.height === 3.4) {
        m.roughness = 0.82; m.color = new THREE.Color(0x152730);
      }
    }
  });
  // 背墙竖向分缝
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x0d1c23, roughness: .88, metalness: .06 });
  for (let i = -6; i <= 6; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.035, 3.2, 0.02), slatMat);
    s.position.set(i * 0.48, 1.72, -2.335);
    scene.add(s);
  }
  // 顶部灯具
  const fixMat = new THREE.MeshStandardMaterial({ color: 0x182b33, roughness: .4, metalness: .5 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xeafcff, toneMapped: false });
  for (const x of [-1.6, 0, 1.6]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 20), fixMat);
    f.position.set(x, 3.03, -0.35); scene.add(f);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.012, 20), lampMat);
    l.position.set(x, 2.995, -0.35); scene.add(l);
  }
  // 架子暖光条
  const led = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: 0xffc98a, toneMapped: false, transparent: true, opacity: .85 }));
  led.position.set(-2.55, 1.575, -1.99); scene.add(led);
  const ledLight = new THREE.PointLight(0xffc28a, 0.8, 1.8, 2);
  ledLight.position.set(-2.55, 1.62, -1.92); scene.add(ledLight);

  // 左侧冷补光 + 背景洗墙
  const cool = new THREE.PointLight(0x9fd8ff, 0.38, 4.2, 2); cool.position.set(-1.9, 2.05, 1.25); scene.add(cool);
  const wash = new THREE.PointLight(0x2bd6c2, 0.38, 5.0, 2); wash.position.set(-0.5, 2.35, -1.95); scene.add(wash);

  // 台面下方铭牌
  const lc = document.createElement('canvas'); lc.width = 512; lc.height = 192;
  const lg = lc.getContext('2d');
  lg.fillStyle = 'rgba(9,22,27,.96)'; lg.fillRect(0, 0, 512, 192);
  lg.strokeStyle = 'rgba(99,245,223,.28)'; lg.lineWidth = 3; lg.strokeRect(4, 4, 504, 184);
  lg.fillStyle = '#8fe6db'; lg.font = '600 38px "Microsoft YaHei"'; lg.fillText('SUPER LAB · 03', 30, 72);
  lg.fillStyle = 'rgba(160,205,220,.65)'; lg.font = '18px monospace'; lg.fillText('ANTACID CAPACITY WORKSTATION', 30, 108);
  lg.fillStyle = 'rgba(246,193,119,.8)'; lg.font = '16px monospace'; lg.fillText('REAL ASSETS · 1 BU = 1 cm', 30, 146);
  const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.24, .09), new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false }));
  label.position.set(.58, .53, .452); scene.add(label);
}

/* ============================================================
   药片资产：asset.glb 接入真实台面
   ============================================================ */
const TRAY_POS = new THREE.Vector3(0.72, 0.902, -0.26);
const PILL_OFFSETS = { nahco3: [-0.017, -0.013], caco3: [0.017, -0.013], aloh3: [-0.017, 0.013], mgoh2: [0.017, 0.013] };
const PILL_IDS = ['nahco3', 'caco3', 'aloh3', 'mgoh2'];
const PILL_SCALE = 0.0100;

/* 仪器操作：右侧“仪器操作”卡 + 3D 按键共用 */
const DEVICE_ACTIONS = {
  balance: [['weigh', '称量 0.800 g', 'primary'], ['mass', '手动质量'], ['tare', '去皮归零'], ['door', '防风罩'], ['near', '近景'], ['far', '远景']],
  burette: [['fill', '装液排气', 'primary'], ['cock', '开/关旋塞'], ['pinch', '捏玻璃球'], ['scale', '刻度特写'], ['meniscus', '凹液面']],
  burette_stand: [['focus', '聚焦'], ['split', '拆解']],
  bath: [['heat', '设定 37 °C', 'primary'], ['lid', '开/关盖'], ['focus', '聚焦']],
  stirrer: [['stir', '搅拌开/关', 'primary'], ['focus', '聚焦'], ['split', '拆解']],
  ph_meter: [['cal', '两点校准', 'primary'], ['focus', '聚焦']],
  ph_electrode: [['dip', '浸入液面', 'primary'], ['focus', '聚焦']],
  beaker: [['micro', '3D 微观', 'primary'], ['focus', '聚焦'], ['split', '拆解']],
  dropper: [['indicator', '加指示剂', 'primary'], ['focus', '聚焦']],
  bottle_hcl: [['pour', '倾倒 HCl', 'primary'], ['focus', '聚焦']],
  bottle_naoh: [['fill', '装入滴定管', 'primary'], ['focus', '聚焦']],
  bottle_sample: [['scoop', '取样', 'primary'], ['focus', '聚焦']],
  weigh_paper: [['pan', '放上称盘', 'primary'], ['focus', '聚焦']],
  spatula: [['scoop', '取粉末', 'primary'], ['focus', '聚焦']],
  wash_bottle: [['rinse', '冲洗', 'primary'], ['focus', '聚焦']],
  waste_beaker: [['waste', '倒废液', 'primary'], ['focus', '聚焦']],
  notebook: [['record', '记录读数', 'primary'], ['focus', '聚焦']],
  goggles: [['wear', '佩戴护目镜', 'primary'], ['focus', '聚焦']],
  gloves: [['wear', '佩戴手套', 'primary'], ['focus', '聚焦']],
  thermometer: [['temp', '测温', 'primary'], ['focus', '聚焦']],
  glass_rod: [['stirRod', '搅拌', 'primary'], ['focus', '聚焦']],
  flask: [['focus', '聚焦'], ['split', '拆解']],
  tube_rack: [['focus', '聚焦'], ['split', '拆解']]
};
const CONTROL_MAP = {
  'balance.keypad': 'tare',
  'balance.pan': 'weigh',
  'balance.door_left': 'door',
  'balance.door_right': 'door',
  'burette.stopcock': 'cock',
  'bath.knob': 'heat',
  'stirrer.switch': 'stir',
  'stirrer.knob': 'stir',
  'ph.buttons': 'cal',
  'dropper.pipette': 'indicator',
  'bottle_hcl.cap': 'pour',
  'bottle_naoh.cap': 'fill'
};
const CONTROL_LABEL = {
  tare: '点击天平按键：去皮归零',
  weigh: '点击称盘：称量 0.800 g',
  door: '点击防风罩：开 / 关门',
  cock: '点击旋塞：开 / 关滴定',
  heat: '点击水浴旋钮：设定 37 °C',
  stir: '点击搅拌开关：开 / 关搅拌',
  cal: '点击 pH 计按键：两点校准',
  indicator: '点击滴管：加入指示剂',
  pour: '点击瓶盖：倾倒 HCl',
  fill: '点击瓶盖：装入滴定管'
};

function makeTextSprite(text, sub) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 384, 96);
  g.fillStyle = 'rgba(4,16,22,.82)'; g.strokeStyle = 'rgba(99,245,223,.45)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(4, 4, 376, 88, 18); g.fill(); g.stroke();
  g.fillStyle = '#dff8ff'; g.font = '600 34px "Microsoft YaHei"'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(text, 22, sub ? 40 : 50);
  if (sub) { g.fillStyle = 'rgba(150,210,225,.8)'; g.font = '20px monospace'; g.fillText(sub, 24, 72); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: true, opacity: .92 });
  const s = new THREE.Sprite(m); s.scale.set(.042, .0105, 1);
  return s;
}

function loadPills(ctx) {
  const node = $('kit2'); if (!node) return;
  let buf;
  try {
    const b64 = node.textContent.trim();
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    buf = u8.buffer;
  } catch (e) { console.warn('[PILLS] decode', e); return; }
  const loader = new GLTFLoader();
  loader.parse(buf, '', (gltf) => {
    try { buildTray(ctx, gltf); } catch (e) { console.warn('[PILLS] build', e); }
  }, (e) => console.warn('[PILLS] parse', e));
}

function buildTray(ctx, gltf) {
  const { scene } = ctx;
  const group = new THREE.Group();
  group.position.copy(TRAY_POS);

  // 白色样品卡：四孔位 + 立式说明牌
  const mat = new THREE.Mesh(new THREE.BoxGeometry(.165, .002, .118), new THREE.MeshStandardMaterial({ color: 0x182327, roughness: .92, metalness: .06 }));
  mat.position.y = .001; mat.receiveShadow = true; group.add(mat);
  const baseMat = new THREE.MeshPhysicalMaterial({ color: 0xe9eef0, roughness: .55, metalness: .04, clearcoat: .25, clearcoatRoughness: .5 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(.118, .006, .080), baseMat);
  base.position.y = .004; base.castShadow = true; base.receiveShadow = true; group.add(base);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(.122, .0012, .084),
    new THREE.MeshStandardMaterial({ color: 0xb9c8ce, roughness: .35, metalness: .7 }));
  edge.position.y = .0064; edge.position.y = .0074; group.add(edge);
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x142024, roughness: .85, metalness: .1 });
  const ringCols = [0x63f5df, 0xf6c177, 0xb79cff, 0x7dc4ff];
  PILL_IDS.forEach((id, i) => {
    const [ox, oz] = PILL_OFFSETS[id] || [0, 0];
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0112, 0.0112, 0.0012, 36), wellMat);
    w.position.set(ox, .0072, oz); group.add(w);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0092, 0.0005, 6, 30),
      new THREE.MeshBasicMaterial({ color: ringCols[i], transparent: true, opacity: .9, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(ox, .0079, oz); group.add(ring);
  });
  const byName = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = /^pill_(.+)$/.exec(o.name || '');
    if (m) byName[m[1]] = o;
  });

  const marker = new THREE.Mesh(new THREE.TorusGeometry(0.0062, 0.0008, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x63f5df, transparent: true, opacity: .9, toneMapped: false }));
  marker.rotation.x = Math.PI / 2; marker.visible = false; group.add(marker);

  for (const id of DRUG_ORDER) {
    const src = byName[id]; if (!src) continue;
    const mat = src.material.clone();
    mat.color = new THREE.Color(DRUGS[id].tint || DRUGS[id].color || 0xffffff);
    mat.roughness = Math.min(.8, (mat.roughness ?? .5) + .08);
    mat.envMapIntensity = .8;
    const mesh = new THREE.Mesh(src.geometry, mat);
    mesh.scale.setScalar(PILL_SCALE);
    const [ox, oz] = PILL_OFFSETS[id] || [0, 0];
    mesh.position.set(ox, 0.0082, oz);
    mesh.rotation.y = Math.random() * 6.28;
    mesh.rotation.z = (Math.random() - .5) * .10;
    mesh.castShadow = true; mesh.receiveShadow = false;
    mesh.userData.drug = id;
    group.add(mesh);
    X.pills[id] = mesh;
  }
  // 立式说明牌
  const lc = document.createElement('canvas'); lc.width = 640; lc.height = 240;
  const lg = lc.getContext('2d');
  lg.fillStyle = '#f1f4f2'; lg.fillRect(0, 0, 640, 240);
  lg.fillStyle = '#0c2026'; lg.fillRect(0, 0, 640, 64);
  lg.fillStyle = '#9fe9de'; lg.font = '600 34px "Microsoft YaHei"'; lg.textAlign = 'left';
  lg.fillText('抗酸剂样品 · 4 种', 26, 44);
  lg.fillStyle = 'rgba(150,210,225,.75)'; lg.font = '18px monospace'; lg.fillText('ANTACID SAMPLES', 420, 42);
  PILL_IDS.forEach((id, i) => {
    const d = DRUGS[id];
    const y = 100 + i * 34;
    lg.fillStyle = ringCols[i];
    lg.beginPath(); lg.arc(34, y - 8, 6, 0, 6.283); lg.fill();
    lg.fillStyle = '#13262c'; lg.font = '600 24px "Microsoft YaHei"';
    lg.fillText(d.name, 50, y);
    lg.fillStyle = '#8a5a1c'; lg.font = '22px monospace'; lg.textAlign = 'right';
    lg.fillText(theoCapacity(d).toFixed(1) + ' mmol/g', 616, y); lg.textAlign = 'left';
  });
  const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.0345), new THREE.MeshBasicMaterial({ map: lt, toneMapped: false }));
  card.position.set(0, 0.031, -0.062); card.rotation.x = -0.18;
  group.add(card);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(.09, .003, .012), baseMat);
  stand.position.set(0, .0075, -.058); group.add(stand);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.16), new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false, opacity: .85 }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(0, -0.0012, 0); sh.renderOrder = 1; group.add(sh);
  const spot = new THREE.PointLight(0xffe0b8, .22, .5, 2);
  spot.position.set(0.02, 0.16, 0.05); group.add(spot);
  scene.add(group);
  X.tray = group; X.marker = marker;
  selectDrug(X.drug, true);
  setInterval(() => { if (X.pills[X.drug]) X.pills[X.drug].rotation.y += 0.004; }, 40);
}

function selectDrug(id, silent) {
  if (!DRUGS[id]) return;
  X.drug = id;
  if (X.marker && X.pills[id]) {
    const p = X.pills[id];
    X.marker.position.set(p.position.x, 0.0106, p.position.z);
    X.marker.visible = true;
  }
  for (const k of DRUG_ORDER) {
    const p = X.pills[k]; if (p && p.userData.label) p.userData.label.material.opacity = k === id ? 1 : .55;
  }
  if (X.marker) X.marker.material.opacity = .95;
  document.querySelectorAll('[data-drug]').forEach((b) => b.classList.toggle('on', b.dataset.drug === id));
  if (!silent) X.ctx.toast('对比样品：' + DRUGS[id].name + ' · 理论容量 ' + theoCapacity(DRUGS[id]).toFixed(2) + ' mmol/g');
  if (X.ws) refreshWS();
}

function wallTween(ms, fn) {
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const k = clamp((now - t0) / ms, 0, 1);
      fn(easeInOut(k));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
function wallMove(obj, to, ms) {
  const from = obj.position.clone();
  return wallTween(ms, (k) => obj.position.lerpVectors(from, to, k));
}
function focusBalance(mode) {
  if (mode === 'far') {
    // 远景：把整台天平（含防风罩、称盘与台面）一起看进去
    flyTo([-0.62, 1.44, 1.18], [-0.88, 0.99, 0.03], 30, 1.25);
  } else {
    // 近景：读数面板特写
    flyTo([-1.05, 1.02, 0.70], [-0.88, 0.962, 0.14], 28, 1.25);
  }
  showLens(false);
}
function focusBuretteScale(meniscus) {
  const p = new THREE.Vector3();
  if (meniscus) {
    if (X.ctx.devices.meniscus) X.ctx.devices.meniscus.getWorldPosition(p);
    if (!p.length()) p.set(0.335, 1.75, -0.056);
  } else {
    const part = X.ctx.partNode('burette', 'burette.numbers') || X.ctx.partNode('burette', 'burette.graduation');
    if (part) X.ctx.bboxOf(part).getCenter(p); else p.set(0.335, 1.45, -0.056);
  }
  if (meniscus) flyTo([p.x + 0.36, p.y + 0.01, p.z + 0.36], [p.x, p.y, p.z], 17, 1.25);
  else flyTo([0.55, p.y + 0.01, 0.38], [0.335, p.y, 0.073], 22, 1.25);
  showLens(true);
}
function setLiquidTint(hex, dur = 1.0) {
  const liq = X.ctx.devices.beakerLiquid; if (!liq) return;
  const from = liq.material.color.clone();
  const to = new THREE.Color(hex);
  X.liquidTint = hex;
  wallTween(dur * 1000, (k) => liq.material.color.copy(from).lerp(to, k));
}
function initLiquidSurface(ctx) {
  const liq = ctx.devices.beakerLiquid;
  if (!liq || !liq.parent) return;
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe8dfb8, transparent: true, opacity: .58, side: THREE.DoubleSide, depthWrite: false
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.32, 48), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = 3;
  disc.visible = false;
  liq.parent.add(disc);
  X.surface = disc;
}

function ensureStream() {  if (X.stream) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0xbfeefc, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.0018, .0012, 1, 8, 1, true), mat);
  m.visible = false; m.renderOrder = 4;
  X.ctx.scene.add(m);
  X.stream = m;
}
function updateStream() {
  ensureStream();
  const S = X.ctx.S, m = X.stream;
  const on = !!(S.titrating && S.titRate > 2) || !!(X.story && X.storyKey === 'titration' && X.storyBeat >= 4 && X.storyBeat <= 7);
  if (!on) { m.visible = false; return; }
  const b = X.ctx.roots.burette, beaker = X.ctx.roots.beaker;
  if (!b || !beaker) return;
  const top = b.position.y + .002;
  const bot = beaker.position.y + .022;
  m.visible = true;
  m.position.set(b.position.x, (top + bot) / 2, b.position.z);
  m.scale.set(1, Math.max(.01, top - bot), 1);
  m.material.opacity = .28 + .34 * clamp(S.titRate / 100, 0, 1);
}

function fitLens(cv, h) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(180, cv.clientWidth || 220);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}
function showLens(on) {
  X.lensOn = on;
  const el = $('readLens'); if (!el) return;
  el.classList.toggle('on', !!on);
  if (on) updateLens();
}
function showWeighHUD(state) {
  const el = $('weighHUD'); if (!el) return;
  el.classList.add('on');
  if ($('whVal')) $('whVal').textContent = X.ctx.S.weight.toFixed(4);
  if ($('whState')) $('whState').textContent = state || (Math.abs(S.weight - (S.targetMass || .8)) < 1e-4 ? 'STABLE' : 'MEASURING');
  clearTimeout(X.whTimer);
  X.whTimer = setTimeout(() => el.classList.remove('on'), 3200);
}
function updateLens() {
  const cv = $('rlCv'); if (!cv || !$('readLens').classList.contains('on')) return;
  const { g, w, h } = fitLens(cv, 262);
  g.clearRect(0, 0, w, h);
  const S = X.ctx.S;
  // 读数窗永远跟着当前体积走：到终点后继续滴加也要继续变，不能钉死在 Vend
  const V = clamp((S.V || S.Vend || 0), 0, 50);
  let lo = Math.max(0, V - 1.25), hi = lo + 2.5;
  if (hi > 50) { hi = 50; lo = 47.5; }
  const Y = (v) => 14 + (v - lo) / (hi - lo) * (h - 34);
  const xL = w * 0.30, xR = w * 0.72, inL = xL + 10, inR = xR - 10;
  // 管身
  g.fillStyle = 'rgba(190,240,250,.05)'; g.fillRect(xL, 8, xR - xL, h - 26);
  g.strokeStyle = 'rgba(180,235,245,.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(xL, 8); g.lineTo(xL, h - 18); g.moveTo(xR, 8); g.lineTo(xR, h - 18); g.stroke();
  // 液体
  const yMen = Y(V);
  g.fillStyle = 'rgba(99,245,223,.16)'; g.fillRect(inL, yMen, inR - inL, h - 18 - yMen);
  // 刻度
  g.strokeStyle = 'rgba(225,250,255,.65)'; g.fillStyle = 'rgba(205,240,250,.8)';
  g.font = '9px monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
  const start = Math.ceil(lo * 10) / 10;
  for (let v = start; v <= hi + 1e-6; v += 0.1) {
    const y = Y(v);
    const int = Math.abs(v - Math.round(v)) < .001;
    const half = Math.abs(v * 2 - Math.round(v * 2)) < .001;
    const len = int ? 24 : half ? 15 : 8;
    g.beginPath(); g.moveTo(inL, y); g.lineTo(inL + len, y); g.stroke();
    if (int) g.fillText(String(Math.round(v)), inL - 5, y);
  }
  // 凹液面
  g.beginPath(); g.moveTo(inL, yMen);
  g.quadraticCurveTo((inL + inR) / 2, yMen + 12, inR, yMen);
  g.strokeStyle = 'rgba(140,255,240,.95)'; g.lineWidth = 2.5; g.stroke();
  // 视线：与凹液面最低点相切（二次曲线中点 = 控制点一半）
  const yRead = yMen + 6;
  g.strokeStyle = 'rgba(246,193,119,.9)'; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(26, yRead); g.lineTo(inR, yRead); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(220,245,250,.9)'; g.beginPath(); g.arc(18, yRead, 8, 0, 6.283); g.fill();
  g.fillStyle = '#041014'; g.beginPath(); g.arc(19, yRead, 3.2, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(150,200,215,.7)'; g.font = '8px monospace'; g.textAlign = 'center';
  g.fillText('平视', 18, yRead + 20);
  // 读数
  g.textAlign = 'left'; g.fillStyle = 'rgba(246,193,119,.95)'; g.font = '10px monospace';
  g.fillText('V = ' + V.toFixed(2) + ' mL', xR + 14, yMen + 3);
  g.fillStyle = 'rgba(150,200,215,.55)'; g.font = '8px monospace';
  g.fillText('0 在上 / 50 在下', xR + 14, 18);
  const dv = $('rlVal'); if (dv) dv.textContent = V.toFixed(2);
}

function renderDeviceActions() {
  const root = X.ctx.S.selected;
  const box = $('deviceActions'); if (!box) return;
  if (!root || !root.userData.assetId) { box.classList.remove('on'); box.innerHTML = ''; return; }
  const aid = root.userData.assetId;
  const meta = root.userData.meta || {};
  const list = DEVICE_ACTIONS[aid] || [['focus', '聚焦'], ['split', '拆解']];
  box.innerHTML = `<div class="dah"><span>仪器操作 · 可点 3D 按键</span><b>${meta.name_zh || aid}</b></div><div class="row">${list.map(([a, n, c]) => `<button data-a="${a}" class="${c || ''}">${n}</button>`).join('')}</div>`;
  box.classList.add('on');
  box.querySelectorAll('button').forEach((b) => b.onclick = () => doDeviceAction(aid, b.dataset.a));
}
function doDeviceAction(aid, act) {
  const ctx = X.ctx, S = ctx.S, root = ctx.roots[aid];
  if (!root) return;
  if (act === 'focus') { ctx.focusItem(root, .55); return; }
  if (act === 'split') { ctx.selectItem(root); ctx.setExplode(root, S.explode < .5); return; }
  if (act === 'door') {
    const d = ctx.partNode('balance', 'balance.door_left');
    if (d) { X.doorOpen = !X.doorOpen; wallTween(450, (k) => { d.position.x = -8 * (X.doorOpen ? k : 1 - k); }); ctx.toast(X.doorOpen ? '防风罩已打开' : '防风罩已关闭'); }
    return;
  }
  if (act === 'tare') {
    if (X.weighBusy) return;
    wallTween(280, (k) => { S.weight = (1 - k) * S.weight; });
    setTimeout(() => { S.weight = 0; ctx.updateHUD(); ctx.toast('已去皮归零：0.0000 g'); }, 300);
    return;
  }
  if (act === 'weigh') { weighSample(); return; }
  if (act === 'read') { focusBalance(); return; }
  if (act === 'near') { focusBalance('near'); return; }
  if (act === 'far') { focusBalance('far'); return; }
  if (act === 'fill') {
    S.buretteFilled = true; ctx.showBuretteLiquid(); ctx.setBuretteVolume(0);
    focusBuretteScale(false); ctx.toast('滴定管已装入 0.1000 mol/L NaOH，尖嘴排气完成');
    return;
  }
  if (act === 'mass') { openMassInput(); return; }
  if (act === 'cock') { toggleCock(); return; }
  if (act === 'pinch') { toggleCock(); ctx.toast('捏住玻璃球：碱式滴定管放液 / 停止'); return; }
  if (act === 'scale') { focusBuretteScale(false); ctx.toast('刻度特写：0.1 mL 分度，估读到 0.01 mL'); return; }
  if (act === 'meniscus') { focusBuretteScale(true); ctx.toast('凹液面特写：视线必须与最低点相平'); return; }
  if (act === 'heat') {
    S.bathHot = true; ctx.animateTemp(37);
    const lid = ctx.partNode('bath', 'bath.lid'); if (lid) wallTween(600, (k) => { lid.position.z = 30 * k; });
    if (S.step === 5 && !S.done[5]) ctx.markStep(5);
    ctx.toast('水浴设定 37.0 °C，等待温度稳定');
    return;
  }
  if (act === 'lid') {
    const lid = ctx.partNode('bath', 'bath.lid');
    if (lid) { X.bathLid = !X.bathLid; wallTween(600, (k) => { lid.position.z = 30 * (X.bathLid ? k : 1 - k); }); ctx.toast(X.bathLid ? '水浴盖已打开' : '水浴盖已关闭'); }
    return;
  }
  if (act === 'stir') { S.stir = !S.stir; ctx.toast(S.stir ? '磁力搅拌已开启' : '磁力搅拌已关闭'); return; }
  if (act === 'cal') {
    startCalibration();
    return;
  }
  if (act === 'dip') { dipElectrode(); return; }
  if (act === 'micro') { enterMicro(); return; }
  if (act === 'indicator') {
    if (ctx.addIndicator) { ctx.addIndicator(); }
    else { ctx.showBeakerLiquid(); setLiquidTint(0xf08a34, 1.0); }
    ctx.toast('已加入甲基橙：酸性区呈橙色，终点由黄变橙');
    return;
  }
  if (act === 'pour') {
    S.acidAdded = false; ctx.pourHCl(); ctx.showBeakerLiquid(2.84); setLiquidTint(0xf0e8cf, .8);
    return;
  }
  if (act === 'scoop') {
    if (ctx.roots.powder_heap) { ctx.roots.powder_heap.visible = true; ctx.roots.powder_heap.scale.setScalar(0.01); }
    ctx.toast('用药匙取约 0.8 g 样品，转移到称量纸上');
    return;
  }
  if (act === 'pan') {
    const pan = ctx.partNode('balance', 'balance.pan');
    if (pan && ctx.roots.weigh_paper) {
      const bb = ctx.bboxOf(pan), c = bb.getCenter(new THREE.Vector3());
      wallMove(ctx.roots.weigh_paper, new THREE.Vector3(c.x, bb.max.y + .0015, c.z), 700);
      ctx.toast('称量纸已放到称盘中央');
    }
    return;
  }
  if (act === 'rinse') { ctx.toast('蒸馏水冲洗烧杯壁三次，废液倒入废液杯'); return; }
  if (act === 'waste') {
    if (ctx.devices.beakerLiquid) ctx.devices.beakerLiquid.visible = false;
    if (ctx.devices.bubbles) ctx.devices.bubbles.visible = false;
    // 废液必须真的在废液杯里（杯里要看得见液面）
    const wl = ctx.devices.wasteLiquid;
    if (wl) {
      wl.visible = true;
      const full = wl.scale.clone();
      wl.scale.y = 0.02;
      wallTween(900, (k) => { wl.scale.y = lerp(0.02, 1, k); wl.scale.x = lerp(0.92, 1, k); wl.scale.z = lerp(0.92, 1, k); });
      setTimeout(() => { wl.scale.copy(full); }, 950);
    }
    if (S.step === 10 && !S.done[10]) ctx.markStep(10);
    ctx.toast('废液已倒入废液杯：废液要留在杯子里，不能洒到台面');
    return;
  }
  if (act === 'record') {
    S.Vend = S.V; S.recorded = true;
    if (S.step === 8 && !S.done[8]) ctx.markStep(8);
    ctx.toast('已记录终点体积：' + S.V.toFixed(2) + ' mL');
    return;
  }
  if (act === 'wear') {
    if (aid === 'goggles') S.ppe.goggles = true;
    if (aid === 'gloves') S.ppe.gloves = true;
    root.visible = false; ctx.updatePPE();
    ctx.toast(aid === 'goggles' ? '护目镜已佩戴' : '丁腈手套已佩戴');
    return;
  }
  if (act === 'temp') { ctx.focusItem(root, .45); ctx.toast('温度计读数：' + S.temp.toFixed(1) + ' °C'); return; }
  if (act === 'stirRod') { ctx.focusItem(root, .38); ctx.toast('玻璃棒搅拌：引流、加速溶解'); return; }
  ctx.focusItem(root, .55);
}

async function weighSample() {
  if (X.weighBusy) return;
  X.weighBusy = true; X.weighLockUntil = performance.now() + 3600;
  const ctx = X.ctx, S = ctx.S;
  if (!X.story) focusBalance();
  showWeighHUD('MEASURING');
  try {
    const door = ctx.partNode('balance', 'balance.door_left');
    if (door && door.position.x > -4) await wallTween(500, (k) => { door.position.x = -8 * k; });
    const pan = ctx.partNode('balance', 'balance.pan');
    if (pan && ctx.roots.weigh_paper) {
      const bb = ctx.bboxOf(pan), c = bb.getCenter(new THREE.Vector3()), top = bb.max.y;
      await wallMove(ctx.roots.weigh_paper, new THREE.Vector3(c.x, top + .0015, c.z), 700);
      if (ctx.roots.powder_heap) {
        ctx.roots.powder_heap.visible = true;
        ctx.roots.powder_heap.position.set(c.x, top + .0035, c.z);
        ctx.roots.powder_heap.scale.setScalar(0.01);
      }
    }
    const from = S.weight, target = S.targetMass || .8;
    await wallTween(1200, (k) => { S.weight = lerp(from, target, k); });
    S.weight = target;
    setTimeout(() => { S.weight = target; ctx.updateHUD(); }, 120);
    ctx.updateHUD();
    showWeighHUD(Math.abs(S.weight - target) < 1e-4 ? 'STABLE' : 'MEASURING');
    if (door) await wallTween(450, (k) => { door.position.x = -8 * (1 - k); });
    ctx.toast('读数稳定：' + target.toFixed(4) + ' g（已扣除称量纸）');
    if (S.step === 3 && !S.done[3]) ctx.markStep(3);
    if (!X.story) setTimeout(() => focusBalance(), 420);
  } finally { X.weighBusy = false; }
}

function toggleCock() {
  const ctx = X.ctx, S = ctx.S;
  if (!S.assayChosen) { openTitGate(); return; }
  if (S.titrating) {
    S.titrating = false; S.titRate = 0;
    const sl = $('titRate'); if (sl) sl.value = 0;
    ctx.showTitPanel(false);
    ctx.toast('旋塞已关闭，停止放液');
    return;
  }
  if (!S.buretteFilled) { S.buretteFilled = true; ctx.showBuretteLiquid(); ctx.setBuretteVolume(0); }
  if (!S.bathHot) { S.bathHot = true; S.temp = 37; }
  S.acidAdded = true; ctx.showBeakerLiquid();
  ctx.startTitration(false);
  const rate = 45;
  S.titRate = rate;
  const sl = $('titRate'); if (sl) sl.value = rate;
  const ft = $('titFlowTxt'); if (ft) ft.textContent = rate + ' %';
  $('titpanel').classList.add('hidden');
  ctx.toast('旋塞打开：45% 开度，液滴开始下落');
}

async function dipElectrode() {
  const ctx = X.ctx, S = ctx.S;
  if (!ctx.roots.ph_electrode) return;
  const b = ctx.roots.beaker;
  const e = ctx.roots.ph_electrode;
  await wallMove(e, new THREE.Vector3(e.position.x, 1.24, e.position.z), 420);
  await wallMove(e, new THREE.Vector3(b.position.x + .02, 1.24, b.position.z + .02), 480);
  await wallMove(e, new THREE.Vector3(b.position.x + .002, b.position.y + .0442, b.position.z + .012), 650);
  ctx.roots.ph_electrode.rotation.z = .08;
  S.electrodeIn = true;
  if (S.step === 6 && !S.done[6]) ctx.markStep(6);
  ctx.toast('pH 电极球泡已浸入液面下 2.5 cm');
}

function pillAt(clientX, clientY) {
  if (!X.tray) return null;
  const rect = X.ctx.canvas.getBoundingClientRect();
  X.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  X.raycaster.setFromCamera(X.pointer, X.ctx.camera);
  const hits = X.raycaster.intersectObjects(Object.values(X.pills), false);
  return hits.length ? hits[0].object : null;
}

/* ============================================================
   电影机位 + 巡游
   ============================================================ */
function sphericalOf(pos, target) {
  const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
  const r = Math.max(0.08, Math.hypot(dx, dy, dz));
  return { r, phi: Math.asin(clamp(dy / r, -1, 1)), theta: Math.atan2(dx, dz) };
}

/* 每一台机位的取景意图：
   fit:1 = 把整块实验台「拍全」；fit:0 = 只把对焦点挪到可见区中央，景别不变 */
const SHOT_FRAME = {
  overview: { fit: 1, margin: 0.88 },
  finale: { fit: 1, margin: 0.92 },
  balance: { fit: 1, margin: 0.84, subj: ['balance'] },
  bath: { fit: 1, margin: 0.84, subj: ['bath'] },
  burette: { fit: 1, margin: 1.02, subj: ['burette_stand'] },
  ph: { fit: 1, margin: 0.84, subj: ['ph_meter', 'ph_electrode'] },
  samples: { fit: 1, margin: 1.0, subj: ['bottle_sample', 'bottle_hcl', 'bottle_naoh', 'bottle_hcl'] },
  meniscus: { fit: 0 }
};

function subjectBox(i, def) {
  const f = SHOT_FRAME[def.id] || {};
  // 凹液面：只认滴定管里真实的液柱顶面，别对着量程刻度发呆
  if (def.id === 'meniscus') {
    const d = X.ctx && X.ctx.devices;
    const liq = d && d.buretteLiquid;
    if (liq && liq.visible) {
      liq.updateWorldMatrix(true, false);
      const bb = new THREE.Box3().setFromObject(liq);
      if (isFinite(bb.min.y)) {
        const ctr = bb.getCenter(new THREE.Vector3());
        return new THREE.Box3().setFromCenterAndSize(ctr, new THREE.Vector3(0.045, 0.045, 0.045));
      }
    }
  }
  const roots = (X.ctx && X.ctx.roots) || {};
  if (f.fit && f.subj) {
    // 只框被摄主体本身；以前写成「除主体之外的全部器材」，
    // 结果机位永远在拍整张台面，仪器缩在角落里。
    const only = {};
    for (const k of f.subj) if (roots[k]) only[k] = roots[k];
    const box = unionBox(only, []);
    if (box) { box.expandByScalar(0.02); return box; }
  }
  if (f.fit && f.size) {
    return new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(def.target[0], def.target[1], def.target[2]),
      new THREE.Vector3(f.size, f.size, f.size)
    );
  }
  if (f.fit) {
    const box = unionBox(roots, ['bench']);
    if (box) {
      // 只保留台面以上的部分：桌腿会把画面往下拽
      box.min.y = Math.min(Math.max(box.min.y, 0.62), 0.84);
      box.max.y = Math.max(box.max.y, 1.55);
      box.expandByScalar(0.02);
      return box;
    }
  }
  // 近景：以原本的对焦点为锚，给一个小盒子——只做居中，不动景别
  const d = Math.hypot(def.pos[0] - def.target[0], def.pos[1] - def.target[1], def.pos[2] - def.target[2]);
  const s = clamp(d * 0.16, 0.12, 0.5);
  return new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(def.target[0], def.target[1], def.target[2]),
    new THREE.Vector3(s, s, s)
  );
}

function shotPose(i) {
  const def = SHOTS[i]; if (!def) return null;
  const f = SHOT_FRAME[def.id] || {};
  const box = subjectBox(i, def);
  let use = def;
  // 主体（药瓶 / 天平 / 水浴…）常在流程中被挪动：机位方向不变，但锚点跟着实物走
  if (box && f.subj) {
    const c = box.getCenter(new THREE.Vector3());
    const len = Math.max(0.15, Math.hypot(def.pos[0] - def.target[0], def.pos[1] - def.target[1], def.pos[2] - def.target[2]));
    const dir = new THREE.Vector3(def.pos[0] - def.target[0], def.pos[1] - def.target[1], def.pos[2] - def.target[2]).normalize();
    const p = c.clone().addScaledVector(dir, len);
    use = Object.assign({}, def, { pos: [p.x, p.y, p.z], target: [c.x, c.y, c.z] });
  }
  return solvePose(use, box, { fit: f.fit, margin: f.margin ?? 0.9, pad: 10 });
}

/* 统一的运镜执行器：五阶缓动 + 弧线（中段先退再进，避免直线穿模） */
function animateCam(to, dur, opt = {}) {
  const { camState, camera } = X.ctx;
  X.ctx.clearCamTweens && X.ctx.clearCamTweens();
  const token = ++X.shotToken;
  const from = { theta: camState.theta, phi: camState.phi, r: camState.radius, t: camState.target.clone(), fov: camera.fov };
  const toT = new THREE.Vector3(to.target.x, to.target.y, to.target.z);
  const dTheta = wrapPi(to.theta - from.theta);
  const dPhi = to.phi - from.phi;
  const ang = Math.abs(dTheta) + Math.abs(dPhi) * 0.7;
  const ratio = Math.abs(Math.log(Math.max(0.05, to.r) / Math.max(0.05, from.r)));
  const arc = opt.arc ?? clamp(0.06 + ang * 0.40 + ratio * 0.16, 0, 0.62);
  const t0 = performance.now(), ms = Math.max(60, dur * 1000);
  return new Promise((res) => {
    const step = (now) => {
      if (token !== X.shotToken) { res(); return; }
      const k = clamp((now - t0) / ms, 0, 1);
      const t = opt.ease ? opt.ease(k) : easeCine(k);
      camState.theta = from.theta + dTheta * t;
      camState.phi = from.phi + dPhi * t;
      camState.radius = lerp(from.r, to.r, t) * (1 + arc * Math.sin(Math.PI * t));
      camState.target.lerpVectors(from.t, toT, t);
      camera.fov = lerp(from.fov, to.fov, t);
      camera.updateProjectionMatrix();
      if (k < 1) requestAnimationFrame(step);
      else {
        camState.theta = from.theta + dTheta;
        camState.phi = from.phi + dPhi;
        camState.radius = to.r;
        camState.target.copy(toT);
        camera.fov = to.fov;
        camera.updateProjectionMatrix();
        res();
      }
    };
    requestAnimationFrame(step);
  });
}

function goShot(i, dur = 1.7) {
  const def = SHOTS[i]; if (!def) return Promise.resolve();
  if (!X.story && (X.weighBusy || performance.now() < (X.weighLockUntil || 0) || X.S.pouring || (X.S.busy && [3, 4, 7].includes(X.S.step)))) {
    if (performance.now() - (X.lockToastAt || 0) > 1200) {
      X.lockToastAt = performance.now();
      X.ctx.toast('称量 / 倒液进行中：镜头保持跟拍，完成后再切换');
    }
    return Promise.resolve();
  }
  clearTitCine();
  X.shot = i;
  camUI.userCam = false;
  camUI.zoomTo = null;
  document.querySelectorAll('.shotchip[data-shot]').forEach((b) => b.classList.toggle('on', +b.dataset.shot === i));
  const pose = shotPose(i) || { theta: 0.5, phi: 0.3, r: 2.4, target: new THREE.Vector3(0, 1.1, 0), fov: def.fov };
  X.shotPose = pose;
  return animateCam(pose, dur);
}

/* 当前相机是否已经落在这台机位上（用于避免反复重算/重播） */
function poseClose(a) {
  if (!a || !X.ctx) return true;
  const { camState } = X.ctx;
  const dr = Math.abs(camState.radius - a.r) / Math.max(0.2, a.r);
  const da = Math.abs(wrapPi(camState.theta - a.theta)) + Math.abs(camState.phi - a.phi);
  const dp = camState.target.distanceTo(a.target) / Math.max(0.2, a.r);
  return dr < 0.02 && da < 0.02 && dp < 0.02;
}

/* 面板开合有 .36s 过渡：等布局真正停下来再取景，多校几次（已经对上就跳过） */
function reframeSoon() {
  [140, 380, 720, 1300].forEach((ms) => setTimeout(() => reframe(0.7), ms));
}

/* 沉浸取景：收起两侧面板，让实验台占满画面；再按一次恢复 */
function toggleImmersive() {
  const L = $('left'), R = $('right');
  if (!L || !R) return;
  const on = L.classList.contains('collapsed') && R.classList.contains('collapsed');
  L.classList.toggle('collapsed', !on);
  R.classList.toggle('collapsed', !on);
  $('leftReopen').classList.toggle('show', !on);
  $('rightReopen').classList.toggle('show', !on);
  camUI.userCam = false;
  reframeSoon();
  X.ctx.toast(on ? '侧栏已展开' : '沉浸取景：实验台占满画面（再按 F 退出）');
}

/* 窗口尺寸 / 面板开合变了：如果用户没手动转过视角，就重新取景 */
function reframe(dur = 0.65) {
  if (!X.inited || camUI.userCam || X.story || X.touring || X.microOn || !X.ctx) return;
  const pose = shotPose(X.shot || 0);
  if (!pose || poseClose(pose)) return;
  X.shotPose = pose;
  animateCam(pose, dur, { arc: 0 });
}

function showCaption(i) {
  const d = SHOTS[i]; if (!d) return;
  $('tourIdx').textContent = 'SHOT ' + String(i + 1).padStart(2, '0') + ' / ' + String(SHOTS.length).padStart(2, '0');
  $('tourTitle').textContent = d.title;
  $('tourText').textContent = d.text + (d.q ? '　引导问题：' + d.q : '');
  const cap = $('tourCap'); cap.classList.remove('on');
  setTimeout(() => { if (X.touring) cap.classList.add('on'); }, 260);
}

function hideIntro() {
  const intro = $('intro');
  document.body.classList.remove('intro-open');
  if (!intro || intro.classList.contains('hidden')) return;
  intro.style.opacity = '0';
  setTimeout(() => intro.classList.add('hidden'), 700);
  X.started = true; if (X.S) X.S.started = true;
}

async function startTour() {
  hideIntro();
  closeInspect();
  if (X.ws) closeWS();
  if (X.story) storyFinish();
  await wait(350);
  const token = ++X.tourToken;
  X.touring = true;
  document.body.classList.add('touring');
  $('tour').classList.add('on');
  X.tourStart = performance.now();
  X.tourTotal = SHOTS.length * 5.4;
  for (let i = 0; i < SHOTS.length; i++) {
    if (token !== X.tourToken) return;
    showCaption(i);
    await goShot(i, 2.05);
    await wait(i === SHOTS.length - 1 ? 2600 : 3150);
  }
  if (token === X.tourToken) endTour(false);
}

function endTour(keep) {
  X.tourToken++;
  X.touring = false;
  document.body.classList.remove('touring');
  $('tour').classList.remove('on');
  $('tourCap').classList.remove('on');
  $('tourProg').style.width = '0%';
  X.ctx.toast(keep ? '巡游已停止' : '巡游结束 · 可自由拖拽视角');
  if (!keep) goShot(0, 1.5);
}

/* 任意机位：wall-clock 动画，低帧率下也不会“慢动作” */
function clearTitCine() {
  for (const id of X.titCineTimers || []) clearTimeout(id);
  X.titCineTimers = []; X.titCine = false; X.titCineDone = true;
}
function cutCam(pos, targetArr, fov = 40) {
  const { camState, camera } = X.ctx, target = new THREE.Vector3(...targetArr);
  X.ctx.clearCamTweens && X.ctx.clearCamTweens(); X.shotToken++;
  const to = sphericalOf(pos, targetArr);
  camState.theta = to.theta; camState.phi = to.phi; camState.radius = to.r;
  camState.target.copy(target); camera.fov = fov; camera.updateProjectionMatrix();
}
function flyTo(pos, targetArr, fov = 40, dur = 1.4) {
  clearTitCine();
  const target = new THREE.Vector3(targetArr[0], targetArr[1], targetArr[2]);
  const to = sphericalOf(pos, targetArr);
  camUI.userCam = false; camUI.zoomTo = null;
  return animateCam({ theta: to.theta, phi: to.phi, r: to.r, target, fov }, dur, { arc: 0.08 });
}

/* 微观视图：把镜头推进烧杯，显示 3D 离子 */
function enterMicro() {
  {
    const cs = X.ctx.camState;
    window.__microCam = { target: cs.target.clone(), theta: cs.theta, phi: cs.phi, radius: cs.radius, fov: X.ctx.camera.fov };
  }
  if (X.microOn) return;
  X.microOn = true;
  // 微观世界里只留烧杯与微粒：台面、墙面、其它仪器全部收起来
  X.__microHidden = [];
  X.ctx.scene.children.forEach((o) => {
    if (!o || !o.visible || o.isLight) return;
    if (o === X.ionGroup) return;   // 连烧杯一起收掉：镜头在液体里，玻璃壁不该糊满画面
    if (o.userData && o.userData.__keepInMicro) return;
    X.__microHidden.push(o); o.visible = false;
  });
  if (X.ctx.devices.baseTube && X.ctx.devices.baseTube.visible) { X.__microHidden.push(X.ctx.devices.baseTube); X.ctx.devices.baseTube.visible = false; }
  // 微粒组必须显式打开：它平时是按液面/进度条件隐藏的
  if (X.ionGroup) { X.ionGroup.visible = true; X.ionGroup.traverse((n) => { if (n.isMesh || n.isSprite) n.visible = true; }); }
  // 镜头就在液体里面：液面、搅拌子、气泡这些近景壳体都收掉，只留微粒
  ['beakerLiquid', 'stirBar', 'stirRing', 'vortex', 'bubbles'].forEach((k) => {
    const d = X.ctx.devices[k];
    if (d && d.visible) { X.__microHidden.push(d); d.visible = false; }
  });
  X.prevShot = X.shot;
  document.body.classList.add('micro');
  $('microBar').classList.remove('hidden');
  // 读数特写继续跟着滴定走，但先挪到右上角，别挡住微观画面
  const rl = $('readLens');
  if (rl) {
    rl._prev = rl.getAttribute('style') || '';
    rl.style.left = 'auto'; rl.style.right = '14px'; rl.style.top = '74px';
    rl.style.transform = 'scale(0.78)'; rl.style.transformOrigin = 'top right';
  }
  const b = X.ctx.roots.beaker;
  if (b) {
    // 直接进微观：不再从台面飞过去，镜头一步到位落在液面以下
    X.ctx.clearCamTweens && X.ctx.clearCamTweens();
    const bb = new THREE.Box3().setFromObject(b);
    const c = bb.getCenter(new THREE.Vector3());
    const yb = bb.min.y + (bb.max.y - bb.min.y) * 0.52 - 0.010;
    const { camState, camera } = X.ctx;
    camera.fov = 52; camera.updateProjectionMatrix();
    camState.target.set(c.x, bb.min.y + 0.021, c.z);
    camState.theta = 0.62;
    camState.phi = 0.06;
    camState.radius = 0.040;
    camUI.userCam = true; camUI.zoomTo = null;
    X.ctx.toast('已进入微观世界：只看得到微粒之间的变化，滚轮可推进/后退');
  }
}
function exitMicro() {
  if (!X.microOn) return;
  X.microOn = false;
  X.microT = 0;
  document.body.classList.remove('micro');
  $('microBar').classList.add('hidden');
  const rl = $('readLens');
  if (rl && rl._prev != null) { rl.setAttribute('style', rl._prev); rl._prev = null; }
  for (const o of (X.__microHidden || [])) o.visible = true;
  X.__microHidden = [];
  // 退出微观：镜头回到进入前的位置，不跳分镜机位
  const c = window.__microCam;
  if (c) {
    const cs = X.ctx.camState;
    cs.target.copy(c.target);
    cs.theta = c.theta; cs.phi = c.phi; cs.radius = c.radius;
    if (c.fov) { X.ctx.camera.fov = c.fov; X.ctx.camera.updateProjectionMatrix(); }
    window.__microCam = null;
  } else goShot(X.prevShot ?? 0, 1.2);
}

/* ============================================================
   分镜播放器（滴定全过程 / 样品前处理）
   ============================================================ */
function setVertical(on) {
  X.vertical = !!on;
  const ctx = X.ctx, canvas = ctx.canvas;
  document.body.classList.toggle('vertical', X.vertical);
  const w = X.vertical ? Math.round(innerHeight * 9 / 16) : innerWidth;
  ctx.renderer.setSize(w, innerHeight);
  if (X.composer) X.composer.setSize(w, innerHeight);
  ctx.camera.aspect = w / innerHeight;
  ctx.camera.updateProjectionMatrix();
  canvas.style.left = X.vertical ? '50%' : '0';
  canvas.style.transform = X.vertical ? 'translateX(-50%)' : 'none';
  if ($('storyVertical')) $('storyVertical').textContent = X.vertical ? '横屏' : '竖屏';
}

function indicatorColor(ph, ind) {
  const mix = (a, b, t) => {
    const A = new THREE.Color(a), B = new THREE.Color(b);
    return A.lerp(B, clamp(t, 0, 1)).getHexString();
  };
  if (ind === 'phenolphthalein') {
    if (ph < 8.2) return { hex: 'f1eee2', label: '无色' };
    if (ph < 10) return { hex: mix(0xf1eee2, 0xde3f79, (ph - 8.2) / 1.8), label: '浅粉' };
    return { hex: 'de3f79', label: '粉红' };
  }
  if (ind === 'bromothymol') {
    if (ph < 6.0) return { hex: 'f0c43c', label: '黄' };
    if (ph < 7.6) return { hex: mix(0xf0c43c, 0x2f9f6f, (ph - 6.0) / 1.6), label: '绿' };
    return { hex: '2f7fd4', label: '蓝' };
  }
  if (ph <= 3.1) return { hex: 'e0453b', label: '红' };
  if (ph < 4.4) return { hex: mix(0xe0453b, 0xf0c43c, (ph - 3.1) / 1.3), label: '橙' };
  return { hex: 'f0c43c', label: '黄' };
}
function indicatorName(ind) { return ind === 'bromothymol' ? '溴百里酚蓝' : ind === 'phenolphthalein' ? '酚酞' : '甲基橙'; }

function makeDraggable(el, handle, can) {
  if (!el || !handle) return;
  let drag = null;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.tagName === 'BUTTON') return;
    if (can && !can()) return;
    const r = el.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    el.style.right = 'auto'; el.style.bottom = 'auto'; el.classList.add('dragging');
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    el.style.left = Math.max(4, Math.min(innerWidth - 100, e.clientX - drag.dx)) + 'px';
    el.style.top = Math.max(4, Math.min(innerHeight - 60, e.clientY - drag.dy)) + 'px';
  });
  const end = () => { drag = null; el.classList.remove('dragging'); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}
/* 2D 球棍结构：微观小窗 / 四卡缩略图共用 */
function microGlyph(g, x, y, kind, k) {
  const O = '#e8563f', H = '#f3f7f9', B = 'rgba(205,222,230,.9)';
  const rO = 4.0 * k, rH = 2.3 * k, L = 7.6 * k;
  const atom = (ax, ay, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(ax, ay, r, 0, 6.283); g.fill(); };
  const bond = (ax, ay, bx, by) => { g.strokeStyle = B; g.lineWidth = Math.max(1, 1.5 * k); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); };
  if (kind === 'h3o') {
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.0944; bond(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); }
    atom(x, y, rO, O);
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.0944; atom(x + Math.cos(a) * L, y + Math.sin(a) * L, rH, H); }
    return;
  }
  if (kind === 'water') {
    const a = 0.912;
    const h1 = [x + Math.sin(a) * L, y + Math.cos(a) * L], h2 = [x - Math.sin(a) * L, y + Math.cos(a) * L];
    bond(x, y, h1[0], h1[1]); bond(x, y, h2[0], h2[1]);
    atom(x, y, rO, O); atom(h1[0], h1[1], rH, H); atom(h2[0], h2[1], rH, H);
    return;
  }
  if (kind === 'oh') {
    bond(x, y, x, y - L * 0.9); atom(x, y, rO, O); atom(x, y - L * 0.9, rH, H); return;
  }
  atom(x, y, rO * 1.05, kind === 'na' ? '#b488ff' : kind === 'cl' ? '#4ecf7c' : '#f0a63c');
}

function drawMicroPop() {
  const cv = $('microCv'); if (!cv || !$('microPop')) return;
  if (!$('microPop').classList.contains('on') && !$('microPop').classList.contains('inline')) return;
  const S = X.ctx.S, g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(99,245,223,.08)'); bg.addColorStop(1, 'rgba(2,9,13,0)');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const c = indicatorColor(S.pH, S.indicator);
  g.fillStyle = '#' + c.hex; g.globalAlpha = .20;
  g.beginPath(); g.moveTo(30, 54); g.lineTo(w - 30, 54); g.lineTo(w - 46, h - 18); g.lineTo(46, h - 18); g.closePath(); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(180,240,250,.42)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(30, 54); g.lineTo(46, h - 18); g.lineTo(w - 46, h - 18); g.lineTo(w - 30, 54); g.stroke();
  const prog = clamp(S.V / Math.max(1, (S.Vend || 30)), 0, 1);
  const nH = Math.max(2, Math.round(12 * (1 - prog * .9))), nO = Math.round(11 * prog), nW = Math.round(8 * clamp(prog * 1.1, 0, 1));
  const t = performance.now() * .001;
  const spot = (i, seed, ox, oy) => [
    62 + (Math.sin(i * 8.7 + seed) * .5 + .5) * (w - 124) + ox,
    78 + (Math.cos(i * 5.3 + seed + t * .85) * .5 + .5) * (h - 116) + oy
  ];
  for (let i = 0; i < nH; i++) { const p = spot(i, 1.3, 0, 0); microGlyph(g, p[0], p[1], 'h3o', 1.02); }
  for (let i = 0; i < nW; i++) { const p = spot(i, 3.9, 7, 6); microGlyph(g, p[0], p[1], 'water', 1.0); }
  for (let i = 0; i < nO; i++) { const p = spot(i, 7.4, -4, -3); microGlyph(g, p[0], p[1], 'oh', 1.02); }
  g.textAlign = 'left'; g.font = '600 11px monospace';
  g.fillStyle = 'rgba(240,180,170,.95)'; g.fillText('H₃O⁺ ' + nH, 32, 28);
  g.fillStyle = 'rgba(190,235,245,.85)'; g.fillText('H₂O ' + nW, 108, 28);
  g.fillStyle = 'rgba(143,208,255,.95)'; g.fillText('OH⁻ ' + nO, 176, 28);
  g.fillStyle = 'rgba(170,215,225,.6)'; g.font = '10px monospace'; g.textAlign = 'right'; g.fillText('球棍模型 · 可拖动', w - 26, h - 8);
  const vv = $('microPopV'); if (vv) vv.textContent = 'V ' + S.V.toFixed(2);
}
function showTriView(on) {
  X.triOn = !!on;
  const el = $('triView'); if (el) el.classList.toggle('on', X.triOn);
  const mp = $('microPop'); if (mp) mp.classList.toggle('on', !!on && !X.microPopClosed);
  if (on) { showLens(true); drawTri(); drawMicroPop(); }
}
function syncTitBtns() {
  const st = $('titStart'), pa = $('titPause'); if (!st) return;
  const S = X.ctx.S; const running = !!S.titrating;
  st.textContent = running ? '暂停滴定' : (S.titRate > 0 ? '继续滴定' : '开始滴定');
  st.classList.toggle('primary', !running);
  st.classList.toggle('ghost', running);
}
function syncCurveButton() {
  const b = $('cbTheory'); if (!b) return;
  const auto = isCurveComplete();
  b.textContent = X.forceFull ? '完整曲线：开' : auto ? '完整曲线：自动' : '完整曲线：关';
  b.classList.toggle('on', X.forceFull || auto);
}
function isCurveComplete() { const S = X.ctx.S; return !!(S && (S.forceFull || (S.V > 0 && (S.recorded || S.calcDone || S.Vend > 0 || (S.done && (S.done[7] || S.done[8] || S.done[10])))))); }
function drawTri() {
  const S = X.ctx.S, cv = $('triCurve'); if (!cv || !X.triOn) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = 340, h = 104;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const X0 = 4, X1 = w - 4, Y0 = 6, Y1 = h - 8;
  g.strokeStyle = 'rgba(120,200,220,.12)'; g.lineWidth = 1;
  for (let i = 0; i <= 3; i++) { const y = Y0 + (Y1 - Y0) * i / 3; g.beginPath(); g.moveTo(X0, y); g.lineTo(X1, y); g.stroke(); }
  const complete = isCurveComplete();
  const vmax = complete ? 50 : Math.min(50, Math.max(0, S.V));
  if (vmax > .02) {
    g.beginPath();
    for (let i = 0; i <= 160; i++) {
      const v = vmax * i / 160, ph = X.ctx.phFull(v);
      const x = X0 + (X1 - X0) * v / 50, y = Y0 + (Y1 - Y0) * (1 - clamp((ph - .5) / 12.5, 0, 1));
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = complete ? 'rgba(99,245,223,.42)' : 'rgba(99,245,223,.9)';
    g.lineWidth = complete ? 1 : 1.6; g.stroke();
    if (complete && S.V > .02) {
      g.beginPath();
      for (let i = 0; i <= 120; i++) { const v = Math.min(S.V, 50) * i / 120, ph = X.ctx.phFull(v); const x = X0 + (X1 - X0) * v / 50, y = Y0 + (Y1 - Y0) * (1 - clamp((ph - .5) / 12.5, 0, 1)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = 'rgba(99,245,223,.95)'; g.lineWidth = 1.8; g.stroke();
    }
  }
  for (const m of (S.chartMarks || [])) {
    const mx = X0 + (X1 - X0) * clamp(m.V / 50, 0, 1), my = Y0 + (Y1 - Y0) * (1 - clamp((m.pH - .5) / 12.5, 0, 1));
    g.fillStyle = '#ffb454'; g.beginPath(); g.arc(mx, my, 2.6, 0, 6.283); g.fill();
  }
  const x = X0 + (X1 - X0) * clamp(S.V / 50, 0, 1), y = Y0 + (Y1 - Y0) * (1 - clamp((S.pH - .5) / 12.5, 0, 1));
  g.fillStyle = '#ffb454'; g.beginPath(); g.arc(x, y, 3.2, 0, 6.283); g.fill();
  const c = indicatorColor(S.pH, S.indicator);
  const sw = $('triSwatch'); if (sw) sw.style.background = '#' + c.hex;
  $('triColor').textContent = indicatorName(S.indicator) + ' · ' + c.label;
  $('triPH').textContent = (S.calPH ?? S.pH).toFixed(2);
  $('triTemp').textContent = S.temp.toFixed(1) + ' °C';
  $('triVol').textContent = 'V = ' + S.V.toFixed(2) + ' mL';
  const mc = $('triMicro');
  if (mc) {
    const mw = 340, mh = 78, mg = mc.getContext('2d');
    if (mc.width !== mw) { mc.width = mw; mc.height = mh; }
    mg.clearRect(0, 0, mw, mh);
    const c = indicatorColor(S.pH, S.indicator);
    mg.fillStyle = 'rgba(255,255,255,.04)'; mg.fillRect(4, 6, mw - 8, mh - 8);
    mg.fillStyle = '#' + c.hex; mg.globalAlpha = .35; mg.fillRect(16, 24, mw - 32, mh - 30); mg.globalAlpha = 1;
    mg.strokeStyle = 'rgba(180,235,245,.35)'; mg.strokeRect(16, 24, mw - 32, mh - 30);
    const prog = clamp(S.V / Math.max(1, (S.Vend || 30)), 0, 1);
    const nH = Math.max(0, Math.round(7 * (1 - prog * .88)));
    const nO = Math.max(0, Math.round(7 * prog));
    const t = performance.now() * .001;
    const spot = (i, seed) => [26 + ((Math.sin(i * 7.3 + seed) * .5 + .5) * (mw - 52)), 26 + ((Math.cos(i * 4.7 + seed + t * .7) * .5 + .5) * (mh - 34))];
    for (let i = 0; i < nH; i++) { const p = spot(i, 1.2); microGlyph(mg, p[0], p[1], 'h3o', .58); }
    for (let i = 0; i < nO; i++) { const p = spot(i, 7.1); microGlyph(mg, p[0], p[1], 'oh', .58); }
    mg.fillStyle = 'rgba(220,245,250,.8)'; mg.font = '10px monospace'; mg.textAlign = 'left';
    mg.fillText('H₃O⁺ ' + nH, 20, 14); mg.fillStyle = 'rgba(143,208,255,.9)'; mg.fillText('OH⁻ ' + nO, 86, 14);
    const it = $('triIon'); if (it) it.textContent = 'H₃O⁺ ↓ ' + nH + ' · OH⁻ ↑ ' + nO;
  }
  drawMicroPop();
}

function openMassInput() {
  const S = X.ctx.S, def = (S.targetMass || S.weight || 0.8).toFixed(4);
  $('modalBody').innerHTML = `<div class="tgate"><div><h2>手动称量质量</h2><div class="sub">MANUAL SAMPLE MASS · 默认 0.8000 g</div></div>
    <div class="gr"><label>目标质量 / g</label><input id="massVal" type="number" step="0.0001" min="0.05" max="2" value="${def}" style="font:16px var(--mono);padding:9px 10px;border-radius:8px;border:1px solid var(--line);background:rgba(4,18,22,.8);color:#e9fbff"></div>
    <div class="warn">输入后可继续称量；默认值与滴定前配置的建议值一致。计算抗酸容量时用手动输入的样品质量。</div>
    <div class="acts"><button class="btn ghost" data-close="1">取消</button><button class="btn primary" id="massGo">应用质量</button></div></div>`;
  $('modal').classList.add('on');
  $('modalBody').querySelectorAll('[data-close]').forEach((b) => b.onclick = () => $('modal').classList.remove('on'));
  $('massGo').onclick = () => {
    const v = Math.min(2, Math.max(0.05, +$('massVal').value || 0.8));
    S.targetMass = Math.round(v * 10000) / 10000;
    if (S.step >= 3 || S.done[3]) S.weight = S.targetMass;
    X.ctx.K.mass = S.targetMass;
    $('modal').classList.remove('on');
    X.ctx.toast('手动称量质量已设为 ' + S.targetMass.toFixed(4) + ' g');
    X.ctx.updateHUD();
  };
}

function openTitGate() {
  closeInspect();
  if (X.story) storyFinish();
  const effCap = (id) => id === 'combo' ? 8.80 : theoCapacity(DRUGS[id]);
  const drugOpts = DRUG_ORDER.map((id) => {
    const d = DRUGS[id], cap = effCap(id);
    return `<option value="${id}" ${id === 'combo' ? 'selected' : ''}>${d.name}（理论 ${cap.toFixed(2)} mmol/g）</option>`;
  }).join('');
  const massOf = (id) => id === 'combo' ? 0.800 : Math.min(1.2, Math.max(0.12, Math.round(7.0 / effCap(id) * 1000) / 1000));
  $('modalBody').innerHTML = `<div class="tgate">
    <div><h2>滴定前配置</h2><div class="sub">SELECT SAMPLE · TITRANT · INDICATOR</div></div>
    <div class="gr"><label>样品</label><select id="gDrug">${drugOpts}</select></div>
    <div class="gr"><label>滴定试剂</label><select id="gReagent"><option value="naoh">NaOH 0.1000 mol/L（回滴定）</option><option value="naoh05">NaOH 0.0500 mol/L（慢速，约 2× 体积）</option></select></div>
    <div class="gr"><label>滴定管</label><select id="gBurette"><option value="base" selected>碱式滴定管（橡胶管 + 玻璃球）</option><option value="acid">酸式滴定管（玻璃旋塞）</option></select></div>
    <div class="gr"><label>指示剂</label><select id="gInd"><option value="methyl">甲基橙（pH 3.1–4.4，推荐）</option><option value="bromothymol">溴百里酚蓝（pH 6.0–7.6）</option><option value="phenolphthalein">酚酞（pH 8.2–10.0）</option></select></div>
    <div class="gr"><label>预测终点 V / mL</label><input id="preV" type="number" step="0.1" placeholder="例如 29.5"></div>
    <div class="gr"><label>预测终点 pH</label><input id="prePH" type="number" step="0.1" placeholder="例如 3.5"></div>
    <div class="mass"><span>建议称样量</span><b id="gMass">0.800</b><span>g</span><span style="margin-left:auto;font:9px var(--mono);color:var(--dim2)" id="gAcid">10.00 mmol HCl</span></div>
    <div class="warn" id="gWarn"></div>
    <div class="acts"><button class="btn ghost" data-close="1">取消</button><button class="btn primary" id="gGo">确认配置并开始滴定</button></div>
  </div>`;
  $('modal').classList.add('on');
  $('modalBody').querySelectorAll('[data-close]').forEach((b) => b.onclick = () => $('modal').classList.remove('on'));
  const refresh = () => {
    const id = $('gDrug').value, mass = massOf(id);
    $('gMass').textContent = mass.toFixed(3);
    const ind = $('gInd').value;
    const warnings = [];
    if (ind === 'phenolphthalein') warnings.push('酚酞终点在 pH 8.2–10，用于本回滴定会明显偏后；建议甲基橙。');
    if (ind === 'bromothymol') warnings.push('溴百里酚蓝终点偏中性，读数会偏大；本实验推荐甲基橙。');
    if ($('gReagent').value === 'naoh05') warnings.push('0.0500 mol/L 需要约 2 倍体积，50 mL 滴定管可能不够。');
    if ($('gBurette').value === 'acid') warnings.push('NaOH 会与玻璃磨口反应生成硅酸钠、把旋塞粘死，强碱请用碱式滴定管。');
    $('gWarn').textContent = warnings.join(' ');
  };
  ['gDrug', 'gInd', 'gReagent', 'gBurette'].forEach((id) => $(id).onchange = refresh);
  refresh();
  $('gGo').onclick = () => {
    const drug = $('gDrug').value, reagent = $('gReagent').value, ind = $('gInd').value, buretteType = $('gBurette').value;
    const cap = effCap(drug);
    const mass = massOf(drug);
    const ep = ind === 'phenolphthalein' ? 8.2 : ind === 'bromothymol' ? 6.5 : 3.5;
    const S = X.ctx.S;
    S.assayChosen = true;
    S.assay = { drug, reagent, indicator: ind, mass, cap, endpoint: ep };
    S.indicator = ind; S.targetMass = mass; S.buretteType = buretteType;
    const pv = +$('preV').value, pp = +$('prePH').value;
    S.predict = (pv > 0 && pp > 0) ? { V: pv, pH: pp } : null;
    if (S.done[3] || S.step > 3) S.weight = mass;
    X.ctx.K.cap = cap; X.ctx.K.mass = mass; X.ctx.K.endpoint = ep;
    X.ctx.K.cNaOH = reagent === 'naoh05' ? 0.05 : 0.1;
    S.V = 0; S.Vend = 0; S._epHit = false; S.calcDone = false; S.calcCap = null; S.chartMarks = []; X.bigMarkers = []; S.recorded = false;
    S.titrating = false; S.titRate = 0;
    $('modal').classList.remove('on');
    X.microPopClosed = false;
    X.ctx.setBuretteVolume(0); X.ctx.updateHUD(); showTriView(true);
    X.ctx.toast(`已配置：${DRUGS[drug].name} · ${indicatorName(ind)} · ${buretteType === 'base' ? '碱式滴定管' : '酸式滴定管'} · 称样 ${mass.toFixed(3)} g`);
    if (S.step >= 7) setTimeout(() => X.ctx.startTitration(false), 350);
  };
}

function startCalibration() {
  closeInspect(); hideIntro(); closeWS();
  const ctx = X.ctx;
  ctx.showBeakerLiquid(); setLiquidTint(0xdfeef2, .5);
  storyStart('calibration');
}


function storyStart(key) {
  const def = STORIES[key]; if (!def) return;
  const ctx = X.ctx;
  if (X.story) storyFinish();
  closeInspect();
  if (X.vertical) setVertical(false);
  hideIntro(); closeWS();
  if (key === 'titration' || key === 'prep') {
    const S = ctx.S;
    S.V = 0; S.Vend = 0; S._epHit = false; S.pH = ctx.phAt(0); S.calcDone = false; S.calcCap = null; S.chartMarks = []; X.bigMarkers = []; S.recorded = false;
    S.titrating = false; S.titRate = 0; S.stir = false;
    S.assayChosen = true; S.assay = { drug: 'combo', indicator: 'methyl', mass: 0.8, cap: 8.8, endpoint: 3.5 };
    S.indicator = 'methyl'; S.targetMass = 0.8; S.indicatorAdded = false;
    ctx.K.cap = 8.8; ctx.K.mass = 0.8; ctx.K.endpoint = 3.5; ctx.K.cNaOH = 0.1;
    ctx.setBuretteVolume(0);
    if (key === 'prep') {
      S.weight = 0; S.bathHot = false; S.temp = 25;
      if (ctx.roots.beaker && X.home.beaker) ctx.roots.beaker.position.copy(X.home.beaker);
      if (ctx.roots.ph_electrode && X.home.electrode) ctx.roots.ph_electrode.position.copy(X.home.electrode);
      if (ctx.devices.beakerLiquid) ctx.devices.beakerLiquid.visible = false;
    } else {
      S.weight = .8; S.bathHot = true; S.temp = 37; S.acidAdded = true;
      ctx.showBeakerLiquid(); ctx.showBuretteLiquid();
    }
    ctx.updateHUD();
  }
  if (X.touring) endTour(true);
  if (X.microOn) { X.microOn = false; document.body.classList.remove('micro'); $('microBar').classList.add('hidden'); }
  X.storyKey = key; X.story = def; X.storyBeat = -1; X.storyPaused = false; X.storyT = 0;
  document.body.classList.add('story');
  $('story').classList.add('on');
  $('storyDots').innerHTML = def.beats.map((_, i) => `<i data-si="${i}"></i>`).join('');
  $('storyDots').querySelectorAll('[data-si]').forEach((d) => d.onclick = () => storyEnter(+d.dataset.si));
  $('storyPlay').textContent = '暂停';
  X.storyLast = performance.now();
  storyEnter(0);
  ctx.toast(def.name + ' · ' + def.beats.length + ' 个分镜');
}
function storyEnter(i) {
  if (!X.story) return;
  const def = X.story; const b = def.beats[i]; if (!b) return;
  X.storyBeat = i; X.storyT = 0; X.storyLast = performance.now();
  for (const aid of X.storyHidden || []) { const r = X.ctx.roots[aid]; if (r) r.visible = true; }
  X.storyHidden = [];
  if (X.storyKey === 'titration' && i !== 7 && X.microOn) X.microOn = false;
  if (b.hide) for (const aid of b.hide) { const r = X.ctx.roots[aid]; if (r) { r.visible = false; X.storyHidden.push(aid); } }
  $('storyIdx').textContent = 'SHOT ' + String(i + 1).padStart(2, '0') + ' / ' + String(def.beats.length).padStart(2, '0');
  $('storyTitle').textContent = b.title;
  $('storyText').innerHTML = b.text;
  $('storyCount').textContent = (i + 1) + ' / ' + def.beats.length;
  $('storyProg').style.width = '0%';
  $('storyDots').querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i));
  const cap = $('storyCap'); cap.classList.remove('on');
  setTimeout(() => { if (X.story) cap.classList.add('on'); }, 180);
  storyAction(b.act);
  const applyCam = () => {
    if (!X.story) return;
    if (b.cam) flyTo(b.cam.pos, b.cam.target, b.cam.fov, 1.35);
    else if (b.shot != null) goShot(b.shot, 1.35);
  };
  if (b.act) setTimeout(applyCam, 380); else applyCam();
  if (b.lens) showLens(true); else if (!X.manualLens) showLens(false);
}
function calElectrodeOut() {
  const ctx = X.ctx, b = ctx.roots.beaker, e = ctx.roots.ph_electrode;
  if (!b || !e) return;
  wallMove(e, new THREE.Vector3(b.position.x + .02, 1.23, b.position.z + .02), 520);
}
function calElectrodeIn() {
  const ctx = X.ctx, b = ctx.roots.beaker, e = ctx.roots.ph_electrode;
  if (!b || !e) return;
  wallMove(e, new THREE.Vector3(e.position.x, 1.23, e.position.z), 420);
  setTimeout(() => wallMove(e, new THREE.Vector3(b.position.x + .02, 1.23, b.position.z + .02), 520), 460);
  // 球泡要沉到液面下：跟安装电极时同一高度（约液面下 2–3 cm），不能停在液面上
  setTimeout(() => { e.rotation.z = 0; wallMove(e, new THREE.Vector3(b.position.x + .008, b.position.y + .004, b.position.z + .006), 700); }, 1040);
}
function storyAction(act) {
  if (!act) return;
  const ctx = X.ctx, S = ctx.S;
  if (act === 'calStart') {
    X.calDemo = true; S.calPH = 1.00; ctx.showBeakerLiquid(); ctx.updateHUD();
    return;
  }
  if (act === 'calRinse') {
    calElectrodeOut();
    S.calPH = null; ctx.updateHUD();
    return;
  }
  if (act === 'cal4') { calElectrodeIn(); S.calPH = 4.00; ctx.updateHUD(); ctx.toast('pH 4.00 缓冲液：读数稳定，按 CAL 确认'); return; }
  if (act === 'cal686') { calElectrodeIn(); S.calPH = 6.86; ctx.updateHUD(); ctx.toast('pH 6.86 缓冲液：读数稳定，按 CAL 确认'); return; }
  if (act === 'calDone') {
    calElectrodeOut();
    // 校准完毕：电极必须放回原来的 pH 夹（不是随手搁在台面上/烧杯里）
    setTimeout(() => {
      const e = ctx.roots.ph_electrode; if (!e) return;
      const home = X.home.electrode ? X.home.electrode.clone() : new THREE.Vector3(0.712, 0.990, 0.116);
      wallMove(e, new THREE.Vector3(home.x, 1.23, home.z), 520).then(() => wallMove(e, home, 700));
    }, 700);
    S.calPH = null; S.calibrated = true; X.calDemo = false; ctx.updateHUD();
    if (S.step === 2 && !S.done[2]) ctx.markStep(2);
    ctx.toast('校准完成：斜率 99.2%，零点偏移 +0.01');
    return;
  }
  if (act === 'drop') {
    ctx.showBeakerLiquid();
    S.titRate = 100; const sl = $('titRate'); if (sl) sl.value = 100;
    for (let i = 0; i < 3; i++) setTimeout(() => ctx.spawnDrop && ctx.spawnDrop(), 300 + i * 480);
    return;
  }
  if (act === 'microTitration') {
    X.microOn = true;
    return;
  }
  if (act === 'prep') {
    S.started = true; S.bathHot = true; S.temp = 37; S.acidAdded = true;
    ctx.showBeakerLiquid(); ctx.showBuretteLiquid(); ctx.setBuretteVolume(0);
    S.titrating = false; setLiquidTint(0xf0e8cf, .4);
  } else if (act === 'flow') {
    if (!S.buretteFilled) { S.buretteFilled = true; ctx.showBuretteLiquid(); ctx.setBuretteVolume(0); }
    S.bathHot = true; S.temp = 37; S.acidAdded = true; ctx.showBeakerLiquid();
    const liq = ctx.devices.beakerLiquid;
    if (liq) { liq.material.opacity = .82; liq.material.transmission = 0; liq.material.color.set(0xf2e2b8); }
    // 分镜切到滴定位：直接就位，避免低帧率下“烧杯还在原处”
    if (ctx.roots.beaker) { ctx.roots.beaker.position.set(0.335, 0.972, 0.060);
    if (ctx.roots.stirrer) ctx.roots.stirrer.position.set(0.335, 0.924, 0.060); ctx.roots.beaker.rotation.set(0, 0, 0); }
    if (ctx.roots.ph_electrode) ctx.roots.ph_electrode.position.set(0.352, 1.016, 0.085);
    ctx.startTitration(false);
    S.titRate = 65;
    const sl = $('titRate'); if (sl) sl.value = 65;
    $('titpanel').classList.add('hidden');
    ctx.toast('旋塞打开：液滴开始下落');
  } else if (act === 'finish') {
    X.microOn = false;
    S.titrating = false; S.titRate = 0; S.V = 29.57; S.pH = ctx.phAt(29.57);
    ctx.setBuretteVolume(29.57);
    const l = ctx.devices.beakerLiquid;
    if (l) { l.material.opacity = .9; l.material.transmission = 0; }
    setLiquidTint(0xe07a2e, 1.0);
    S.Vend = 29.57; S.recorded = true; ctx.updateHUD();
    if (!S.done[7]) ctx.markStep(7);
  } else if (act === 'read') {
    S.V = 29.57; S.Vend = 29.57; S.pH = ctx.phAt(29.57);
    ctx.setBuretteVolume(29.57); ctx.updateHUD(); showLens(true);
  } else if (act === 'done') {
    S.calcDone = true; S.Vend = 29.57; ctx.updateHUD();
  } else if (act === 'weigh') {
    weighSample();
  } else if (act === 'pour') {
    S.acidAdded = false; ctx.showBeakerLiquid(); ctx.pourHCl();
    const l = ctx.devices.beakerLiquid; if (l) { l.material.opacity = .82; l.material.transmission = 0; }
    setLiquidTint(0xf2e2b8, .6);
  } else if (act === 'dissolve') {
    S.stir = true; if (ctx.devices.bubbles) ctx.devices.bubbles.visible = true;
    const l = ctx.devices.beakerLiquid; if (l) { l.material.opacity = .82; l.material.transmission = 0; }
    setLiquidTint(0xf5e7c8, 1.0);
  } else if (act === 'heat') {
    S.bathHot = true; ctx.animateTemp(37);
  } else if (act === 'dip') {
    dipElectrode();
  } else if (act === 'micro') {
    X.microOn = true;
  } else if (act === 'finishprep') {
    S.stir = false; X.microOn = false;
    if (!S.buretteFilled) { S.buretteFilled = true; ctx.showBuretteLiquid(); ctx.setBuretteVolume(0); }
  }
}
function storyTick(now) {  if (!X.story) return;
  if (X.storyPaused) { X.storyLast = now; return; }
  const dt = Math.min(5.0, (now - X.storyLast) / 1000);
  X.storyLast = now; X.storyT += dt;
  const b = X.story.beats[X.storyBeat];
  if (!b) return;
  if (X.storyKey === 'titration' && (X.storyBeat === 4 || X.storyBeat === 8)) {
    const p = new THREE.Vector3();
    if (X.ctx.devices.meniscus) X.ctx.devices.meniscus.getWorldPosition(p);
    if (p.length()) X.ctx.camState.target.y += (p.y - X.ctx.camState.target.y) * .18;
  }
  const p = clamp(X.storyT / b.dur, 0, 1);
  $('storyProg').style.width = (p * 100).toFixed(1) + '%';
  if (p >= 1) {
    if (X.storyBeat < X.story.beats.length - 1) storyEnter(X.storyBeat + 1);
    else storyFinish();
  }
}
function storyFinish() {
  if (!X.story) return;
  const ctx = X.ctx;
  if (X.vertical) setVertical(false);
  for (const aid of X.storyHidden || []) { const r = ctx.roots[aid]; if (r) r.visible = true; }
  X.storyHidden = [];
  X.story = null; X.storyPaused = false; X.microOn = false;
  document.body.classList.remove('story');
  $('story').classList.remove('on');
  $('storyCap').classList.remove('on');
  showLens(false);
  X.ctx.S.calPH = null; X.calDemo = false;
  if (ctx.S.titrating) { ctx.S.titrating = false; ctx.S.titRate = 0; }
  goShot(0, 1.5);
  ctx.toast('分镜结束 · 数据与读数保留，可继续自由操作');
}


function placePop(pop, btn) {
  const r = btn.getBoundingClientRect();
  pop.style.top = (r.bottom + 7) + 'px';
  pop.style.right = Math.max(8, innerWidth - r.right) + 'px';
}

function togglePop(pop, btn) {
  const on = pop.classList.contains('on');
  document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on'));
  if (!on) { placePop(pop, btn); pop.classList.add('on'); }
}

function showCtrlTip(text, x, y) {
  const el = $('ctrlTip'); if (!el) return;
  if (!text) { el.style.opacity = '0'; return; }
  el.textContent = text;
  el.style.left = (x + 14) + 'px';
  el.style.top = (y + 14) + 'px';
  el.style.opacity = '1';
}
function controlAction(hit) {
  const pid = hit && hit.part && hit.part.part_id;
  return pid ? (CONTROL_MAP[pid] || null) : null;
}

/* 检查模式的机位：一律由当前包围盒算出来（不再用写死的坐标——
   器材挪过位置以后，写死的机位就会对着空气，看起来“运镜未对准”） */
const INSPECT_VIEW = {
  // 平摊/贴台的物件：从上前方俯看
  weigh_paper: { dir: [0.16, 0.94, 0.30], fov: 30, pad: 1.15 },
  glass_rod: { dir: [0.20, 0.90, 0.38], fov: 30, pad: 1.20 },
  spatula: { dir: [0.30, 0.86, 0.42], fov: 30, pad: 1.18 },
  thermometer: { dir: [0.26, 0.88, 0.40], fov: 30, pad: 1.20 },
  notebook: { dir: [0.22, 0.92, 0.34], fov: 32, pad: 1.12 },
  gloves: { dir: [0.34, 0.80, 0.50], fov: 30, pad: 1.14 },
  goggles: { dir: [0.34, 0.80, 0.50], fov: 30, pad: 1.14 },
  beaker_tongs: { dir: [0.30, 0.84, 0.45], fov: 30, pad: 1.20 },
  // 细高物件：压低仰角、拉远一点，避免只看到中段
  burette: { dir: [0.42, 0.30, 0.86], fov: 34, pad: 1.10 },
  burette_stand: { dir: [0.42, 0.34, 0.84], fov: 34, pad: 1.12 },
  ph_electrode: { dir: [0.40, 0.34, 0.85], fov: 30, pad: 1.16 },
  graduated_cylinder: { dir: [0.40, 0.36, 0.84], fov: 32, pad: 1.14 },
  tube_rack: { dir: [0.36, 0.52, 0.78], fov: 30, pad: 1.14 },
  wash_bottle: { dir: [0.36, 0.46, 0.82], fov: 28, pad: 1.16 }
};
function inspectPose(root, aid) {
  const preset = INSPECT_VIEW[aid] || {};
  const bb = X.ctx.bboxOf(root);
  const c = bb.getCenter(new THREE.Vector3());
  const s = bb.getSize(new THREE.Vector3());
  const pad = preset.pad || 1.16;
  const fov = preset.fov || 30;
  // 以包围球定距离：任何尺寸都能完整入画
  const R = 0.5 * Math.max(Math.hypot(s.x, s.y, s.z), 0.05);
  // 细高件（量筒/温度计/滴定管）要退得更远，否则镜头会钻进管壁里
  const thin = Math.max(s.x, s.z) > 0 ? Math.min(s.y / Math.max(s.x, s.z, 1e-4), 12) : 1;
  const extra = thin > 4 ? 0.55 : 0;
  const dist = R / Math.tan((fov / 2) * Math.PI / 180) * (pad + 0.14 + extra) + 0.05;
  const dv = preset.dir || [0.42, 0.50, 0.76];
  const dir = new THREE.Vector3(dv[0], dv[1], dv[2]).normalize();
  const pos = c.clone().add(dir.multiplyScalar(dist));
  // 不钻进台面、不掉到地面以下、不站到操作者背后
  pos.y = clamp(pos.y, 0.985, 2.05);
  pos.z = Math.max(pos.z, c.z + 0.16);
  return { pos: [pos.x, pos.y, pos.z], target: [c.x, c.y, c.z], fov };
}
function inspectStatus(aid) {
  const S = X.ctx.S, d = X.ctx.devices;
  if (X.inspectVisited[aid]) return { cls: 'ok', text: '已查看' };
  if (aid === 'balance' && S.weight > .01) return { cls: 'ok', text: '已称量 ' + S.weight.toFixed(4) + ' g' };
  if (aid === 'burette' && S.buretteFilled) return { cls: 'ok', text: '已装液' };
  if (aid === 'bath' && S.bathHot) return { cls: 'ok', text: '37 °C' };
  if (aid === 'ph_meter' && S.calibrated) return { cls: 'ok', text: '已校准' };
  if (aid === 'stirrer' && S.stir) return { cls: 'ok', text: '搅拌中' };
  if (aid === 'beaker' && d.beakerLiquid && d.beakerLiquid.visible) return { cls: 'ok', text: '有液体' };
  if (aid === 'dropper' && S.indicatorAdded) return { cls: 'ok', text: '已加指示剂' };
  if (aid === 'ph_meter') return { cls: 'warn', text: '未校准' };
  return { cls: '', text: '待检查' };
}
function inspectList() {
  // 只列“能看的器材与试剂”：台面本身不是器材，隐藏的粉末堆也不该出现在清单里。
  // 清单在进入检查模式时定一次并缓存——逐个聚焦会把其它器材临时隐藏，不能因此缩短清单。
  if (!X.inspectListCache) {
    // 清单只看“是不是器材”，不看当前是否被别的流程临时隐藏——
    // 否则重复进入检查模式时会因为上一次的隐藏状态越缩越短
    X.inspectListCache = Object.keys(X.ctx.roots).filter((aid) => {
      if (aid === 'bench' || aid === 'powder_heap') return false;
      return !!X.ctx.roots[aid];
    });
  }
  return X.inspectListCache;
}
function restoreInspectHidden() {
  for (const aid of X.inspectHidden || []) { const r = X.ctx.roots[aid]; if (r) r.visible = X.inspectPrev && aid in X.inspectPrev ? X.inspectPrev[aid] : true; }
  X.inspectHidden = []; X.inspectPrev = {};
}
function inspectFocus(i) {
  const list = inspectList(); if (!list.length) return;
  X.inspectIdx = (i + list.length) % list.length;
  for (const tid of X.inspectTimers || []) clearTimeout(tid);
  X.inspectTimers = [];
  const aid = list[X.inspectIdx], root = X.ctx.roots[aid];
  X.inspectAid = aid;
  if (X.ctx.devices.notebookPlane) X.ctx.devices.notebookPlane.visible = (aid === 'notebook');
  if (!root) return;
  restoreInspectHidden();
  X.inspectPrev = {};
  const keepSupport = aid === 'beaker' ? ['stirrer', 'bath'] : [];
  for (const id of list) {
    const r0 = X.ctx.roots[id]; if (r0) X.inspectPrev[id] = r0.visible;
    const keepPh = (aid === 'ph_meter' || aid === 'ph_electrode') && (id === 'ph_meter' || id === 'ph_electrode');
    if (id === aid || id === 'bench' || keepPh || keepSupport.includes(id)) continue;
    if (r0) { r0.visible = false; X.inspectHidden.push(id); }
  }
  root.visible = true;
  X.inspectVisited[aid] = true;
  X.ctx.selectItem(root);
  const pose = inspectPose(root, aid);
  // 小件从远处推过来，看得清它本来放在哪、再贴近看细节
  const dolly = ['weigh_paper', 'graduated_cylinder', 'suction_bulb', 'dropper_rack', 'beaker_tongs', 'waste_bin'].includes(aid);
  if (dolly) {
    const far = pose.pos.map((v, k) => pose.target[k] + (v - pose.target[k]) * 2.5);
    far[1] = Math.max(far[1], 1.15);
    flyTo(far, pose.target, pose.fov, 0.45);
    X.inspectTimers.push(setTimeout(() => {
      if (X.inspectAid !== aid) return;
      flyTo(pose.pos, pose.target, pose.fov, 1.25);
    }, 460));
  } else flyTo(pose.pos, pose.target, pose.fov, 1.05);
  const meta = root.userData.meta || {};
  $('insTitle').textContent = meta.name_zh || aid;
  const st = inspectStatus(aid);
  $('insStatus').textContent = `${X.inspectIdx + 1} / ${list.length} · ${st.text}`;
  renderInspect();
}
function renderInspect() {
  const list = inspectList(), box = $('insList'); if (!box) return;
  box.innerHTML = list.map((aid, i) => {
    const root = X.ctx.roots[aid], meta = root.userData.meta || {}, st = inspectStatus(aid);
    return `<button class="ii ${i === X.inspectIdx ? 'on' : ''} ${st.cls}" data-i="${i}"><i></i><span>${meta.name_zh || aid}</span><em>${st.cls === 'ok' ? 'OK' : st.cls === 'warn' ? '!' : ''}</em></button>`;
  }).join('');
  box.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => inspectFocus(+b.dataset.i));
}
function startInspect() {
  hideIntro(); closeWS();
  if (X.story) storyFinish();
  if (X.vertical) setVertical(false);
  X.inspectListCache = null;
  X.inspectOn = true; X.inspectIdx = 0; X.inspectVisited = {}; document.body.classList.add('inspect');
  $('inspect').classList.add('on');
  renderInspect(); inspectFocus(0);
  const cnt = $('insCount'); if (cnt) cnt.textContent = 'INSPECT · ' + inspectList().length + ' ITEMS';
  X.ctx.toast('检查模式：逐件聚焦 ' + inspectList().length + ' 件器材与试剂，核对状态后再开始');
}
function closeInspect() {
  for (const tid of X.inspectTimers || []) clearTimeout(tid);
  X.inspectTimers = [];
  X.inspectListCache = null;
  if (X.ctx && X.ctx.S) X.ctx.S.selected = null;
  if (X.ctx && X.ctx.devices.notebookPlane) X.ctx.devices.notebookPlane.visible = true;
  X.inspectOn = false; X.inspectAid = null; document.body.classList.remove('inspect'); $('inspect').classList.remove('on');
  restoreInspectHidden();
}

/* 读数误差分析：右键读数窗弹出的小卡（不依赖工作区面板，任何阶段都能看） */
function openReadError(cx, cy) {
  const S = X.ctx.S;
  let box = $('readErrBox');
  if (!box) {
    box = el('div', 'rerr');
    box.id = 'readErrBox';
    box.style.cssText = 'position:fixed;z-index:120;width:296px;padding:14px 16px 13px;border-radius:14px;' +
      'background:linear-gradient(180deg,rgba(7,24,28,.98),rgba(3,12,16,.99));border:1px solid rgba(99,245,223,.45);' +
      'box-shadow:0 24px 60px rgba(0,0,0,.68);color:#cfe9ee;font:12px/1.6 var(--sans,system-ui);cursor:default';
    document.body.appendChild(box);
    box.addEventListener('mousedown', (e) => e.stopPropagation());
    document.addEventListener('mousedown', (e) => { if (!box.contains(e.target)) box.remove(); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.parentNode) box.remove(); });
  }
  const v = (S.titrating || S.V > 0) ? S.V : null;
  const vend = S.Vend || 0;
  const rows = [];
  rows.push(['读数原理', '0 在上、50 在下；1 小格 0.1 mL，估读到 0.01 mL（±0.02 mL）']);
  rows.push(['俯视读数', '视线偏高 → 读数偏大 → 算出的抗酸容量偏大']);
  rows.push(['仰视读数', '视线偏低 → 读数偏小 → 算出的抗酸容量偏小']);
  rows.push(['尖嘴气泡', '未排气泡 → 实际放液少于读数 → 终点体积偏大']);
  rows.push(['管壁挂液', '未润洗 / 挂液 → 浓度偏低 → 消耗体积偏大']);
  let extra = '';
  if (v !== null) extra += '当前读数 <b>' + v.toFixed(2) + ' mL</b>　';
  if (vend) extra += '已记终点 <b>' + vend.toFixed(2) + ' mL</b>';
  box.innerHTML =
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px">' +
      '<span style="width:6px;height:6px;border-radius:50%;background:#63f5df;box-shadow:0 0 10px #63f5df"></span>' +
      '<b style="font:600 12px/1 var(--mono);letter-spacing:.14em;color:#d9fff8">读数误差分析</b>' +
      '<span style="margin-left:auto;font:10px var(--mono);color:rgba(150,200,215,.6)">BURETTE · 0.1 mL</span>' +
    '</div>' +
    (extra ? '<div style="margin-bottom:8px;font:12px var(--mono);color:#9fe9dd">' + extra + '</div>' : '') +
    rows.map((r) => '<div style="display:flex;gap:8px;margin:5px 0"><span style="flex:0 0 68px;color:rgba(150,205,215,.72)">' +
      r[0] + '</span><span style="flex:1;color:#c8e4ea">' + r[1] + '</span></div>').join('') +
    '<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(99,245,223,.16);font:11px var(--mono);color:rgba(150,205,215,.62)">' +
      '右键关闭 · 左键读数窗可看滴定曲线</div>';
  const w = 296, h = 60 + rows.length * 38;
  box.style.left = Math.max(12, Math.min(window.innerWidth - w - 16, cx - w + 40)) + 'px';
  box.style.top = Math.max(12, Math.min(window.innerHeight - h - 16, cy - 30)) + 'px';
}
function drawBigCurve() {
  const cv = $('cbCanvas'); if (!cv || !X.bigOpen) return;
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(320, rect.width), h = Math.max(240, rect.height);
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const L = 58, R = w - 24, T = 26, B = h - 44;
  const X0 = (v) => L + (R - L) * clamp(v / 50, 0, 1);
  const Y0 = (ph) => T + (B - T) * (1 - clamp(ph / 14, 0, 1));
  g.strokeStyle = 'rgba(120,200,220,.14)'; g.lineWidth = 1;
  for (let v = 0; v <= 50; v += 5) { g.beginPath(); g.moveTo(X0(v), T); g.lineTo(X0(v), B); g.stroke(); }
  for (let p = 0; p <= 14; p += 2) { g.beginPath(); g.moveTo(L, Y0(p)); g.lineTo(R, Y0(p)); g.stroke(); }
  g.fillStyle = 'rgba(160,205,220,.7)'; g.font = '10px monospace'; g.textAlign = 'center';
  for (let v = 0; v <= 50; v += 10) g.fillText(String(v), X0(v), B + 18);
  g.textAlign = 'right';
  for (let p = 0; p <= 14; p += 2) g.fillText(String(p), L - 8, Y0(p) + 3);
  g.fillStyle = 'rgba(160,205,220,.8)'; g.textAlign = 'left'; g.fillText('pH', 12, 18);
  g.textAlign = 'right'; g.fillText('V(NaOH) / mL', R, h - 12);
  // endpoint line
  const ep = X.ctx.K.endpoint;
  g.strokeStyle = 'rgba(246,193,119,.5)'; g.setLineDash([5, 5]);
  g.beginPath(); g.moveTo(L, Y0(ep)); g.lineTo(R, Y0(ep)); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(246,193,119,.9)'; g.font = '10px monospace'; g.fillText('终点 pH ' + ep.toFixed(2), L + 6, Y0(ep) - 6);
  // 强酸-强碱当量点参考线 pH 7
  g.strokeStyle = 'rgba(143,208,255,.28)'; g.setLineDash([3, 5]);
  g.beginPath(); g.moveTo(L, Y0(7)); g.lineTo(R, Y0(7)); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(143,208,255,.72)'; g.font = '9px monospace'; g.textAlign = 'left';
  g.fillText('pH 7 · 当量点参考', L + 6, Y0(7) - 4);
  // 甲基橙变色带
  g.fillStyle = 'rgba(246,193,119,.08)';
  g.fillRect(L, Y0(4.4), R - L, Math.max(1, Y0(3.1) - Y0(4.4)));
  g.fillStyle = 'rgba(246,193,119,.7)'; g.font = '9px monospace'; g.textAlign = 'right';
  g.fillText('甲基橙 3.1–4.4', R - 8, Y0(4.4) - 4);
  // 终点体积竖线
  const Sx = X.ctx.S, endV = clamp(Sx.Vend || Sx.V || 0, 0, 50);
  if (endV > 0) {
    g.strokeStyle = 'rgba(255,180,84,.55)'; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(X0(endV), T); g.lineTo(X0(endV), B); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,210,150,.9)'; g.textAlign = 'left'; g.font = '9px monospace';
    g.fillText('终点 ' + endV.toFixed(2) + ' mL', Math.min(X0(endV) + 5, R - 70), T + 12);
  }
  // curve
  const S0 = X.ctx.S, completeCurve = isCurveComplete();
  const liveMax = completeCurve ? 50 : Math.min(50, Math.max(0, S0.V));
  if (liveMax > .02) {
    g.beginPath();
    for (let i = 0; i <= 300; i++) {
      const v = liveMax * i / 300, ph = X.ctx.phFull(v);
      i ? g.lineTo(X0(v), Y0(ph)) : g.moveTo(X0(v), Y0(ph));
    }
    g.strokeStyle = completeCurve ? 'rgba(99,245,223,.45)' : '#63f5df';
    g.lineWidth = completeCurve ? 1.6 : 2.4; g.shadowColor = 'rgba(99,245,223,.45)'; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    if (completeCurve && S0.V > .02) {
      g.beginPath();
      for (let i = 0; i <= 240; i++) { const v = Math.min(S0.V, 50) * i / 240, ph = X.ctx.phFull(v); i ? g.lineTo(X0(v), Y0(ph)) : g.moveTo(X0(v), Y0(ph)); }
      g.strokeStyle = '#63f5df'; g.lineWidth = 2.8; g.shadowColor = 'rgba(99,245,223,.5)'; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    }
  }
  // markers
  X.bigMarkers.forEach((m, i) => {
    g.fillStyle = '#ffb454'; g.beginPath(); g.arc(X0(m.V), Y0(m.pH), 5, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,220,160,.9)'; g.font = '10px monospace'; g.textAlign = 'left';
    g.fillText(`P${i + 1} (${m.V.toFixed(1)}, ${m.pH.toFixed(2)})`, X0(m.V) + 8, Y0(m.pH) - 7);
  });
  // live point
  const S = X.ctx.S;
  if (S.V > 0) {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X0(S.V), Y0(S.pH), 4, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(200,245,255,.9)'; g.font = '10px monospace'; g.fillText('当前', X0(S.V) + 7, Y0(S.pH) + 14);
  }
  g.textAlign = 'left'; g.font = '9px monospace';
  if (isCurveComplete()) {
    g.fillStyle = 'rgba(99,245,223,.9)'; g.fillRect(L, h - 16, 18, 2); g.fillStyle = 'rgba(175,225,235,.8)'; g.fillText('实测段', L + 23, h - 11);
    g.fillStyle = 'rgba(99,245,223,.4)'; g.fillRect(L + 80, h - 16, 18, 2); g.fillStyle = 'rgba(175,225,235,.8)'; g.fillText('终点后理论延伸（补全至 50 mL）', L + 103, h - 11);
  } else {
    g.fillStyle = 'rgba(175,225,235,.75)'; g.fillText('实测中：曲线随滴加体积生长；到终点后自动补全至 50 mL', L, h - 11);
  }
  renderBigTeach(); syncCurveButton();
  X.bigMap = { L, R, T, B, w, h };
}
function renderBigTeach() {
  const box = $('cbTeach'); if (!box) return;
  const S = X.ctx.S, K = X.ctx.K, complete = isCurveComplete();
  const endV = S.Vend || S.V || 0;
  const key = [complete, endV.toFixed(2), S.pH.toFixed(2), K.cap, K.mass].join('|');
  if (X.cbTeachKey === key) return; X.cbTeachKey = key;
  // 突跃中点：在 20–42 mL 找最大斜率
  let best = 0, jumpV = 0;
  for (let v = 20; v <= 42; v += 0.1) {
    const sl = Math.abs(X.ctx.phFull(v + .1) - X.ctx.phFull(v));
    if (sl > best) { best = sl; jumpV = v; }
  }
  const measured = endV > 0.02;
  const cap = (complete && measured) ? API.capacityFromV(endV) : 0;
  box.innerHTML = `<div><b>${complete ? (measured ? '曲线已补全至 50 mL' : '已显示完整理论曲线') : '实测曲线正在生成'}</b> · <span class="hot">${complete ? '细线为终点后理论延伸' : '到终点后自动补全'}</span></div>
    <div class="row"><span>指示剂</span><strong>${indicatorName(S.indicator)}</strong></div>
    <div class="row"><span>变色区间</span><strong>pH 3.1–4.4</strong></div>
    <div class="row"><span>突跃中点（模型）</span><strong>V ≈ ${jumpV.toFixed(1)} mL</strong></div>
    <div class="row"><span>本次终点</span><strong>${measured ? endV.toFixed(2) + ' mL / pH ' + (S.Vend ? X.ctx.phFull(endV) : S.pH).toFixed(2) : '待滴定'}</strong></div>
    ${S.predict ? `<div class="row"><span>你的预测</span><strong>${S.predict.V.toFixed(2)} mL / pH ${S.predict.pH.toFixed(2)}</strong></div>` : ''}
    <div class="row"><span>终点数据</span><strong>${complete && measured ? cap.toFixed(2) + ' mmol/g' : '待滴定完成'}</strong></div>
    <div style="margin-top:5px;color:var(--dim2)">曲线结构：<b>0–28 mL</b> 剩余 HCl 与 CO₂/HCO₃⁻ 缓冲、pH 缓升；<b>30–32 mL</b> 附近发生 pH 突跃；终点后 NaOH 过量，pH 由 OH⁻ 控制。</div>
    <div style="margin-top:5px;color:var(--dim2)">教学提示：<b>化学计量点</b>由反应计量决定，<b>指示剂终点</b>由变色范围决定；两者不一定重合。本实验以终点体积计算表观容量，并保留误差分析。</div>`;
}

/* ---------------- 五点分析：每点写各自的三大守恒 ---------------- */
function fiveAnalysis() {
  const K = X.ctx.K, S = X.ctx.S;
  const nHCl = K.nHCl;                                  // 10.00 mmol
  const nSample = K.mass * K.cap;                       // 7.04 mmol 被抗酸剂中和（碳酸盐总量）
  const nExcess = Math.max(0.02, nHCl - nSample);       // 2.96 mmol 余酸
  const c0 = K.cNaOH, Vt0 = K.vHCl;
  const Veq = nExcess / c0;                             // 29.60 mL
  const Vend = S.Vend > 0 ? S.Vend : Veq;
  let vNeu = Veq; { let lo = Veq, hi = Veq + 6; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (X.ctx.phFull(mid) < 7) lo = mid; else hi = mid; } vNeu = (lo + hi) / 2; } const Vs = [0, Veq / 2, vNeu, Veq, Veq + 5];
  const titles = [
    '① 起点 V = 0：过量强酸',
    '② 半反应点 V = V_eq/2：余酸中和一半',
    '③ 中性点 pH = 7：H⁺ 与 OH⁻ 等量',
    '④ 中和点 V = V_eq：余酸刚好被中和',
    '⑤ 过量点 V = V_eq + 5：NaOH 过量'
  ];
  const Ka1 = Math.pow(10, -6.35), Ka2 = Math.pow(10, -10.33);
  const pts = Vs.map((V, i) => {
    const pH = X.ctx.phFull(V), h = Math.pow(10, -pH), oh = 1e-14 / h;
    const Vt = Vt0 + V;                                  // mL
    const cCl = nHCl / Vt, cNa = c0 * V / Vt;
    const Ct = nSample / Vt;
    const den = h * h + Ka1 * h + Ka1 * Ka2;
    const cH2 = Ct * h * h / den, cHCO3 = Ct * Ka1 * h / den, cCO3 = Ct * Ka1 * Ka2 / den;
    const cM = (nSample / 2) / Vt;                        // 二价金属离子（近似）
    const rest = (nExcess - c0 * V) / Vt;                 // 余酸（负值 = 过量 NaOH）
    const list = [
      ['Cl⁻', cCl], ['Na⁺', cNa], ['H⁺', h], ['OH⁻', oh],
      ['HCO₃⁻', cHCO3], ['CO₃²⁻', cCO3], ['H₂CO₃', cH2], ['M²⁺', cM]
    ].filter(([, v]) => v > 1e-9).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const order = list.map(([n]) => `c(${n})`).join(' > ');
    const prog = clamp((V - 4) / 25, 0, 1);
    const pn = { h: Math.max(3, Math.round(34 * (1 - prog * .82))), o: Math.round(30 * (.18 + .82 * Math.min(1, (V + 6) / 32))), w: Math.round(18 * clamp(prog * 1.15, 0, 1)) };
    return { V, pH, title: titles[i], cCl, cNa, h, oh, cHCO3, cCO3, cM, Ct, rest, order, pn };
  });
  return { pts, Veq, Vend, nHCl, nSample, nExcess };
}

function renderFive() {
  const box = $('cbTeach'); if (!box) return;
  const A = fiveAnalysis();
  let host = $('cbPts');
  if (!host) { host = document.createElement('div'); host.id = 'cbPts'; host.style.marginTop = '10px'; box.appendChild(host); }
  const micro = [
    'H₃O⁺ 铺满视野：抗酸剂还没开始反应，OH⁻ 几乎可以忽略；水分子只是溶剂背景。',
    '一半 H₃O⁺ 已被中和：溶液里 H₃O⁺ 与 H₂O 各占一半左右，Na⁺ 与 Cl⁻ 开始积累。',
    'H₃O⁺ 与 OH⁻ 等量：pH 正好 7，微观上两者碰撞几乎一一抵消，水分子占绝对多数。',
    '余酸刚好中和完：游离 H₃O⁺ 被压到 10⁻⁷ 量级，Na⁺、Cl⁻ 成为主要离子，HCO₃⁻ 占碳酸体系主体。',
    'NaOH 过量：OH⁻ 越积越多，H₃O⁺ 被压到极低；CO₃²⁻ 比例上升。'
  ];
  const html = '<div class="mh" style="margin-top:10px">五点分析 / FIVE POINTS</div>' + A.pts.map((p, i) => {
    const nNa = 0.1 * p.V, nCl = 10.00, nC = 7.04, nR = A.nExcess - 0.1 * p.V;
    const ratio = (nNa / nCl).toFixed(2) + ' : 1.00 : ' + (nC / nCl).toFixed(2);
    const rr = nR >= 0 ? '余 HCl ' + nR.toFixed(2) + ' mmol' : '过量 NaOH ' + (-nR).toFixed(2) + ' mmol';
    return `<div class="fp">
      <div class="fpt">${p.title}</div>
      <div class="fpm"><b>V = ${p.V.toFixed(2)} mL</b> · <b>pH = ${p.pH.toFixed(2)}</b> · c(H⁺)=${p.h.toExponential(2)} · c(OH⁻)=${p.oh.toExponential(2)} mol/L</div>
      <div class="fpr"><span>溶质及比例</span><b>${rr}；n(Na⁺):n(Cl⁻):n(C) = ${ratio}</b></div>
      <div class="fpr"><span>电荷守恒</span><b>c(H⁺)+c(Na⁺)+2c(M²⁺) = c(OH⁻)+c(Cl⁻)+c(HCO₃⁻)+2c(CO₃²⁻)</b></div>
      <div class="fpr"><span>物料守恒</span><b>n(Cl⁻)=10.00 mmol；n(Na⁺)=0.1000·V=${nNa.toFixed(2)} mmol；n(C)=7.04 mmol</b></div>
      <div class="fpr"><span>质子守恒</span><b>c(H⁺)+c(余酸) = c(OH⁻)+c(HCO₃⁻)+2c(CO₃²⁻)</b></div>
      <div class="fpr"><span>浓度排序</span><b>${p.order}</b></div>
      <div class="fpr"><span>微观过程</span><b>${micro[i]}</b></div>
      <div class="fpb">
        <i class="h" style="width:${(p.pn.h / 34 * 100).toFixed(0)}%"></i>
        <i class="o" style="width:${(p.pn.o / 30 * 100).toFixed(0)}%"></i>
        <i class="w" style="width:${(p.pn.w / 18 * 100).toFixed(0)}%"></i>
        <em>H₃O⁺ ${p.pn.h} · OH⁻ ${p.pn.o} · H₂O ${p.pn.w}</em>
      </div>
    </div>`;
  }).join('');
  host.innerHTML = html;
}
function applyFive(silent) {
  const A = fiveAnalysis();
  // 随时可标、再点一次取消：五点始终按当前体系参数现算，不依赖滴定是否滴完
  const same = X.fiveOn && X.bigMarkers.length === 5 &&
    X.bigMarkers.every((m, i) => Math.abs(m.V - A.pts[i].V) < 0.05);
  if (same) {
    X.bigMarkers = []; X.fiveOn = false;
    renderBigMarkers(); drawBigCurve();
    if (!silent) X.ctx.toast('已取消五点标记，可随时再标');
    return;
  }
  X.bigMarkers = A.pts.map((p, i) => ({ V: p.V, pH: p.pH, note: ['起点', '半反应点', '中性点', '中和点', '过量点'][i] }));
  X.fiveOn = true;
  // 标记五点时把理论完整曲线一起显出来，五点才落在同一条曲线上
  X.forceFull = true; X.ctx.S.forceFull = true;
  renderBigMarkers(); drawBigCurve(); syncCurveButton();
  setTimeout(() => { renderFive(); }, 40);
  if (!silent) X.ctx.toast('已标出五点：起点 / 半反应点 / 中性点 / 中和点 / 过量点');
}

function renderBigMarkers() {
  const box = $('cbList'); if (!box) return;
  box.innerHTML = X.bigMarkers.map((m, i) => `<div class="mk"><div class="top"><span>P${i + 1} · V ${m.V.toFixed(2)} mL · pH ${m.pH.toFixed(2)}</span><button data-del="${i}">×</button></div><input data-note="${i}" value="${(m.note || '').replace(/"/g, '&quot;')}" placeholder="添加注释，如：理论终点 / 突跃中点"></div>`).join('');
  box.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { X.bigMarkers.splice(+b.dataset.del, 1); renderBigMarkers(); drawBigCurve(); });
  box.querySelectorAll('[data-note]').forEach((inp) => inp.oninput = () => { X.bigMarkers[+inp.dataset.note].note = inp.value; drawBigCurve(); });
}
function openCurveBig() {
  closeInspect();
  X.bigOpen = true;
  $('curveBig').classList.add('on');
  syncCurveButton();
  renderBigMarkers();
  try { const A = fiveAnalysis(); if (A && A.pts) applyFive(true); else renderFive(); } catch (_) { renderFive(); }
  requestAnimationFrame(drawBigCurve);
}
function closeCurveBig() {
  X.bigOpen = false;
  const el = $('curveBig');
  el.classList.remove('on', 'win');
  const f = $('cbFive'); if (f) f.classList.remove('on');
  el.style.left = ''; el.style.top = ''; el.style.right = ''; el.style.bottom = '';
  const b = $('cbWin'); if (b) b.textContent = '窗口';
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

function initWhiteboard(ctx) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 576;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  const group = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.28, 1.36, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0x081316, roughness: .32, metalness: .45, clearcoat: .6 }));
  group.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.18),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
  screen.position.z = 0.035; group.add(screen);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x63f5df, toneMapped: false }));
  led.position.set(-1.03, 0.61, 0.04); group.add(led);
  group.position.set(0.18, 1.72, -2.20);
  ctx.scene.add(group);
  X.whiteboard = group; X.wbCanvas = cv; X.wbTex = tex; X.wbLed = led;
  drawWhiteboard(true);
}
function drawWhiteboard(force) {
  const cv = X.wbCanvas, ctx = X.ctx; if (!cv || !ctx) return;
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, S = ctx.S, K = ctx.K;
  g.fillStyle = '#03171d'; g.fillRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, 'rgba(99,245,223,.08)'); grd.addColorStop(1, 'rgba(3,23,29,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#63f5df'; g.font = '600 15px "Cascadia Mono",monospace';
  g.fillText('ELECTRONIC WHITEBOARD', 28, 34);
  g.fillStyle = 'rgba(160,210,225,.8)'; g.font = '12px "Cascadia Mono",monospace';
  g.fillText('TITRATION CURVE / pH–V(NaOH)   ·   LIVE', 28, 55);
  const L = 82, R = w - 34, T = 92, B = h - 58;
  const X0 = (v) => L + (R - L) * clamp(v / 50, 0, 1);
  const Y0 = (p) => T + (B - T) * (1 - clamp(p / 14, 0, 1));
  g.strokeStyle = 'rgba(120,200,220,.16)'; g.lineWidth = 1;
  for (let v = 0; v <= 50; v += 10) { g.beginPath(); g.moveTo(X0(v), T); g.lineTo(X0(v), B); g.stroke(); }
  for (let p = 0; p <= 14; p += 2) { g.beginPath(); g.moveTo(L, Y0(p)); g.lineTo(R, Y0(p)); g.stroke(); }
  g.fillStyle = 'rgba(160,205,220,.72)'; g.font = '11px monospace'; g.textAlign = 'center';
  for (let v = 0; v <= 50; v += 10) g.fillText(String(v), X0(v), B + 20);
  g.textAlign = 'right';
  for (let p = 0; p <= 14; p += 2) g.fillText(String(p), L - 9, Y0(p) + 4);
  g.textAlign = 'left'; g.fillText('pH', 30, 96); g.textAlign = 'right'; g.fillText('V / mL', R, h - 20);
  // curve
  const wbComplete = isCurveComplete();
  const wbMax = wbComplete ? 50 : Math.min(50, Math.max(0, S.V));
  if (wbMax > .02) {
    g.beginPath();
    for (let i = 0; i <= 320; i++) {
      const v = wbMax * i / 320, ph = ctx.phFull(v);
      i ? g.lineTo(X0(v), Y0(ph)) : g.moveTo(X0(v), Y0(ph));
    }
    g.strokeStyle = wbComplete ? 'rgba(99,245,223,.5)' : '#63f5df';
    g.lineWidth = wbComplete ? 2 : 3; g.shadowColor = 'rgba(99,245,223,.55)'; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    if (wbComplete && S.V > .02) {
      g.beginPath();
      for (let i = 0; i <= 240; i++) { const v = Math.min(S.V, 50) * i / 240, ph = ctx.phFull(v); i ? g.lineTo(X0(v), Y0(ph)) : g.moveTo(X0(v), Y0(ph)); }
      g.strokeStyle = '#63f5df'; g.lineWidth = 3.2; g.shadowColor = 'rgba(99,245,223,.6)'; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0;
    }
  }
  g.setLineDash([7, 6]); g.strokeStyle = 'rgba(246,193,119,.55)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(L, Y0(K.endpoint)); g.lineTo(R, Y0(K.endpoint)); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(246,193,119,.95)'; g.font = '11px monospace';
  g.fillText('终点 pH ' + K.endpoint.toFixed(2), L + 8, Y0(K.endpoint) - 8);
  // live point
  if (S.V > 0) {
    const x = X0(S.V), y = Y0(S.pH);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 6, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 12, 0, 6.283); g.stroke();
  }
  for (const m of (S.chartMarks || [])) {
    const x = X0(m.V), y = Y0(m.pH);
    g.fillStyle = '#ffb454'; g.beginPath(); g.arc(x, y, 5, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,228,175,.92)'; g.font = '11px monospace'; g.textAlign = 'left';
    g.fillText(m.V.toFixed(1) + ' / ' + m.pH.toFixed(2), x + 7, y - 7);
  }
  // right stats
  g.textAlign = 'left';
  g.fillStyle = 'rgba(160,205,220,.7)'; g.font = '10px monospace'; g.fillText('CURRENT', 28, h - 110);
  g.fillStyle = '#8ffff0'; g.font = '600 30px monospace'; g.fillText(S.V.toFixed(2), 28, h - 74);
  g.fillStyle = 'rgba(160,205,220,.7)'; g.font = '10px monospace'; g.fillText('mL  ·  pH ' + S.pH.toFixed(2), 130, h - 78);
  if (!S.assayChosen) {
    g.fillStyle = 'rgba(255,180,84,.95)'; g.font = '600 20px "Microsoft YaHei",sans-serif';
    g.fillText('等待滴定配置：选择样品 / 试剂 / 指示剂', L, h - 18);
  } else {
    g.fillStyle = 'rgba(190,235,245,.9)'; g.font = '13px "Microsoft YaHei",sans-serif';
    g.fillText((DRUGS[S.assay.drug]?.name || '样品') + '  ·  ' + indicatorName(S.indicator) + '  ·  m=' + K.mass.toFixed(3) + ' g', L, h - 18);
  }
  X.wbTex.needsUpdate = true;
}

function focusBoard() {
  clearTitCine();
  cutCam([1.18, 1.82, 0.92], [0.18, 1.70, -2.20], 44);
  X.ctx.toast('电子白板：滴定曲线与读数同步显示');
}

function initUI(ctx) {
  const nav = $('mainNav');
  nav.querySelectorAll('button').forEach((b) => {
    b.onclick = () => { if (b.dataset.ws === 'lab') closeWS(); else openWS(b.dataset.ws); };
  });

  $('wsClose').onclick = () => closeWS();
  $('btnCollapseL').onclick = () => { $('left').classList.add('collapsed'); $('leftReopen').classList.add('show'); reframeSoon(); };
  $('leftReopen').onclick = () => { $('left').classList.remove('collapsed'); $('leftReopen').classList.remove('show'); reframeSoon(); };
  $('btnCollapseR').onclick = () => { $('right').classList.add('collapsed'); $('rightReopen').classList.add('show'); reframeSoon(); };
  $('rightReopen').onclick = () => { $('right').classList.remove('collapsed'); $('rightReopen').classList.remove('show'); reframeSoon(); };

  $('btnTools').onclick = (e) => { e.stopPropagation(); togglePop($('toolMenu'), $('btnTools')); };
  $('btnQuality').onclick = (e) => { e.stopPropagation(); togglePop($('qualityMenu'), $('btnQuality')); };
  $('btnMenu').onclick = (e) => { e.stopPropagation(); togglePop($('mobileMenu'), $('btnMenu')); };
  $('mobileMenu').querySelectorAll('[data-mws]').forEach((b) => b.onclick = () => {
    $('mobileMenu').classList.remove('on');
    if (b.dataset.mws === 'lab') closeWS(); else openWS(b.dataset.mws);
  });
  $('mobileMenu').querySelectorAll('[data-mact]').forEach((b) => b.onclick = () => {
    $('mobileMenu').classList.remove('on');
    if (b.dataset.mact === 'tour') startTour();
    else if (b.dataset.mact === 'micro') enterMicro();
    else if (b.dataset.mact === 'titration') storyStart('titration');
    else if (b.dataset.mact === 'prep') storyStart('prep');
    else if (b.dataset.mact === 'inspect') startInspect();
    else if (b.dataset.mact === 'calibrate') startCalibration();
    else if (b.dataset.mact === 'gate') openTitGate();
    else if (b.dataset.mact === 'board') focusBoard();
    else if (b.dataset.mact === 'shots') $('btnShots').click();
  });
  document.querySelectorAll('#qualityMenu [data-q]').forEach((b) => b.onclick = () => { setQuality(b.dataset.q); $('qualityMenu').classList.remove('on'); });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.pop') && !e.target.closest('#btnTools') && !e.target.closest('#btnQuality') && !e.target.closest('#btnMenu')) document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on'));
  });

  $('btnShots').onclick = () => {
    const rail = $('shotrail');
    const hidden = rail.style.display === 'none';
    rail.style.display = hidden ? 'flex' : 'none';
    $('btnShots').classList.toggle('on', hidden || rail.style.display !== 'none');
  };

  // shots
  const list = $('shotList');
  SHOTS.forEach((s, i) => {
    const b = el('button', 'shotchip' + (i === 0 ? ' on' : ''), `<span style="font:9px var(--mono);opacity:.55">${String(i + 1).padStart(2, '0')}</span>${s.name}`);
    b.dataset.shot = i;
    b.onclick = () => goShot(i, 1.6);
    list.appendChild(b);
  });
  const film = el('button', 'shotchip film', '● 电影巡游');
  film.onclick = () => startTour();
  list.appendChild(film);
  const storyChip = el('button', 'shotchip film', '▶ 滴定分镜');
  storyChip.onclick = () => storyStart('titration');
  list.appendChild(storyChip);

  $('tourSkip').onclick = () => endTour(true);
  $('toolMenu').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => $('toolMenu').classList.remove('on')));

  $('btnMicro').onclick = () => { X.microOn ? exitMicro() : enterMicro(); document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); };
  $('microExit').onclick = () => exitMicro();
  $('btnTitrationMovie').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); storyStart('titration'); };
  $('btnPrepMovie').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); storyStart('prep'); };
  $('btnLens').onclick = () => {
    X.manualLens = !X.manualLens;
    showLens(X.manualLens);
    X.ctx.toast(X.manualLens ? '读数放大镜已开启' : '读数放大镜已关闭');
    document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on'));
  };
  $('introMovie').onclick = () => { hideIntro(); setTimeout(() => storyStart('titration'), 320); };
  $('storyPlay').onclick = () => {
    if (!X.story) return;
    X.storyPaused = !X.storyPaused;
    $('storyPlay').textContent = X.storyPaused ? '播放' : '暂停';
    X.storyLast = performance.now();
  };
  $('storyPrev').onclick = () => { if (X.story) storyEnter(Math.max(0, X.storyBeat - 1)); };
  $('storyNext').onclick = () => {
    if (!X.story) return;
    if (X.storyBeat < X.story.beats.length - 1) storyEnter(X.storyBeat + 1); else storyFinish();
  };
  $('storyClose').onclick = () => storyFinish();
  $('storyVertical').onclick = () => { if (X.story) setVertical(!X.vertical); };
  $('btnInspect').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); startInspect(); };
  $('btnCalibrate').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); startCalibration(); };
  $('btnTitGate').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); openTitGate(); };
  $('btnCurveBig').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); openCurveBig(); };
  $('btnCurveBig2').onclick = () => openCurveBig();
  $('btnBoard').onclick = () => { document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on')); focusBoard(); };
  $('chart').onclick = (e) => {
    // 普通点击：直接进曲线大屏并做五点分析；按住 Shift 才是加标记点
    if (!e.shiftKey) {
      openCurveBig();
      setTimeout(() => { try { applyFive(); } catch (_) {} }, 90);
      X.ctx.toast('曲线分析：已标出五点；按住 Shift 点击可在小图上加点');
      return;
    }
    const cv = $('chart'), r = cv.getBoundingClientRect(), S = X.ctx.S;
    const w = cv.width, h = cv.height;
    const x = (e.clientX - r.left) * w / r.width, y = (e.clientY - r.top) * h / r.height;
    const V = clamp((x - 34) / (w - 48) * 50, 0, 50);
    if (!isCurveComplete() && V > S.V + 0.25) { X.ctx.toast('曲线尚未滴到 ' + V.toFixed(1) + ' mL'); return; }
    const pH = X.ctx.phFull(V);
    const idx = (S.chartMarks || []).findIndex((m) => Math.abs(m.V - V) < 1.2);
    if (idx >= 0) { S.chartMarks.splice(idx, 1); X.ctx.toast('已取消标记点'); }
    else { S.chartMarks.push({ V, pH }); X.ctx.toast('标记点：V ' + V.toFixed(2) + ' mL · pH ' + pH.toFixed(2)); }
    X.ctx.updateHUD();
  };
  $('insPrev').onclick = () => inspectFocus(X.inspectIdx - 1);
  makeDraggable($('readLens'), $('readLens').querySelector('.rlh'));
  makeDraggable($('microPop'), $('microPop').querySelector('.mh'));
  // 微观小窗：点一下直接进 3D 微观；⤢ 放大 / 复原
  const mpEl = $('microPop'), mpCv = $('microCv');
  const mpBig = $('mpBig'), mpClose = $('mpClose');
  if (mpClose) mpClose.onclick = (e) => { e.stopPropagation(); X.microPopClosed = true; mpEl.classList.remove('on'); };
  if (mpBig) mpBig.onclick = (e) => {
    e.stopPropagation();
    const big = mpEl.classList.toggle('big');
    if (mpCv) { mpCv.width = big ? 780 : 480; mpCv.height = big ? 460 : 260; }
    mpBig.textContent = big ? '⤡' : '⤢';
    mpBig.title = big ? '复原小窗' : '放大窗口（再点复原）';
    drawMicroPop();
  };
  if (mpEl) {
    mpEl.title = '点一下进入 3D 微观视图';
    mpEl.addEventListener('click', (e) => {
      if (e.target.closest('.mh')) return;      // 标题栏留给拖动 / 按钮
      enterMicro();
    });
  }
  // 读数小窗：左键开曲线分析，右键开「读数误差分析」（视差读数训练）
  const rlEl = $('readLens');
  if (rlEl) {
    rlEl.title = '左键：读数误差分析（可视化）　右键：滴定曲线大屏';
    rlEl.style.cursor = 'pointer';
    rlEl.addEventListener('click', (e) => {
      if (e.target.closest('.rlh')) return;
      // 左键：读数误差分析的可视化界面（视差读数训练）；打不开就退回落窗卡片
      try { openWS('plugins', 'reading'); } catch (_) {}
      setTimeout(() => {
        const wsOn = $('workspace') && $('workspace').classList.contains('on');
        if (!wsOn) openReadError(e.clientX, e.clientY);
      }, 120);
    });
    rlEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openCurveBig();
    });
  }
  // 称量时的近景 / 远景切换（卡片上的两颗按钮）
  const wzBox = $('weighHUD');
  if (wzBox) {
    wzBox.querySelectorAll('[data-wz]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        focusBalance(b.dataset.wz);
        wzBox.querySelectorAll('[data-wz]').forEach((x) => x.classList.toggle('on', x === b));
      };
    });
  }
  // —— 布局互换：曲线卡移出右栏放到左侧，微观卡与滴定控制进入右栏 ——
  (function layoutSwap() {
    const pane = document.querySelector('#right .pane');
    const mp = $('microPop'), tp = $('titpanel'), chart = $('chart'), note = $('chartNote');
    if (pane && mp) { mp.classList.add('inline'); pane.insertBefore(mp, pane.firstChild); }
    if (chart && !$('curveCard')) {
      const card = document.createElement('div'); card.id = 'curveCard';
      const h = document.createElement('div'); h.className = 'cc-h';
      h.innerHTML = '<b>滴定曲线</b><span>V / mL · pH</span>';
      card.appendChild(h); card.appendChild(chart);
      if (note) { note.className = 'cc-n'; card.appendChild(note); }
      document.body.appendChild(card);
      card.classList.add('awaiting');
      /* cc-open-sync：弹框只在开始滴定后出现，避免巡游时挡住烧杯 */
      window.__syncCurveCard = (on) => { card.classList.toggle('open', !!on); };
    }
    if (pane && tp) { tp.classList.add('inline'); const tools = pane.querySelector('.qtools'); if (tools) pane.insertBefore(tp, tools); else pane.appendChild(tp); }
    const st = $('titStart'), pa = $('titPause');
    if (st) st.onclick = () => {
      const S = X.ctx.S;
      if (!S.titrating && S.titRate <= 0) {
        X.ctx.startTitration(false);
        try { X.ctx.stopcockShot(); } catch (_) {}
        setTimeout(() => { try { X.ctx.focusItem(X.ctx.roots.beaker, 0.85); } catch (_) {} }, 1400);
        X.ctx.toast('开始滴定：活塞已打开，液滴开始下落');
      } else {
        S.titrating = !S.titrating;
        if (!S.titrating) { try { X.ctx.stopcockShot(); } catch (_) {} }
        X.ctx.toast(S.titrating ? '滴定继续' : '已停止滴定：活塞关小');
      }
      syncTitBtns();
    };
    if (pa) pa.onclick = () => { const S = X.ctx.S; if (!S.titrating) return; S.titrating = false; X.ctx.toast('已暂停滴定'); syncTitBtns(); };
    setInterval(syncTitBtns, 450);
    setInterval(() => { const S = X.ctx.S; if (window.__syncCurveCard) window.__syncCurveCard(S.titrating || S.V > 0.02); }, 350);
    setInterval(() => { try { drawMicroPop(); } catch (_) {} }, 900);
  })();
  // 右栏的小曲线：点一下就是曲线大屏
  const chartCv = $('chart');
  if (chartCv) { chartCv.style.cursor = 'zoom-in'; chartCv.title = '点击打开曲线大屏'; chartCv.onclick = () => openCurveBig(); }
  $('insNext').onclick = () => inspectFocus(X.inspectIdx + 1);
  $('insDone').onclick = () => {
    const n = Object.keys(X.inspectVisited).length, total = inspectList().length;
    closeInspect(); X.ctx.S.inspected = n;
    if (X.ctx.S.step === 1 && !X.ctx.S.done[1]) X.ctx.markStep(1);
    X.ctx.toast(`检查完成：${n} / ${total} 件已查看`);
  };
  $('cbClose').onclick = () => closeCurveBig();
  if ($('titDrops')) { X.ctx.S.dropRate = +$('titDrops').value || 6; $('titDrops').oninput = (e) => { X.ctx.S.dropRate = +e.target.value; $('titDropsTxt').textContent = e.target.value + ' 滴/秒'; }; }
  if ($('titPause')) $('titPause').onclick = () => { const S = X.ctx.S; if (!S.titrating && S.titRate <= 0) { X.ctx.toast('先拖动滑杆开旋塞，再暂停/继续'); return; } S.titrating = !S.titrating; $('titPause').textContent = S.titrating ? '暂停' : '继续'; X.ctx.toast(S.titrating ? '滴定继续' : '已暂停滴定'); };
  if ($('cbFive')) $('cbFive').onclick = () => applyFive();
  if ($('btnFiveMark')) $('btnFiveMark').onclick = () => {
    if (Date.now() - (X._fmT || 0) < 320) return;   // 防止同一次点击被派发两次
    X._fmT = Date.now();
    document.querySelectorAll('.pop.on').forEach((p) => p.classList.remove('on'));
    // 大屏打开时本来就会现算并标出五点；已经开着就当作「再点一次取消/重标」
    if (!X.bigOpen) { openCurveBig(); X.ctx.toast('已按当前参数标出五点：起点 / 半反应点 / 中性点 / 中和点 / 过量点'); }
    else applyFive();
  };
  // 曲线大屏：窗口 ↔ 全屏，窗口模式可拖着走
  makeDraggable($('curveBig'), $('curveBig').querySelector('.cbh'), () => $('curveBig').classList.contains('win'));
  $('cbWin').onclick = () => {
    const el = $('curveBig');
    const win = el.classList.toggle('win');
    $('cbWin').textContent = win ? '最大化' : '窗口';
    if (win) {
      el.style.left = Math.round(Math.max(8, (innerWidth - 760) / 2)) + 'px';
      el.style.top = Math.round(Math.max(8, (innerHeight - 500) / 2)) + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    } else { el.style.left = ''; el.style.top = ''; }
    setTimeout(() => { try { drawBigCurve(); } catch (_) {} }, 60);
  };
  $('cbClear').onclick = () => { X.bigMarkers = []; renderBigMarkers(); drawBigCurve(); };
  $('cbTheory').onclick = () => {
    X.forceFull = !X.forceFull; X.ctx.S.forceFull = X.forceFull;
    syncCurveButton();
    drawBigCurve(); X.ctx.updateHUD();
    X.ctx.toast(X.forceFull ? '已显示完整理论曲线（实测段仍加粗）' : '已回到随滴定生成的实测曲线');
  };
  $('cbFull').onclick = () => { const el = $('curveBig'); if (!document.fullscreenElement) el.requestFullscreen && el.requestFullscreen().catch(() => {}); else document.exitFullscreen().catch(() => {}); };
  $('cbCanvas').onclick = (e) => {
    const cv = $('cbCanvas'), r = cv.getBoundingClientRect(), m = X.bigMap; if (!m) return;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const V = clamp((x - m.L) / (m.R - m.L) * 50, 0, 50);
    const pH = X.ctx.phFull(V);
    const idx = X.bigMarkers.findIndex((m) => Math.abs(m.V - V) < 1.2);
    if (idx >= 0) X.bigMarkers.splice(idx, 1); else X.bigMarkers.push({ V, pH, note: '' });
    renderBigMarkers(); drawBigCurve();
    const inputs = document.querySelectorAll('#cbList input'); if (inputs.length) inputs[inputs.length - 1].focus();
  };

  /* ---- 学理：按导航一步一步呈现「问题 → 讲解」 ---- */
  function learnStepify() {
    if (!document.getElementById('workspace').classList.contains('on')) return;
    if ((X.ws || '') !== 'learn') return;
    const card = document.querySelector('#wsBody .gdcard');
    if (!card || card.dataset.stepped === '1') return;
    const order = ['.gdobj', '.gdq', '.gda', '.gde', '.gdmiss', '.gdcheck'];
    const parts = order.map((s) => card.querySelector(s)).filter(Boolean);
    if (parts.length < 3) return;
    card.dataset.stepped = '1';
    parts.forEach((el) => el.classList.add('gstep'));
    const btn = document.createElement('button');
    btn.className = 'gstepBtn';
    card.appendChild(btn);
    let idx = 1;                       // 先只给「问题」，点一下才给「解释」
    const paint = () => {
      parts.forEach((el, i) => el.classList.toggle('on', i <= idx));
      const last = idx >= parts.length - 1;
      btn.textContent = last ? '下一节 ▸' : '继续 ▸ 看讲解';
      btn.classList.toggle('next', last);
      const box = card.closest('.gd'); if (box) box.scrollTop = 0;
    };
    btn.onclick = () => {
      if (idx < parts.length - 1) { idx++; paint(); return; }
      const all = [...document.querySelectorAll('.gdnav button')];
      const k = all.findIndex((b) => b.classList.contains('on'));
      if (k >= 0 && k < all.length - 1) all[k + 1].click();
    };
    paint();
  }
  setInterval(learnStepify, 500);

  /* ---- 创客展示：手机互联直播窗口 ---- */
  (function phoneCast() {
    const box = $('phoneCast'), cv = $('pcCv'), msg = $('pcMsg'), dot = $('pcDot');
    if (!box || !cv) return;
    const g = cv.getContext('2d');
    let on = false, t0 = 0, raf = 0, stream = null;
    const draw = () => {
      if (!on) return;
      const w = cv.width, h = cv.height;
      g.fillStyle = '#04121a'; g.fillRect(0, 0, w, h);
      // 模拟手机画面：暖色实验台 + 扫线 + 时间码
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0b2430'); grd.addColorStop(1, '#061820');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(99,245,223,.10)';
      for (let i = 0; i < 5; i++) { const y = (Date.now() / 22 + i * 78) % h; g.fillRect(0, y, w, 2); }
      g.strokeStyle = 'rgba(99,245,223,.35)'; g.lineWidth = 2;
      g.strokeRect(26, 22, w - 52, h - 44);
      g.fillStyle = 'rgba(160,240,230,.85)'; g.font = 'bold 22px monospace'; g.textAlign = 'center';
      g.fillText('LIVE · 实验操作', w / 2, h / 2 - 8);
      g.font = '15px monospace'; g.fillStyle = 'rgba(150,210,220,.7)';
      g.fillText(new Date().toLocaleTimeString('zh-CN'), w / 2, h / 2 + 22);
      g.fillStyle = '#ff6b5a'; g.beginPath(); g.arc(44, 42, 6, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,140,120,.95)'; g.font = '13px monospace'; g.textAlign = 'left';
      g.fillText('REC', 56, 47);
      raf = requestAnimationFrame(draw);
    };
    const connect = () => {
      if (on) { on = false; cancelAnimationFrame(raf); dot.classList.remove('ok'); msg.textContent = '已断开 · 点击画面重新连接'; return; }
      on = true; t0 = Date.now(); dot.classList.add('ok');
      msg.textContent = '已连接：手机摄像头 · 640×360 · 可拖动标题栏，⛶ 全屏';
      const url = window.__PHONE_STREAM_URL__;
      if (url && !stream) { stream = document.createElement('video'); stream.src = url; stream.autoplay = true; stream.muted = true; stream.playsInline = true; stream.style.cssText = 'width:100%;height:100%;object-fit:cover'; cv.style.display = 'none'; cv.parentNode.insertBefore(stream, cv); }
      if (!stream) draw();
    };
    cv.onclick = connect;
    $('pcClose').onclick = (ev) => { ev.stopPropagation(); box.classList.remove('on', 'big'); };
    $('pcFull').onclick = (ev) => { ev.stopPropagation(); box.classList.toggle('big'); };
    // 拖动
    const head = box.querySelector('.ph');
    let drag = null;
    head.addEventListener('pointerdown', (ev) => {
      if (ev.target.tagName === 'BUTTON') return;
      const r = box.getBoundingClientRect();
      drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top };
      box.style.right = 'auto'; box.style.bottom = 'auto';
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px';
      head.setPointerCapture(ev.pointerId);
    });
    head.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      box.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - drag.dx)) + 'px';
      box.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - drag.dy)) + 'px';
    });
    head.addEventListener('pointerup', () => { drag = null; });
    X.phoneCastOpen = () => { box.classList.add('on'); };
  })();


  (function castCfg() {
    const box = $('phoneCast'), cfg = $('pcCfgBox'), inp = $('pcUrl'), msg = $('pcMsg');
    if (!box || !cfg) return;
    $('pcCfg').onclick = (ev) => { ev.stopPropagation(); cfg.classList.toggle('on'); };
    $('pcSetClose').onclick = (ev) => { ev.stopPropagation(); cfg.classList.remove('on'); };
    $('pcApply').onclick = (ev) => {
      ev.stopPropagation();
      const u = (inp.value || '').trim();
      const v = box.querySelector('video'); if (v) v.remove();
      X.ctx.__phoneStream = u;
      if (!u) { msg.textContent = '已清空地址：回到本地模拟画面'; return; }
      if (/^(\d+|device:)/i.test(u)) {
        navigator.mediaDevices && navigator.mediaDevices.getUserMedia({ video: true }).then((st) => {
          const v2 = document.createElement('video'); v2.autoplay = true; v2.muted = true; v2.playsInline = true;
          v2.srcObject = st; v2.style.cssText = 'width:100%;height:100%;object-fit:cover';
          const cvv = box.querySelector('#pcCv'); if (cvv) cvv.style.display = 'none';
          box.querySelector('.pv').appendChild(v2);
          msg.textContent = '已连接：本机 / 电脑 USB 摄像头';
        }).catch((err) => { msg.textContent = '取摄像头失败：' + err.message; });
        return;
      }
      const v2 = document.createElement('video'); v2.src = u; v2.autoplay = true; v2.muted = true; v2.playsInline = true;
      v2.style.cssText = 'width:100%;height:100%;object-fit:cover';
      v2.onerror = () => { msg.textContent = '该地址无法播放（需要 MJPEG/HLS 或浏览器可直接解的流）'; };
      const cvv = box.querySelector('#pcCv'); if (cvv) cvv.style.display = 'none';
      box.querySelector('.pv').appendChild(v2);
      msg.textContent = '已连接：' + u;
      cfg.classList.remove('on');
    };
  })();
  // 拆解 / VR 功能下线：相关按钮统一隐藏
  setTimeout(() => {
    document.querySelectorAll('button').forEach((b) => {
      const tx = (b.textContent || '').trim();
      if (/^拆解|拆分|爆炸|分解此器材|explode/i.test(tx)) b.style.display = 'none';
    });
    const v = document.querySelector('#btnVR'); if (v) v.style.display = 'none';
    const vrNote = document.querySelector('#vrNote'); if (vrNote) vrNote.style.display = 'none';
  }, 600);

  /* 实验台二级页签：3D 演示 / 创客展示
     创客展示直接内嵌「数字化实验平台（创客版）」的单曲线模式，底层逻辑原样保留 */
  {
    const tabs = $('labTabs'), mv = $('makerView'), fr = $('makerFrame'), ld = $('makerLoading');
    const setMode = (m) => {
      if (!tabs || !mv) return;
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.lab === m));
      mv.classList.toggle('on', m === 'maker');
      if (m === 'maker' && X.phoneCastOpen) X.phoneCastOpen();
      if (m !== 'maker' || !fr || fr.dataset.ready) return;
      const b64 = window.__CREATOR_B64__ || '';
      if (!b64) { if (ld) ld.textContent = '未找到创客平台文件'; return; }
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        let html = new TextDecoder('utf-8').decode(bytes);
        // 载入即切到单曲线 XY，并把模式选择器收起来
        html = html.replace('</body>', '<script>window.addEventListener("load",function(){try{var s=document.getElementById("curveModeSelect");if(s&&s.value!=="xy"){s.value="xy";s.dispatchEvent(new Event("change"));}var w=s&&s.parentElement;if(w)w.style.display="none";}catch(e){} try{ // 去掉「品如金石 · 质若兰心」这行副标题 document.querySelectorAll("div,p,span,h1,h2,em").forEach(function(el){ if(el.children.length===0 && (el.textContent||"").trim().indexOf("品如金石")>=0) el.style.display="none"; }); // 移除「多曲线」「分组实验」两块入口 document.querySelectorAll("button").forEach(function(b){ var t=(b.textContent||"").replace(/\s+/g,""); if(t==="多曲线"||t.indexOf("分组实验")>=0&&t.length<8) b.style.display="none"; }); // 未连接板子时亮红灯 setInterval(function(){ var hit=null; document.querySelectorAll("*").forEach(function(el){ if(hit||el.children.length) return; var t=(el.textContent||"").trim(); if(t==="未连接"||t==="已连接") hit=el; }); if(!hit) return; var chip=hit.closest("button,div"); if(!chip) return; var off=/未连接/.test(hit.textContent); chip.style.color = off ? "#ff5b4a" : ""; chip.style.borderColor = off ? "rgba(255,91,74,.65)" : ""; chip.style.boxShadow = off ? "0 0 10px rgba(255,91,74,.35)" : ""; chip.title = off ? "未连接到实验板：请检查供电与串口/MQTT" : "已连接"; }, 1200); }catch(e){}<' + '/script></body>');
        // 用 srcdoc 而不是 blob URL：本地 file:// 打开时 blob 是 null 源，浏览器会拒绝加载
        fr.srcdoc = html;
        fr.dataset.ready = '1';
        if (ld) ld.style.display = 'none';
      } catch (err) { if (ld) ld.textContent = '创客平台载入失败：' + err.message; }
    };
    if (tabs) tabs.querySelectorAll('button').forEach((b) => b.onclick = () => setMode(b.dataset.lab));
  }
  document.querySelectorAll('[data-qp]').forEach((b) => b.onclick = () => openWS('plugins', b.dataset.qp));
  window.__openTitGate = openTitGate;
  const mob = (id) => { const p = $(id); p.classList.remove('collapsed'); p.classList.toggle('mobile-open'); document.body.classList.toggle('mob-panel', $('left').classList.contains('mobile-open') || $('right').classList.contains('mobile-open')); $('btnMFlow').classList.toggle('on', $('left').classList.contains('mobile-open')); $('btnMData').classList.toggle('on', $('right').classList.contains('mobile-open')); };
  $('btnMFlow').onclick = () => { $('right').classList.remove('mobile-open'); mob('left'); };
  $('btnMData').onclick = () => { $('left').classList.remove('mobile-open'); mob('right'); };

  // plugin dock
  const dock = $('pluginDock');
  dock.innerHTML = '';
  PLUGINS.forEach((p) => {
    const b = el('button', 'pdock', icon(p.icon));
    b.dataset.tip = p.name;
    b.classList.toggle('off', !X.enabled[p.id]);
    b.onclick = () => {
      if (!X.enabled[p.id]) { ctx.toast('插件「' + p.name + '」已关闭，可在插件中心重新启用'); return; }
      openWS('plugins', p.id);
    };
    dock.appendChild(b);
  });

  // keyboard
  addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'Escape') {
      if (X.bigOpen) closeCurveBig();
      else if (X.story) storyFinish();
      else if (X.inspectOn) closeInspect();
      else if (X.touring) endTour(true);
      else if ($('workspace').classList.contains('on')) closeWS();
      else if ($('modal').classList.contains('on')) $('modal').classList.remove('on');
      else if (X.shot) goShot(0, 1.2);
      return;
    }
    if (e.key === '0') { goShot(0, 1.5); return; }
    if (e.key === 'f' || e.key === 'F') { toggleImmersive(); return; }
    if (e.code === 'Space') { e.preventDefault(); ctx.S.paused = !ctx.S.paused; ctx.toast(ctx.S.paused ? '已暂停（空格继续）' : '继续实验'); return; }
    if (e.key === 'c' || e.key === 'C') { $('btnShots').click(); return; }
    if (e.key === 't' || e.key === 'T') { startTour(); return; }
    if (e.key === 'p' || e.key === 'P') { storyStart('titration'); return; }
    if (e.key === 'o' || e.key === 'O') { storyStart('prep'); return; }
    if (e.key === 'q' || e.key === 'Q') { setQuality({ cinema: 'balanced', balanced: 'speed', speed: 'cinema' }[X.quality]); return; }
    if (/^[1-8]$/.test(e.key)) { goShot(+e.key - 1, 1.5); }
  });

  // 视口尺寸变化 / 面板开合：重新取景（用户手动转过视角就不动）
  let rfT = 0;
  addEventListener('resize', () => { clearTimeout(rfT); rfT = setTimeout(() => reframe(0.6), 220); });

  // 拖拽视角时停止入场自转
  ctx.canvas.addEventListener('pointerdown', () => { X.introAuto = false; });
  // 3D 按键：先于拖拽/选择、先于药片点击
  ctx.canvas.addEventListener('pointerdown', (e) => {
    const hit = ctx.pick(e.clientX, e.clientY);
    const act = controlAction(hit);
    if (act && hit && hit.root) {
      e.stopImmediatePropagation(); e.preventDefault();
      showCtrlTip(null);
      doDeviceAction(hit.root.userData.assetId, act);
    }
  }, true);
  ctx.canvas.addEventListener('pointermove', (e) => {
    if (e.buttons) { showCtrlTip(null); return; }
    const now = performance.now();
    if (now - (X.lastCtrlHover || 0) < 90) return;
    X.lastCtrlHover = now;
    const hit = ctx.pick(e.clientX, e.clientY);
    const act = controlAction(hit);
    showCtrlTip(act ? CONTROL_LABEL[act] : null, e.clientX, e.clientY);
  });
  ctx.canvas.addEventListener('pointerleave', () => showCtrlTip(null));

  // 药片点击（capture，优先于场景拖拽）
  ctx.canvas.addEventListener('pointerdown', (e) => {
    const p = pillAt(e.clientX, e.clientY);
    if (p) {
      e.stopImmediatePropagation(); e.preventDefault();
      selectDrug(p.userData.drug);
      goShot(6, 1.2);
    }
  }, true);
  ctx.canvas.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - X.lastPillHover < 110) return;
    X.lastPillHover = now;
    const p = pillAt(e.clientX, e.clientY);
    showPillTip(p, e.clientX, e.clientY);
    if (p) ctx.canvas.style.cursor = 'pointer';
  });
  ctx.canvas.addEventListener('pointerleave', () => showPillTip(null));

  // 步骤 UI 同步（按钮/标题）
  $('sopCountMini').textContent = '0 / 11';
}

function showPillTip(p, x, y) {
  if (!X.pillTip) {
    X.pillTip = el('div', '', '');
    X.pillTip.style.cssText = 'position:fixed;z-index:65;pointer-events:none;padding:7px 10px;border-radius:8px;background:rgba(4,16,22,.94);border:1px solid rgba(99,245,223,.35);color:#dff8ff;font:10.5px var(--sans);box-shadow:0 10px 30px rgba(0,0,0,.5);opacity:0;transition:opacity .15s;white-space:nowrap';
    document.body.appendChild(X.pillTip);
  }
  if (!p) { X.pillTip.style.opacity = '0'; return; }
  const d = DRUGS[p.userData.drug];
  X.pillTip.innerHTML = `<b style="color:var(--cyan)">${d.name}</b>　${d.short} · 理论容量 <b style="color:var(--amber)">${theoCapacity(d).toFixed(2)}</b> mmol/g`;
  X.pillTip.style.left = (x + 14) + 'px';
  X.pillTip.style.top = (y + 14) + 'px';
  X.pillTip.style.opacity = '1';
}

function icon(name) {
  const p = {
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
    warn: '<path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17.2v.2"/>',
    rows: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    down: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 20h16"/>',
    drop: '<path d="M12 2.5S5.5 9.6 5.5 14a6.5 6.5 0 0 0 13 0C18.5 9.6 12 2.5 12 2.5z"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M17 9h4M3 15h4M17 15h4"/>'
  }[name] || '';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${p}</svg>`;
}

/* ============================================================
   Workspace 抽屉
   ============================================================ */
function refreshWS() {
  if (!X.ws) return;
  const def = buildWorkspace(API, X.ws, X.wsTab);
  $('wsTitle').textContent = def.title;
  $('wsSub').textContent = def.sub;
  const tabs = $('wsTabs');
  tabs.innerHTML = '';
  (def.tabs || []).forEach((t) => {
    const b = el('button', t.id === X.wsTab ? 'on' : '', t.name);
    b.onclick = () => openWS(X.ws, t.id);
    tabs.appendChild(b);
  });
  $('wsBody').innerHTML = def.html;
  def.mount && def.mount($('wsBody'));
  X.wsRefresh = def.refresh || null;
  const nav = $('mainNav');
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.ws === X.ws));
}

function openWS(id, tab) {
  if (id === 'lab') return closeWS();
  closeInspect();
  if (id === 'plugins' && tab && X.enabled[tab] === false) {
    X.ctx.toast('该插件已关闭，请在插件中心重新启用');
    tab = null;
  }
  X.ws = id;
  X.wsTab = tab ? tab : (id === 'learn' ? 'guided' : (id === X.ws ? X.wsTab : null));
  const def = buildWorkspace(API, id, X.wsTab);
  X.wsTab = def.tab || null;
  $('workspace').classList.add('on');
  refreshWS();
  if (id === 'plugins' && tab) openPlugin(tab);
}

function closeWS() {
  X.ws = null; X.wsRefresh = null;
  $('workspace').classList.remove('on');
  const nav = $('mainNav');
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.ws === 'lab'));
}

/* 由 workspaces.js 调用 */
function openPlugin(id) {
  X.plugin = id;
  document.querySelectorAll('.plug-nav button').forEach((b) => b.classList.toggle('on', b.dataset.plug === id));
  const stage = $('wsBody').querySelector('.plug-stage');
  if (stage) renderPluginStage(stage, id);
}
function renderPluginStage(stage, id) {
  const def = buildPlugin(API, id);
  stage.innerHTML = `<h3>${def.name}</h3><div class="psub">${def.tag}</div>` + def.html;
  def.mount && def.mount(stage);
}

/* ============================================================
   启动
   ============================================================ */
export function initExtras(ctx) {
  if (X.inited) return;
  X.ctx = ctx; X.S = ctx.S; X.inited = true;
  X.home = {
    beaker: ctx.roots.beaker ? ctx.roots.beaker.position.clone() : null,
    electrode: ctx.roots.ph_electrode ? ctx.roots.ph_electrode.position.clone() : null
  };
  X.enabled = JSON.parse(store('plugins') || '{}');
  PLUGINS.forEach((p) => { if (X.enabled[p.id] === undefined) X.enabled[p.id] = true; });

  initRender(ctx);
  upgradeRoom(ctx);
  initWhiteboard(ctx);
  initLiquidSurface(ctx);
  addContactShadows(ctx);
  addLightCone(ctx);
  addDust(ctx);
  buildIons(ctx);
  initUI(ctx);
  loadPills(ctx);

  const intro = $('intro');
  $('introTour').onclick = () => { hideIntro(); setTimeout(startTour, 420); };
  $('introStart').addEventListener('click', () => {
    if (!X.principleDone) { hideIntro(); X.started = false; openWS('learn', 'guided'); ctx.toast('先完成原理学习，再开始实验操作'); return; }
    X.started = true; hideIntro(); setTimeout(() => goShot(0, 1.6), 200);
  });
  $('introExplore').addEventListener('click', () => { X.started = true; hideIntro(); });
  $('introVR').addEventListener('click', () => hideIntro());

  // 开发/验收参数
  const qs = new URLSearchParams(location.search);
  if (qs.get('skip') === '1' || qs.get('entered') === '1') { hideIntro(); X.started = true; X.principleDone = true; }
  if (qs.get('shot')) setTimeout(() => goShot(clamp(+qs.get('shot'), 0, 7), 0.8), 800);
  // 首屏排版稳定（面板入场动画结束）后再校对一次取景：多校几次，已经对上就直接跳过
  [1200, 1900, 2700, 3800].forEach((ms) => setTimeout(() => { if (X.started) reframe(0.8); }, ms));
  if (qs.get('ws')) setTimeout(() => openWS(qs.get('ws'), qs.get('tab')), 900);

  // 初始镜头：入场更宽，进入实验台时推近
  {
    const s0 = SHOTS[0];
    const pos = X.started ? s0.pos : [1.52, 1.92, 2.52];
    const sph = sphericalOf(pos, s0.target);
    ctx.camState.theta = sph.theta; ctx.camState.phi = sph.phi; ctx.camState.radius = sph.r;
    ctx.camState.target.set(s0.target[0], s0.target[1], s0.target[2]);
    ctx.camera.fov = X.started ? s0.fov : 42; ctx.camera.updateProjectionMatrix();
  }
  renderDeviceActions();
  window.SUPERLAB = { X, API, goShot, startTour, endTour, setQuality, selectDrug, openWS, closeWS, openPlugin, enterMicro, exitMicro, storyStart, storyFinish, storyEnter, doDeviceAction, focusBalance, focusBuretteScale, startCalibration, openTitGate, openCurveBig, startInspect, showTriView, focusBoard, reframe, shotPose };
  updateExtras(0);
}

let lastStep = -1, lastDone = -1;
export function updateExtras(dt) {
  if (!X.inited) return;
  const ctx = X.ctx, S = ctx.S, now = performance.now();

  if (S.selected !== X.lastSel) { X.lastSel = S.selected; renderDeviceActions(); }
  if (Math.abs(S.weight - (X.lastW ?? 0)) > 1e-5) {
    X.lastW = S.weight;
    showWeighHUD(Math.abs(S.weight - (S.targetMass || .8)) < 1e-4 ? 'STABLE' : 'MEASURING');
  }
  storyTick(now);
  if (X.whiteboard && now - X.wbT > 320) { X.wbT = now; drawWhiteboard(); }
  const triWanted = !X.story && S.assayChosen && (S.titrating || S.step >= 7 || S.V > 0);
  if (triWanted !== X.triOn) showTriView(triWanted);
  if (X.triOn && now - (X.triT || 0) > 120) { X.triT = now; drawTri(); }
  if (X.bigOpen && now - (X.bigT || 0) > 140) { X.bigT = now; drawBigCurve(); }
  if (S.titrating && $('weighHUD')) $('weighHUD').classList.remove('on');
  if (!X.story && S.indicatorAdded && ctx.devices.beakerLiquid && ctx.devices.beakerLiquid.visible) {
    const c = indicatorColor(S.pH, S.indicator);
    ctx.devices.beakerLiquid.material.color.set('#' + c.hex);
    ctx.devices.beakerLiquid.material.opacity = .52;
    ctx.devices.beakerLiquid.material.transmission = 0;
  }
  if (!S.titrating) X.titCineDone = false;
  if (!X.story && S.titrating && !X.titCine && !X.titCineDone) {
    X.titCine = true; X.titCineDone = true;
    cutCam([0.52, 1.13, 0.36], [0.335, 1.10, 0.068], 22);
    ctx.toast('开旋塞特写：液滴从尖嘴落下');
    X.titCineTimers = [
      setTimeout(() => { if (X.S.titrating) cutCam([0.335, 1.26, 0.30], [0.335, 0.985, 0.060], 26); }, 900),
      setTimeout(() => { if (X.S.titrating) cutCam([0.335, 1.18, 0.55], [0.335, 0.97, 0.060], 30); }, 2200),
      setTimeout(() => { X.titCine = false; }, 4200)
    ];
  }

  if (!X.story && (S.step === 8 || S.step === 9) && S.V > 0 && !X.lensOn) showLens(true);
  if (!X.story && S.step >= 10 && X.lensOn && !X.manualLens) showLens(false);
  if (X.lensOn && now - (X.lensT || 0) > 120) { X.lensT = now; updateLens(); }
  updateStream();
  if (X.surface && ctx.devices.beakerLiquid) {
    const liq = ctx.devices.beakerLiquid;
    X.surface.visible = liq.visible;
    X.surface.position.y = liq.position.y + liq.scale.y / 2 + .003;
    X.surface.material.color.copy(liq.material.color).lerp(new THREE.Color(0xffffff), .12);
    X.surface.material.opacity = .32;
  }
  if (S.stir) {
    const bar = ctx.roots.stirrer && ctx.roots.stirrer.getObjectByName('stirrer.bar');
    if (bar) bar.rotation.y += dt * 9;
    if (ctx.devices.bubbles) ctx.devices.bubbles.visible = true;
  }

  // FPS
  X.frames++;
  if (now - X.fpsT > 700) {
    X.fps = Math.round(X.frames * 1000 / (now - X.fpsT));
    X.frames = 0; X.fpsT = now;
    if ($('fps')) $('fps').textContent = X.fps + ' FPS';
    if ($('fpsLine')) $('fpsLine').textContent = 'FPS ' + X.fps + ' · ' + (X.quality === 'cinema' ? '电影级' : X.quality === 'balanced' ? '均衡' : '极速');
    if (!X.explicitQ && X.quality !== 'speed' && X.fps < 24) { X.lowT = (X.lowT || 0) + 1; } else X.lowT = 0;
    if (X.lowT >= 3) {
      X.lowT = 0;
      const next = X.quality === 'cinema' ? 'balanced' : 'speed';
      setQuality(next, true);
      ctx.toast('帧率偏低，已自动降到「' + (next === 'balanced' ? '均衡' : '极速') + '」；按 Q 可切回');
    }
  }

  // 入场自转
  if (!X.started && X.introAuto && !S.paused) {
    ctx.camState.theta += dt * 0.020;
  }

  // 浮尘
  if (X.dust && !S.paused) {    const arr = X.dust.geometry.attributes.position.array;
    for (let i = 0; i < X.dustData.length; i++) {
      const d = X.dustData[i];
      d.y += dt * 0.012 * d.s;
      if (d.y > 2.9) d.y = 0.95;
      arr[i * 3] = d.x + Math.sin(S.t * 0.22 + d.p) * 0.05;
      arr[i * 3 + 1] = d.y;
      arr[i * 3 + 2] = d.z + Math.cos(S.t * 0.18 + d.p) * 0.04;
    }
    X.dust.geometry.attributes.position.needsUpdate = true;
  }
  updateIons(dt);

  // 步骤状态
  const doneN = Object.keys(S.done).length;
  if (S.step !== lastStep || doneN !== lastDone) {
    lastStep = S.step; lastDone = doneN;
    if ($('stepNum')) $('stepNum').textContent = String(S.step + 1).padStart(2, '0');
    if ($('sopCountMini')) $('sopCountMini').textContent = doneN + ' / 11';
  }
  if ($('abMode')) $('abMode').textContent = ({ guide: 'GUIDED', practice: 'PRACTICE', exam: 'EXAM', free: 'FREE' })[S.mode] || 'GUIDED';

  // 采样滴定历史
  if (S.V > 0 && Math.abs(S.V - X.lastV) > 0.02 && now - X.lastSample > 700) {
    X.lastSample = now; X.lastV = S.V;
    X.hist.push({ t: new Date(), V: +S.V.toFixed(2), pH: +S.pH.toFixed(2), T: +S.temp.toFixed(1) });
    if (X.hist.length > 400) X.hist.shift();
  }

  // 工作台实时刷新
  if (X.ws && X.wsRefresh && now - X.lastRefresh > 420) { X.lastRefresh = now; try { X.wsRefresh(); } catch (e) { } }

  // 巡游进度
  if (X.touring) {
    const pr = clamp((now - X.tourStart) / (X.tourTotal * 1000), 0, 1);
    $('tourProg').style.width = (pr * 100).toFixed(1) + '%';
  }
}

/* ============================================================
   API（供 workspaces.js 调用）
   ============================================================ */
const API = {
  X, DRUGS, DRUG_ORDER, CASES, PLUGINS, SHOTS,
  $, el, fmt, clamp, lerp, wait, download, copyText,
  get S() { return X.S; },
  get drug() { return X.drug; },
  get hist() { return X.hist; },
  setDrug: selectDrug,
  toast: (...a) => X.ctx.toast(...a),
  goShot, startTour, endTour, openWS, closeWS, openPlugin, refreshWS,
  storyStart, startCalibration, openTitGate, openCurveBig, startInspect, showTriView,
  enterMicro, exitMicro,
  setQuality,
  currentV() { const S = X.S; return S.Vend || S.V || 0; },
  capacityFromV(V) { const K = X.ctx.K; return Math.max(0, (K.nHCl - K.cNaOH * V) / K.mass); },
  phAt: (V) => X.ctx.phAt(V),
  phFull: (V) => X.ctx.phFull(V),
  get K() { return X.ctx.K; },
  theoCapacity,
  exportCSV() {
    const rows = [['时间', 'V(NaOH)/mL', 'pH', '温度/°C']];
    for (const h of X.hist) rows.push([h.t.toLocaleTimeString('zh-CN'), h.V, h.pH, h.T]);
    const csv = '\ufeff' + rows.map((r) => r.join(',')).join('\n');
    download('抗酸容量_滴定数据.csv', csv, 'text/csv;charset=utf-8');
    X.ctx.toast('已导出 CSV：' + (rows.length - 1) + ' 条滴定记录');
  },
  exportJSON() {
    const S = X.S;
    const payload = {
      generatedAt: new Date().toISOString(),
      conditions: { nHCl0_mmol: 10.0, cNaOH_molL: 0.1, sample_g: 0.8, endpoint_pH: 3.5 },
      state: { V_mL: +(S.Vend || S.V).toFixed(2), pH: +S.pH.toFixed(2), temp_C: S.temp, mass_g: S.weight, capacity_mmolg: +this.capacityFromV(S.Vend || S.V).toFixed(3) },
      history: X.hist,
      drug: DRUGS[X.drug]
    };
    download('抗酸容量_实验记录.json', JSON.stringify(payload, null, 2), 'application/json');
    X.ctx.toast('已导出 JSON 实验记录');
  }
};
export { API, X, goShot, startTour, setQuality, selectDrug, reframe };
