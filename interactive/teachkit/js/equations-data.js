/* 化学方程式库 —— 供页面与自检脚本共用
 * 每条 tex 直接喂给 KaTeX + mhchem 的 \ce{}
 * 约定：箭头条件用 \text{} 包裹中文，避免 math 模式告警
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.EQ_DATA = data;
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    groups: [
      {
        name: '金属',
        items: [
          { name: '钠在空气中燃烧', tex: '\\ce{4Na + O2 ->[\\text{点燃}] 2Na2O}' },
          { name: '钠与水反应', tex: '\\ce{2Na + 2H2O -> 2NaOH + H2 ^}' },
          { name: '铁与盐酸', tex: '\\ce{Fe + 2HCl -> FeCl2 + H2 ^}' },
          { name: '铝与盐酸', tex: '\\ce{2Al + 6HCl -> 2AlCl3 + 3H2 ^}' },
          { name: '铁与硫酸铜', tex: '\\ce{Fe + CuSO4 -> FeSO4 + Cu}' },
          { name: '铝热反应', tex: '\\ce{2Al + Fe2O3 ->[\\text{高温}] Al2O3 + 2Fe}' },
          { name: '铁与水蒸气', tex: '\\ce{3Fe + 4H2O(g) ->[\\text{高温}] Fe3O4 + 4H2}' }
        ]
      },
      {
        name: '非金属',
        items: [
          { name: '氢气燃烧', tex: '\\ce{2H2 + O2 ->[\\text{点燃}] 2H2O}' },
          { name: '碳燃烧', tex: '\\ce{C + O2 ->[\\text{点燃}] CO2}' },
          { name: '硫燃烧', tex: '\\ce{S + O2 ->[\\text{点燃}] SO2}' },
          { name: '氯气与钠', tex: '\\ce{2Na + Cl2 ->[\\text{点燃}] 2NaCl}' },
          { name: '氯气与水', tex: '\\ce{Cl2 + H2O <=> HCl + HClO}' },
          { name: '氯气与氢氧化钠', tex: '\\ce{Cl2 + 2NaOH -> NaCl + NaClO + H2O}' },
          { name: '二氧化硫与水', tex: '\\ce{SO2 + H2O <=> H2SO3}' }
        ]
      },
      {
        name: '气体制备',
        items: [
          { name: '加热高锰酸钾制氧气', tex: '\\ce{2KMnO4 ->[\\Delta] K2MnO4 + MnO2 + O2 ^}' },
          { name: '氯酸钾制氧气', tex: '\\ce{2KClO3 ->[MnO2][\\Delta] 2KCl + 3O2 ^}' },
          { name: '过氧化氢分解', tex: '\\ce{2H2O2 ->[MnO2] 2H2O + O2 ^}' },
          { name: '实验室制二氧化碳', tex: '\\ce{CaCO3 + 2HCl -> CaCl2 + H2O + CO2 ^}' },
          { name: '实验室制氯气', tex: '\\ce{MnO2 + 4HCl(\\text{浓}) ->[\\Delta] MnCl2 + Cl2 ^ + 2H2O}' },
          { name: '高温煅烧石灰石', tex: '\\ce{CaCO3 ->[\\text{高温}] CaO + CO2 ^}' },
          { name: '碳酸氢钠受热', tex: '\\ce{2NaHCO3 ->[\\Delta] Na2CO3 + H2O + CO2 ^}' }
        ]
      },
      {
        name: '酸碱盐',
        items: [
          { name: '中和反应', tex: '\\ce{NaOH + HCl -> NaCl + H2O}' },
          { name: '氢氧化钠吸收二氧化碳', tex: '\\ce{2NaOH + CO2 -> Na2CO3 + H2O}' },
          { name: '氧化铁与盐酸', tex: '\\ce{Fe2O3 + 6HCl -> 2FeCl3 + 3H2O}' },
          { name: '氯化铁与铁', tex: '\\ce{2FeCl3 + Fe -> 3FeCl2}' },
          { name: '硝酸银与氯化钠', tex: '\\ce{AgNO3 + NaCl -> AgCl v + NaNO3}' },
          { name: '硫酸与氯化钡', tex: '\\ce{BaCl2 + H2SO4 -> BaSO4 v + 2HCl}' }
        ]
      },
      {
        name: '有机物',
        items: [
          { name: '甲烷燃烧', tex: '\\ce{CH4 + 2O2 ->[\\text{点燃}] CO2 + 2H2O}' },
          { name: '乙醇燃烧', tex: '\\ce{C2H5OH + 3O2 ->[\\text{点燃}] 2CO2 + 3H2O}' },
          { name: '乙醇酯化', tex: '\\ce{CH3COOH + C2H5OH <=>[\\text{浓硫酸}][\\Delta] CH3COOC2H5 + H2O}' }
        ]
      },
      {
        name: '离子方程式',
        items: [
          { name: '中和的实质', tex: '\\ce{H+ + OH- -> H2O}' },
          { name: '氯离子检验', tex: '\\ce{Ag+ + Cl- -> AgCl v}' },
          { name: '硫酸根检验', tex: '\\ce{Ba^2+ + SO4^2- -> BaSO4 v}' },
          { name: '铁置换铜', tex: '\\ce{Fe + Cu^2+ -> Fe^2+ + Cu}' },
          { name: '碳酸根与酸', tex: '\\ce{2H+ + CO3^2- -> H2O + CO2 ^}' }
        ]
      }
    ]
  };
});
