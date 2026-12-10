/* P06 · 装置判定：四选一，答完给依据 */
(function () {
  'use strict';

  Ui.choice({
    root: document.getElementById('quiz'),
    options: [
      {
        text: '甲：Zn 片 + Cu 片插入稀硫酸，导线连接',
        ok: true,
        why: '两极不同、外电路闭合、溶液导通，三条全中。Zn 比 Cu 活泼，Zn 失电子作负极——正是题目要找的装置。'
      },
      {
        text: '乙：两块 Zn 片插入稀硫酸，导线连接',
        ok: false,
        why: '两极是同种材料，之间没有电势差，电子不会定向移动——缺「电极差异」这一条。'
      },
      {
        text: '丙：Zn 插入 ZnSO₄、Cu 插入 CuSO₄，两杯不连通',
        ok: false,
        why: '外电路虽通，但内电路断：离子无法在两杯之间迁移，电荷一旦失衡反应就停了。'
      },
      {
        text: '丁：Fe 片插入 CuSO₄、Cu 片插入稀硫酸，导线连接',
        ok: false,
        why: '它确实能发电，但负极是 Fe（比 Cu 活泼），不是锌。题目问的是「锌作负极」。'
      }
    ]
  });
})();
