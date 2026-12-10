/* ============================================================
   camframe.js · 安全取景（UI-aware framing）
   ------------------------------------------------------------
   问题：机位是按整幅画布构图的，但左右两侧各有一块浮层面板，
   中间底部还有镜头条与操作条。结果「全景」机位里，天平和试管架
   被左面板挡住，样品盘和废液杯被右面板挡住——实验台并没有真的
   被「拍全」。

   做法：把「真正看得见的区域」当成摄影的取景框（safe rect），
   每一台机位在起飞前用数值解算：
     1) 平移 target，让被摄主体落在取景框中心；
     2) 需要「拍全」的机位，再推拉半径直到主体撑满取景框（留边距）。
   解算只影响机位的起点与终点，用户手动拖拽/滚轮后不再干预。
   ============================================================ */
import * as THREE from 'three';

const _cam = new THREE.PerspectiveCamera(40, 1, 0.02, 60);
const _v = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* 主循环与机位系统共用的取景状态
   userCam: 用户手动拖过视角 → 不再自动重新取景
   zoomTo : 滚轮缩放的阻尼目标 */
export const camUI = { userCam: false, zoomTo: null, touched: 0 };
const isShown = (el) => {
  if (!el) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
};

/* 取景框：去掉左右面板、顶栏、镜头条与操作条之后剩下的那块画布 */
export function safeRect(pad = 0) {
  const W = innerWidth, H = innerHeight;
  const body = document.body;
  if (body.classList.contains('vr') || body.classList.contains('simvr')) return null; // 头显内不做裁切
  if (body.classList.contains('vertical')) return null;                                // 竖屏画布单独排版

  let x0 = 0, y0 = 0, x1 = W, y1 = H;

  const L = document.getElementById('left');
  const R = document.getElementById('right');
  if (isShown(L) && !L.classList.contains('collapsed')) x0 = Math.max(x0, L.getBoundingClientRect().right + pad);
  if (isShown(R) && !R.classList.contains('collapsed')) x1 = Math.min(x1, R.getBoundingClientRect().left - pad);

  const top = document.getElementById('topbar');
  if (isShown(top)) y0 = Math.max(y0, top.getBoundingClientRect().bottom + pad);

  const ab = document.getElementById('actionbar');
  const rail = document.getElementById('shotrail');
  let bottom = H - pad;
  if (isShown(ab)) bottom = Math.min(bottom, ab.getBoundingClientRect().top - pad);
  if (isShown(rail)) bottom = Math.min(bottom, rail.getBoundingClientRect().top - pad);
  if (isShown(document.getElementById('inspect'))) bottom = H - pad;
  y1 = Math.min(y1, bottom);

  // 太窄的时候（小屏 / 双面板），退回到「中间留白」而不是把主体压成一条缝
  if (x1 - x0 < W * 0.3 || y1 - y0 < H * 0.3) {
    const w = W * 0.56, h = H * 0.6;
    x0 = (W - w) / 2; x1 = x0 + w;
    y0 = (H - h) / 2 - H * 0.04; y1 = y0 + h;
  }
  return { x0, y0, x1, y1 };
}

/* 取景框换算成 NDC（-1..1，y 向上） */
export function safeNdc(pad = 0) {
  const r = safeRect(pad);
  if (!r) return null;
  const W = innerWidth, H = innerHeight;
  return {
    x0: r.x0 / W * 2 - 1, x1: r.x1 / W * 2 - 1,
    y0: -(r.y1 / H * 2 - 1), y1: -(r.y0 / H * 2 - 1),
    px: { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }
  };
}

function placeCam(cam, theta, phi, r, target) {
  cam.position.set(
    target.x + Math.sin(theta) * Math.cos(phi) * r,
    target.y + Math.sin(phi) * r,
    target.z + Math.cos(theta) * Math.cos(phi) * r
  );
  cam.lookAt(target);
  cam.updateMatrixWorld(true);
}

function ndcBounds(cam, box) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, behind = false;
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse;
  for (let i = 0; i < 8; i++) {
    _v.set(
      (i & 1) ? box.max.x : box.min.x,
      (i & 2) ? box.max.y : box.min.y,
      (i & 4) ? box.max.z : box.min.z
    ).applyMatrix4(inv);
    if (_v.z > -0.05) behind = true;                 // 角点在相机背后 → 投影会翻转
    _v.applyMatrix4(cam.projectionMatrix);
    if (_v.x < minX) minX = _v.x;
    if (_v.x > maxX) maxX = _v.x;
    if (_v.y < minY) minY = _v.y;
    if (_v.y > maxY) maxY = _v.y;
  }
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, behind };
}

