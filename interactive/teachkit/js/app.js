/* 应用入口：标签切换 + 懒初始化 + toast */
(function () {
  const inited = {};

  const MAP = {
    eq: 'Equations',
    ap: 'Apparatus',
    pt: 'Particles',
    td: 'Viewer3D',
    cw: 'Courseware'
  };

  function showToast(msg, ms) {
    let el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms || 2200);
  }
  window.toast = showToast;

  function activate(view) {
    document.querySelectorAll('.tab').forEach(t => {
      t.setAttribute('aria-selected', String(t.dataset.view === view));
    });
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('active', v.id === 'view-' + view);
    });

    if (!inited[view]) {
      const mod = window[MAP[view]];
      if (mod && typeof mod.init === 'function') {
        try {
          mod.init();
          inited[view] = true;
        } catch (e) {
          console.error('[init:' + view + ']', e);
          showToast('模块初始化失败：' + e.message, 4000);
        }
      } else {
        console.warn('模块未加载：' + MAP[view]);
      }
    }
    // 3Dmol / 3D 画布在隐藏状态下尺寸为 0，切回来要让 viewer 重新对齐
    if (view === 'td' && inited.td) {
      window.dispatchEvent(new Event('resize'));
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.tab').forEach(t => {
      t.onclick = () => {
        activate(t.dataset.view);
        history.replaceState(null, '', '#' + t.dataset.view);
      };
    });

    const hash = (location.hash || '').replace('#', '');
    const start = MAP[hash] ? hash : 'eq';
    activate(start);

    // KaTeX 自检：解析失败时给出可操作提示
    if (typeof katex === 'undefined') {
      showToast('KaTeX 未加载：方程式无法渲染，请确认 vendor/katex 存在', 6000);
    } else if (!window.katex.__mhchemLoaded && typeof mhchem === 'undefined') {
      // mhchem 为 KaTeX 插件，正常加载时不会挂在 window.mhchem，这里只做兜底探测
      try {
        katex.renderToString('\\ce{H2O}', { throwOnError: true, strict: 'ignore' });
      } catch (e) {
        showToast('mhchem 未加载：化学式将按普通文本渲染', 6000);
      }
    }
  });
})();
