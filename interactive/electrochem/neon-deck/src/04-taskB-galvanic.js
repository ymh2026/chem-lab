/* P04 · 铜锌原电池 —— 部件点选 + 电子流向
 * 依赖：common.js（页面↔播放器协议）
 * 交互：SVG 热点（点击 / 1-4 键）→ 读数条；▶ 按钮切换电子与离子流动；点击渲染图放大。
 */
(function () {
  'use strict';

  var PARTS = {
    zn: {
      code: 'ANODE / Zn',
      hint: '负极 · 氧化反应',
      body: '锌比铜活泼，锌原子把电子交出去、变成 Zn²⁺ 溶进溶液：Zn − 2e⁻ = Zn²⁺。锌板逐渐变薄；电子留在锌板上，所以它是负极。溶液里的 Zn²⁺ 越来越多，靠盐桥送来阴离子维持电中性。'
    },
    cu: {
      code: 'CATHODE / Cu',
      hint: '正极 · 还原反应',
      body: '溶液中的 Cu²⁺ 游到铜板表面拿走电子：Cu²⁺ + 2e⁻ = Cu。铜板变厚，CuSO₄ 的蓝色逐渐变浅。铜板得到电子、电势较高，所以它是正极。'
    },
    bridge: {
      code: 'SALT BRIDGE / 内电路',
      hint: '离子的定向迁移',
      body: '盐桥里的离子按电性定向迁移：K⁺ 移向 CuSO₄ 一侧（补正电荷），Cl⁻ 或 SO₄²⁻ 移向 ZnSO₄ 一侧（补负电荷）。它让两池保持电中性、反应能持续。把盐桥拿掉，内电路断开，电流立刻停——这正是它能当“开关”用的原因。'
    },
    wire: {
      code: 'EXTERNAL / 电压表',
      hint: '电子与电流方向相反',
      body: '外电路里，电子由锌板经导线流向铜板；而电流方向规定为正电荷的流向，所以外电路电流由铜（正极）回到锌（负极）——两条箭头正好相反。电压表的读数就是两极间的电势差，本装置约 1.1 V。'
    }
  };

  var KEYS = { '1': 'zn', '2': 'cu', '3': 'bridge', '4': 'wire' };

  var svg = document.querySelector('.p04-svg');
  var groups = Array.prototype.slice.call(document.querySelectorAll('.p04-part'));
  var readout = document.getElementById('readout');
  var roCode = document.getElementById('roCode');
  var roHint = document.getElementById('roHint');
  var roBody = document.getElementById('roBody');
  var flowBtn = document.getElementById('flowBtn');
  var rig = document.getElementById('rig');
  var current = null;

  var IDLE = {
    code: 'IDLE',
    hint: '未选中部件 · 点图或按 1–4',
    body: '左侧是渲染出的装置外观，右侧是它的电路含义。选一个部件，看它在这条回路里负责什么。'
  };

  function render(partId) {
    var p = partId ? PARTS[partId] : null;
    groups.forEach(function (g) {
      g.classList.toggle('on', !!p && g.getAttribute('data-part') === partId);
    });
    readout.setAttribute('data-state', p ? 'on' : 'idle');
    roCode.textContent = p ? p.code : IDLE.code;
    roHint.textContent = p ? p.hint : IDLE.hint;
    roBody.textContent = p ? p.body : IDLE.body;
    current = p ? partId : null;
  }

  groups.forEach(function (g) {
    var id = g.getAttribute('data-part');
    g.addEventListener('click', function (e) {
      e.stopPropagation();
      render(current === id ? null : id);
    });
    g.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        render(current === id ? null : id);
      }
    });
  });

  document.addEventListener('keydown', function (e) {
    var id = KEYS[e.key];
    if (id) {
      render(current === id ? null : id);
      return;
    }
    if (e.key === 'x' || e.key === 'X') {
      setCut(!svg.classList.contains('bridge-off'));
      return;
    }
    if (e.key === 'Escape') render(null);
  });

  if (flowBtn && svg) {
    flowBtn.addEventListener('click', function () {
      if (svg.classList.contains('bridge-off')) return;   // 断桥时无电流可看
      var on = svg.classList.toggle('flowing');
      flowBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      flowBtn.textContent = on ? '❚❚ 暂停流向' : '▶ 电子流向';
      if (on && !current) render('wire');
    });
  }

  // 断开盐桥：内电路断 → 外电路再通也没有电流
  var cutBtn = document.getElementById('cutBtn');
  var CUT = {
    code: 'CIRCUIT OPEN / 内电路断开',
    hint: '盐桥拿掉 · 电流立刻停',
    body: '盐桥一断，两个半电池之间没有离子通路，内电路断掉：锌板照样想失电子、铜离子照样想得电子，但电荷无法在溶液侧平衡，反应被迫停下，电压表读数归零。外电路的导线接得再牢也没用——原电池必须「外电路 + 内电路」同时闭合。'
  };

  function setCut(on) {
    if (!svg || !cutBtn) return;
    svg.classList.toggle('bridge-off', on);
    cutBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    cutBtn.textContent = on ? '↺ 接回盐桥' : '✂ 断开盐桥';
    if (on) {
      svg.classList.remove('flowing');
      if (flowBtn) {
        flowBtn.setAttribute('aria-pressed', 'false');
        flowBtn.textContent = '▶ 电子流向';
      }
      readout.setAttribute('data-state', 'on');
      roCode.textContent = CUT.code;
      roHint.textContent = CUT.hint;
      roBody.textContent = CUT.body;
      current = null;
      groups.forEach(function (g) { g.classList.remove('on'); });
    } else {
      render(null);
    }
  }

  if (cutBtn) {
    cutBtn.addEventListener('click', function () {
      setCut(!svg.classList.contains('bridge-off'));
    });
  }

  if (rig) {
    rig.addEventListener('click', function () { rig.classList.toggle('zoom'); });
  }

  render(null);
})();
