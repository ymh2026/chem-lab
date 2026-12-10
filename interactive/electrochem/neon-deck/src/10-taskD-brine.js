/* P10 · 氯碱阳极产物判断 */
(function () {
  'use strict';

  Ui.choice({
    root: document.getElementById('quiz'),
    options: [
      {
        text: 'Cl₂：黄绿色、有刺激性气味的气体',
        ok: true,
        why: '饱和食盐水里 Cl⁻ 浓度高，放电顺序中 Cl⁻ 先于 OH⁻：阳极 2Cl⁻ − 2e⁻ = Cl₂↑。用湿润的淀粉-KI 试纸变蓝可以验证。'
      },
      {
        text: 'H₂：无色无味的气体',
        ok: false,
        why: 'H₂ 在阴极生成——是水（H₂O / H⁺）得电子，不是阳极的阴离子失电子。'
      },
      {
        text: 'Na：银白色金属析出',
        ok: false,
        why: '水溶液中 Na⁺ 不会在电极上析出：得电子能力 H⁺（水）远强于 Na⁺，阴极先放氢。'
      },
      {
        text: 'O₂：使带火星木条复燃',
        ok: false,
        why: 'O₂ 来自 OH⁻ 放电，通常发生在 Cl⁻ 被消耗得差不多之后（稀盐水或电解后期），不是饱和食盐水的首要产物。'
      }
    ]
  });
})();
