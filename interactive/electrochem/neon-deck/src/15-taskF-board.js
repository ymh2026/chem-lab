/* P15 · 部位 × 手段 任务板：只给依据，不给对错 */
(function () {
  'use strict';

  var PLACES = [
    {
      id: 'hull', name: '水线区钢板',
      tip: '干湿交替、氧供应充足，腐蚀速率高。涂层把钢与海水隔开，是最直接的一道防线。'
    },
    {
      id: 'prop', name: '螺旋桨（铜合金）',
      tip: '高速水流冲刷，涂层容易剥落；铜合金本身耐蚀，但要防止与钢船体构成电偶腐蚀。'
    },
    {
      id: 'joint', name: '舱内电路接头',
      tip: '室内环境、要求长期免维护，且必须保持导电——不能靠牺牲阳极糊一层。'
    },
    {
      id: 'ballast', name: '压载舱内壁',
      tip: '长期泡海水、空间封闭难维修，一旦漏点会大面积腐蚀。'
    }
  ];

  var MEANS = {
    coat: {
      label: '涂层',
      why: '把金属与电解质隔开，从源头切断腐蚀电池。成本低、见效快，但一旦破损，破损处会成为小阳极易被集中腐蚀。'
    },
    sac: {
      label: '牺牲阳极',
      why: '接一块更活泼的金属（Zn/Al/Mg）作负极先被腐蚀，被保护体作正极只发生还原。不需要电源，适合分散、难维护的部位。'
    },
    icp: {
      label: '外加电流',
      why: '把被保护金属接电源负极，另设惰性阳极。保护电流可调、可覆盖大片面积，适合长距离或大体积结构，但需要持续供电与监控。'
    }
  };

  var rows = document.getElementById('rows');
  var nameEl = document.getElementById('p15-name');
  var whyEl = document.getElementById('p15-why');
  var noteEl = document.getElementById('p15-note');
  var active = {};

  PLACES.forEach(function (p) {
    var row = Ui.el('div', 'p15-row');
    row.appendChild(Ui.el('div', 'p15-p', p.name));
    ['coat', 'sac', 'icp'].forEach(function (m) {
      var cell = Ui.el('div', 'p15-cell');
      var btn = Ui.el('button', 'p15-pick mono', MEANS[m].label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        active[p.id] = m;
        [].forEach.call(row.querySelectorAll('.p15-pick'), function (b, i) {
          b.classList.toggle('on', ['coat', 'sac', 'icp'][i] === m);
        });
        nameEl.textContent = p.name + ' × ' + MEANS[m].label;
        whyEl.textContent = MEANS[m].why;
        noteEl.textContent = '部位特点：' + p.tip;
      });
      cell.appendChild(btn);
      row.appendChild(cell);
    });
    rows.appendChild(row);
  });
})();
