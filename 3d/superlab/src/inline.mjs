import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const bundlePath = path.join(ROOT, 'bundle.min.js');
const out = process.argv[2] || path.join(ROOT, 'out', 'lab.html');

let bundle = fs.readFileSync(bundlePath, 'utf8');
bundle = bundle.replace(/<\/script/gi, '<\\/script');

const kit = fs.readFileSync(path.join(ROOT, 'assets', 'kit.glb'));
const kit2 = fs.readFileSync(path.join(ROOT, 'assets', 'kit2.glb'));
const b64 = zlib.gzipSync(kit, { level: 9 }).toString('base64');
const b642 = kit2.toString('base64');
const texDir = path.join(ROOT, 'assets', 'tex', 'tile');
const texJson = JSON.stringify({
  steel: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(texDir, 'steel_brushed.jpg')).toString('base64'),
  powder: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(texDir, 'steel_powder.jpg')).toString('base64'),
  alu: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(texDir, 'alu_anodized.jpg')).toString('base64')
});

const ppePath = path.join(ROOT, 'assets', 'ppe.glb');
const ppeB64 = fs.existsSync(ppePath) ? fs.readFileSync(ppePath).toString('base64') : '';

const creatorPath = path.join(ROOT, 'assets', 'creator.html');
const creatorB64 = fs.existsSync(creatorPath) ? fs.readFileSync(creatorPath).toString('base64') : '';

let html = fs.readFileSync(path.join(HERE, 'index.template.html'), 'utf8');
if (!html.includes('{__PPE_DATA__}') || !html.includes('{__CREATOR_DATA__}') || !html.includes('__KIT_B64__') || !html.includes('__KIT2_B64__') || !html.includes('__TEX_JSON__') || !html.includes('__BUNDLE__')) {
  throw new Error('template placeholders missing');
}
html = html.replace('__KIT_B64__', () => b64).replace('__KIT2_B64__', () => b642).replace('__TEX_JSON__', () => texJson).replace('{__CREATOR_DATA__}', () => creatorB64).replace('{__PPE_DATA__}', () => ppeB64).replace('__BUNDLE__', () => bundle);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('BUNDLE', (bundle.length / 1024).toFixed(1), 'KB');
console.log('WROTE', out, (fs.statSync(out).size / 1048576).toFixed(2), 'MB');
