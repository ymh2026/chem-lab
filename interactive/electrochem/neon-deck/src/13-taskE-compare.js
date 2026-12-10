/* P13 · 析氢 / 吸氧 切换 */
(function () {
  'use strict';

  var DATA = {
    acid: {
      pos: '正极（杂质）&nbsp; 2H<sup>+</sup> + 2e<sup>−</sup> = H<sub>2</sub>↑',
      tot: '总&nbsp; Fe + 2H<sup>+</sup> = Fe<sup>2+</sup> + H<sub>2</sub>↑',
      note: '析氢腐蚀：有气泡冒出，铁被溶解。常见于酸洗、酸性废水管道。'
    },
    neutral: {
      pos: '正极（杂质）&nbsp; O<sub>2</sub> + 2H<sub>2</sub>O + 4e<sup>−</sup> = 4OH<sup>−</sup>',
      tot: '总&nbsp; 2Fe + O<sub>2</sub> + 2H<sub>2</sub>O = 2Fe(OH)<sub>2</sub> → 铁锈',
      note: '吸氧腐蚀：没有气泡，铁在液膜下慢慢烂。自然界绝大多数铁腐蚀属于这一类。'
    }
  };

  var pos = document.getElementById('e-pos');
  var tot = document.getElementById('e-tot');
  var note = document.getElementById('e-note');
  var btns = [].slice.call(document.querySelectorAll('.p13-switch .btn'));

  function paint(env) {
    var d = DATA[env];
    pos.innerHTML = d.pos;
    tot.innerHTML = d.tot;
    note.textContent = d.note;
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-env') === env ? 'true' : 'false');
    });
  }

  btns.forEach(function (b) {
    b.addEventListener('click', function () { paint(b.getAttribute('data-env')); });
  });

  paint('acid');
})();
