/* P18 · 答辩自查清单 */
(function () {
  'use strict';

  var ITEMS = [
    '这个部位为什么用这种手段（而不是另一种）',
    '能写出对应的电极反应式，并指出谁失电子',
    '交代牺牲阳极的消耗量与更换周期',
    '说明涂层破损后靠什么兜底',
    '指出一个会直接让方案失效的风险'
  ];

  var root = document.getElementById('check');
  var prog = document.getElementById('progress');
  var on = ITEMS.map(function () { return false; });

  ITEMS.forEach(function (text, i) {
    var b = Ui.el('button', 'ck mono', '<span class="ck-box"></span><span>' + text + '</span>');
    b.type = 'button';
    b.addEventListener('click', function () {
      on[i] = !on[i];
      b.classList.toggle('on', on[i]);
      paint();
    });
    root.appendChild(b);
  });

  function paint() {
    var n = on.filter(Boolean).length;
    prog.textContent = n + ' / ' + ITEMS.length + ' 已确认';
    prog.setAttribute('data-done', n === ITEMS.length ? '1' : '0');
    if (n === ITEMS.length) prog.textContent = '5 / 5 已确认 · 可以上台了';
  }

  paint();
})();
