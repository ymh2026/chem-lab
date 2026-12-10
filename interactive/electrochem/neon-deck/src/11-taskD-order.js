/* P11 · 阳极放电顺序 */
(function () {
  'use strict';

  Ui.sorter({
    root: document.getElementById('sort'),
    items: [
      { id: 'cl', text: 'Cl⁻' },
      { id: 'i', text: 'I⁻' },
      { id: 'oh', text: 'OH⁻' },
      { id: 's2', text: 'S²⁻' }
    ],
    answer: ['s2', 'i', 'cl', 'oh'],
    hint: '还原性 S²⁻ > I⁻ > Cl⁻ > OH⁻'
  });
})();
