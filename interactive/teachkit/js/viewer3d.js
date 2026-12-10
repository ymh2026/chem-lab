/* ④ 3D 分子：3Dmol.js 渲染 30 种分子的三维构象（球棍 / 比例 / 线框）
 * 数据：assets/manifest.json + assets/molecules/*.sdf
 * 注意：必须通过本地 HTTP 打开（file:// 下浏览器禁止 fetch 本地文件）
 */
(function () {
  let manifest = null;
  let viewer = null;
  let current = null;
  let spinning = false;

  const STYLES = {
    ballstick: { stick: { radius: 0.14, colorscheme: 'Jmol' }, sphere: { scale: 0.26, colorscheme: 'Jmol' } },
    sphere: { sphere: { scale: 0.92, colorscheme: 'Jmol' } },
    line: { line: { linewidth: 2.0, colorscheme: 'Jmol' } }
  };

  function el(id) { return document.getElementById(id); }

  function renderList(filter) {
    const box = el('td-list');
    const f = (filter || '').trim().toLowerCase();
    const groups = {};
    for (const m of manifest.molecules) {
      const hit = !f || m.name.toLowerCase().includes(f) ||
        m.formula.toLowerCase().includes(f) || m.slug.includes(f);
      if (!hit) continue;
      (groups[m.group] = groups[m.group] || []).push(m);
    }
    let html = '';
    for (const g of Object.keys(groups)) {
      html += `<div class="lib-group">${g}（${groups[g].length}）</div>`;
      for (const m of groups[g]) {
        html += `<button class="chip mol-chip${current === m.slug ? ' on' : ''}" data-slug="${m.slug}">
          <b>${m.name}</b><code>${m.formula}</code></button>`;
      }
    }
    box.innerHTML = html || '<p class="hint">没有匹配的分子</p>';
    box.querySelectorAll('.mol-chip').forEach(b => {
      b.onclick = () => load(b.dataset.slug);
    });
  }

  async function load(slug) {
    const m = manifest.molecules.find(x => x.slug === slug);
    if (!m) return;
    current = slug;
    renderList(el('td-search').value);
    el('td-title').textContent = `${m.name}　${m.formula}`;

    const url = 'assets/' + m.file;
    let text;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      text = await r.text();
    } catch (e) {
      el('td-viewer').innerHTML = `<div class="v3d-err">读取 ${url} 失败：${e.message}
        <br><br>请用本地服务打开本页（双击 start.bat），不要直接双击 index.html。</div>`;
      return;
    }
    if (!viewer) {
      viewer = $3Dmol.createViewer(el('td-viewer'), { backgroundColor: '#ffffff' });
    }
    viewer.removeAllModels();
    viewer.removeAllLabels();
    viewer.addModel(text, 'sdf');
    applyStyle();
    viewer.zoomTo();
    viewer.render();

    const info = el('td-info');
    if (info) {
      info.innerHTML = `
        <div class="v3d-row"><span>分子式</span><b>${m.formula}</b></div>
        <div class="v3d-row"><span>原子 / 键</span><b>${m.atoms} / ${m.bonds}</b></div>
        <div class="v3d-row"><span>类别</span><b>${m.group}</b></div>
        <p class="hint" style="margin:10px 0 0">${m.note}</p>`;
    }
  }

  function applyStyle() {
    if (!viewer) return;
    const kind = el('td-style').value;
    viewer.setStyle({}, STYLES[kind] || STYLES.ballstick);
    viewer.render();
  }

  async function init() {
    const box = el('td-viewer');
    box.innerHTML = '<p class="hint" style="padding:20px">正在加载分子库…</p>';
    try {
      const r = await fetch('assets/manifest.json');
      manifest = await r.json();
    } catch (e) {
      box.innerHTML = `<div class="v3d-err">读取 assets/manifest.json 失败：${e.message}
        <br><br>请用本地服务打开本页（双击 start.bat）。</div>`;
      return;
    }
    box.innerHTML = '';
    renderList('');
    el('td-search').oninput = e => renderList(e.target.value);
    el('td-style').onchange = applyStyle;
    el('td-spin').onclick = () => {
      if (!viewer) return;
      spinning = !spinning;
      if (spinning) viewer.spin('y', 0.9); else viewer.spin(false);
    };
    el('td-reset').onclick = () => {
      if (!viewer) return;
      spinning = false;
      viewer.spin(false);
      viewer.zoomTo();
      viewer.render();
    };
    // 默认载入水分子
    const first = manifest.molecules.find(m => m.slug === 'h2o') || manifest.molecules[0];
    if (first) load(first.slug);
  }

  window.Viewer3D = { init };
})();
