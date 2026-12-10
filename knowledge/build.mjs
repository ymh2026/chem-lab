#!/usr/bin/env node
/**
 * 构建化学知识库索引。
 *
 * 输入：knowledge/data/*.json（每个文件是一个知识点数组）
 * 输出：
 *   knowledge/data/index.json  轻量索引，供页面首屏与统计使用（浏览器体积小）
 *   knowledge/all.js           window.CHEM_KB，完整数据，供 file:// 直接打开
 *
 * 用法：
 *   node knowledge/build.mjs          生成
 *   node knowledge/build.mjs --check  只校验，不写文件（CI 用）
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(HERE, 'data');
const CHECK_ONLY = process.argv.includes('--check');

const ID_RE = /^[a-z][a-z0-9]*\.[a-z][a-z0-9-]*$/;
const REQUIRED = [
  'id', 'subject', 'domain', 'subdomain', 'levels', 'title', 'summary',
  'keyPoints', 'formulas', 'misconceptions', 'related', 'visual', 'tags',
];
const VISUAL_KINDS = new Set(['molecule', 'crystal', 'diagram', 'chart', 'apparatus', 'animation', 'formula', 'none']);

// 各可视化目录实际能打开的 ref —— 用来发现"点开是空白"的悬空指针
const MICRO_SCENES = new Set(['ionize', 'precipitate', 'electrolysis', 'diffusion', 'states', 'equilibrium']);

async function loadVisualTargets() {
  const out = { mol: new Set(), eq: new Set() };
  try {
    const manifest = JSON.parse(
      await readFile(join(HERE, '..', '3d', 'molecular-lab', 'manifest.json'), 'utf8')
    );
    for (const m of manifest.molecules ?? []) if (m.ok) out.mol.add(m.slug);
    for (const c of manifest.crystals ?? []) if (c.ok) out.mol.add(c.slug);
  } catch {
    /* 结构清单缺失时不校验，避免把构建卡死 */
  }
  try {
    const src = await readFile(join(HERE, '..', 'equations', 'data.js'), 'utf8');
    for (const m of src.matchAll(/^\s*id:\s*'([^']+)'/gm)) out.eq.add(m[1]);
  } catch {
    /* 同上 */
  }
  return out;
}

const VISUAL_TARGETS = await loadVisualTargets();

const problems = [];
const fail = (file, msg) => problems.push(`${file}: ${msg}`);

function checkEntry(file, entry, ids) {
  for (const key of REQUIRED) {
    if (!(key in entry)) fail(file, `${entry.id ?? '(no id)'} 缺少字段 ${key}`);
  }
  if (!ID_RE.test(entry.id ?? '')) fail(file, `id 格式不合法: ${entry.id}`);
  if (entry.subject !== 'chemistry') fail(file, `${entry.id} subject 应为 chemistry`);
  for (const key of ['title', 'summary']) {
    for (const lang of ['zh', 'en']) {
      if (!entry[key]?.[lang]?.trim?.()) fail(file, `${entry.id} 缺少 ${key}.${lang}`);
    }
  }
  for (const lang of ['zh', 'en']) {
    if (!Array.isArray(entry.keyPoints?.[lang]) || entry.keyPoints[lang].length === 0) {
      fail(file, `${entry.id} keyPoints.${lang} 不能为空`);
    }
    if (!Array.isArray(entry.misconceptions?.[lang])) {
      fail(file, `${entry.id} misconceptions.${lang} 必须是数组`);
    }
  }
  if (!Array.isArray(entry.levels) || entry.levels.length === 0) fail(file, `${entry.id} levels 不能为空`);
  if (!Array.isArray(entry.formulas)) fail(file, `${entry.id} formulas 必须是数组`);
  if (!Array.isArray(entry.tags) || entry.tags.length === 0) fail(file, `${entry.id} tags 不能为空`);
  if (!VISUAL_KINDS.has(entry.visual?.kind)) fail(file, `${entry.id} visual.kind 非法: ${entry.visual?.kind}`);
  for (const key of ['ref', 'lab']) {
    if (typeof entry.visual?.[key] !== 'string') fail(file, `${entry.id} visual.${key} 必须是字符串`);
  }
  // 有指针就得指向真实存在的东西，否则页面上点开是空白
  const vref = entry.visual?.ref ?? '';
  const vlab = entry.visual?.lab ?? '';
  if (vref) {
    if (vlab === '3d/molecular-lab' && VISUAL_TARGETS.mol.size && !VISUAL_TARGETS.mol.has(vref)) {
      fail(file, `${entry.id} visual.ref "${vref}" 不在 3d/molecular-lab 的结构清单里`);
    } else if (vlab === 'micro' && !MICRO_SCENES.has(vref)) {
      fail(file, `${entry.id} visual.ref "${vref}" 不是 micro 的场景`);
    } else if (vlab === 'equations' && VISUAL_TARGETS.eq.size && !VISUAL_TARGETS.eq.has(vref)) {
      fail(file, `${entry.id} visual.ref "${vref}" 不在 equations/data.js 里`);
    }
  }
  for (const rel of entry.related ?? []) {
    if (rel === entry.id) fail(file, `${entry.id} 不能关联自己`);
    if (!ids.has(rel)) fail(file, `${entry.id} 关联了不存在的知识点 ${rel}`);
  }
}

