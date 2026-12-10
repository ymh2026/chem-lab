import fs from 'node:fs';
import zlib from 'node:zlib';

const HTML = process.argv[2];
const OUT = process.argv[3];
const src = fs.readFileSync(HTML, 'utf8');

function grab(id) {
  const tagRe = new RegExp(`<script id="${id}" type="text\\/plain">`);
  const m = tagRe.exec(src);
  if (!m) throw new Error('tag not found: ' + id);
  const start = m.index + m[0].length;
  const end = src.indexOf('</script>', start);
  return src.slice(start, end);
}

const b64kit = grab('kit').trim();
const kitGz = Buffer.from(b64kit, 'base64');
const kit = zlib.gunzipSync(kitGz);
fs.writeFileSync(OUT + '/kit.glb', kit);
console.log('kit b64', b64kit.length, 'gz', kitGz.length, 'glb', kit.length);

const b64kit2 = grab('kit2').trim();
const kit2 = Buffer.from(b64kit2, 'base64');
fs.writeFileSync(OUT + '/kit2.glb', kit2);
console.log('kit2 b64', b64kit2.length, 'glb', kit2.length);

// round trip check
const regz = zlib.gzipSync(kit, { level: 9 }).toString('base64');
const re2 = kit2.toString('base64');
console.log('kit roundtrip equal:', regz === b64kit, ' kit2 equal:', re2 === b64kit2);
