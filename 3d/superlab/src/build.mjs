import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..', '..');
const KIT = path.join(ROOT, 'vr_lab', 'lab_kit', 'out', 'lab_kit.glb');
const KIT2 = path.join(ROOT, 'merge_lab', 'work', 'asset.glb');
const NODE = 'C:\\Users\\JLGZ01\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\node\\bin\\node.exe';
const ESBUILD = path.join(ROOT, 'vr_lab', 'build', 'node_modules', 'esbuild', 'bin', 'esbuild');

const bundlePath = path.join(HERE, 'bundle.js');
const MIN = process.env.MIN !== '0';
execFileSync(NODE, [ESBUILD, path.join(HERE, 'main.js'), '--bundle', ...(MIN ? ['--minify'] : []),
  '--format=iife', '--target=chrome110', '--outfile=' + bundlePath], { stdio: 'inherit' });
let bundle = fs.readFileSync(bundlePath, 'utf8');
bundle = bundle.replace(/<\/script/gi, '<\\/script');

const glb = fs.readFileSync(KIT);
const gz = zlib.gzipSync(glb, { level: 9 });
const b64 = gz.toString('base64');
const glb2 = fs.readFileSync(KIT2);
const b642 = glb2.toString('base64');
console.log('KIT', (glb.length / 1048576).toFixed(2), 'MB -> gz', (gz.length / 1048576).toFixed(2), 'MB -> b64', (b64.length / 1048576).toFixed(2), 'MB');
console.log('KIT2', (glb2.length / 1024).toFixed(0), 'KB -> b64', (b642.length / 1024).toFixed(0), 'KB');
console.log('BUNDLE', (bundle.length / 1024).toFixed(0), 'KB');

let html = fs.readFileSync(path.join(HERE, 'index.template.html'), 'utf8');
html = html.replace('__KIT_B64__', () => b64).replace('__KIT2_B64__', () => b642).replace('__BUNDLE__', () => bundle);
const outDir = path.join(ROOT, '交付_抗酸剂超级实验室');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, '抗酸剂抗酸容量测定-超级实验室.html');
fs.writeFileSync(out, html);
console.log('WROTE', out, (fs.statSync(out).size / 1048576).toFixed(2), 'MB');
