/* ============================================================
   超级实验室 · 教学层
   学理 / 数据 / 应用 / 案例 / 插件
   ============================================================ */
import { DRUGS, DRUG_ORDER, CASES, PLUGINS, SHOTS, theoCapacity } from './data.js';

let C = 0.1;          // NaOH 浓度 mol/L
let N0 = 10.0;        // 初始 HCl mmol
let M = 0.8;          // 样品质量 g
let END = 3.5;
function syncChem(api) {
  const K = api.K; if (!K) return;
  C = K.cNaOH; N0 = K.nHCl; M = K.mass; END = K.endpoint;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = (v, n = 2) => (v === null || v === undefined || !isFinite(v)) ? '—' : (+v).toFixed(n);

function fit(cv, cssH) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(200, cv.clientWidth || 560);
  cv.width = Math.round(w * dpr); cv.height = Math.round(cssH * dpr);
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h: cssH };
}

function pHColor(pH) {
  const mix = (a, b, t) => {
    const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
    const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  if (pH <= 3.1) return '#E0453B';
  if (pH < 4.4) return mix('#E0453B', '#F0C43C', (pH - 3.1) / 1.3);
  if (pH < 8.2) return '#F0C43C';
  if (pH < 10) return mix('#DCEFF2', '#DE3F79', (pH - 8.2) / 1.8);
  return '#DE3F79';
}

/* ------------------------------------------------------------ 学理 */
const GUIDED = [
  {
    q: '一片抗酸药，究竟能“吃掉”多少胃酸？',
    a: '胃酸的主要成分是 HCl。抗酸剂中的碳酸盐、氢氧化物会与 HCl 发生中和或复分解反应。用单位质量样品能中和的 HCl 毫摩尔数表示抗酸容量（mmol·g⁻¹），它把“一片药”变成可比较的数字。',
    eq: ['NaHCO₃ + HCl → NaCl + H₂O + CO₂↑（示例）', 'HCl + NaOH → NaCl + H₂O（回滴定）', 'H⁺ + OH⁻ → H₂O'],
    obj: ['说出抗酸容量的定义、单位与意义', '用离子方程式表示抗酸剂与 HCl 的反应', '明确回滴定要测的是“剩余 HCl”'],
    mis: '把“抗酸容量”等同于“药效”，或把 pH 7 当成唯一终点。',
    check: { q: '抗酸容量的单位是？', opts: ['mol/L', 'mmol/g', 'mL/g'], a: 1, why: '容量是单位质量样品中和 HCl 的毫摩尔数，单位 mmol·g⁻¹。' },
    demo: 'titration', demoLabel: '看滴定全过程'
  },
  {
    q: '四种常见抗酸剂，分别怎样中和胃酸？',
    a: '碳酸氢钠、碳酸钙属于碳酸盐，反应会产生 CO₂；氢氧化铝、氢氧化镁属于碱，不产气。配平方程式决定 1 mol 药物能消耗多少 mol HCl，也决定理论容量。',
    eq: ['NaHCO₃ + HCl → NaCl + H₂O + CO₂↑', 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑', 'Al(OH)₃ + 3HCl → AlCl₃ + 3H₂O', 'Mg(OH)₂ + 2HCl → MgCl₂ + 2H₂O'],
    obj: ['按化学计量比较 NaHCO₃、CaCO₃、Al(OH)₃、Mg(OH)₂', '解释碳酸盐产气、氢氧化物不产气', '从方程式判断 1 mol 药物消耗的 HCl'],
    mis: '只看相对分子质量，忽略化学计量数；或认为产气越多越好。',
    check: { q: '1 mol CaCO₃ 最多中和多少 mol HCl？', opts: ['1 mol', '2 mol', '3 mol'], a: 1, why: 'CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑，按方程式为 2 mol。' },
    demo: 'samples', demoLabel: '看四种样品'
  },
  {
    q: '为什么不能直接滴定抗酸剂，而要先加过量酸再回滴？',
    a: '抗酸剂多为难溶固体，直接滴定时反应慢、终点不明显。先加入已知过量的 HCl，让样品充分反应；再用 NaOH 回滴剩余的 HCl。剩余酸越少，说明样品消耗的酸越多、容量越大。',
    eq: ['n(样品消耗 HCl) = n(HCl)₀ − n(NaOH)', 'n(NaOH) = c(NaOH) × V(NaOH)'],
    obj: ['说明抗酸剂多为难溶固体，直接滴定终点不明显', '设计“过量 HCl + NaOH 回滴”的方案', '识别回滴定的变量与控制条件'],
    mis: '认为回滴定多此一举；或把加入的 HCl 全部当作被样品消耗。',
    check: { q: '回滴定中，NaOH 实际滴定的是？', opts: ['样品中的碱', '加入后剩余的 HCl', '生成的 CO₂'], a: 1, why: '样品先与过量 HCl 反应，NaOH 滴的是剩余 HCl；剩余越少，样品消耗越多。' },
    demo: 'prep', demoLabel: '看前处理分镜'
  },
  {
    q: '终点为什么选 pH 3.50？甲基橙颜色怎样变？',
    a: '本实验用甲基橙作指示剂，变色区间约 pH 3.1–4.4。回滴到 pH 3.50 时，溶液由黄变橙；再滴就过量，容量会偏小。pH 计读数与颜色必须互相印证。',
    eq: ['甲基橙：pH < 3.1 红 → 3.1–4.4 橙 → > 4.4 黄', '终点：pH = 3.50 且稳定 10 s'],
    obj: ['解释甲基橙 3.1–4.4 的变色范围', '区分指示剂终点与化学计量点', '说明 pH 3.50 终点为何用于本实验'],
    mis: '认为指示剂变色时恰好完全中和；或认为终点 pH 一定等于 7。',
    check: { q: '甲基橙由黄变橙，说明 pH 大约在？', opts: ['1–3', '3.1–4.4', '7–8'], a: 1, why: '甲基橙变色区间约 3.1–4.4；本实验以 pH 3.50 作为终点判据。' },
    demo: 'calibration', demoLabel: '看 pH 计校准'
  },
  {
    q: '怎样从滴定体积算出抗酸容量？',
    a: '先算剩余 HCl 的物质的量，再用初始 HCl 减去它，得到样品消耗的 HCl；最后除以样品质量。称样量、终点体积和读数估读都会进入结果。',
    eq: ['抗酸容量 = [n(HCl)₀ − c(NaOH)·V(NaOH)] / m(样品)', '示例：(10.00 − 0.1000×29.57) / 0.800 = 8.80 mmol·g⁻¹'],
    obj: ['由 n(HCl)₀、c(NaOH)、V(NaOH)、m(样品) 计算容量', '规范单位与有效数字', '用平行测定评价精密度'],
    mis: '把 V 直接当作样品消耗量；或忽略样品质量与单位换算。',
    check: { q: '容量公式中，n(HCl)₀ − cV 表示？', opts: ['剩余 HCl', '样品消耗的 HCl', '总 HCl'], a: 1, why: '初始 HCl 减去剩余 HCl，才是被样品消耗的部分。' },
    demo: 'gate', demoLabel: '配置并看曲线'
  },
  {
    q: '抗酸容量越大，药就越好吗？',
    a: '不是。容量只是体外中和能力；起效速度、产气、便秘/腹泻、铝镁蓄积、肾功能与服用场景同样重要。复方铝镁片用铝、镁副作用相互抵消，但也不是“1+1”简单相加。',
    eq: ['容量 ↑ ≠ 临床疗效 ↑', '选择依据：容量 + 起效 + 产气 + 副作用 + 患者情况'],
    obj: ['从容量、起效、产气、副作用综合评价抗酸剂', '用证据支持药物选择建议', '认识实验模型的边界'],
    mis: '把“容量越大”直接等同于“临床越好”，忽略起效速度、产气、镁盐腹泻等因素。',
    check: { q: '选择抗酸剂时，最合理的做法是？', opts: ['只看抗酸容量', '只看价格', '结合容量、起效、产气、副作用与患者情况'], a: 2, why: '容量只是体外指标；临床选择还要看起效、产气、电解质与患者禁忌。' },
    demo: 'apply', demoLabel: '看应用决策'
  }
];

function guidedHTML(idx) {
  const s = GUIDED[idx];
  return `<div class="gd">
    <div class="gdnav">${GUIDED.map((x, i) => `<button data-gi="${i}" class="${i === idx ? 'on' : ''}"><b>${String(i + 1).padStart(2, '0')}</b><span>${x.q.slice(0, 12)}…</span></button>`).join('')}</div>
    <div class="gdcard">
      <div class="gdk">SECTION ${String(idx + 1).padStart(2, '0')} / ${String(GUIDED.length).padStart(2, '0')}</div>
      <h2>${s.q}</h2>
      <div class="gdobj"><b>学习目标 / OBJECTIVES</b><ul>${s.obj.map(x => `<li>${x}</li>`).join('')}</ul></div>
      <div class="gdq"><b>提出的问题</b><p>${s.q}</p></div>
      <div class="gda"><b>作出的解释</b><p>${s.a}</p></div>
      <div class="gdmiss"><b>易错点 / MISCONCEPTION</b><p>${s.mis}</p></div>
      <div class="gdcheck"><b>自检 / CHECK</b><p>${s.check.q}</p><div class="gdopts">${s.check.opts.map((x, i) => `<button data-gc="${i}">${x}</button>`).join('')}</div><div class="gdwhy" id="gdWhy"></div></div>
      <div class="gde"><b>规范方程式</b>${s.eq.map((e) => `<div class="eq">${e}</div>`).join('')}</div>
      <div class="gdacts">
        <button class="btn" data-gd-demo="${s.demo}">${s.demoLabel} →</button>
        <button class="btn ghost" data-gd-prev ${idx === 0 ? 'disabled' : ''}>上一节</button>
        <button class="btn ghost" data-gd-next ${idx === GUIDED.length - 1 ? 'disabled' : ''}>下一节</button>
        <button class="btn primary" data-gd-done>完成学习 · 进入实验台 →</button>
      </div>
      <div class="gdprog"><i style="width:${(idx + 1) / GUIDED.length * 100}%"></i></div>
    </div>
  </div>`;
}

function learn(api, tab) {
  const tabs = [
    { id: 'guided', name: '逐节学习' },
    { id: 'overview', name: '总览' },
    { id: 'triple', name: '三重表征' },
    { id: 'error', name: '误差与安全' }
  ];
  const cur = tabs.some((t) => t.id === tab) ? tab : 'guided';
  if (cur === 'guided') {
    return {
      title: '学理 · 逐节学习', sub: 'GUIDED LESSONS / QUESTION → EXPLANATION → EQUATION → DEMO', tabs, tab: 'guided',
      html: `<style>
        .gd{display:grid;grid-template-columns:220px 1fr;gap:18px;min-height:420px}
        .gdnav{display:flex;flex-direction:column;gap:5px;border-right:1px solid rgba(120,220,240,.12);padding-right:12px}
        .gdnav button{display:flex;gap:8px;align-items:center;text-align:left;border:0;background:none;color:var(--dim);padding:9px 8px;border-radius:8px;cursor:pointer;font:10.5px var(--sans)}
        .gdnav button b{font:9px var(--mono);color:var(--dim2)}
        .gdnav button.on{background:rgba(99,245,223,.1);color:#effcff}
        .gdnav button.on b{color:var(--cyan)}
        .gdnav span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .gdcard{min-width:0}
        .gdk{font:8px var(--mono);color:var(--cyan);letter-spacing:.18em}
        .gdcard h2{font:21px var(--sans);color:#effcff;margin:4px 0 10px;line-height:1.3}
        .gdobj,.gdq,.gda,.gdmiss,.gdcheck,.gde{border:1px solid rgba(120,220,240,.14);border-radius:10px;padding:9px 11px;margin-bottom:8px;background:rgba(255,255,255,.02)}
        .gdobj b,.gdq b,.gda b,.gdmiss b,.gdcheck b,.gde b{font:8px var(--mono);color:var(--cyan);letter-spacing:.14em;display:block;margin-bottom:5px}
        .gdq p,.gda p,.gdmiss p,.gdcheck p{font:11.8px/1.65 var(--sans);color:var(--dim);margin:0}
        .gdobj ul{margin:0;padding-left:18px;color:var(--dim);font:12px/1.8 var(--sans)}
        .gdmiss{border-color:rgba(255,180,84,.25);background:rgba(255,180,84,.045)}
        .gdmiss b{color:var(--gold)}
        .gdopts{display:flex;gap:7px;flex-wrap:wrap;margin-top:7px}
        .gdopts button{border:1px solid var(--line);border-radius:7px;background:rgba(255,255,255,.03);color:var(--dim);padding:6px 10px;font:10.5px var(--sans);cursor:pointer}
        .gdopts button.ok{border-color:rgba(99,245,223,.6);background:rgba(99,245,223,.14);color:#eafffb}
        .gdopts button.no{border-color:rgba(255,107,107,.5);color:#ffd6d6}
        .gdwhy{font:10.5px/1.6 var(--sans);color:var(--dim2);margin-top:6px;min-height:14px}
        .gde .eq{font:12px/1.75 var(--mono);color:#dff6ff;border-left:2px solid rgba(99,245,223,.5);padding-left:9px;margin:5px 0}
        .gdacts{display:flex;gap:7px;margin-top:10px;flex-wrap:wrap}
        .gdacts .btn{padding:8px 11px;font-size:11px}
        .gdprog{height:2px;background:rgba(255,255,255,.06);border-radius:2px;margin-top:9px;overflow:hidden}
        .gdprog i{display:block;height:100%;background:var(--cyan)}
        @media(max-width:760px){.gd{grid-template-columns:1fr}.gdnav{flex-direction:row;overflow:auto;border-right:0;border-bottom:1px solid rgba(120,220,240,.12);padding:0 0 8px}.gdnav span{display:none}}
      </style>${guidedHTML(0)}`,
      mount(root) {
        let idx = 0;
        const render = () => {
          root.innerHTML = guidedHTML(idx);
          bind();
        };
        const bind = () => {
          root.querySelectorAll('[data-gi]').forEach((b) => b.onclick = () => { idx = +b.dataset.gi; render(); });
          root.querySelectorAll('[data-gd-prev]').forEach((b) => b.onclick = () => { if (idx > 0) { idx--; render(); } });
          root.querySelectorAll('[data-gd-next]').forEach((b) => b.onclick = () => { if (idx < GUIDED.length - 1) { idx++; render(); } });
          root.querySelectorAll('[data-gc]').forEach((b) => b.onclick = () => {
            const cur = GUIDED[idx], pick = +b.dataset.gc, out = root.querySelector('#gdWhy');
            root.querySelectorAll('[data-gc]').forEach((x) => { x.disabled = true; if (+x.dataset.gc === cur.check.a) x.classList.add('ok'); });
            if (pick !== cur.check.a) b.classList.add('no');
            if (out) out.textContent = (pick === cur.check.a ? '回答正确。' : '再想一步。') + cur.check.why;
          });
          root.querySelectorAll('[data-gd-done]').forEach((b) => b.onclick = () => { api.X.principleDone = true; api.closeWS(); api.toast('原理学习完成，进入实验台'); setTimeout(() => api.goShot(0, 1.2), 260); });
          root.querySelector('[data-gd-demo]').onclick = (e) => {
            const d = e.currentTarget.dataset.gdDemo;
            api.closeWS();
            if (d === 'titration' || d === 'prep') api.storyStart(d);
            else if (d === 'calibration') api.startCalibration();
            else if (d === 'gate') api.openTitGate();
            else if (d === 'samples') api.goShot(6, 1.2);
            else if (d === 'apply') api.openWS('apply', 'compare');
          };
        };
        bind();
      }
    };
  }

  if (cur === 'triple') {
    return {
      title: '学理 · 三重表征', sub: 'MACRO / MICRO / SYMBOL', tabs, tab: cur,
      html: `
      <div class="ws-grid g3">
        <div class="wcard hl">
          <div class="wk">01 宏观 · 你看见的</div>
          <div class="wv">药片在 37 °C 的人工胃液里崩解，表面冒气泡或不冒；烧杯液面上升，pH 从强酸区缓慢爬升。</div>
          <div style="margin-top:10px"><span class="tag">气泡 = CO₂</span><span class="tag gold">37 °C</span></div>
          <button class="btn" data-shot="2" style="margin-top:12px">去水浴机位</button>
        </div>
        <div class="wcard hl">
          <div class="wk">02 微观 · H⁺ 去哪了</div>
          <div class="wv">H⁺ 被 OH⁻、CO₃²⁻、HCO₃⁻ 捕获；碳酸盐体系还会在终点附近被 CO₂/HCO₃⁻ 缓冲，所以 pH 不会直接冲过 7。</div>
          <canvas id="lbMicro" style="width:100%;height:150px;margin-top:10px;border-radius:8px;background:rgba(2,9,13,.6)"></canvas>
          <button class="btn" data-micro style="margin-top:10px">在 3D 烧杯里看离子</button>
        </div>
        <div class="wcard hl">
          <div class="wk">03 符号 · 计量关系</div>
          <div class="wv" style="font-family:var(--mono);font-size:11px;line-height:2">
            NaHCO₃ + HCl → NaCl + H₂O + CO₂↑<br>
            CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑<br>
            Al(OH)₃ + 3HCl → AlCl₃ + 3H₂O<br>
            Mg(OH)₂ + 2HCl → MgCl₂ + 2H₂O
          </div>
          <div class="note" style="margin-top:8px">计量比 k：NaHCO₃ 1、CaCO₃ 2、Al(OH)₃ 3、Mg(OH)₂ 2。</div>
        </div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">尺度穿越 · 从液面到离子</div>
        <div class="wv">同一杯液体里，宏观是颜色和气泡，微观是 H⁺ 与 OH⁻/CO₃²⁻ 的碰撞，符号层只剩一条配平方程式。三步指向同一件事：<b>酸被碱中和了多少</b>。</div>
        <div class="kpi-row" style="margin-top:12px">
          <div class="kpi"><span>加入 H⁺</span><b>10.00<small>mmol</small></b></div>
          <div class="kpi"><span>样品质量</span><b>0.800<small>g</small></b></div>
          <div class="kpi"><span>终点 pH</span><b>3.50</b></div>
          <div class="kpi"><span>参考容量</span><b>8.80<small>mmol/g</small></b></div>
        </div>
      </div>`,
      mount(root) {
        drawMicro(root.querySelector('#lbMicro'));
        root.querySelectorAll('[data-micro]').forEach((b) => b.onclick = () => { api.closeWS(); api.enterMicro(); });
      }
    };
  }
  if (cur === 'error') {
    return {
      title: '学理 · 误差与安全', sub: 'ERROR BUDGET / SAFETY', tabs, tab: cur,
      html: `
      <div class="ws-grid g2">
        <div class="wcard">
          <div class="wk">误差预算</div>
          <table class="data-table">
            <thead><tr><th>来源</th><th>典型偏差</th><th>对容量</th></tr></thead>
            <tbody>
              <tr><td>称量（未去皮）</td><td>+0.01 g</td><td>−0.11 mmol/g</td></tr>
              <tr><td>俯视读数</td><td>+0.20 mL</td><td>−0.025 mmol/g</td></tr>
              <tr><td>仰视读数</td><td>−0.20 mL</td><td>+0.025 mmol/g</td></tr>
              <tr><td>滴定过量</td><td>+0.50 mL</td><td>−0.063 mmol/g</td></tr>
              <tr><td>未润洗滴定管</td><td>浓度偏低</td><td>结果偏高</td></tr>
            </tbody>
          </table>
          <p class="note" style="margin-top:8px">按 0.800 g、0.1000 mol/L NaOH 估算；容量对体积的灵敏度是 −0.125 mmol·g⁻¹·mL⁻¹。</p>
        </div>
        <div class="wcard">
          <div class="wk">安全与规范</div>
          <div class="wv">
            <b>护目镜 + 丁腈手套 + 白大衣</b>：接触 0.1000 mol/L HCl 前必须佩戴。<br><br>
            <b>酸入水，反之不行</b>：稀释浓酸时把酸缓慢加入水中。<br><br>
            <b>废液分类</b>：滴定废液倒入废液杯，不直接下水；玻璃器皿用蒸馏水冲洗三次。<br><br>
            <b>电极保养</b>：球泡浸入液面下 2–3 cm，避免碰撞杯壁；用完泡在保护液中。
          </div>
          <div style="margin-top:12px"><span class="tag gold">护目镜</span><span class="tag gold">手套</span><span class="tag gold">白大衣</span><span class="tag">废液杯</span></div>
        </div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">用插件把误差“玩”出来</div>
        <div class="wv">打开「误差归因演示」看俯视/仰视/过滴的定量影响；或用「视差读数训练」拖动视线，直到凹液面最低点与视线相平。</div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn" data-plugin="error">误差归因演示</button>
          <button class="btn ghost" data-plugin="reading">视差读数训练</button>
        </div>
      </div>`,
      mount(root) {
        root.querySelectorAll('[data-plugin]').forEach((b) => b.onclick = () => api.openWS('plugins', b.dataset.plugin));
        root.querySelectorAll('[data-shot]').forEach((b) => b.onclick = () => { api.closeWS(); api.goShot(+b.dataset.shot); });
      }
    };
  }
  return {
    title: '学理 · 一片药里的化学', sub: 'WHY BACK-TITRATION', tabs, tab: 'overview',
    html: `
    <div class="kpi-row">
      <div class="kpi"><span>n(HCl)₀</span><b>10.00<small>mmol</small></b></div>
      <div class="kpi"><span>样品 m</span><b>0.800<small>g</small></b></div>
      <div class="kpi"><span>终点 pH</span><b>3.50</b></div>
      <div class="kpi"><span>参考容量</span><b>8.80<small>mmol/g</small></b></div>
      <div class="kpi"><span>允许误差</span><b>±3<small>%</small></b></div>
    </div>
    <div class="ws-grid g2">
      <div class="wcard hl">
        <div class="wk">为什么要“回滴定”</div>
        <div class="wv">抗酸剂难溶、反应慢，直接滴定的终点不明显。先加入<b>过量</b>盐酸让样品充分反应，再用 NaOH 回滴<b>剩余的酸</b>——消耗的 NaOH 越少，说明样品吃掉的酸越多。</div>
        <div class="wv" style="margin-top:10px;font-family:var(--mono);color:#dff6ff;font-size:12.5px;line-height:1.9">
          抗酸容量 = (n(HCl)₀ − c(NaOH)·V) / m<br>
          = (10.00 − 0.1000 × V) / 0.800　mmol·g⁻¹
        </div>
        <div style="margin-top:12px"><button class="btn" data-shot="3">去滴定机位</button></div>
      </div>
      <div class="wcard">
        <div class="wk">终点到底看什么</div>
        <div class="wv">pH 计读数降到 <b>3.50</b> 并稳定 10 s；甲基橙由黄变橙（3.1–4.4）辅助判断。滴定管读数看凹液面最低点，视线必须相平。</div>
        <div class="wv" style="margin-top:10px">温度、CO₂ 溶解与缓冲体系都会让终点“变钝”，所以不要追求一滴到位，接近终点要逐滴加入。</div>
        <div style="margin-top:12px"><span class="tag">甲基橙 3.1–4.4</span><span class="tag">酚酞 8.2–10.0</span><span class="tag gold">pH 3.50</span></div>
        <div style="margin-top:12px"><button class="btn ghost" data-shot="4">看凹液面</button></div>
      </div>
    </div>
    <div class="wcard" style="margin-top:12px">
      <div class="wk">四种抗酸剂，四种策略</div>
      <div class="drug-grid" style="margin-top:4px">
        ${DRUG_ORDER.map((id) => {
          const d = DRUGS[id], cap = theoCapacity(d);
          return `<div class="drug-card${id === api.drug ? ' on' : ''}" data-drug="${id}">
            <div class="dc-name">${d.name}</div><div class="dc-form">${d.short} · ${d.form}</div>
            <div class="dc-cap">${cap.toFixed(2)}<small>mmol/g</small></div>
            <div class="dc-note">${d.good}</div>
          </div>`;
        }).join('')}
      </div>
      <p class="note" style="margin-top:8px">点击卡片可切换“对比样品”；3D 台面上的样品盘会同步高亮。实验台固定使用复方参考样（8.80 mmol/g）完成 SOP。</p>
    </div>
    <div class="wcard" style="margin-top:12px">
      <div class="wk">三个必须自己回答的问题</div>
      <div class="ws-grid g3" style="margin-top:4px">
        <div><div class="wv"><b>1.</b> 如果加入的 HCl 不足 10.00 mmol，容量会偏大还是偏小？</div></div>
        <div><div class="wv"><b>2.</b> 为什么碳酸盐的终点比氢氧化物更“钝”？</div></div>
        <div><div class="wv"><b>3.</b> 容量最大的药，为什么不一定最适合所有患者？</div></div>
      </div>
    </div>`,
    mount(root) {
      root.querySelectorAll('[data-shot]').forEach((b) => b.onclick = () => { api.closeWS(); api.goShot(+b.dataset.shot); });
      root.querySelectorAll('.drug-card[data-drug]').forEach((b) => b.onclick = () => api.setDrug(b.dataset.drug));
    }
  };
}

function drawMicro(cv) {
  if (!cv) return;
  const loop = () => {
    if (!document.body.contains(cv)) return;
    const { g, w, h } = fit(cv, 150);
    g.clearRect(0, 0, w, h);
    const t = performance.now() / 1000;
    const cx = w * 0.5, cy = h * 0.55;
    g.fillStyle = 'rgba(99,245,223,.06)';
    g.beginPath(); g.arc(cx, cy, Math.min(w, h) * 0.42, 0, 6.283); g.fill();
    const items = [
      { n: 'H⁺', c: '#ff7d6b', r: 9 },
      { n: 'H⁺', c: '#ff7d6b', r: 8 },
      { n: 'OH⁻', c: '#7dc4ff', r: 9 },
      { n: 'HCO₃⁻', c: '#f6c177', r: 8 },
      { n: 'CO₃²⁻', c: '#b79cff', r: 8 },
      { n: 'H₂O', c: '#63f5df', r: 7 }
    ];
    items.forEach((it, i) => {
      const a = t * (0.25 + i * 0.03) + i * 1.7;
      const rr = Math.min(w, h) * (0.12 + 0.24 * ((i * 37) % 10) / 10);
      const x = cx + Math.cos(a) * rr * 1.5;
      const y = cy + Math.sin(a * 0.8) * rr * 0.7;
      g.beginPath(); g.arc(x, y, it.r, 0, 6.283);
      g.fillStyle = it.c + '22'; g.fill();
      g.strokeStyle = it.c; g.lineWidth = 1; g.stroke();
      g.fillStyle = it.c; g.font = '9px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(it.n, x, y + 0.5);
    });
    g.fillStyle = 'rgba(180,220,235,.65)'; g.font = '9px monospace'; g.textAlign = 'left';
    g.fillText('H⁺ + OH⁻ → H₂O　　H⁺ + CO₃²⁻ → HCO₃⁻', 10, h - 10);
    requestAnimationFrame(loop);
  };
  loop();
}

/* ------------------------------------------------------------ 数据 */
function dataWS(api, tab) {
  const tabs = [
    { id: 'live', name: '实时曲线' },
    { id: 'table', name: '数据表' },
    { id: 'repeat', name: '平行测定' }
  ];
  const cur = tabs.some((t) => t.id === tab) ? tab : 'live';
  const S = api.S;
  const V = api.currentV();
  const cap = V > 0.05 ? api.capacityFromV(V) : null;
  return {
    title: '数据 · 从曲线到结论', sub: 'TITRATION CURVE / DATA LOG', tabs, tab: cur,
    html: `
      <div class="kpi-row">
        <div class="kpi"><span>V(NaOH)</span><b id="dvV">${fmt(V)}<small>mL</small></b></div>
        <div class="kpi"><span>pH</span><b id="dvPH">${fmt(S.pH)}</b></div>
        <div class="kpi"><span>抗酸容量</span><b id="dvCap">${cap ? fmt(cap) : '—'}<small>mmol/g</small></b></div>
        <div class="kpi"><span>温度</span><b id="dvT">${fmt(S.temp, 1)}<small>°C</small></b></div>
        <div class="kpi"><span>记录点数</span><b id="dvN">${api.hist.length}</b></div>
      </div>
      <div class="ws-grid ${cur === 'repeat' ? 'g2' : ''}">
        <div class="wcard">
          <div class="wk">滴定曲线 · pH–V</div>
          <div class="curve-box"><canvas id="wsCurve" style="width:100%;height:250px"></canvas></div>
          <div class="legend"><span><i></i>理论（37 °C 完全反应）</span><span><i class="gold"></i>实测点</span><span><i class="violet"></i>终点 pH 3.50</span></div>
          <p class="note" style="margin-top:8px">理论曲线由回滴定模型实时计算；实测点只在滴定过程中真实采样，不预填。</p>
        </div>
        ${cur === 'repeat' ? `<div class="wcard">
          <div class="wk">平行测定 · 3 次</div>
          <p class="note">以当前终点体积为基准，叠加 ±0.12 mL 的读数与终点误差，模拟三次平行滴定。</p>
          <div id="wsRepeat" style="margin-top:10px"></div>
          <button class="btn" id="wsRepeatBtn" style="margin-top:12px">重新测定</button>
        </div>` : `<div class="wcard">
          <div class="wk">实时数据表</div>
          <div style="max-height:292px;overflow:auto"><table class="data-table" id="wsTable">
            <thead><tr><th>#</th><th>V/mL</th><th>pH</th><th>T/°C</th></tr></thead><tbody></tbody>
          </table></div>
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
            <button class="btn" id="wsExport">导出 CSV</button>
            <button class="btn ghost" id="wsJSON">导出 JSON</button>
            <button class="btn ghost" id="wsSample">载入示例</button>
          </div>
        </div>`}
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">怎么读这条曲线</div>
        <div class="ws-grid g3">
          <div><div class="wv"><b>起点</b> pH ≈ 1，说明酸大量过量；此时滴入的 NaOH 先中和游离酸。</div></div>
          <div><div class="wv"><b>缓冲段</b> pH 3–5 附近变缓，是碳酸盐/CO₂ 体系在“托住”pH。</div></div>
          <div><div class="wv"><b>终点</b> pH 3.50 处打竖线，对应体积 V_end 直接进入容量公式。</div></div>
        </div>
      </div>`,
    mount(root) {
      const cv = root.querySelector('#wsCurve');
      drawCurve(api, cv);
      const table = root.querySelector('#wsTable');
      const fill = () => {
        if (!table) return;
        const tb = table.querySelector('tbody'); if (!tb) return;
        tb.innerHTML = api.hist.slice(-80).map((h, i) => `<tr><td>${i + 1}</td><td>${fmt(h.V)}</td><td>${fmt(h.pH)}</td><td>${fmt(h.T, 1)}</td></tr>`).join('') ||
          `<tr><td colspan="4" style="color:var(--dim2)">还没有记录。回到实验台开始滴定，或点「载入示例」。</td></tr>`;
      };
      fill();
      const ex = root.querySelector('#wsExport'); if (ex) ex.onclick = () => api.exportCSV();
      const js = root.querySelector('#wsJSON'); if (js) js.onclick = () => api.exportJSON();
      const sm = root.querySelector('#wsSample'); if (sm) sm.onclick = () => {
        if (!api.hist.length) {
          for (let v = 0; v <= 30; v += 0.5) api.hist.push({ t: new Date(), V: +v.toFixed(2), pH: +api.phAt(v).toFixed(2), T: 37 });
          api.X.ctx.toast('已载入 61 个示例点（仅用于演示曲线）');
          fill(); drawCurve(api, cv);
        }
      };
      const rep = root.querySelector('#wsRepeatBtn');
      if (rep) { runParallel(api, root.querySelector('#wsRepeat')); rep.onclick = () => runParallel(api, root.querySelector('#wsRepeat')); }
      // 记录刷新函数，供主循环调用
      const ref = () => {
        const S = api.S, V = api.currentV(), cap = api.capacityFromV(V);
        const set = (id, v) => { const e = root.querySelector(id); if (e) e.innerHTML = v; };
        set('#dvV', fmt(V) + '<small>mL</small>');
        set('#dvPH', fmt(S.pH));
        set('#dvCap', (V > 0.05 ? fmt(api.capacityFromV(V)) : '—') + '<small>mmol/g</small>');
        set('#dvT', fmt(S.temp, 1) + '<small>°C</small>');
        set('#dvN', String(api.hist.length));
        drawCurve(api, cv);
        fill();
      };
      api.refreshWSData = ref;
      return ref;
    },
    refresh() { api.refreshWSData && api.refreshWSData(); }
  };
}

function drawCurve(api, cv) {
  if (!cv) return;
  const { g, w, h } = fit(cv, 250);
  g.clearRect(0, 0, w, h);
  const padL = 40, padR = 16, padT = 12, padB = 26;
  const x0 = padL, x1 = w - padR, y0 = padT, y1 = h - padB;
  const X = (v) => x0 + (v / 50) * (x1 - x0);
  const Y = (p) => y1 - (clamp(p, 0, 14) / 14) * (y1 - y0);
  g.strokeStyle = 'rgba(140,220,240,.09)'; g.lineWidth = 1;
  for (let i = 0; i <= 5; i++) { const x = x0 + (x1 - x0) * i / 5; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
  for (let i = 0; i <= 7; i++) { const y = y0 + (y1 - y0) * i / 7; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
  g.strokeStyle = 'rgba(183,156,255,.5)'; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(x0, Y(3.5)); g.lineTo(x1, Y(3.5)); g.stroke(); g.setLineDash([]);
  g.beginPath();
  for (let i = 0; i <= 220; i++) {
    const v = i / 220 * 50, ph = api.phFull(v);
    const x = X(v), y = Y(ph);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.strokeStyle = 'rgba(99,245,223,.85)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(246,193,119,.9)';
  for (const pt of api.hist) {
    const x = X(pt.V), y = Y(pt.pH);
    g.beginPath(); g.arc(x, y, 2.4, 0, 6.283); g.fill();
  }
  const V = api.currentV();
  if (V > 0) {
    const x = X(V), y = Y(api.S.pH);
    g.beginPath(); g.arc(x, y, 4.5, 0, 6.283); g.fillStyle = '#ffd391'; g.fill();
    g.strokeStyle = 'rgba(255,211,145,.5)'; g.beginPath(); g.arc(x, y, 8, 0, 6.283); g.stroke();
  }
  g.fillStyle = 'rgba(150,200,215,.6)'; g.font = '9px monospace';
  g.fillText('pH', 10, 16); g.textAlign = 'right'; g.fillText('V(NaOH) / mL', w - 12, h - 8);
  g.textAlign = 'left'; g.fillText('3.50', 6, Y(3.5) + 3);
  g.textAlign = 'center';
  for (let i = 0; i <= 5; i++) g.fillText(String(i * 10), X(i * 10), h - 10);
  g.textAlign = 'right';
  for (let i = 0; i <= 2; i++) g.fillText(String(i * 7), 34, Y(i * 7) + 3);
}

function runParallel(api, box) {
  if (!box) return;
  const base = api.currentV() || 29.6;
  const runs = [1, 2, 3].map(() => {
    const v = base + (Math.random() - 0.5) * 0.24;
    return { v, cap: api.capacityFromV(v) };
  });
  const mean = runs.reduce((a, r) => a + r.cap, 0) / 3;
  const dev = Math.max(...runs.map((r) => Math.abs(r.cap - mean)));
  const sd = Math.sqrt(runs.reduce((a, r) => a + (r.cap - mean) ** 2, 0) / 2);
  const rsd = mean ? sd / mean * 100 : 0;
  box.innerHTML = `
    <table class="data-table">
      <thead><tr><th>#</th><th>V_end / mL</th><th>容量 / mmol·g⁻¹</th></tr></thead>
      <tbody>${runs.map((r, i) => `<tr><td>${i + 1}</td><td>${fmt(r.v)}</td><td>${fmt(r.cap)}</td></tr>`).join('')}</tbody>
    </table>
    <div class="plug-out" style="margin-top:10px">均值 <b>${fmt(mean)}</b> mmol/g　极差 ${fmt(dev * 2)}　RSD <b>${fmt(rsd)}%</b><br><span class="mini-note">相对标准偏差按 3 次平行测定估算；≤0.3% 视为精密度良好。</span></div>`;
}

/* ------------------------------------------------------------ 应用 */
function applyWS(api, tab) {
  const tabs = [{ id: 'compare', name: '药品对比' }, { id: 'clinical', name: '临床情境' }];
  const cur = tabs.some((t) => t.id === tab) ? tab : 'compare';
  const d = DRUGS[api.drug];
  return {
    title: '应用 · 容量不是越大越好', sub: 'FROM DATA TO DECISION', tabs, tab: cur,
    html: cur === 'clinical' ? `
      <div class="ws-grid g3">
        <div class="wcard hl"><div class="wk">情境 A · 偶发反酸</div><div class="wv">加班后夜间偶发反酸，希望<b>几分钟内</b>缓解，能接受轻微嗳气。</div><div class="note" style="margin-top:8px">倾向：碳酸氢钠类，起效快；但不宜长期大量。</div></div>
        <div class="wcard hl"><div class="wk">情境 B · 夜间反流</div><div class="wv">每周 2–3 次夜间反流，希望<b>作用持久、不产气</b>，但长期便秘。</div><div class="note" style="margin-top:8px">倾向：铝/镁复方或氢氧化镁，兼顾时长与排便。</div></div>
        <div class="wcard hl"><div class="wk">情境 C · 肾功能不全</div><div class="wv">eGFR 下降，需避免<b>铝/镁蓄积</b>风险，优先选择不含铝镁的短期方案。</div><div class="note" style="margin-top:8px">倾向：碳酸钙短期使用并评估高钙风险；需医生指导。</div></div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">把数据带回实验台</div>
        <div class="wv">临床决策至少同时看四个量：<b>单位质量容量</b>、<b>起效速度</b>、<b>产气/排便副作用</b>、<b>患者肾功能与用药时长</b>。抗酸容量只回答“能中和多少”，不回答“适不适合”。</div>
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" data-shot="6">看样品盘</button>
          <button class="btn ghost" data-ws="data">回到数据</button>
        </div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">安全边界</div>
        <div class="wv">本平台为化学教学模拟，不构成医疗建议。药物选择需结合说明书、肾功能、电解质与合并用药，由医生或药师判断。</div>
      </div>` : `
      <div class="kpi-row">
        <div class="kpi"><span>当前对比样品</span><b id="apName" style="font-size:16px">${d.name}</b></div>
        <div class="kpi"><span>理论容量</span><b id="apCap">${theoCapacity(d).toFixed(2)}<small>mmol/g</small></b></div>
        <div class="kpi"><span>1 g 可中和 HCl</span><b id="apHCl">${(theoCapacity(d) * 36.46).toFixed(0)}<small>mg</small></b></div>
        <div class="kpi"><span>产气</span><b id="apGas" style="font-size:15px">${d.gas ? '是 · CO₂' : '否'}</b></div>
      </div>
      <div class="drug-grid">
        ${DRUG_ORDER.map((id) => {
          const x = DRUGS[id], cap = theoCapacity(x);
          return `<div class="drug-card${id === api.drug ? ' on' : ''}" data-drug="${id}">
            <div class="dc-name">${x.name}</div><div class="dc-form">${x.short}</div>
            <div class="dc-cap">${cap.toFixed(1)}<small>mmol/g</small></div>
            <div class="dc-note">${x.good}</div>
            <div class="dc-badge">${x.gas ? '<span class="tag gold">产气</span>' : '<span class="tag">不产气</span>'}</div>
          </div>`;
        }).join('')}
      </div>
      <div class="ws-grid g2" style="margin-top:12px">
        <div class="wcard">
          <div class="wk">单位质量抗酸容量</div>
          <div class="curve-box"><canvas id="apBars" style="width:100%;height:220px"></canvas></div>
          <p class="note" style="margin-top:6px">按理论计量比 k·1000/M 计算；实验值受溶解度、反应时间与终点判断影响。</p>
        </div>
        <div class="wcard" id="apDetail">
          <div class="wk">${d.name} · ${d.short}</div>
          <div class="wv" style="font-family:var(--mono);font-size:11px;line-height:1.9">${d.eq}</div>
          <div class="wv" style="margin-top:10px">${d.note}</div>
          <div style="margin-top:10px"><span class="tag">起效 ${d.speed >= 3.5 ? '快' : d.speed >= 2.5 ? '中' : '慢'}</span><span class="tag gold">${d.gas ? '产气' : '不产气'}</span><span class="tag violet">${d.side}</span></div>
          <div class="note" style="margin-top:10px">适合：${d.good}</div>
        </div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">为什么“容量最大”不等于“最好”</div>
        <div class="wv">容量只描述单位质量能中和多少酸。真实用药还要权衡：起效速度（碳酸氢钠最快）、产气（碳酸盐产 CO₂，可能嗳气/腹胀）、排便倾向（铝便秘、镁轻泻）、以及肾功能不全时的铝/镁蓄积风险。复方铝镁片正是用配比去“抵消”副作用，而不是简单叠加容量。</div>
      </div>`,
    mount(root) {
      root.querySelectorAll('[data-drug]').forEach((b) => b.onclick = () => {
        api.setDrug(b.dataset.drug);
        const d = DRUGS[b.dataset.drug];
        const set = (id, v) => { const e = root.querySelector(id); if (e) e.innerHTML = v; };
        set('#apName', d.name); set('#apCap', theoCapacity(d).toFixed(2) + '<small>mmol/g</small>');
        set('#apHCl', (theoCapacity(d) * 36.46).toFixed(0) + '<small>mg</small>');
        set('#apGas', d.gas ? '是 · CO₂' : '否');
        root.querySelectorAll('.drug-card').forEach((x) => x.classList.toggle('on', x.dataset.drug === b.dataset.drug));
        const det = root.querySelector('#apDetail');
        if (det) det.innerHTML = `<div class="wk">${d.name} · ${d.short}</div>
          <div class="wv" style="font-family:var(--mono);font-size:11px;line-height:1.9">${d.eq}</div>
          <div class="wv" style="margin-top:10px">${d.note}</div>
          <div style="margin-top:10px"><span class="tag">起效 ${d.speed >= 3.5 ? '快' : d.speed >= 2.5 ? '中' : '慢'}</span><span class="tag gold">${d.gas ? '产气' : '不产气'}</span><span class="tag violet">${d.side}</span></div>
          <div class="note" style="margin-top:10px">适合：${d.good}</div>`;
        drawBars(api, root.querySelector('#apBars'), b.dataset.drug);
      });
      root.querySelectorAll('[data-shot]').forEach((b) => b.onclick = () => { api.closeWS(); api.goShot(+b.dataset.shot); });
      root.querySelectorAll('[data-ws]').forEach((b) => b.onclick = () => api.openWS(b.dataset.ws));
      drawBars(api, root.querySelector('#apBars'), api.drug);
    }
  };
}

function drawBars(api, cv, active) {
  if (!cv) return;
  const { g, w, h } = fit(cv, 220);
  g.clearRect(0, 0, w, h);
  const max = 40;
  const rowH = (h - 30) / DRUG_ORDER.length;
  DRUG_ORDER.forEach((id, i) => {
    const d = DRUGS[id], cap = theoCapacity(d);
    const y = 10 + i * rowH;
    const bw = (cap / max) * (w - 150);
    g.fillStyle = 'rgba(140,220,240,.06)'; g.fillRect(110, y + 4, w - 150, rowH - 12);
    g.fillStyle = id === active ? 'rgba(99,245,223,.55)' : 'rgba(99,245,223,.20)';
    g.fillRect(110, y + 4, bw, rowH - 12);
    g.fillStyle = id === active ? '#eafffb' : '#9fc2ce';
    g.font = (id === active ? '600 ' : '') + '10px "Microsoft YaHei"';
    g.textAlign = 'right'; g.fillText(d.name, 102, y + rowH / 2 + 3);
    g.textAlign = 'left'; g.fillStyle = id === active ? '#ffd391' : '#8aa7b4';
    g.font = '10px monospace'; g.fillText(cap.toFixed(2), 116 + bw + 6, y + rowH / 2 + 3);
  });
  g.strokeStyle = 'rgba(140,220,240,.12)';
  for (let v = 0; v <= 40; v += 10) {
    const x = 110 + (v / max) * (w - 150);
    g.beginPath(); g.moveTo(x, 6); g.lineTo(x, h - 18); g.stroke();
    g.fillStyle = 'rgba(140,180,195,.5)'; g.font = '8px monospace'; g.textAlign = 'center'; g.fillText(String(v), x, h - 6);
  }
}

/* ------------------------------------------------------------ 案例 */
function casesWS(api, tab) {
  return {
    title: '案例 · 全球 3D 互动平台怎么做', sub: 'BENCHMARK / WHAT WE ADOPTED', tabs: [], tab: null,
    html: `
      <div class="wcard hl">
        <div class="wk">一句话结论</div>
        <div class="wv" style="font-size:13px">这个实验的 3D 价值不在“把实验室搬进浏览器”，而在<b>看不见的过程可视化</b>与<b>误差手感</b>：片剂崩解、H⁺ 被消耗、凹液面读数、超终点。下面 9 个平台分别贡献了一块拼图。</div>
      </div>
      <div class="case-grid" style="margin-top:12px">
        ${CASES.map((c) => `
          <div class="case-card">
            <div class="cc-top"><div class="cc-name">${c.name}</div><div class="cc-org">${c.org}</div></div>
            <div class="cc-idea">${c.idea}</div>
            <div class="cc-adopt"><b>本平台落地：</b>${c.adopt}</div>
            <div style="margin-top:8px"><a href="${c.url}" target="_blank" rel="noopener" style="color:var(--cyan);font:9.5px var(--mono);letter-spacing:.04em;text-decoration:none">${c.url.replace(/^https?:\/\//, '')} ↗</a></div>
          </div>`).join('')}
      </div>
      <div class="wcard" style="margin-top:14px">
        <div class="wk">由此确定的产品决策</div>
        <div class="ws-grid g3" style="margin-top:4px">
          <div><div class="wv"><b>01 引导式探究</b><br>不写说明书，靠器材与提示引导；四种模式控制提示深度。</div></div>
          <div><div class="wv"><b>02 自由 + 可审计</b><br>允许跳步、自由拆解；事件与读数可导出 CSV/JSON。</div></div>
          <div><div class="wv"><b>03 三重表征</b><br>宏观台面、微观粒子、符号曲线在同一场景切换。</div></div>
          <div><div class="wv"><b>04 图表联动</b><br>滴一滴，曲线长一格；终点竖线随体积移动。</div></div>
          <div><div class="wv"><b>05 镜头叙事</b><br>8 组电影机位 + 字幕与引导问题，服务录课与课前演示。</div></div>
          <div><div class="wv"><b>06 插件化</b><br>读数、误差、平行、导出、颜色、镜头各自独立可开关。</div></div>
        </div>
      </div>
      <div class="wcard" style="margin-top:12px">
        <div class="wk">来源与边界</div>
        <div class="note">以上平台信息来自其官方站点与公开文档（2026-11 核对）。本平台是教学模拟，不构成医疗建议；化学结论需经教师审核后用于课堂。WebXR 手部追踪需要头显与安全上下文；无头显时使用 VR 模拟。</div>
      </div>`,
    mount(root) { }
  };
}

/* ------------------------------------------------------------ 插件中心 */
function pluginsWS(api, tab) {
  let active = tab && PLUGINS.some((p) => p.id === tab) ? tab : api.X.plugin;
  if (api.X.enabled[active] === false) active = (PLUGINS.find((p) => api.X.enabled[p.id] !== false) || PLUGINS[0]).id;
  api.X.plugin = active;
  return {
    title: '插件 · 把课堂动作拆成可开关的小工具', sub: 'PLUGIN HUB / 6 MODULES', tabs: [], tab: active,
    html: `
      <div class="plug-grid">
        ${PLUGINS.map((p) => `
          <div class="plug-card" data-plug-open="${p.id}">
            <div class="pc-top"><div class="pc-ico">${pluginIcon(p.icon)}</div><div class="pc-name">${p.name}</div></div>
            <div class="pc-desc">${p.desc}</div>
            <div class="pc-foot"><span>${p.tag}</span><span class="switch ${api.X.enabled[p.id] ? 'on' : ''}" data-plug-toggle="${p.id}"></span></div>
          </div>`).join('')}
      </div>
      <div class="plug-layout" style="margin-top:16px">
        <div class="plug-nav">
          ${PLUGINS.map((p) => `<button data-plug="${p.id}" class="${p.id === active ? 'on' : ''}">${pluginIcon(p.icon)}${p.name}</button>`).join('')}
          <div style="height:1px;background:var(--line);margin:5px 4px"></div>
          <button data-plugin-doc="1">插件开发接口</button>
        </div>
        <div class="plug-stage"></div>
      </div>`,
    mount(root) {
      root.querySelectorAll('[data-plug-open]').forEach((c) => c.addEventListener('click', (e) => {
        if (e.target.closest('[data-plug-toggle]')) return;
        const id = c.dataset.plugOpen;
        if (!api.X.enabled[id]) { api.toast('插件已关闭，请先打开开关'); return; }
        api.openPlugin(id);
      }));
      root.querySelectorAll('[data-plug-toggle]').forEach((sw) => sw.onclick = (e) => {
        e.stopPropagation();
        const id = sw.dataset.plugToggle;
        api.X.enabled[id] = !api.X.enabled[id];
        sw.classList.toggle('on', api.X.enabled[id]);
        try { localStorage.setItem('superlab.plugins', JSON.stringify(api.X.enabled)); } catch (err) { }
        const idx = PLUGINS.findIndex((p) => p.id === id);
        const dockBtn = document.querySelectorAll('.pdock')[idx];
        if (dockBtn) dockBtn.classList.toggle('off', !api.X.enabled[id]);
        api.toast((api.X.enabled[id] ? '已启用：' : '已关闭：') + PLUGINS[idx].name);
        if (id === active) {
          const next = api.X.enabled[id] ? id : (PLUGINS.find((p) => api.X.enabled[p.id] !== false) || PLUGINS[0]).id;
          api.openPlugin(next);
        }
      });
      root.querySelectorAll('[data-plug]').forEach((b) => b.onclick = () => api.openPlugin(b.dataset.plug));
      const doc = root.querySelector('[data-plugin-doc]');
      if (doc) doc.onclick = () => {
        const stage = root.querySelector('.plug-stage');
        stage.innerHTML = pluginDoc();
      };
      api.openPlugin(active);
    }
  };
}

function pluginIcon(name) {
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

function pluginDoc() {
  return `<h3>插件开发接口</h3><div class="psub">WINDOW.LAB / WINDOW.SUPERLAB</div>
    <div class="wv" style="font-size:12px;line-height:1.8">每个插件是一个独立对象，读取实验状态、渲染自己的面板，不直接改实验数据。新增插件只需要在 <code>data.js</code> 的 <code>PLUGINS</code> 注册，并在 <code>workspaces.js</code> 的 <code>buildPlugin()</code> 里实现。</div>
    <pre style="background:rgba(2,9,13,.6);border:1px solid var(--line);border-radius:10px;padding:14px;overflow:auto;font:10.5px/1.7 var(--mono);color:#b9d9e3;margin-top:12px">{
  id: 'my-plugin',
  name: '我的插件',
  icon: 'eye',
  desc: '一句话说明',
  tag: 'EXTRA'
}

// buildPlugin(api, id) 返回
{
  name, tag, html,
  mount(stage) { /* 绑定 DOM / 画布 */ }
}

// 可用 API
api.S              // 实验状态 { V, pH, temp, step, done, ... }
api.currentV()     // 当前终点体积
api.capacityFromV(V)
api.phAt(V)        // 回滴定模型 pH
api.hist           // 滴定采样记录
api.goShot(i)      // 0..7 电影机位
api.setDrug(id)    // nahco3 | caco3 | aloh3 | mgoh2 | combo
api.exportCSV()    // 导出实验数据</pre>
    <div class="note" style="margin-top:10px">插件默认全部启用；开关状态存在 localStorage，下一次打开仍保留。</div>`;
}

/* ------------------------------------------------------------ 插件实现 */
export function buildPlugin(api, id) {
  const S = api.S;
  const baseV = () => api.currentV() || 29.6;
  if (id === 'reading') {
    const state = { eye: 0 };
    return {
      name: '视差读数训练', tag: 'READING / MENISCUS',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">滴定管是「0 在上、50 在下」。拖动视线高度，观察凹液面最低点的<b style="color:var(--cyan)">表观读数</b>如何偏移；把视线调回平视，误差才会归零。</p>
        <canvas id="plRead" width="560" height="300"></canvas>
        <div class="plug-row"><label>视线高度</label><input id="plEye" type="range" min="-1" max="1" step="0.01" value="0"><span class="val" id="plEyeTxt">平视</span></div>
        <div class="plug-out" id="plReadOut"></div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn" id="plEyeReset">视线回正</button><button class="btn ghost" id="plReadRec">记录一次练习读数</button></div>`,
      mount(stage) {
        const cv = stage.querySelector('#plRead');
        const rng = stage.querySelector('#plEye');
        const out = stage.querySelector('#plReadOut');
        const txt = stage.querySelector('#plEyeTxt');
        const draw = () => {
          const { g, w, h } = fit(cv, 300);
          g.clearRect(0, 0, w, h);
          const actual = clamp(baseV(), 0, 50);
          const eye = state.eye;
          const app = actual + eye * 0.32;
          const lo = Math.max(0, actual - 2.2), hi = lo + 4.4;
          const Y = (v) => 20 + (v - lo) / (hi - lo) * (h - 60);
          const xL = w * 0.30, xR = w * 0.62, xInL = xL + 12, xInR = xR - 12;
          // 管身
          g.fillStyle = 'rgba(180,235,245,.05)'; g.fillRect(xL, 8, xR - xL, h - 30);
          g.strokeStyle = 'rgba(170,230,245,.5)'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(xL, 8); g.lineTo(xL, h - 26); g.moveTo(xR, 8); g.lineTo(xR, h - 26); g.stroke();
          // 液体
          const yMen = Y(actual);
          g.fillStyle = 'rgba(99,245,223,.14)'; g.fillRect(xInL, yMen, xInR - xInL, h - 26 - yMen);
          // 刻度
          g.strokeStyle = 'rgba(220,245,250,.55)'; g.fillStyle = 'rgba(200,230,240,.55)'; g.font = '9px monospace'; g.textAlign = 'right';
          for (let i = 0; i <= 44; i++) {
            const v = lo + i * 0.1;
            if (v > hi) break;
            const y = Y(v);
            const big = Math.abs(v - Math.round(v)) < 0.001;
            const mid = Math.abs(v * 2 - Math.round(v * 2)) < 0.001;
            const len = big ? 22 : mid ? 14 : 8;
            g.beginPath(); g.moveTo(xInL, y); g.lineTo(xInL + len, y); g.stroke();
            if (big) g.fillText(v.toFixed(0), xInL - 4, y + 3);
          }
          // 凹液面
          g.beginPath(); g.moveTo(xInL, yMen);
          g.quadraticCurveTo((xInL + xInR) / 2, yMen + 10, xInR, yMen);
          g.strokeStyle = 'rgba(140,255,240,.95)'; g.lineWidth = 2; g.stroke();
          // 视线
          const menBottom = yMen + 5;
          const eyeY = menBottom - eye * 62;
          g.strokeStyle = eye > 0.03 ? 'rgba(255,125,107,.8)' : eye < -0.03 ? 'rgba(125,196,255,.8)' : 'rgba(246,193,119,.8)';
          g.setLineDash([5, 4]); g.beginPath(); g.moveTo(70, eyeY); g.lineTo(xInR, menBottom + eye * 8); g.stroke(); g.setLineDash([]);
          // 眼睛
          g.fillStyle = 'rgba(220,245,250,.85)'; g.beginPath(); g.arc(58, eyeY, 10, 0, 6.283); g.fill();
          g.fillStyle = '#041014'; g.beginPath(); g.arc(60, eyeY, 4, 0, 6.283); g.fill();
          // 标注
          g.fillStyle = 'rgba(150,200,215,.7)'; g.font = '9px monospace'; g.textAlign = 'center';
          g.fillText(eye > .03 ? '俯视' : eye < -.03 ? '仰视' : '平视', 58, eyeY + 26);
          g.textAlign = 'left'; g.fillStyle = 'rgba(246,193,119,.9)';
          g.fillText('表观读数 ' + app.toFixed(2) + ' mL', xR + 18, menBottom + 4);
          const dv = app - actual;
          out.innerHTML = `真实液面 <b>${actual.toFixed(2)}</b> mL　表观读数 <b>${app.toFixed(2)}</b> mL　偏差 <b>${dv >= 0 ? '+' : ''}${dv.toFixed(2)}</b> mL<br>换算容量偏差 <b>${(dv * 0.125).toFixed(3)}</b> mmol/g　<span class="mini-note">俯视读数偏大 → 容量偏小</span>`;
          txt.textContent = eye > .03 ? '俯视 +' + (eye * 0.32).toFixed(2) : eye < -.03 ? '仰视 −' + (-eye * 0.32).toFixed(2) : '平视';
        };
        rng.oninput = () => { state.eye = +rng.value; draw(); };
        stage.querySelector('#plEyeReset').onclick = () => { state.eye = 0; rng.value = 0; draw(); };
        stage.querySelector('#plReadRec').onclick = () => api.toast('练习读数已记录（不写入实验数据）');
        draw();
      }
    };
  }
  if (id === 'error') {
    const cases = [
      { k: 'level', n: '平视（正确）', d: 0, why: '视线与凹液面最低点相平。' },
      { k: 'down', n: '俯视读数', d: 0.20, why: '眼睛高于液面，看到的是近侧管壁刻度，读数偏大。' },
      { k: 'up', n: '仰视读数', d: -0.20, why: '眼睛低于液面，读数偏小。' },
      { k: 'over', n: '滴定过量', d: 0.50, why: '超过终点仍继续滴加，消耗的 NaOH 偏多，容量偏小。' }
    ];
    let cur = 1;
    return {
      name: '误差归因演示', tag: 'ERROR BUDGET',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">同一份样品，只改变一个操作错误，看抗酸容量如何偏移。以当前终点体积为基准（未滴定时用 29.60 mL 示例）。</p>
        <div class="plug-row" style="gap:6px" id="plErrBtns">${cases.map((c, i) => `<button class="btn ${i === cur ? '' : 'ghost'}" data-err="${i}" style="flex:0 0 auto">${c.n}</button>`).join('')}</div>
        <canvas id="plErr" width="560" height="300"></canvas>
        <div class="plug-out" id="plErrOut"></div>`,
      mount(stage) {
        const cv = stage.querySelector('#plErr');
        const out = stage.querySelector('#plErrOut');
        const draw = () => {
          const { g, w, h } = fit(cv, 300);
          g.clearRect(0, 0, w, h);
          const V0 = baseV();
          const cap0 = api.capacityFromV(V0);
          const c = cases[cur];
          const V = V0 + c.d;
          const cap = api.capacityFromV(V);
          const min = Math.min(cap0, cap) - 0.5, max = Math.max(cap0, cap) + 1.5;
          const barH = 34;
          const Y = (v) => h - 50 - (v - min) / (max - min) * (h - 110);
          const drawBar = (x, wBar, v, col, label) => {
            const y = Y(v);
            g.fillStyle = col; g.fillRect(x, y, wBar, h - 50 - y);
            g.fillStyle = '#eafffb'; g.font = '11px monospace'; g.textAlign = 'center';
            g.fillText(v.toFixed(2), x + wBar / 2, y - 8);
            g.fillStyle = 'rgba(180,215,230,.7)'; g.font = '9px "Microsoft YaHei"';
            g.fillText(label, x + wBar / 2, h - 26);
          };
          g.strokeStyle = 'rgba(140,220,240,.12)';
          for (let i = 0; i <= 4; i++) { const y = 20 + i * (h - 70) / 4; g.beginPath(); g.moveTo(50, y); g.lineTo(w - 30, y); g.stroke(); }
          drawBar(w * 0.30, 64, cap0, 'rgba(99,245,223,.30)', '基准');
          drawBar(w * 0.55, 64, cap, c.d === 0 ? 'rgba(99,245,223,.55)' : 'rgba(255,125,107,.45)', c.n);
          g.fillStyle = 'rgba(150,200,215,.6)'; g.font = '9px monospace'; g.textAlign = 'left';
          g.fillText('mmol/g', 10, 18);
          out.innerHTML = `${c.n}：V_end <b>${V.toFixed(2)}</b> mL（${c.d >= 0 ? '+' : ''}${c.d.toFixed(2)}）　容量 <b>${cap.toFixed(2)}</b> mmol/g　偏差 <b>${(cap - cap0).toFixed(3)}</b><br><span class="mini-note">${c.why}</span>`;
        };
        stage.querySelectorAll('[data-err]').forEach((b) => b.onclick = () => {
          cur = +b.dataset.err;
          stage.querySelectorAll('[data-err]').forEach((x) => x.classList.toggle('ghost', +x.dataset.err !== cur));
          draw();
        });
        draw();
      }
    };
  }
  if (id === 'parallel') {
    return {
      name: '平行测定', tag: 'REPEATABILITY',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">以当前终点体积为基准，叠加 ±0.12 mL 的读数/终点误差，模拟三次平行滴定。精密度看 RSD，准确度看均值与参考值 8.80 的差。</p>
        <div class="plug-row"><button class="btn" id="plParBtn">重新测定</button><span class="mini-note">参考值 8.80 mmol/g · 允许 ±3%</span></div>
        <div id="plParBox"></div>`,
      mount(stage) {
        const box = stage.querySelector('#plParBox');
        const run = () => {
          const V = baseV();
          const runs = [1, 2, 3].map(() => { const v = V + (Math.random() - .5) * .24; return { v, cap: api.capacityFromV(v) }; });
          const mean = runs.reduce((a, r) => a + r.cap, 0) / 3;
          const sd = Math.sqrt(runs.reduce((a, r) => a + (r.cap - mean) ** 2, 0) / 2);
          const rsd = mean ? sd / mean * 100 : 0;
          const ok = Math.abs(mean - 8.8) / 8.8 <= .03;
          box.innerHTML = `<table class="data-table"><thead><tr><th>#</th><th>V_end / mL</th><th>容量 / mmol·g⁻¹</th><th>与均值差</th></tr></thead>
            <tbody>${runs.map((r, i) => `<tr><td>${i + 1}</td><td>${r.v.toFixed(2)}</td><td>${r.cap.toFixed(3)}</td><td>${(r.cap - mean).toFixed(3)}</td></tr>`).join('')}</tbody></table>
            <div class="plug-out">均值 <b>${mean.toFixed(3)}</b>　RSD <b>${rsd.toFixed(2)}%</b>　${ok ? '<span style="color:var(--ok)">在 ±3% 内</span>' : '<span style="color:var(--warn)">超出 ±3%，检查读数与终点</span>'}</div>`;
        };
        stage.querySelector('#plParBtn').onclick = run; run();
      }
    };
  }
  if (id === 'export') {
    return {
      name: '数据导出', tag: 'CSV / JSON',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">导出当前实验的体积、pH、温度与终点记录。数据只包含本次页面会话内真实采样的点；没有滴定时建议先载入示例。</p>
        <div class="plug-row"><button class="btn" id="plExCsv">导出 CSV</button><button class="btn ghost" id="plExJson">导出 JSON</button><button class="btn ghost" id="plExCopy">复制 CSV</button></div>
        <pre id="plExPre" style="max-height:300px;overflow:auto;background:rgba(2,9,13,.55);border:1px solid var(--line);border-radius:10px;padding:12px;font:10px/1.7 var(--mono);color:#b9d9e3"></pre>`,
      mount(stage) {
        const pre = stage.querySelector('#plExPre');
        const csv = () => {
          const rows = [['time', 'V_NaOH_mL', 'pH', 'T_C']];
          for (const h of api.hist) rows.push([h.t.toLocaleTimeString('zh-CN'), h.V, h.pH, h.T]);
          return rows.map((r) => r.join(',')).join('\n');
        };
        const upd = () => { pre.textContent = api.hist.length ? csv() : '（暂无滴定记录）'; };
        stage.querySelector('#plExCsv').onclick = () => api.exportCSV();
        stage.querySelector('#plExJson').onclick = () => api.exportJSON();
        stage.querySelector('#plExCopy').onclick = async () => { const ok = await api.copyText(csv()); api.toast(ok ? 'CSV 已复制' : '复制失败，请手动选择'); };
        upd(); setInterval(upd, 1200);
      }
    };
  }
  if (id === 'indicator') {
    let pH = 3.5;
    return {
      name: '终点颜色', tag: 'INDICATOR / pH',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">甲基橙（3.1–4.4，红→黄）与酚酞（8.2–10.0，无色→粉红）的变色区间。拖动 pH，液体颜色与终点判断同帧变化。</p>
        <div class="plug-row"><label>pH</label><input id="plPh" type="range" min="0" max="14" step="0.01" value="3.5"><span class="val" id="plPhTxt">3.50</span></div>
        <div style="display:flex;gap:14px;align-items:center;margin:14px 0">
          <div id="plSwatch" style="width:120px;height:120px;border-radius:14px;border:1px solid var(--line);background:#F0C43C;box-shadow:inset 0 0 40px rgba(0,0,0,.25)"></div>
          <div style="flex:1"><div class="wv" id="plIndTxt"></div><canvas id="plIndBar" style="width:100%;height:60px;margin-top:10px;border-radius:8px"></canvas></div>
        </div>
        <div class="plug-out" id="plIndOut"></div>`,
      mount(stage) {
        const rng = stage.querySelector('#plPh');
        const txt = stage.querySelector('#plPhTxt');
        const sw = stage.querySelector('#plSwatch');
        const out = stage.querySelector('#plIndOut');
        const ind = stage.querySelector('#plIndTxt');
        const bar = stage.querySelector('#plIndBar');
        const upd = () => {
          const col = pHColor(pH);
          sw.style.background = col; txt.textContent = pH.toFixed(2);
          const mo = pH <= 3.1 ? '红' : pH < 4.4 ? '橙' : '黄';
          const pp = pH <= 8.2 ? '无色' : pH < 10 ? '粉红' : '深粉红';
          ind.innerHTML = `甲基橙：<b style="color:${col}">${mo}</b>　酚酞：<b>${pp}</b><br><span class="mini-note">实验终点 pH 3.50：甲基橙应呈橙色；酚酞仍无色。</span>`;
          out.innerHTML = `pH = <b>${pH.toFixed(2)}</b>　液体颜色 <b style="color:${col}">${col.toUpperCase()}</b><br>${pH <= 3.5 ? '已到达/超过终点（酸仍过量）' : '尚未到达终点'}　剩余 H⁺ ≈ <b>${Math.max(0, 10 - 0.1 * (pH < 3.5 ? 29.6 : 29.6)).toFixed(2)}</b> mmol（示意）`;
          const { g, w, h } = fit(bar, 60);
          g.clearRect(0, 0, w, h);
          for (let x = 0; x < w; x++) { g.fillStyle = pHColor(x / w * 14); g.fillRect(x, 0, 1, h); }
          const mx = pH / 14 * w;
          g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(mx, 0); g.lineTo(mx, h); g.stroke();
          g.fillStyle = 'rgba(4,16,22,.55)'; g.fillRect(0, 0, 34, 12); g.fillStyle = '#dff8ff'; g.font = '8px monospace'; g.fillText('0', 3, 9);
          g.fillRect(w - 34, 0, 34, 12); g.fillText('14', w - 16, 9);
        };
        rng.oninput = () => { pH = +rng.value; upd(); };
        upd();
      }
    };
  }
  if (id === 'shots') {
    return {
      name: '镜头脚本', tag: 'CAMERA / STORYBOARD',
      html: `<p style="color:var(--dim);font-size:11.5px;line-height:1.7">8 组机位的世界坐标、FOV 与字幕。可以导出 JSON 交给录屏/剪辑，也可以直接播放巡游。</p>
        <div class="plug-row"><button class="btn" id="plShotTour">播放电影巡游</button><button class="btn ghost" id="plShotExport">导出镜头脚本</button></div>
        <div id="plShotList"></div>`,
      mount(stage) {
        const list = stage.querySelector('#plShotList');
        list.innerHTML = SHOTS.map((s, i) => `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px dashed rgba(140,220,240,.08)">
          <span style="font:9px var(--mono);color:var(--dim2);width:22px">${String(i + 1).padStart(2, '0')}</span>
          <div style="flex:1;min-width:0"><div style="font-size:11.5px;color:var(--ink2)">${s.name} · ${s.title}</div><div style="font:9px var(--mono);color:var(--dim2);margin-top:3px">pos ${s.pos.map((v) => v.toFixed(2)).join(', ')} · fov ${s.fov}</div></div>
          <button class="btn ghost" data-shotplay="${i}" style="flex:0 0 auto;padding:5px 9px">播放</button>
        </div>`).join('');
        list.querySelectorAll('[data-shotplay]').forEach((b) => b.onclick = () => { api.closeWS(); api.goShot(+b.dataset.shotplay, 1.4); });
        stage.querySelector('#plShotTour').onclick = () => { api.closeWS(); api.startTour(); };
        stage.querySelector('#plShotExport').onclick = () => {
          api.download('镜头脚本.json', JSON.stringify({ project: '抗酸剂抗酸容量测定 · 超级实验室', shots: SHOTS }, null, 2), 'application/json');
          api.toast('镜头脚本已导出');
        };
      }
    };
  }
  return { name: '插件', tag: '', html: '<p>未实现</p>', mount() { } };
}

/* ------------------------------------------------------------ 总入口 */

/* ------------------------------------------------------------ 教师用 */
function teachWS(api, tab) {
  const tabs = [
    { id: 'design', name: '教学设计' },
    { id: 'questions', name: '课堂问题' },
    { id: 'rubric', name: '评价量表' },
    { id: 'report', name: '实验报告' }
  ];
  const cur = tabs.some((t) => t.id === tab) ? tab : 'design';
  const report = `# 抗酸容量测定 · 实验报告

## 1. 研究问题
一片抗酸剂能中和多少胃酸？如何用回滴定把它变成可比较的数字？

## 2. 变量与控制
自变量：样品质量 / 抗酸剂种类
因变量：终点体积 V(NaOH) → 抗酸容量
控制变量：c(HCl)、V(HCl)、c(NaOH)、温度、指示剂、终点判据

## 3. 数据记录
| 项目 | 第1次 | 第2次 | 第3次 | 平均 |
|---|---|---|---|---|
| 样品质量 m/g |  |  |  |  |
| 终点体积 V/mL |  |  |  |  |
| 终点 pH |  |  |  |  |
| 温度/℃ |  |  |  |  |

## 4. 计算
n(NaOH)=cV
n(样品消耗 HCl)=n(HCl)₀−n(NaOH)
抗酸容量 = n(样品消耗 HCl)/m

## 5. 结论与误差
- 结论：
- 主要误差来源：□ 指示剂终点 □ 读数/视差 □ CO₂ 溶解 □ 称量 □ 温度
- 改进：

## 6. 迁移
如果某抗酸剂容量更大但产气明显，是否一定更好？请用证据说明。`;
  const body = {
    design: `<div class="ws-grid g2">
      <div class="wcard hl"><div class="wk">BIG IDEA / 大概念</div><div class="wv">定量实验的本质是<b>证据链</b>：称量 → 反应 → 滴定 → 计算 → 误差。宏观颜色、微观粒子与符号方程式必须互相对应。</div></div>
      <div class="wcard"><div class="wk">CORE QUESTION / 核心问题</div><div class="wv">怎样用<b>回滴定</b>把“一片药”变成可比较的数字？为什么终点 pH 不是 7？</div></div>
    </div>
    <div class="wcard" style="margin-top:12px"><div class="wk">LEARNING GOALS / 学习目标</div><div class="wv">1. 说出抗酸容量定义、单位与回滴定原理；<br>2. 正确选择指示剂、判断终点并读取凹液面；<br>3. 由 n、c、V、m 完成计算，区分终点与化学计量点；<br>4. 用平行测定与误差分析评价结果。</div></div>
    <div class="wcard" style="margin-top:12px"><div class="wk">45 MIN / 课堂流程</div>
      <div class="tplan">
        <div><b>0–5</b><span>情境：一片药能中和多少胃酸？学生先预测 V、pH、颜色。</span></div>
        <div><b>5–15</b><span>原理：抗酸反应、回滴定、n(HCl)₀−cV 的由来；纠正“pH=7 才是终点”。</span></div>
        <div><b>15–25</b><span>前处理：称量、加过量 HCl、37℃ 水浴；强调控制变量。</span></div>
        <div><b>25–38</b><span>滴定：开搅拌、选滴定管、逐滴加入；四卡同步看颜色/pH/曲线/粒子。</span></div>
        <div><b>38–43</b><span>读数与计算：平视凹液面；手动输入 n、V、m；比较预测与实测。</span></div>
        <div><b>43–45</b><span>结论与迁移：容量大≠一定更好；说出一条误差与改进。</span></div>
      </div>
    </div>
    <div class="wcard" style="margin-top:12px"><div class="wk">DIFFERENTIATION / 差异化支持</div><div class="wv">
      <b>基础层</b>：按“称量 → 加酸 → 水浴 → 回滴 → 计算”完成一次，重点练平视读数与终点颜色。<br>
      <b>进阶层</b>：做三次平行测定，比较极差/RSD，解释一次偏大或偏小的方向。<br>
      <b>挑战层</b>：改变指示剂或滴定管类型，预测曲线与终点如何变化，并用数据检验。</div></div>
    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" data-t-gate>打开滴定配置</button><button class="btn" data-t-demo>播放滴定分镜</button><button class="btn ghost" data-t-cal>pH 校准演示</button></div>`,
    questions: `<div class="ws-grid g2">
      <div class="wcard"><div class="wk">基础 / ROUTINE</div><div class="wv"><b>Q1</b> 为什么先加过量 HCl，再用 NaOH 回滴？<br><span class="mini-note">难溶样品直接滴定反应慢、终点不明显。</span></div></div>
      <div class="wcard"><div class="wk">基础 / ROUTINE</div><div class="wv"><b>Q2</b> 1 mol CaCO₃ 消耗几 mol HCl？<br><span class="mini-note">按方程式：2 mol。</span></div></div>
      <div class="wcard"><div class="wk">进阶 / REASONING</div><div class="wv"><b>Q3</b> 终点读数偏大 0.10 mL，容量偏大还是偏小？<br><span class="mini-note">V 偏大 → 剩余 HCl 偏多 → 样品消耗偏少 → 容量偏小。</span></div></div>
      <div class="wcard"><div class="wk">进阶 / REASONING</div><div class="wv"><b>Q4</b> 为什么用甲基橙而不用酚酞？<br><span class="mini-note">本实验终点控制在酸性范围；酚酞 8.2–10.0 会明显偏后。</span></div></div>
      <div class="wcard"><div class="wk">挑战 / CHALLENGE</div><div class="wv"><b>Q5</b> 设计三次平行测定，如何判断数据可用？<br><span class="mini-note">看极差/RSD；异常值需有依据地舍弃并记录。</span></div></div>
      <div class="wcard"><div class="wk">挑战 / CHALLENGE</div><div class="wv"><b>Q6</b> 容量更大的抗酸剂一定更好吗？<br><span class="mini-note">还要看起效、产气、腹泻/便秘、钠负荷、患者禁忌。</span></div></div>
    </div>`,
    rubric: `<div class="wcard"><div class="wk">RUBRIC / 评价量表</div>
      <table class="trub"><thead><tr><th>维度</th><th>A · 优秀</th><th>B · 合格</th><th>C · 待改进</th></tr></thead><tbody>
        <tr><td>方案</td><td>说明回滴定理由，变量控制完整</td><td>能按步骤完成</td><td>步骤混乱，变量不清</td></tr>
        <tr><td>操作</td><td>平视读数、逐滴控制、废液规范</td><td>基本规范，偶有偏差</td><td>俯视/过滴/未处理废液</td></tr>
        <tr><td>数据</td><td>原始记录完整，平行测定合理</td><td>数据基本完整</td><td>缺项或事后补记</td></tr>
        <tr><td>解释</td><td>区分终点/当量点，误差归因有证据</td><td>能给出计算与结论</td><td>只报结果，不解释</td></tr>
        <tr><td>迁移</td><td>能评价不同抗酸剂并说明边界</td><td>能举一例</td><td>把容量等同药效</td></tr>
      </tbody></table></div>
      <div class="wcard" style="margin-top:12px"><div class="wk">形成性评价 / EXIT TICKET</div><div class="wv">① 用一句话说明“剩余 HCl”与容量的关系；② 写出一个终点读数误差方向；③ 说出一个不能用容量判断的临床因素。</div></div>`,
    report: `<div class="wcard"><div class="wk">REPORT TEMPLATE / 实验报告模板</div><pre class="trep">${report.replace(/</g,'&lt;')}</pre>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn primary" data-t-copy>复制报告模板</button><button class="btn" data-t-save>下载 Markdown</button></div></div>`
  };
  return {
    title: '教研 · 备课与评价', sub: 'TEACHER STUDIO / EVIDENCE-BASED LESSON DESIGN', tabs, tab: cur,
    html: `<style>.tplan{display:flex;flex-direction:column;gap:6px;margin-top:6px}.tplan div{display:grid;grid-template-columns:54px 1fr;gap:9px;border-bottom:1px dashed rgba(120,220,240,.12);padding:5px 0}.tplan b{font:10px var(--mono);color:var(--gold)}.tplan span{font-size:12px;color:var(--dim);line-height:1.6}.trub{width:100%;border-collapse:collapse;margin-top:8px;font-size:11.5px;color:var(--dim)}.trub th,.trub td{border:1px solid rgba(120,220,240,.14);padding:7px 8px;text-align:left}.trub th{color:var(--cyan);font:9px var(--mono);letter-spacing:.08em}.trep{white-space:pre-wrap;font:11px/1.65 var(--mono);color:#cfe4ec;background:rgba(0,0,0,.22);border:1px solid rgba(120,220,240,.12);border-radius:8px;padding:12px;max-height:360px;overflow:auto}.mini-note{font-size:10px;color:var(--dim2)}</style>` + body[cur],
    mount(root) {
      root.querySelectorAll('[data-t-gate]').forEach(b => b.onclick = () => { api.closeWS(); api.openTitGate(); });
      root.querySelectorAll('[data-t-demo]').forEach(b => b.onclick = () => { api.closeWS(); api.storyStart('titration'); });
      root.querySelectorAll('[data-t-cal]').forEach(b => b.onclick = () => { api.closeWS(); api.startCalibration(); });
      root.querySelectorAll('[data-t-copy]').forEach(b => b.onclick = () => { api.copyText(report); api.toast('实验报告模板已复制'); });
      root.querySelectorAll('[data-t-save]').forEach(b => b.onclick = () => { api.download('抗酸容量_实验报告模板.md', report, 'text/markdown;charset=utf-8'); api.toast('已下载实验报告模板'); });
    }
  };
}

export function buildWorkspace(api, id, tab) {
  syncChem(api);
  if (id === 'learn') return learn(api, tab);
  if (id === 'data') return dataWS(api, tab);
  if (id === 'apply') return applyWS(api, tab);
  if (id === 'cases') return casesWS(api, tab);
  if (id === 'teach') return teachWS(api, tab);
  if (id === 'plugins') return pluginsWS(api, tab);
  return learn(api, tab);
}
