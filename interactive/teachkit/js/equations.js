/* ① 方程式：输入 → KaTeX+mhchem 渲染 → 导出 PNG/SVG */
(function () {
  const state = { items: [], size: 34 };
  let kcssCache = null;
  const fontCache = {};

  /* ---------- 工具 ---------- */
  function toTex(line) {
    const s = String(line).trim();
    if (!s) return null;
    if (/\\ce\{|\\[a-zA-Z]+/.test(s)) return s;      // 用户已写 LaTeX，原样保留
    const t = s
      .replace(/↑/g, ' ^').replace(/↓/g, ' v')
      .replace(/<=>|⇌/g, ' <=> ')
      .replace(/-->|→|=>|=/g, ' -> ')
      .replace(/\s+/g, ' ')
      .trim();
    return '\\ce{' + t + '}';
  }

  /* ---------- 渲染 ---------- */
  function render() {
    const stage = document.getElementById('eq-stage');
    const raw = document.getElementById('eq-input').value.split(/\r?\n/);
    const lines = raw.map(toTex).filter(Boolean);
    stage.innerHTML = '';
    state.items = [];

    if (!lines.length) {
      stage.innerHTML = '<div class="eq-empty">在左边写一行方程式，点“渲染”。</div>';
      return;
    }

    lines.forEach((tex, i) => {
      const item = document.createElement('div');
      item.className = 'eq-item';
      item.style.fontSize = state.size + 'px';
      const no = document.createElement('span');
      no.className = 'no';
      no.textContent = i + 1;
      item.appendChild(no);
      const holder = document.createElement('div');
      item.appendChild(holder);
      try {
        holder.innerHTML = katex.renderToString(tex, {
          throwOnError: true, displayMode: true, strict: 'ignore',
        });
      } catch (e) {
        holder.innerHTML = '<span class="err">渲染失败：' + escapeHtml(e.message) + '</span>';
      }
      stage.appendChild(item);
      state.items.push({ tex, el: item });
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- 导出：把 KaTeX 的 HTML 塞进 SVG foreignObject ---------- */
  async function b64(url) {
    if (fontCache[url]) return fontCache[url];
    const r = await fetch(url);
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    }
    return (fontCache[url] = btoa(bin));
  }

  async function katexCss() {
    if (kcssCache) return kcssCache;
    const txt = await (await fetch('vendor/katex/katex.min.css')).text();
    // 去掉原 @font-face（它们指向没打包进 SVG 的外部字体），换成内联 base64
    const layout = txt.replace(/@font-face\{[^}]*\}/g, '');
    const faces = [
      ['KaTeX_Main', 'normal', 'normal', 'KaTeX_Main-Regular.woff2'],
      ['KaTeX_Main', 'bold', 'normal', 'KaTeX_Main-Bold.woff2'],
      ['KaTeX_Math', 'normal', 'italic', 'KaTeX_Math-Italic.woff2'],
      ['KaTeX_Size1', 'normal', 'normal', 'KaTeX_Size1-Regular.woff2'],
      ['KaTeX_Size2', 'normal', 'normal', 'KaTeX_Size2-Regular.woff2'],
      ['KaTeX_Size3', 'normal', 'normal', 'KaTeX_Size3-Regular.woff2'],
      ['KaTeX_Size4', 'normal', 'normal', 'KaTeX_Size4-Regular.woff2'],
    ];
    let css = '';
    for (const [fam, w, style, file] of faces) {
      try {
        const d = await b64('vendor/katex/fonts/' + file);
        css += `@font-face{font-family:${fam};font-weight:${w};font-style:${style};src:url(data:font/woff2;base64,${d}) format("woff2")}`;
      } catch (e) { /* 字体缺失就跳过，靠系统字体兜底 */ }
    }
    return (kcssCache = css + layout);
  }

  async function buildSvg(item, scale) {
    const box = item.el || item;
    const katexNode = box.querySelector('.katex');
    if (!katexNode) throw new Error('这一行没有渲染成功，无法导出');
    const w = Math.ceil(box.scrollWidth) + 8;
    const h = Math.ceil(box.scrollHeight) + 8;
    const css = await katexCss();
    const inner = katexNode.outerHTML;
    const body = `
<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">
  <foreignObject x="0" y="0" width="${w}" height="${h}">
    <div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:4px;background:#fff;width:${w}px;height:${h}px;overflow:hidden;font-size:${state.size}px">
      <style>${css}</style>
      ${inner}
    </div>
  </foreignObject>
</svg>`;
    return { svg: body, w, h };
  }

  async function downloadPng() {
    const list = state.items.filter(it => it.el.querySelector('.katex'));
    if (!list.length) return toast('先渲染出至少一行方程式');
    toast('正在生成 PNG…');
    try {
      let y = 0, w = 0, scale = 2;
      const parts = [];
      for (const it of list) {
        const { svg, w: iw, h: ih } = await buildSvg(it, 1);
        parts.push({ svg, w: iw, h: ih, y });
        y += ih + 6;
        w = Math.max(w, iw);
      }
      const totalH = y;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = totalH * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (const p of parts) {
        await new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, p.y * scale, p.w * scale, p.h * scale);
            res();
          };
          img.onerror = () => rej(new Error('图片解码失败'));
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(p.svg);
        });
      }
      canvas.toBlob(b => {
        if (!b) return toast('PNG 生成失败，请改用 SVG 导出');
        saveBlob(b, '方程式-' + stamp() + '.png');
        toast('PNG 已下载');
      }, 'image/png');
    } catch (e) {
      toast('PNG 导出失败：' + e.message);
    }
  }

  async function downloadSvg() {
    const list = state.items.filter(it => it.el.querySelector('.katex'));
    if (!list.length) return toast('先渲染出至少一行方程式');
    try {
      let y = 0, w = 0;
      const parts = [];
      for (const it of list) {
        const { svg, w: iw, h: ih } = await buildSvg(it, 1);
        parts.push({ svg: svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''), w: iw, h: ih, y });
        y += ih + 6; w = Math.max(w, iw);
      }
      const inner = parts.map(p => `<g transform="translate(0,${p.y})">${p.svg}</g>`).join('');
      const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${y}" viewBox="0 0 ${w} ${y}"><rect width="100%" height="100%" fill="#fff"/>${inner}</svg>`;
      saveBlob(new Blob([out], { type: 'image/svg+xml' }), '方程式-' + stamp() + '.svg');
      toast('SVG 已下载（PPT 请用 PNG）');
    } catch (e) {
      toast('SVG 导出失败：' + e.message);
    }
  }

  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function stamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  /* ---------- 方程式库 ---------- */
  function buildLib() {
    const box = document.getElementById('eq-lib');
    box.innerHTML = '';
    EQ_DATA.groups.forEach(g => {
      const h = document.createElement('div');
      h.className = 'lib-group';
      h.textContent = g.name;
      box.appendChild(h);
      g.items.forEach(it => {
        const b = document.createElement('button');
        b.className = 'chip';
        b.textContent = it.name;
        b.title = it.tex;
        b.onclick = () => {
          const ta = document.getElementById('eq-input');
          ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n' : '') + it.tex;
          render();
        };
        box.appendChild(b);
      });
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    buildLib();
    render();

    document.getElementById('eq-render').onclick = render;
    document.getElementById('eq-clear').onclick = () => {
      document.getElementById('eq-input').value = '';
      render();
    };
    document.getElementById('eq-size').oninput = e => {
      state.size = +e.target.value;
      document.getElementById('eq-size-val').textContent = state.size;
      document.querySelectorAll('.eq-item').forEach(el => el.style.fontSize = state.size + 'px');
    };
    document.getElementById('eq-png').onclick = downloadPng;
    document.getElementById('eq-svg').onclick = downloadSvg;
    document.getElementById('eq-tex').onclick = async () => {
      const texts = state.items.map(i => i.tex).join('\n\n');
      if (!texts) return toast('还没有内容');
      try { await navigator.clipboard.writeText(texts); toast('已复制 LaTeX'); }
      catch (e) { toast('复制失败，请手动选中'); }
    };
    document.getElementById('eq-input').addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); render(); }
    });
  }

  window.Equations = { init, render };
})();
