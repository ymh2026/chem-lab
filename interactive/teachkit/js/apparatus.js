/* ② 装置图：参数化 SVG 元件 + 拖拽编排 + 预设装置 */
(function () {
  const W = 800, H = 600;
  const GLASS = '#9fb0c4';
  const GLASS_FILL = 'rgba(213,237,252,0.55)';
  const LIQUID = '#63c3ec';
  const METAL = '#6b7a8f';
  const WOOD = '#b08968';

  const defs = `
  <defs>
    <linearGradient id="glassSheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0"   stop-color="#ffffff" stop-opacity=".75"/>
      <stop offset=".28" stop-color="#dff1ff" stop-opacity=".35"/>
      <stop offset=".62" stop-color="#ffffff" stop-opacity=".10"/>
      <stop offset="1"   stop-color="#cfe6f7" stop-opacity=".45"/>
    </linearGradient>
    <linearGradient id="flameGrad" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0"   stop-color="#ff9a1f"/>
      <stop offset=".55" stop-color="#ffc93c"/>
      <stop offset="1"   stop-color="#fff3b0" stop-opacity=".85"/>
    </linearGradient>
    <linearGradient id="liquidGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd8f5" stop-opacity=".85"/>
      <stop offset="1" stop-color="#4fb6e4" stop-opacity=".95"/>
    </linearGradient>
  </defs>`;

  const flame = (cx, cy, s) => `
    <path d="M${cx} ${cy - 34 * s} C ${cx + 15 * s} ${cy - 14 * s}, ${cx + 12 * s} ${cy - 2 * s}, ${cx} ${cy}
             C ${cx - 12 * s} ${cy - 2 * s}, ${cx - 15 * s} ${cy - 14 * s}, ${cx} ${cy - 34 * s} Z"
          fill="url(#flameGrad)"/>
    <path d="M${cx} ${cy - 18 * s} C ${cx + 6 * s} ${cy - 8 * s}, ${cx + 5 * s} ${cy - 2 * s}, ${cx} ${cy}
             C ${cx - 5 * s} ${cy - 2 * s}, ${cx - 6 * s} ${cy - 8 * s}, ${cx} ${cy - 18 * s} Z"
          fill="#fff6cf" opacity=".9"/>`;

  const PARTS = {
    testTube: {
      name: '试管', w: 34, h: 126,
      draw: () => `
        <path d="M3 4 L3 102 Q3 122 17 122 Q31 122 31 102 L31 4"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M5 96 L5 102 Q5 120 17 120 Q29 120 29 102 L29 96 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <line x1="3" y1="4" x2="31" y2="4" stroke="${GLASS}" stroke-width="2.4"/>`
    },
    beaker: {
      name: '烧杯', w: 100, h: 106,
      draw: () => `
        <path d="M8 6 L3 94 Q2 102 11 102 L89 102 Q98 102 97 94 L92 6"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M6 62 L4 94 Q3 100 11 100 L89 100 Q97 100 96 94 L94 62 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <path d="M92 6 Q100 6 100 14" fill="none" stroke="${GLASS}" stroke-width="2.4"/>
        <line x1="70" y1="34" x2="90" y2="34" stroke="${GLASS}" stroke-width="1.6" opacity=".8"/>
        <line x1="68" y1="50" x2="90" y2="50" stroke="${GLASS}" stroke-width="1.6" opacity=".8"/>
        <line x1="70" y1="66" x2="90" y2="66" stroke="${GLASS}" stroke-width="1.6" opacity=".8"/>`
    },
    flask: {
      name: '锥形瓶', w: 104, h: 118,
      draw: () => `
        <path d="M44 4 L44 30 L8 100 Q4 110 16 110 L88 110 Q100 110 96 100 L60 30 L60 4"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M14 88 L11 98 Q8 106 17 106 L87 106 Q96 106 93 98 L90 88 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <line x1="44" y1="4" x2="60" y2="4" stroke="${GLASS}" stroke-width="2.4"/>`
    },
    roundFlask: {
      name: '圆底烧瓶', w: 104, h: 118,
      draw: () => `
        <circle cx="52" cy="74" r="42" fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4"/>
        <path d="M42 34 L42 6 L62 6 L62 34" fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4"/>
        <path d="M18 84 Q24 110 52 110 Q80 110 86 84 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <line x1="42" y1="6" x2="62" y2="6" stroke="${GLASS}" stroke-width="2.4"/>`
    },
    gasJar: {
      name: '集气瓶', w: 86, h: 96,
      draw: () => `
        <path d="M10 14 L10 84 Q10 90 16 90 L70 90 Q76 90 76 84 L76 14"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="6" y="6" width="74" height="9" rx="3" fill="#ffffff" stroke="${GLASS}" stroke-width="2"/>
        <line x1="10" y1="30" x2="76" y2="30" stroke="${GLASS}" stroke-width="1.4" opacity=".55"/>`
    },
    alcoholLamp: {
      name: '酒精灯', w: 84, h: 140,
      draw: () => `
        ${flame(42, 40, 1.15)}
        <rect x="36" y="40" width="12" height="16" rx="2" fill="#9aa7b8" stroke="#7d8b9c" stroke-width="1.5"/>
        <path d="M22 56 L62 56 L66 106 Q67 112 60 112 L24 112 Q17 112 18 106 Z"
              fill="url(#liquidGrad)" stroke="${GLASS}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M26 78 L58 78 L60 106 Q60 110 56 110 L28 110 Q24 110 24 106 Z" fill="#7ec8ee" opacity=".55"/>`
    },
    ironStand: {
      name: '铁架台', w: 170, h: 220,
      draw: () => `
        <rect x="14" y="196" width="142" height="18" rx="5" fill="${WOOD}" stroke="#8d6e4f" stroke-width="1.6"/>
        <rect x="78" y="18" width="10" height="186" rx="3" fill="${METAL}" stroke="#566375" stroke-width="1.4"/>
        <rect x="83" y="86" width="52" height="9" rx="4" fill="${METAL}" stroke="#566375" stroke-width="1.2"/>
        <circle cx="134" cy="90" r="7" fill="none" stroke="#566375" stroke-width="3"/>
        <circle cx="134" cy="90" r="3" fill="#566375"/>
        <rect x="60" y="80" width="30" height="21" rx="4" fill="#8794a6" stroke="#566375" stroke-width="1.2"/>`
    },
    deliveryTube: {
      name: '导管', w: 150, h: 104,
      draw: () => `
        <path d="M6 6 L6 40 Q6 58 24 58 L118 58 Q136 58 136 76 L136 98"
              fill="none" stroke="#c2cfdd" stroke-width="10" stroke-linecap="round"/>
        <path d="M6 6 L6 40 Q6 58 24 58 L118 58 Q136 58 136 76 L136 98"
              fill="none" stroke="#f7fbff" stroke-width="5.5" stroke-linecap="round"/>`
    },
    trough: {
      name: '水槽', w: 170, h: 92,
      draw: () => `
        <path d="M6 22 L4 82 Q4 88 12 88 L158 88 Q166 88 166 82 L164 22"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M8 52 L6 82 Q6 86 12 86 L158 86 Q164 86 164 82 L162 52 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <line x1="8" y1="52" x2="162" y2="52" stroke="#7fd4f5" stroke-width="2" opacity=".9"/>`
    },
    washBottle: {
      name: '洗气瓶', w: 96, h: 122,
      draw: () => `
        <path d="M12 22 L12 108 Q12 114 18 114 L78 114 Q84 114 84 108 L84 22"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="8" y="14" width="80" height="9" rx="3" fill="#fff" stroke="${GLASS}" stroke-width="2"/>
        <path d="M12 76 L12 108 Q12 112 18 112 L78 112 Q84 112 84 108 L84 76 Z" fill="url(#liquidGrad)" opacity=".82"/>
        <path d="M30 14 L30 100" stroke="#c2cfdd" stroke-width="8" stroke-linecap="round"/>
        <path d="M30 14 L30 100" stroke="#f7fbff" stroke-width="4" stroke-linecap="round"/>
        <path d="M64 14 L64 52" stroke="#c2cfdd" stroke-width="8" stroke-linecap="round"/>
        <path d="M64 14 L64 52" stroke="#f7fbff" stroke-width="4" stroke-linecap="round"/>`
    },
    separatoryFunnel: {
      name: '分液漏斗', w: 80, h: 150,
      draw: () => `
        <path d="M40 6 L40 30 L16 74 Q10 96 40 102 Q70 96 64 74 L40 30"
              fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M20 80 Q18 96 40 100 Q62 96 60 80 Z" fill="url(#liquidGrad)" opacity=".8"/>
        <rect x="34" y="100" width="12" height="14" fill="#cfe0ef" stroke="${GLASS}" stroke-width="1.8"/>
        <circle cx="40" cy="120" r="8" fill="#dbe7f3" stroke="${GLASS}" stroke-width="2"/>
        <line x1="40" y1="128" x2="40" y2="146" stroke="${GLASS}" stroke-width="5" stroke-linecap="round"/>
        <line x1="32" y1="6" x2="48" y2="6" stroke="${GLASS}" stroke-width="2.4"/>`
    },
    thermometer: {
      name: '温度计', w: 22, h: 132,
      draw: () => `
        <rect x="7" y="8" width="8" height="108" rx="4" fill="#f4f9ff" stroke="${GLASS}" stroke-width="2"/>
        <circle cx="11" cy="120" r="8" fill="#ef4444" stroke="${GLASS}" stroke-width="2"/>
        <rect x="9" y="60" width="4" height="56" rx="2" fill="#ef4444" opacity=".85"/>
        <line x1="4" y1="30" x2="18" y2="30" stroke="${GLASS}" stroke-width="1.2"/>
        <line x1="4" y1="48" x2="18" y2="48" stroke="${GLASS}" stroke-width="1.2"/>`
    },
    funnel: {
      name: '长颈漏斗', w: 84, h: 150,
      draw: () => `
        <path d="M8 8 L76 8 L48 52 L48 146" fill="url(#glassSheen)" stroke="${GLASS}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M8 8 L76 8 L48 52 Z" fill="#eaf6ff" opacity=".5"/>
        <line x1="8" y1="8" x2="76" y2="8" stroke="${GLASS}" stroke-width="2.4"/>`
    }
  };

  /* ---------- 预设装置 ---------- */
  /* path: 连接导管，按绝对坐标画折线（自动圆角），不参与选中 */
  /* flipY: 竖直翻转（集气瓶倒扣用） */
  const PRESETS = [
    {
      name: '加热高锰酸钾制氧气（排水法）',
      parts: [
        { t: 'ironStand', x: 10, y: 84 },
        { t: 'testTube', x: 100, y: 110 },
        { t: 'alcoholLamp', x: 75, y: 226 },
        { t: 'trough', x: 240, y: 300 },
        { t: 'gasJar', x: 280, y: 290, flipY: true }
      ],
      paths: [[[117, 118], [117, 66], [250, 66], [250, 382], [332, 382]]]
    },
    {
      name: '实验室制二氧化碳（向上排空气法）',
      parts: [
        { t: 'flask', x: 140, y: 230 },
        { t: 'funnel', x: 144, y: 84 },
        { t: 'gasJar', x: 430, y: 250 }
      ],
      paths: [[[196, 254], [262, 254], [262, 300], [470, 300], [470, 336]]]
    },
    {
      name: '蒸馏（温度计 + 冷凝导管）',
      parts: [
        { t: 'ironStand', x: 10, y: 110 },
        { t: 'roundFlask', x: 100, y: 210 },
        { t: 'thermometer', x: 144, y: 120 },
        { t: 'alcoholLamp', x: 110, y: 300 },
        { t: 'beaker', x: 420, y: 400 }
      ],
      paths: [[[162, 246], [300, 246], [300, 336], [470, 336], [470, 436]]]
    }
  ];

  const state = { parts: [], paths: [], sel: null, seq: 1 };

  function svgEl() { return document.getElementById('ap-svg-root'); }

  /* 折线 → 圆角路径 */
  function tubePath(pts, r) {
    r = r || 16;
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i];
      if (i < pts.length - 1) {
        const [nx, ny] = pts[i + 1];
        const d1 = Math.hypot(x - px, y - py) || 1;
        const d2 = Math.hypot(nx - x, ny - y) || 1;
        const rr = Math.min(r, d1 / 2, d2 / 2);
        const ax = x - (x - px) / d1 * rr, ay = y - (y - py) / d1 * rr;
        const bx = x + (nx - x) / d2 * rr, by = y + (ny - y) / d2 * rr;
        d += ` L${ax.toFixed(1)} ${ay.toFixed(1)} Q${x} ${y} ${bx.toFixed(1)} ${by.toFixed(1)}`;
      } else {
        d += ` L${x} ${y}`;
      }
    }
    return d;
  }

  function renderPaths() {
    return state.paths.map(pts => {
      const d = tubePath(pts);
      return `<path d="${d}" fill="none" stroke="#c2cfdd" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="${d}" fill="none" stroke="#f7fbff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
  }

  function renderAll() {
    const root = svgEl();
    if (!root) return;
    let html = defs;
    for (const p of state.parts) {
      const def = PARTS[p.t];
      if (!def) continue;
      const s = p.s || 1;
      const sx = p.flip ? -1 : 1;
      const sy = p.flipY ? -1 : 1;
      const tx = p.flip ? p.x + def.w * s : p.x;
      const ty = p.flipY ? p.y + def.h * s : p.y;
      html += `<g class="part" data-id="${p.id}" transform="translate(${tx},${ty}) scale(${sx * s},${sy * s})">${def.draw()}</g>`;
    }
    html += renderPaths();
    if (state.sel) {
      const p = state.parts.find(q => q.id === state.sel);
      if (p) {
        const d = PARTS[p.t], s = p.s || 1;
        html += `<rect class="hit" x="${p.x}" y="${p.y}" width="${d.w * s}" height="${d.h * s}" rx="6"/>`;
      }
    }
    root.innerHTML = html;
  }

  function addPart(type, x, y) {
    const def = PARTS[type];
    if (!def) return;
    state.parts.push({ id: 'p' + (state.seq++), t: type, x, y, s: 1, flip: false });
    renderAll();
    return state.parts[state.parts.length - 1];
  }

  function select(id) { state.sel = id; renderAll(); }

  /* ---------- 拖拽 ---------- */
  function toSvg(evt) {
    const svg = svgEl();
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }

  let drag = null;
  function bindDrag() {
    const svg = svgEl();
    svg.addEventListener('pointerdown', e => {
      const g = e.target.closest('g.part');
      if (!g) { select(null); return; }
      const id = g.dataset.id;
      const p = state.parts.find(q => q.id === id);
      if (!p) return;
      const pt = toSvg(e);
      drag = { id, dx: pt.x - p.x, dy: pt.y - p.y };
      state.sel = id;
      svg.setPointerCapture(e.pointerId);
      select(id);
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      const p = state.parts.find(q => q.id === drag.id);
      if (!p) return;
      const pt = toSvg(e);
      p.x = Math.max(-40, Math.min(W + 40, pt.x - drag.dx));
      p.y = Math.max(-40, Math.min(H + 40, pt.y - drag.dy));
      const g = svg.querySelector(`g.part[data-id="${drag.id}"]`);
      const def = PARTS[p.t];
      const s = p.s || 1;
      const sx = p.flip ? -1 : 1, sy = p.flipY ? -1 : 1;
      const tx = p.flip ? p.x + def.w * s : p.x;
      const ty = p.flipY ? p.y + def.h * s : p.y;
      if (g) g.setAttribute('transform', `translate(${tx},${ty}) scale(${sx * s},${sy * s})`);
      const hit = svg.querySelector('rect.hit');
      if (hit) { hit.setAttribute('x', p.x); hit.setAttribute('y', p.y); }
    });
    const end = e => {
      if (!drag) return;
      drag = null;
      renderAll();
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    document.addEventListener('keydown', e => {
      if (!state.sel) return;
      if (document.getElementById('view-ap').classList.contains('active') === false) return;
      const p = state.parts.find(q => q.id === state.sel);
      if (!p) return;
      const step = e.shiftKey ? 10 : 2;
      let hit = true;
      if (e.key === 'ArrowLeft') p.x -= step;
      else if (e.key === 'ArrowRight') p.x += step;
      else if (e.key === 'ArrowUp') p.y -= step;
      else if (e.key === 'ArrowDown') p.y += step;
      else if (e.key === 'Delete' || e.key === 'Backspace') { removeSel(); hit = true; }
      else hit = false;
      if (hit) { e.preventDefault(); renderAll(); }
    });
  }

  function removeSel() {
    if (!state.sel) return toast('先在画布上点选一个元件');
    state.parts = state.parts.filter(p => p.id !== state.sel);
    state.sel = null;
    renderAll();
  }

  /* ---------- 导出 ---------- */
  function cleanSvg() {
    const svg = svgEl().cloneNode(true);
    svg.querySelectorAll('rect.hit, .part.dragging').forEach(n => n.remove());
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('width', W); bg.setAttribute('height', H); bg.setAttribute('fill', '#ffffff');
    svg.insertBefore(bg, svg.firstChild);
    return svg;
  }

  function downloadSvg() {
    const svg = cleanSvg();
    const s = new XMLSerializer().serializeToString(svg);
    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + s], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '实验装置-' + Date.now() + '.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('SVG 已下载');
  }

  function downloadPng() {
    const svg = cleanSvg();
    const s = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const scale = 2;
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = W * scale; c.height = H * scale;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = '实验装置-' + Date.now() + '.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        toast('PNG 已下载');
      }, 'image/png');
    };
    img.onerror = () => toast('PNG 导出失败，请改用 SVG');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }

  /* ---------- 侧栏 ---------- */
  function buildPalette() {
    const box = document.getElementById('ap-palette');
    box.innerHTML = '';
    Object.keys(PARTS).forEach(key => {
      const def = PARTS[key];
      const b = document.createElement('button');
      b.className = 'pal';
      b.title = def.name;
      b.innerHTML = `<svg viewBox="0 0 ${def.w} ${def.h}" preserveAspectRatio="xMidYMid meet">${defs}${def.draw()}</svg><span>${def.name}</span>`;
      b.onclick = () => {
        const p = addPart(key, 340, 240);
        if (p) select(p.id);
        toast('已添加「' + def.name + '」，拖动摆位置');
      };
      box.appendChild(b);
    });
  }

  function buildPresets() {
    const box = document.getElementById('ap-presets');
    box.innerHTML = '';
    PRESETS.forEach(ps => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = ps.name;
      b.onclick = () => {
        state.parts = []; state.sel = null; state.seq = 1;
        state.paths = (ps.paths || []).map(pts => pts.map(p => p.slice()));
        ps.parts.forEach(pp => {
          state.parts.push({ id: 'p' + (state.seq++), t: pp.t, x: pp.x, y: pp.y, s: pp.s || 1, flip: !!pp.flip, flipY: !!pp.flipY });
        });
        renderAll();
        toast('已载入：' + ps.name);
      };
      box.appendChild(b);
    });
  }

  function init() {
    const host = document.getElementById('ap-stage');
    host.innerHTML = `<svg id="ap-svg-root" viewBox="0 0 ${W} ${H}" width="100%"></svg>`;
    buildPalette();
    buildPresets();
    bindDrag();
    renderAll();
    document.getElementById('ap-del').onclick = removeSel;
    document.getElementById('ap-clear').onclick = () => { state.parts = []; state.paths = []; state.sel = null; renderAll(); };
    document.getElementById('ap-svg').onclick = downloadSvg;
    document.getElementById('ap-png').onclick = downloadPng;
  }

  window.Apparatus = { init };
})();
