/* P16 · 方案卡生成 */
(function () {
  'use strict';

  var PLACES = [
    { id: 'hull', name: '水线区钢板' },
    { id: 'prop', name: '螺旋桨（铜合金）' },
    { id: 'joint', name: '舱内电路接头' },
    { id: 'ballast', name: '压载舱内壁' }
  ];

  var MEANS = [
    { id: 'coat', name: '涂层' },
    { id: 'sac', name: '牺牲阳极' },
    { id: 'icp', name: '外加电流' }
  ];

  var WHY = {
    coat: '把金属与海水隔开，切断腐蚀电池；破损处会集中腐蚀，需要巡检补涂。',
    sac: '接更活泼金属作负极先腐蚀，被保护体作正极只发生还原；不需电源，适合难维护部位。',
    icp: '被保护体接电源负极，另设惰性阳极；电流可调、覆盖面积大，但需持续供电与监控。'
  };

  var form = document.getElementById('form');
  var out = document.getElementById('out');
  var hint = document.getElementById('hint');
  var selects = {};

  PLACES.forEach(function (p, i) {
    var row = Ui.el('div', 'p16-row');
    row.appendChild(Ui.el('span', '', p.name));
    var sel = document.createElement('select');
    MEANS.forEach(function (m, j) {
      var o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.name;
      if (j === 0) o.selected = true;
      sel.appendChild(o);
    });
    selects[p.id] = sel;
    row.appendChild(sel);
    form.appendChild(row);
  });

  document.getElementById('gen').addEventListener('click', function () {
    var lines = ['【长风号 · 电化学防护方案卡】', ''];
    PLACES.forEach(function (p, i) {
      var mid = selects[p.id].value;
      var m = MEANS.filter(function (x) { return x.id === mid; })[0];
      lines.push((i + 1) + '. ' + p.name + '：' + m.name);
      lines.push('   依据：' + WHY[mid]);
    });
    lines.push('');
    lines.push('说明：本卡只陈述手段与化学依据，具体规格（厚度、阳极数量、保护电位）需按设计规范核算。');
    out.textContent = lines.join('\n');
    hint.textContent = '已生成。可以点「复制文字」粘贴到答辩稿里。';
  });

  document.getElementById('copy').addEventListener('click', function () {
    var text = out.textContent;
    if (!text || text.indexOf('尚未生成') === 0) {
      hint.textContent = '先点「生成方案卡」。';
      return;
    }
    function done() { hint.textContent = '已复制到剪贴板。'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { hint.textContent = '复制失败：请手动选中方案卡文字。'; }
      document.body.removeChild(ta);
    }
  });
})();
