/* 重建 assets/manifest.json
 * 原因：原文件被以 GBK 解码再写回，中文全部损坏且 JSON 不合法。
 * 本脚本从 SDF 文件重新统计原子/键数，配上正确的中文元数据，以 UTF-8 无 BOM 写出。
 * 用法：node scripts/build-manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/* 30 个分子：slug -> [中文名, 分子式, 分组, 说明] */
const MOL = {
  h2o:           ['水', 'H2O', '无机', 'V 形，键角 104.5°'],
  nh3:           ['氨', 'NH3', '无机', '三角锥形，键角约 107°'],
  co2:           ['二氧化碳', 'CO2', '无机', '直线形，非极性分子'],
  so2:           ['二氧化硫', 'SO2', '无机', 'V 形，极性分子'],
  so3:           ['三氧化硫', 'SO3', '无机', '平面三角形'],
  h2s:           ['硫化氢', 'H2S', '无机', 'V 形，与水分子构型相似'],
  hcl:           ['氯化氢', 'HCl', '无机', '直线形，极性共价键'],
  h2o2:          ['过氧化氢', 'H2O2', '无机', '非平面结构，两个 O—H 不在同一平面'],
  n2:            ['氮气', 'N2', '无机', '三键，键能很大'],
  o2:            ['氧气', 'O2', '无机', '双键'],
  cl2:           ['氯气', 'Cl2', '无机', '非极性共价键'],
  h2so4:         ['硫酸', 'H2SO4', '无机', '两个羟基 + 两个 S=O'],
  hno3:          ['硝酸', 'HNO3', '无机', '平面结构'],
  h3po4:         ['磷酸', 'H3PO4', '无机', '四面体中心的磷'],
  ch4:           ['甲烷', 'CH4', '有机', '正四面体，键角 109°28′'],
  c2h4:          ['乙烯', 'C2H4', '有机', '平面结构，含碳碳双键'],
  c2h2:          ['乙炔', 'C2H2', '有机', '直线形，含碳碳三键'],
  benzene:       ['苯', 'C6H6', '有机', '平面正六边形，六个碳碳键完全相同'],
  toluene:       ['甲苯', 'C7H8', '有机', '苯环 + 甲基'],
  phenol:        ['苯酚', 'C6H6O', '有机', '苯环上连羟基'],
  bromoethane:   ['溴乙烷', 'C2H5Br', '有机', '卤代烃，可发生取代和消去'],
  ethanol:       ['乙醇', 'C2H6O', '有机', '含羟基，能与钠反应'],
  acetaldehyde:  ['乙醛', 'C2H4O', '有机', '含醛基 —CHO'],
  acetic_acid:   ['乙酸', 'C2H4O2', '有机', '含羧基 —COOH'],
  ethyl_acetate: ['乙酸乙酯', 'C4H8O2', '有机', '酯基，水解反应'],
  acetone:       ['丙酮', 'C3H6O', '有机', '羰基，最简单的酮'],
  formaldehyde:  ['甲醛', 'CH2O', '有机', '平面结构，醛基'],
  glycine:       ['甘氨酸', 'C2H5NO2', '有机', '最简单的氨基酸，两性'],
  glucose:       ['葡萄糖（环状）', 'C6H12O6', '有机', '六元环，多羟基醛'],
  benzoic_acid:  ['苯甲酸', 'C7H6O2', '有机', '苯环 + 羧基']
};

