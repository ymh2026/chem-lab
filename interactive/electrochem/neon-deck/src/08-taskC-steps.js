/* P08 · 电镀四步：步进 + 镀层增厚 */
(function () {
  'use strict';

  var svg = document.querySelector('.p08-svg');
  var film = svg.querySelector('.p08-plate-film');
  var stages = [].slice.call(svg.querySelectorAll('.p08-stage'));
  var PLATE_TOP = 132;
  var PLATE_H = 150;
  var GROW = [0, 46, 96, PLATE_H];

  var steps = [
    {
      title: '01 · 阳极溶解',
      body: '电源一合，铜片（阳极）表面的铜原子失去电子变成 Cu²⁺ 进入溶液：Cu − 2e⁻ = Cu²⁺。铜片开始变薄。'
    },
    {
      title: '02 · 离子迁移',
      body: '溶液中的 Cu²⁺ 在电场作用下向阴极（铁件）定向移动。这一步构成内电路——离子在溶液里"接力"搬运电荷。'
    },
    {
      title: '03 · 阴极沉积',
      body: 'Cu²⁺ 到达铁件表面，从阴极得到电子被还原：Cu²⁺ + 2e⁻ = Cu。铁件表面开始长出致密的铜层。'
    },
    {
      title: '04 · 镀层增厚',
      body: '电量不断累积，镀层越来越厚；阳极持续溶解补充 Cu²⁺，进出相等，所以溶液中 Cu²⁺ 浓度基本不变。'
    }
  ];

  Ui.stepper({
    root: document.getElementById('steps'),
    steps: steps,
    onStep: function (i) {
      stages.forEach(function (g, k) {
        g.classList.toggle('on', k <= i);
      });
      var h = GROW[i];
      film.setAttribute('height', h);
      film.setAttribute('y', PLATE_TOP + PLATE_H - h);
    }
  });
})();
