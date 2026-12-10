/* P09 · 电镀计算器：Q = I·t → 质量 → 厚度 */
(function () {
  'use strict';

  var F = 96500;      // C/mol
  var M_CU = 64;      // g/mol
  var Z = 2;          // Cu²⁺ 得 2 个电子
  var RHO = 8.96;     // g/cm³
  var AREA = 200;     // cm²

  var verdict = document.getElementById('verdict');

  Ui.calc({
    root: document.getElementById('calc'),
    inputs: [
      { key: 'I', label: '电流 I', min: 0.5, max: 10, step: 0.5, value: 2, unit: ' A' },
      { key: 't', label: '时间 t', min: 1, max: 120, step: 1, value: 30, unit: ' min' }
    ],
    compute: function (v) {
      var q = v.I * v.t * 60;
      var ne = q / F;
      var m = ne / Z * M_CU;
      var th = m / (RHO * AREA) * 1e4;      // cm → μm

      if (th >= 10) {
        verdict.textContent = '厚度 ' + Ui.fmt(th, 1) + ' μm，已达到 10 μm 的防腐要求；再往上镀要权衡时间与铜耗。';
      } else {
        verdict.textContent = '厚度 ' + Ui.fmt(th, 1) + ' μm，还差 ' + Ui.fmt(10 - th, 1) +
          ' μm。可以把电流或时间任一翻倍——它们都只通过「电量」影响厚度。';
      }

      return [
        { k: '电量 Q', v: Ui.fmt(q, 0), unit: 'C' },
        { k: '电子 n(e⁻)', v: Ui.fmt(ne, 4), unit: 'mol' },
        { k: '析出铜 m', v: Ui.fmt(m, 3), unit: 'g' },
        { k: '平均厚度 δ', v: Ui.fmt(th, 2), unit: 'μm' }
      ];
    }
  });
})();