export function boxOf(root) {
  const b = new THREE.Box3().setFromObject(root);
  return isFinite(b.min.x) ? b : null;
}

export function unionBox(roots, skip = []) {
  const box = new THREE.Box3();
  let any = false;
  for (const [k, r] of Object.entries(roots || {})) {
    if (!r || !r.isObject3D || skip.includes(k)) continue;
    const b = boxOf(r);
    if (!b) continue;
    box.union(b); any = true;
  }
  return any ? box : null;
}

/* 把一台机位解算成「主体落在取景框里」的球坐标 */
export function solvePose(def, box, opt = {}) {
  const ndc = safeNdc(opt.pad ?? 8);
  if (!ndc || !box) {
    const t = new THREE.Vector3(def.target[0], def.target[1], def.target[2]);
    const dx = def.pos[0] - def.target[0], dy = def.pos[1] - def.target[1], dz = def.pos[2] - def.target[2];
    const r = Math.max(0.2, Math.hypot(dx, dy, dz));
    return { theta: Math.atan2(dx, dz), phi: Math.asin(clamp(dy / r, -1, 1)), r, target: t, fov: def.fov };
  }

  const fov = def.fov;
  const cam = _cam;
  cam.fov = fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();

  const dx = def.pos[0] - def.target[0], dy = def.pos[1] - def.target[1], dz = def.pos[2] - def.target[2];
  let r = Math.max(0.2, Math.hypot(dx, dy, dz));
  const theta = Math.atan2(dx, dz);
  const phi = Math.asin(clamp(dy / r, -1, 1));
  const target = new THREE.Vector3(def.target[0], def.target[1], def.target[2]);

  const m = opt.margin ?? 0.94;           // 留边
  const cx = (ndc.x0 + ndc.x1) / 2 + (opt.shiftX || 0);
  const cy = (ndc.y0 + ndc.y1) / 2 + (opt.shiftY || 0);
  const halfW = (ndc.x1 - ndc.x0) / 2 * m;
  const halfH = (ndc.y1 - ndc.y0) / 2 * m;
  const wantFit = !!opt.fit;

  let b = null;
  for (let it = 0; it < 9; it++) {
    placeCam(cam, theta, phi, r, target);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    b = ndcBounds(cam, box);

    // 有角点跑到相机背后：先退出去再说，这一步不做平移
    if (b.behind) {
      r = clamp(r * 1.7, 0.3, 14);
      continue;
    }

    // 1) 把主体中心推到取景框中心（相机平移 v 会让画面反向移动，所以取负）
    const vHalf = Math.tan(fov * Math.PI / 360);
    const uX = r * vHalf * cam.aspect;
    const uY = r * vHalf;
    _right.setFromMatrixColumn(cam.matrixWorld, 0);
    _up.setFromMatrixColumn(cam.matrixWorld, 1);
    const dx = clamp(cx - b.cx, -1.2, 1.2) * uX;
    const dy = clamp(cy - b.cy, -1.2, 1.2) * uY;
    target.addScaledVector(_right, -dx).addScaledVector(_up, -dy);

    // 2) 需要拍全的机位：推拉到刚好撑满
    if (wantFit) {
      const extX = (b.maxX - b.minX) / 2, extY = (b.maxY - b.minY) / 2;
      const s = clamp(Math.max(extX / Math.max(0.06, halfW), extY / Math.max(0.06, halfH)), 0.55, 2.2);
      if (Math.abs(s - 1) > 1e-3) r = clamp(r * s, 0.25, 14);
    }
  }

  return { theta, phi, r, target, fov };
}

/* 曝光给主循环用：把相机位置限制在不穿墙、不入地的范围里 */
export function clampCamera(pos, target) {
  const tx = target.x, ty = target.y, tz = target.z;
  let ox = pos.x - tx, oy = pos.y - ty, oz = pos.z - tz;
  let k = 1;
  // 地面 / 台面以下
  if (pos.y < 0.52 && oy < -1e-4) k = Math.min(k, (ty - 0.52) / (-oy));
  // 后墙
  if (pos.z < -2.02 && oz < -1e-4) k = Math.min(k, (tz + 2.02) / (-oz));
  // 侧墙
  if (pos.x < -3.5 && ox < -1e-4) k = Math.min(k, (tx + 3.5) / (-ox));
  if (pos.x > 3.5 && ox > 1e-4) k = Math.min(k, (3.5 - tx) / ox);
  if (k < 1) {
    k = Math.max(0.18, k);
    pos.set(tx + ox * k, ty + oy * k, tz + oz * k);
  }
  return pos;
}
