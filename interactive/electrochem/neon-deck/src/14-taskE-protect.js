/* P14 · 电化学保护：三场景方案切换 */
(function () {
  'use strict';

  var DATA = {
    hull: {
      name: '船体水下钢板',
      plan: '方案&nbsp; 涂层 + 牺牲阳极（锌块 / 铝锌合金块）',
      why: '依据&nbsp; Zn 比 Fe 活泼，作负极被腐蚀，Fe 作正极受到保护',
      note: '锌块要定期更换；涂层先隔开大部分海水，锌块只负责补漏与边角部位。'
    },
    pipe: {
      name: '地下输油管道',
      plan: '方案&nbsp; 外加电流阴极保护 + 防腐涂层',
      why: '依据&nbsp; 管道接电源负极作阴极，另设惰性阳极；保护电流可按土壤电阻调节',
      note: '长距离管道牺牲阳极很快耗尽、更换成本高，外加电流可集中供电、参数可调，更适合。'
    },
    cooler: {
      name: '海水冷却器',
      plan: '方案&nbsp; 牺牲阳极（锌 / 铝块）',
      why: '依据&nbsp; 海水导电性好，锌块与铜合金壳体构成原电池，锌作负极保护壳体',
      note: '海水是强电解质，牺牲阳极效率高；设备分散、不便接电源时尤其合适。'
    }
  };

  var name = document.getElementById('name');
  var plan = document.getElementById('plan');
  var why = document.getElementById('why');
  var note = document.getElementById('note');
  var btns = [].slice.call(document.querySelectorAll('.p14-scenes .btn'));

  function paint(key) {
    var d = DATA[key];
    name.textContent = d.name;
    plan.innerHTML = d.plan;
    why.innerHTML = d.why;
    note.textContent = d.note;
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-scene') === key ? 'true' : 'false');
    });
  }

  btns.forEach(function (b) {
    b.addEventListener('click', function () { paint(b.getAttribute('data-scene')); });
  });

  paint('hull');
})();