const files = (await readdir(DATA_DIR))
  .filter((f) => f.endsWith('.json') && f !== 'index.json')
  .sort();

if (files.length === 0) {
  console.error('knowledge/data 下没有数据文件');
  process.exit(1);
}

const all = [];
const seen = new Set();
const perFile = [];

for (const file of files) {
  const raw = await readFile(join(DATA_DIR, file), 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    fail(file, `JSON 解析失败: ${err.message}`);
    continue;
  }
  if (!Array.isArray(data)) {
    fail(file, '顶层必须是数组');
    continue;
  }
  perFile.push({ file, count: data.length });
  for (const entry of data) {
    if (seen.has(entry.id)) fail(file, `id 重复: ${entry.id}`);
    seen.add(entry.id);
    all.push({ ...entry, source: file });
  }
}

// 先收集全部 id，再校验关联，允许跨文件前向引用
for (const { file } of perFile) {
  const raw = JSON.parse(await readFile(join(DATA_DIR, file), 'utf8'));
  for (const entry of raw) checkEntry(file, entry, seen);
}

if (problems.length > 0) {
  console.error(`知识库校验失败，共 ${problems.length} 个问题：\n`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

all.sort((a, b) => a.id.localeCompare(b.id));

const domains = new Map();
for (const entry of all) {
  const key = entry.domain;
  if (!domains.has(key)) domains.set(key, { name: key, count: 0, subdomains: new Map() });
  const node = domains.get(key);
  node.count += 1;
  node.subdomains.set(entry.subdomain, (node.subdomains.get(entry.subdomain) ?? 0) + 1);
}

const index = {
  generatedAt: new Date().toISOString(),
  total: all.length,
  sources: perFile,
  domains: [...domains.values()]
    .map((d) => ({
      name: d.name,
      count: d.count,
      subdomains: [...d.subdomains.entries()].map(([name, count]) => ({ name, count })),
    }))
    .sort((a, b) => b.count - a.count),
  entries: all.map((e) => ({
    id: e.id,
    domain: e.domain,
    subdomain: e.subdomain,
    levels: e.levels,
    title: e.title,
    summary: e.summary.zh,
    tags: e.tags,
    formulas: e.formulas,
    visualKind: e.visual.kind,
    visualRef: e.visual.ref,
    visualLab: e.visual.lab,
    related: e.related,
  })),
};

if (CHECK_ONLY) {
  console.log(`校验通过：${files.length} 个文件、${all.length} 个知识点。`);
  for (const { file, count } of perFile) console.log(`  ${file}: ${count}`);
  process.exit(0);
}

await writeFile(join(DATA_DIR, 'index.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');

const js = [
  '/* 由 knowledge/build.mjs 自动生成，请勿手改。 */',
  'window.CHEM_KB = ' + JSON.stringify(all) + ';',
  '',
].join('\n');
await writeFile(join(HERE, 'all.js'), js, 'utf8');

console.log(`已生成 ${all.length} 个知识点，${index.domains.length} 个一级分类。`);
console.log('  knowledge/data/index.json  ' + index.entries.length + ' 条轻量索引');
console.log('  knowledge/all.js           ' + (Buffer.byteLength(js) / 1024).toFixed(1) + ' KB');
