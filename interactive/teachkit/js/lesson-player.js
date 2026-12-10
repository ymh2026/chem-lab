/* 互动课件播放器 —— 单文件、零依赖（只需全局 katex）
 * 应用内预览与导出的独立 HTML 共用这一份实现。
 *
 * lesson = {
 *   title: string,
 *   slides: [{
 *     title, body,          // body 支持 $...$ 与 \ce{...}，换行分段
 *     quiz: null | {
 *       type: 'single' | 'multi' | 'fill',
 *       q: string,
 *       options: [{ text, correct }],   // single/multi
 *       accept: [string],               // fill
 *       explain: string
 *     }
 *   }]
 * }
 */
(function () {
  const CSS = `
.lp-root{--lp-ink:#17202c;--lp-muted:#64748b;--lp-line:#dbe2ec;--lp-accent:#2563eb;
  --lp-ok:#15803d;--lp-bad:#dc2626;font-family:"Microsoft YaHei","PingFang SC","Segoe UI",system-ui,sans-serif;
  color:var(--lp-ink);display:flex;flex-direction:column;height:100%;background:#fff;border-radius:10px;overflow:hidden}
.lp-head{display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--lp-line);background:#fbfdff}
.lp-head h2{margin:0;font-size:16px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lp-prog{font-size:12px;color:var(--lp-muted);font-variant-numeric:tabular-nums}
.lp-bar{height:3px;background:#eef2f8}
.lp-bar i{display:block;height:100%;background:var(--lp-accent);width:0;transition:width .25s}
.lp-stage{flex:1;overflow:auto;padding:22px 26px 12px}
.lp-title{font-size:22px;font-weight:800;margin:0 0 14px;letter-spacing:.3px}
.lp-body{font-size:15.5px;line-height:1.85}
.lp-body p{margin:0 0 12px}
.lp-body .katex{font-size:1.06em}
.lp-body .lp-display{display:block;text-align:center;padding:8px 0;overflow-x:auto;overflow-y:hidden}
.lp-quiz{margin-top:22px;border:1px solid var(--lp-line);border-radius:10px;background:#fbfdff;padding:14px 16px}
.lp-q{font-weight:700;font-size:15px;margin-bottom:10px;line-height:1.6}
.lp-q .lp-tag{display:inline-block;font-size:11px;font-weight:700;color:var(--lp-accent);
  background:#e8f0ff;border-radius:999px;padding:1px 8px;margin-right:8px;vertical-align:1px}
.lp-opts{display:flex;flex-direction:column;gap:8px}
.lp-opt{display:flex;align-items:flex-start;gap:10px;padding:10px 13px;border:1px solid var(--lp-line);
  border-radius:8px;background:#fff;cursor:pointer;font-size:14.5px;line-height:1.6;transition:.13s;text-align:left;width:100%}
.lp-opt:hover{border-color:var(--lp-accent);background:#f5f9ff}
.lp-opt .mk{flex:0 0 22px;height:22px;border-radius:50%;background:#eef2f8;color:var(--lp-muted);
  font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;margin-top:1px}
.lp-opt.sel{border-color:var(--lp-accent);background:#eef4ff}
.lp-opt.sel .mk{background:var(--lp-accent);color:#fff}
.lp-opt.ok{border-color:#86efac;background:#f0fdf4}
.lp-opt.ok .mk{background:var(--lp-ok);color:#fff}
.lp-opt.bad{border-color:#fca5a5;background:#fef2f2}
.lp-opt.bad .mk{background:var(--lp-bad);color:#fff}
.lp-opt.locked{cursor:default}
.lp-fill{display:flex;gap:8px}
.lp-fill input{flex:1;padding:10px 12px;border:1px solid var(--lp-line);border-radius:8px;font-size:14.5px;font-family:inherit;outline:none}
.lp-fill input:focus{border-color:var(--lp-accent);box-shadow:0 0 0 3px #e8f0ff}
.lp-btn{padding:9px 18px;border-radius:8px;border:1px solid var(--lp-accent);background:var(--lp-accent);
  color:#fff;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit}
.lp-btn:hover{background:#1d4ed8}
.lp-btn.ghost{background:#fff;color:var(--lp-ink);border-color:var(--lp-line)}
.lp-btn.ghost:hover{border-color:var(--lp-accent);color:var(--lp-accent)}
.lp-explain{margin-top:12px;padding:11px 14px;border-radius:8px;font-size:14px;line-height:1.7;display:none}
.lp-explain.show{display:block}
.lp-explain.ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534}
.lp-explain.bad{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}
.lp-foot{display:flex;align-items:center;gap:10px;padding:12px 16px;border-top:1px solid var(--lp-line);background:#fbfdff}
.lp-foot .sp{flex:1}
.lp-score{font-size:12.5px;color:var(--lp-muted)}
.lp-done{text-align:center;padding:40px 20px}
.lp-done .big{font-size:44px;font-weight:800;color:var(--lp-accent);line-height:1.2}
`;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function renderMath(tex, display) {
    if (!window.katex) return esc(tex);
    try {
      return window.katex.renderToString(tex, {
        displayMode: !!display, throwOnError: false, strict: 'ignore', trust: false
      });
    } catch (e) {
      return '<code>' + esc(tex) + '</code>';
    }
  }

  /* 正文：按行分段；$$...$$ 独立公式；$...$ 行内公式 */
  function renderBody(body) {
    const lines = String(body || '').split(/\r?\n/);
    let out = '';
    let buf = [];
    const flush = () => {
      if (buf.length) { out += '<p>' + buf.join('<br>') + '</p>'; buf = []; }
    };
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { flush(); continue; }
      const dm = line.match(/^\$\$([\s\S]+?)\$\$$/);
      if (dm) { flush(); out += '<div class="lp-display">' + renderMath(dm[1], true) + '</div>'; continue; }
      buf.push(inline(line));
    }
    flush();
    return out || '<p style="color:#94a3b8">（本页无正文）</p>';
  }

  function inline(text) {
    let out = '';
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '$') {
        const end = text.indexOf('$', i + 1);
        if (end > i) {
          out += renderMath(text.slice(i + 1, end), false);
          i = end + 1;
          continue;
        }
      }
      const bold = text.slice(i).match(/^\*\*([^*]+)\*\*/);
      if (bold) { out += '<b>' + esc(bold[1]) + '</b>'; i += bold[0].length; continue; }
      out += esc(c);
      i++;
    }
    return out;
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[，。；！？,.;!?]/g, '');
  }

  function create(root, lesson, opts) {
    opts = opts || {};
    let idx = 0;
    const answered = new Set();
    const correctSet = new Set();

    if (!document.getElementById('lp-css')) {
      const st = document.createElement('style');
      st.id = 'lp-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    root.classList.add('lp-root');

    const slideCount = lesson.slides.length;

    function draw() {
      const s = lesson.slides[idx];
      if (!s) { drawDone(); return; }
      const pct = slideCount ? Math.round(idx / slideCount * 100) : 0;
      root.innerHTML = `
        <div class="lp-head">
          <h2>${esc(lesson.title || '互动课件')}</h2>
          <span class="lp-prog">${idx + 1} / ${slideCount}</span>
        </div>
        <div class="lp-bar"><i style="width:${pct}%"></i></div>
        <div class="lp-stage">
          <h1 class="lp-title">${esc(s.title || '')}</h1>
          <div class="lp-body">${renderBody(s.body)}</div>
          ${s.quiz ? quizHtml(s.quiz) : ''}
        </div>
        <div class="lp-foot">
          <button class="lp-btn ghost" data-act="prev" ${idx === 0 ? 'disabled' : ''}>← 上一页</button>
          <span class="sp"></span>
          <span class="lp-score">已答对 ${correctSet.size} / ${countQuiz()}</span>
          <button class="lp-btn" data-act="next">${idx === slideCount - 1 ? '完成' : '下一页 →'}</button>
        </div>`;
      bind(s);
    }

    function countQuiz() {
      return lesson.slides.filter(s => s.quiz).length;
    }

    function quizHtml(q) {
      const tag = q.type === 'multi' ? '多选题' : q.type === 'fill' ? '填空题' : '单选题';
      let inner = '';
      if (q.type === 'fill') {
        inner = `<div class="lp-fill">
          <input type="text" placeholder="在此输入答案" autocomplete="off">
          <button class="lp-btn" data-act="check">提交</button>
        </div>`;
      } else {
        const opts = q.options || [];
        inner = '<div class="lp-opts">' + opts.map((o, i) =>
          `<button class="lp-opt" data-i="${i}">
             <span class="mk">${String.fromCharCode(65 + i)}</span>
             <span>${inline(o.text || '')}</span>
           </button>`).join('') + '</div>' +
          (q.type === 'multi' ? '<div style="margin-top:10px"><button class="lp-btn" data-act="check">提交答案</button></div>' : '');
      }
      return `<div class="lp-quiz">
        <div class="lp-q"><span class="lp-tag">${tag}</span>${inline(q.q || '')}</div>
        ${inner}
        <div class="lp-explain" data-explain></div>
      </div>`;
    }

    function bind(s) {
      root.querySelectorAll('[data-act]').forEach(b => {
        b.onclick = () => {
          const act = b.dataset.act;
          if (act === 'prev' && idx > 0) { idx--; draw(); }
          else if (act === 'next') {
            if (idx === slideCount - 1) { drawDone(); return; }
            idx++; draw();
          } else if (act === 'check') { check(s); }
        };
      });
      const q = s.quiz;
      if (!q || q.type === 'fill') {
        const inp = root.querySelector('.lp-fill input');
        if (inp) inp.onkeydown = e => { if (e.key === 'Enter') check(s); };
        return;
      }
      root.querySelectorAll('.lp-opt').forEach(btn => {
        btn.onclick = () => {
          const i = +btn.dataset.i;
          if (q.type === 'single') {
            if (answered.has(idx)) return;
            const ok = !!(q.options[i] && q.options[i].correct);
            markSingle(btn, ok);
            finish(s, ok);
          } else {
            btn.classList.toggle('sel');
          }
        };
      });
    }

    function markSingle(btn, ok) {
      root.querySelectorAll('.lp-opt').forEach(b => {
        b.classList.add('locked');
        const i = +b.dataset.i;
        const q = lesson.slides[idx].quiz;
        if (q.options[i] && q.options[i].correct) b.classList.add('ok');
      });
      if (!ok) btn.classList.add('bad');
    }

    function check(s) {
      if (answered.has(idx)) return;
      const q = s.quiz;
      let ok = false;
      if (q.type === 'fill') {
        const inp = root.querySelector('.lp-fill input');
        const val = norm(inp.value);
        const accept = (q.accept || []).map(norm);
        ok = val !== '' && accept.some(a => a === val || (a.length > 1 && val.includes(a)));
        inp.disabled = true;
      } else if (q.type === 'multi') {
        const sel = [...root.querySelectorAll('.lp-opt.sel')].map(b => +b.dataset.i).sort();
        const need = q.options.map((o, i) => o.correct ? i : -1).filter(i => i >= 0).sort();
        ok = sel.length === need.length && sel.every((v, k) => v === need[k]);
        root.querySelectorAll('.lp-opt').forEach(b => {
          b.classList.remove('sel');
          b.classList.add('locked');
          const i = +b.dataset.i;
          if (q.options[i] && q.options[i].correct) b.classList.add('ok');
          else if (sel.includes(i)) b.classList.add('bad');
        });
      }
      finish(s, ok);
    }

    function finish(s, ok) {
      answered.add(idx);
      if (ok) correctSet.add(idx);
      const ex = root.querySelector('[data-explain]');
      if (ex) {
        const q = s.quiz;
        const head = ok ? '✅ 正确' : '❌ 再想一想';
        ex.className = 'lp-explain show ' + (ok ? 'ok' : 'bad');
        ex.innerHTML = `<b>${head}</b>` + (q.explain ? '<br>' + inline(q.explain) : '');
      }
      const sc = root.querySelector('.lp-score');
      if (sc) sc.textContent = `已答对 ${correctSet.size} / ${countQuiz()}`;
      if (opts.onAnswer) opts.onAnswer({ slide: idx, ok });
    }

    function drawDone() {
      const total = countQuiz();
      const got = correctSet.size;
      root.innerHTML = `
        <div class="lp-head"><h2>${esc(lesson.title || '互动课件')}</h2>
          <span class="lp-prog">完成</span></div>
        <div class="lp-bar"><i style="width:100%"></i></div>
        <div class="lp-stage"><div class="lp-done">
          <div class="big">${total ? Math.round(got / total * 100) : 100} 分</div>
          <p style="color:#64748b">共 ${slideCount} 页，答对 ${got} / ${total} 题</p>
          <button class="lp-btn ghost" data-act="restart">重新开始</button>
        </div></div>
        <div class="lp-foot"><span class="sp"></span>
          <span class="lp-score">${esc(lesson.title || '')}</span></div>`;
      const r = root.querySelector('[data-act="restart"]');
      if (r) r.onclick = () => { idx = 0; answered.clear(); correctSet.clear(); draw(); };
      if (opts.onFinish) opts.onFinish({ total, got });
    }

    draw();
    return {
      reset() { idx = 0; answered.clear(); correctSet.clear(); draw(); },
      go(i) { idx = Math.max(0, Math.min(slideCount - 1, i)); draw(); }
    };
  }

  window.LessonPlayer = { create, CSS, renderBody };
})();
