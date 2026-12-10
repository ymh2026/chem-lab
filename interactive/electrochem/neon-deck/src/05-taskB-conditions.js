/* P05 · 原电池三条件：逐条拆解，看电流何时停 */
(function () {
  'use strict';

  var svg = document.querySelector('.p05-svg');
  var verdict = document.getElementById('verdict');
  var why = document.getElementById('why');

  var WHY = {
    wire: '导线一断，外电路断开，电子没有回去的路。溶液里离子再活跃，也没有持续电流。',
    bridge: '盐桥（或让两杯溶液连通）负责搬运离子：锌侧堆起的 Zn²⁺ 需要阴离子来中和，铜侧消耗的 Cu²⁺ 需要阳离子来补。缺了它，电荷失衡，反应停。',
    metal: '两极必须是活泼性不同的材料。两块同种金属之间没有电势差，电子不会定向移动——这是「原电池」和「两块铁泡在盐水里」的区别。'
  };

  var conds = Ui.conditions({
    root: document.getElementById('conds'),
    items: [
      { id: 'wire', label: '导线闭合', note: '外电路 · 电子通道', on: true },
      { id: 'bridge', label: '离子通路（盐桥或连通溶液）', note: '内电路 · 离子通道', on: true },
      { id: 'metal', label: '两个活泼性不同的电极', note: 'Zn / Cu', on: true }
    ],
    onChange: function (states, ok) {
      svg.classList.toggle('no-wire', !states.wire);
      svg.classList.toggle('no-bridge', !states.bridge);
      svg.classList.toggle('same', !states.metal);
      svg.classList.toggle('live', ok);

      if (ok) {
        verdict.textContent = '三条都在位：外电路闭合、离子能走、两极不同 → 有持续电流。';
        verdict.setAttribute('data-state', 'on');
        why.textContent = '此时电子由锌经导线流向铜，离子在盐桥里反向搬运，两个半电池各自保持电中性，反应能一直进行下去。';
      } else {
        var missing = [];
        if (!states.wire) missing.push('外电路');
        if (!states.bridge) missing.push('离子通路');
        if (!states.metal) missing.push('两极差异');
        verdict.textContent = '缺：' + missing.join(' + ') + ' → 电压表归零，没有持续电流。';
        verdict.setAttribute('data-state', 'off');
        var key = !states.wire ? 'wire' : (!states.bridge ? 'bridge' : 'metal');
        why.textContent = WHY[key];
      }
    }
  });
})();
