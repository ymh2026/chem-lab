/* ③ 微观粒子反应：canvas 碰撞示意模型
 * 说明：这是教学示意（碰撞 + 配比 + 生成物），不是定量动力学模拟。
 */
(function () {
  const CW = 900, CH = 560;

  const PRESETS = [
    {
      key: 'h2o',
      name: '氢气燃烧  2H₂ + O₂ → 2H₂O',
      reactants: { H2: 2, O2: 1 },
      pairs: [['H2', 'O2']],
      products: { H2O: 2 },
      species: {
        H2:  { label: 'H₂',  color: '#3b82f6', r: 15 },
        O2:  { label: 'O₂',  color: '#ef4444', r: 18 },
        H2O: { label: 'H₂O', color: '#0ea5e9', r: 18 }
      },
      note: '两个 H₂ 分子与一个 O₂ 分子碰撞后结合成两个 H₂O 分子。',
      tips: '把温度调高，分子运动加快、碰撞变频繁，生成水的速度明显上升——这就是“点燃”在微观层面的含义。',
      macro: '点燃后发出淡蓝色火焰，瓶壁出现水珠。'
    },
    {
      key: 'hcl',
      name: '氢气与氯气  H₂ + Cl₂ → 2HCl',
      reactants: { H2: 1, Cl2: 1 },
      pairs: [['H2', 'Cl2']],
      products: { HCl: 2 },
      species: {
        H2:  { label: 'H₂',  color: '#3b82f6', r: 15 },
        Cl2: { label: 'Cl₂', color: '#84cc16', r: 18 },
        HCl: { label: 'HCl', color: '#10b981', r: 16 }
      },
      note: '一个 H₂ 与一个 Cl₂ 碰撞，断裂后重新组合成两个 HCl。',
      tips: '注意：反应前后原子的种类和个数都没变，只是重新组合——这正是质量守恒的微观解释。',
      macro: '安静燃烧，发出苍白色火焰，瓶口有白雾。'
    },
    {
      key: 'nh3',
      name: '合成氨  N₂ + 3H₂ → 2NH₃',
      reactants: { N2: 1, H2: 3 },
      pairs: [['N2', 'H2']],
      products: { NH3: 2 },
      species: {
        N2:  { label: 'N₂',  color: '#8b5cf6', r: 19 },
        H2:  { label: 'H₂',  color: '#3b82f6', r: 15 },
        NH3: { label: 'NH₃', color: '#ec4899', r: 17 }
      },
      note: '一个 N₂ 需要三个 H₂ 才能配平，碰撞次数不够时会“剩下”没反应的分子。',
      tips: '让学生盯着计数：H₂ 消耗完而 N₂ 还有剩余，就是“过量”的直观画面。',
      macro: '高温高压、催化剂条件下，气体体积减小。'
    },
    {
      key: 'neutral',
      name: '中和反应  H⁺ + OH⁻ → H₂O',
      reactants: { H: 1, OH: 1 },
      pairs: [['H', 'OH']],
      products: { W: 1 },
      species: {
        H:  { label: 'H⁺',  color: '#f59e0b', r: 13 },
        OH: { label: 'OH⁻', color: '#14b8a6', r: 16 },
        W:  { label: 'H₂O', color: '#0ea5e9', r: 15 }
      },
      note: '酸中的 H⁺ 与碱中的 OH⁻ 结合成水分子，其余离子留在溶液里。',
      tips: '离子反应的本质：只有实际参加反应的离子才写进离子方程式，旁观离子不参与。',
      macro: '溶液温度升高，pH 向 7 靠近。'
    },
    {
      key: 'ch4',
      name: '甲烷燃烧  CH₄ + 2O₂ → CO₂ + 2H₂O',
      reactants: { CH4: 1, O2: 2 },
      pairs: [['CH4', 'O2']],
      products: { CO2: 1, W: 2 },
      species: {
        CH4: { label: 'CH₄', color: '#64748b', r: 19 },
        O2:  { label: 'O₂',  color: '#ef4444', r: 17 },
        CO2: { label: 'CO₂', color: '#475569', r: 19 },
        W:   { label: 'H₂O', color: '#0ea5e9', r: 15 }
      },
      note: '一个 CH₄ 要两个 O₂；产物同时有 CO₂ 和 H₂O，不是只有一种。',
      tips: '让学生数原子：C 1→1，H 4→4，O 4→4，配平就是这么来的。',
      macro: '产生明亮的蓝色火焰，干冷烧杯内壁出现水雾，澄清石灰水变浑浊。'
    },
    {
      key: 'nacl',
      name: '钠与氯气  2Na + Cl₂ → 2NaCl',
      reactants: { Na: 2, Cl2: 1 },
      pairs: [['Na', 'Cl2']],
      products: { NaCl: 2 },
      species: {
        Na:   { label: 'Na',  color: '#fbbf24', r: 15 },
        Cl2:  { label: 'Cl₂', color: '#84cc16', r: 19 },
        NaCl: { label: 'NaCl', color: '#94a3b8', r: 18 }
      },
      note: '钠原子把电子给氯，形成离子化合物 NaCl —— 这里只表现“结合”，不讲电子转移细节。',
      tips: '对比分子反应与离子化合物形成：前者共享电子，后者靠静电吸引。',
      macro: '钠在氯气中剧烈燃烧，产生白烟（NaCl 固体小颗粒）。'
    }
  ];

  const state = {
    preset: PRESETS[0],
    particles: [],
    pause: false,
    temp: 1,
    target: 60,
    produced: {},
    consumed: {},   // 各物种被消耗的粒子数（用于核对配比是否正确）
    flash: [],   // 反应闪光
    events: []
  };

  let canvas, ctx, raf = null, last = 0, dpr = 1;

  /* ---------- 初始化粒子 ---------- */
  function spawn(preset, n) {
    const keys = Object.keys(preset.reactants);
    const arr = [];
    // 按配比分配数量
    const totalStoich = keys.reduce((s, k) => s + preset.reactants[k], 0);
    for (const k of keys) {
      const share = preset.reactants[k] / totalStoich;
      let cnt = Math.max(2, Math.round(n * share));
      for (let i = 0; i < cnt; i++) arr.push(makeParticle(k, preset));
    }
    return arr;
  }

  function makeParticle(k, preset) {
    const sp = preset.species[k];
    const speed = 46 * state.temp;
    const a = Math.random() * Math.PI * 2;
    return {
      k, x: 40 + Math.random() * (CW - 80), y: 40 + Math.random() * (CH - 80),
      vx: Math.cos(a) * speed * (0.6 + Math.random() * 0.8),
      vy: Math.sin(a) * speed * (0.6 + Math.random() * 0.8),
      r: sp.r, color: sp.color, label: sp.label
    };
  }

  function reset() {
    state.particles = spawn(state.preset, state.target);
    state.produced = {};
    state.consumed = {};
    state.flash = [];
    state.events = [];
    updateLegend();
    updateStats();
    setNote(state.preset.note);
  }

  /* ---------- 物理与反应 ----------
   * 规则：碰撞只负责“引爆”；必须凑齐化学计量比（n 个该物种在邻近范围内）才真正消耗，
   * 否则不消耗任何粒子。这样 2H2+O2 永远不会画成 2H2+2O2。
   */
  const NEAR = 90;          // 邻近判定半径（px）
  const NEAR2 = NEAR * NEAR;

  function step(dt) {
    const P = state.preset;
    const arr = state.particles;
    const speedBase = 46 * state.temp;

    for (const p of arr) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx); }
      if (p.x > CW - p.r) { p.x = CW - p.r; p.vx = -Math.abs(p.vx); }
      if (p.y < p.r) { p.y = p.r; p.vy = Math.abs(p.vy); }
      if (p.y > CH - p.r) { p.y = CH - p.r; p.vy = -Math.abs(p.vy); }
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const k = 1 + (speedBase - sp) / sp * 0.02;
      p.vx *= k; p.vy *= k;
    }

    const removed = new Set();
    let fired = false;

    for (let i = 0; i < arr.length && !fired; i++) {
      if (removed.has(i)) continue;
      for (let j = i + 1; j < arr.length; j++) {
        if (removed.has(j)) continue;
        const a = arr[i], b = arr[j];
        if (P.reactants[a.k] === undefined || P.reactants[b.k] === undefined) continue;
        const dx = a.x - b.x, dy = a.y - b.y;
        const rr = a.r + b.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        const okPair = P.pairs.some(([x, y]) =>
          (a.k === x && b.k === y) || (a.k === y && b.k === x));
        if (!okPair) continue;

        // 凑配比
        const need = Object.assign({}, P.reactants);
        need[a.k]--; need[b.k]--;
        if (need[a.k] < 0 || need[b.k] < 0) continue;

        const chosen = [i, j];
        let ok = true;
        for (const s of Object.keys(need)) {
          let n = need[s];
          while (n > 0) {
            let found = -1;
            for (let k = 0; k < arr.length; k++) {
              if (removed.has(k) || chosen.indexOf(k) >= 0) continue;
              if (arr[k].k !== s) continue;
              const ex = arr[k].x - a.x, ey = arr[k].y - a.y;
              if (ex * ex + ey * ey > NEAR2) continue;
              found = k; break;
            }
            if (found < 0) { ok = false; break; }
            chosen.push(found); n--;
          }
          if (!ok) break;
        }
        if (!ok) continue;

        chosen.forEach(k => { removed.add(k); state.consumed[arr[k].k] = (state.consumed[arr[k].k] || 0) + 1; });
        let mx = 0, my = 0;
        chosen.forEach(k => { mx += arr[k].x; my += arr[k].y; });
        mx /= chosen.length; my /= chosen.length;
        state.flash.push({ x: mx, y: my, t: 0, color: a.color });

        for (const s of Object.keys(P.products)) {
          const cnt = P.products[s];
          state.produced[s] = (state.produced[s] || 0) + cnt;
          for (let t = 0; t < cnt; t++) {
            const np = makeParticle(s, P);
            np.x = mx + (Math.random() - .5) * 30;
            np.y = my + (Math.random() - .5) * 30;
            arr.push(np);
          }
        }
        pushEvent(P, a.k, b.k);
        fired = true;
        break;
      }
    }

    if (removed.size) {
      state.particles = arr.filter((_, idx) => !removed.has(idx));
    }

    // 反应物补充，保持演示可持续
    const reactantCount = state.particles.filter(p => P.reactants[p.k] !== undefined).length;
    const floor = Math.max(6, Math.round(state.target * 0.35));
    if (reactantCount < floor) {
      const keys = Object.keys(P.reactants);
      const k = keys[Math.floor(Math.random() * keys.length)];
      state.particles.push(makeParticle(k, P));
    }

    state.flash.forEach(f => f.t += dt);
    state.flash = state.flash.filter(f => f.t < 0.45);
  }

  function pushEvent(P, ka, kb) {
    const parts = [];
    for (const s of Object.keys(P.products)) parts.push(`${P.species[s].label}×${P.products[s]}`);
    const line = `${P.species[ka].label} + ${P.species[kb].label} 碰撞 → ${parts.join(' + ')}`;
    state.events.unshift(line);
    state.events = state.events.slice(0, 3);
    setNote(line);
  }

  /* ---------- 绘制 ---------- */
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);

    // 背景网格
    ctx.strokeStyle = 'rgba(148,163,184,.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x < CW; x += 45) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CH); ctx.stroke();
    }
    for (let y = 0; y < CH; y += 45) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CW, y); ctx.stroke();
    }

    // 闪光
    for (const f of state.flash) {
      const k = 1 - f.t / 0.45;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 10 + 26 * (1 - k), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253,224,71,${0.65 * k})`;
      ctx.lineWidth = 3 * k + 1;
      ctx.stroke();
    }

    // 粒子
    for (const p of state.particles) {
      const g = ctx.createRadialGradient(p.x - p.r * .35, p.y - p.r * .35, p.r * .15, p.x, p.y, p.r);
      g.addColorStop(0, lighten(p.color, .38));
      g.addColorStop(1, p.color);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = `600 ${Math.max(9, p.r * 0.72)}px "Microsoft YaHei",system-ui,sans-serif`;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, p.x, p.y + 0.5);
    }
  }

  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.min(255, Math.round(r + (255 - r) * amt));
    g = Math.min(255, Math.round(g + (255 - g) * amt));
    b = Math.min(255, Math.round(b + (255 - b) * amt));
    return `rgb(${r},${g},${b})`;
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    if (!state.pause) step(dt);
    draw();
    if (ts % 200 < 20) updateStats();
    raf = requestAnimationFrame(loop);
  }

  /* ---------- 面板 ---------- */
  function updateLegend() {
    const P = state.preset;
    const box = document.getElementById('pt-legend');
    box.innerHTML = Object.keys(P.species)
      .map(k => `<span class="lg"><i style="background:${P.species[k].color}"></i>${P.species[k].label}</span>`)
      .join('');
  }

  function updateStats() {
    const P = state.preset;
    const box = document.getElementById('pt-stats');
    if (!box) return;
    const remain = {};
    for (const p of state.particles) remain[p.k] = (remain[p.k] || 0) + 1;
    let html = '';
    for (const k of Object.keys(P.reactants)) {
      html += `<div class="stat"><b>${remain[k] || 0}</b><span>剩余 ${P.species[k].label}</span></div>`;
    }
    for (const k of Object.keys(P.products)) {
      html += `<div class="stat"><b style="color:#0ea5e9">${state.produced[k] || 0}</b><span>生成 ${P.species[k].label}</span></div>`;
    }
    box.innerHTML = html;
  }

  function setNote(s) {
    const el = document.getElementById('pt-note');
    if (el) el.textContent = s;
  }

  function applyPreset(idx) {
    state.preset = PRESETS[idx];
    state.temp = 1;
    document.getElementById('pt-temp').value = 1;
    document.getElementById('pt-temp-val').textContent = '1.0';
    document.getElementById('pt-tips').textContent = state.preset.tips +
      '\n\n宏观现象：' + state.preset.macro +
      '\n\n说明：本页是碰撞示意模型，用于观察“接触—断键—重组”的过程与配比关系，不是定量动力学计算。';
    reset();
  }

  /* ---------- 初始化 ---------- */
  function init() {
    canvas = document.getElementById('pt-canvas');
    ctx = canvas.getContext('2d');
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CW * dpr;
    canvas.height = CH * dpr;

    const sel = document.getElementById('pt-preset');
    PRESETS.forEach((p, i) => {
      const o = document.createElement('option');
      o.value = i; o.textContent = p.name;
      sel.appendChild(o);
    });
    sel.onchange = e => applyPreset(+e.target.value);

    document.getElementById('pt-count').oninput = e => {
      state.target = +e.target.value;
      document.getElementById('pt-count-val').textContent = state.target;
      reset();
    };
    document.getElementById('pt-temp').oninput = e => {
      state.temp = +e.target.value;
      document.getElementById('pt-temp-val').textContent = state.temp.toFixed(1);
    };
    const playBtn = document.getElementById('pt-play');
    playBtn.onclick = () => {
      state.pause = !state.pause;
      playBtn.textContent = state.pause ? '继续' : '暂停';
    };
    document.getElementById('pt-reset').onclick = reset;

    applyPreset(0);
    if (raf) cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  window.Particles = { init };
  window.__ptState = state;   // 诊断用：外部可读消耗/生成计数
})();