/* 5 个晶体：slug -> [中文名, 化学式, 类型, 说明, cell, angles, supercell, atomsBig] */
const CRY = {
  nacl: {
    name: '氯化钠晶胞', formula: 'NaCl', kind: '离子晶体',
    note: '离子晶体；Cl⁻ 位于棱角与面心，Na⁺ 填入八面体空隙，两者配位数均为 6',
    cell: [5.6402, 5.6402, 5.6402], angles: [90, 90, 90], supercell: [2, 2, 2], atomsBig: 64
  },
  diamond: {
    name: '金刚石晶胞', formula: 'C', kind: '共价晶体',
    note: '共价晶体；每个碳以 sp³ 杂化与 4 个碳成键，形成空间网状结构',
    cell: [3.567, 3.567, 3.567], angles: [90, 90, 90], supercell: [2, 2, 2], atomsBig: 64
  },
  graphite: {
    name: '石墨层状结构', formula: 'C', kind: '混合型晶体',
    note: '混合型晶体；层内 sp² 杂化共价键、层间范德华力，可导电',
    cell: [2.461, 2.461, 6.708], angles: [90, 90, 120], supercell: [3, 3, 2], atomsBig: 72
  },
  copper: {
    name: '铜的面心立方晶胞', formula: 'Cu', kind: '金属晶体',
    note: '金属晶体；面心立方最密堆积，配位数 12',
    cell: [3.615, 3.615, 3.615], angles: [90, 90, 90], supercell: [3, 3, 3], atomsBig: 108
  },
  dry_ice: {
    name: '干冰晶胞（示意）', formula: 'CO2', kind: '分子晶体',
    note: '分子晶体；CO2 分子内为共价键（直线形 O=C=O），分子间靠范德华力；分子取向已理想化',
    cell: [5.62, 5.62, 5.62], angles: [90, 90, 90], supercell: [2, 2, 2], atomsBig: 96
  }
};

function countSdf(file) {
  const txt = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const line = txt[3] || '';
  const n = parseInt(line.slice(0, 3), 10);
  const b = parseInt(line.slice(3, 6), 10);
  return { atoms: Number.isFinite(n) ? n : 0, bonds: Number.isFinite(b) ? b : 0 };
}

const missing = [];
const molecules = [];

for (const slug of Object.keys(MOL)) {
  const rel = `molecules/${slug}.sdf`;
  const abs = path.join(ROOT, 'assets', rel);
  if (!fs.existsSync(abs)) { missing.push(rel); continue; }
  const [name, formula, group, note] = MOL[slug];
  const { atoms, bonds } = countSdf(abs);
  molecules.push({ slug, ok: true, name, formula, group, note, atoms, bonds, file: rel });
}

const crystals = [];
for (const slug of Object.keys(CRY)) {
  const c = CRY[slug];
  const rel = `crystals/${slug}.cif`;
  const bigRel = `crystals/${slug}-big.cif`;
  const abs = path.join(ROOT, 'assets', rel);
  const bigAbs = path.join(ROOT, 'assets', bigRel);
  if (!fs.existsSync(abs)) { missing.push(rel); continue; }
  const entry = {
    slug, ok: true, name: c.name, formula: c.formula, group: '晶体', kind: c.kind, note: c.note,
    cell: c.cell, angles: c.angles, supercell: c.supercell, file: rel
  };
  const sdfRel = `crystals/${slug}.sdf`;
  if (fs.existsSync(path.join(ROOT, 'assets', sdfRel))) entry.sdf = sdfRel;
  if (fs.existsSync(bigAbs)) { entry.bigFile = bigRel; entry.atomsBig = c.atomsBig; }
  const sdfBig = `crystals/${slug}-big.sdf`;
  if (fs.existsSync(path.join(ROOT, 'assets', sdfBig))) entry.sdfBig = sdfBig;
  crystals.push(entry);
}

const out = {
  generated_by: 'RDKit ETKDGv3 + MMFF94 / 晶胞 CIF（清单由 build-manifest.mjs 重建）',
  rebuilt: new Date().toISOString(),
  molecules,
  crystals,
  failed: []
};

const dest = path.join(ROOT, 'assets', 'manifest.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(`written ${dest}`);
console.log(`molecules=${molecules.length} crystals=${crystals.length} missing=${missing.length}`);
if (missing.length) console.log('missing:', missing.join(', '));
