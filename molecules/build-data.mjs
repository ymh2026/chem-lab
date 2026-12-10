#!/usr/bin/env node
/**
 * 把 3d/molecular-lab 的结构文件打包成浏览器可直接加载的 data.js。
 *
 * 为什么需要这一步：
 *   双击打开 file:// 页面时，fetch() 会被 CORS 策略拦掉，读不到同目录的 .sdf。
 *   用 <script src="data.js"> 则没有这个限制。所以把结构文本写进一个 JS 文件，
 *   页面仍然可以"双击即开"。
 *
 * 用法：
 *   node molecules/build-data.mjs
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAB = resolve(HERE, '..', '3d', 'molecular-lab');

const manifest = JSON.parse(await readFile(join(LAB, 'manifest.json'), 'utf8'));

const read = async (rel) => readFile(join(LAB, rel), 'utf8');

const molecules = [];
for (const m of manifest.molecules) {
  if (!m.ok) continue;
  molecules.push({
    slug: m.slug,
    name: m.name,
    formula: m.formula,
    group: m.group,
    note: m.note,
    atoms: m.atoms,
    bonds: m.bonds,
    forcefield: m.forcefield,
    // 3Dmol 的 parse 按格式名解析，这里统一是 SDF
    format: 'sdf',
    data: await read(m.file),
  });
}

const crystals = [];
for (const c of manifest.crystals) {
  if (!c.ok) continue;
  // 有 SDF 的优先用 SDF（键连关系已经算好，球棍图更直观）；
  // 离子晶体/金属晶体没有成键，用 CIF 显示晶胞更合适。
  const useSdf = Boolean(c.sdf);
  crystals.push({
    slug: c.slug,
    name: c.name,
    formula: c.formula,
    group: c.group,
    kind: c.kind,
    note: c.note,
    atoms: c.atoms,
    cell: c.cell,
    angles: c.angles,
    composition: c.composition,
    format: useSdf ? 'sdf' : 'cif',
    data: await read(useSdf ? c.sdf : c.file),
  });
}

const payload = {
  generatedAt: new Date().toISOString(),
  source: '3d/molecular-lab（RDKit ETKDGv3 + MMFF94 / pymatgen）',
  molecules,
  crystals,
};

const js =
  '/* 由 molecules/build-data.mjs 自动生成，请勿手改。 */\n' +
  'window.CHEM_STRUCTS = ' +
  JSON.stringify(payload) +
  ';\n';

await writeFile(join(HERE, 'data.js'), js, 'utf8');

const kb = (Buffer.byteLength(js) / 1024).toFixed(1);
console.log(`已生成 molecules/data.js  ${kb} KB`);
console.log(`  分子 ${molecules.length} 个（${molecules.map((m) => m.slug).join(', ')}）`);
console.log(`  晶体 ${crystals.length} 个（${crystals.map((c) => `${c.slug}/${c.format}`).join(', ')}）`);
