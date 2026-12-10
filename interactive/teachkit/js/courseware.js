/* ⑤ 互动课件：页式编辑器 + 实时预览 + 导出单文件离线 HTML */
(function () {
  const STORE_KEY = 'chem-teachkit.lesson.v1';

  const SAMPLE = {
    title: '氧气的实验室制法',
    slides: [
      {
        title: '一、我们为什么要自己制氧气',
        body: `实验室里没有现成的氧气瓶，需要**用化学方法当场制取**。\n\n选择药品要看三条：反应快、容易收集、产物好分离。常用的是加热高锰酸钾：\n\n$$2KMnO_4 \\xrightarrow{\\Delta} K_2MnO_4 + MnO_2 + O_2\\uparrow$$\n\n注意：试管口要略向下倾斜，防止冷凝水回流炸裂试管。`,
        quiz: {
          type: 'single',
          q: '加热高锰酸钾制氧气时，试管口为什么要略向下倾斜？',
          options: [
            { text: '让氧气更容易跑出来', correct: false },
            { text: '防止冷凝水回流到热的试管底部，使试管炸裂', correct: true },
            { text: '方便观察反应现象', correct: false },
            { text: '防止高锰酸钾受热分解太快', correct: false }
          ],
          explain: '药品里可能含少量水，加热时水蒸气在试管口冷凝。如果试管口向上，水会流回灼热的底部，导致试管炸裂。'
        }
      },
      {
        title: '二、用什么方法收集',
        body: `氧气**不易溶于水**，密度比空气略大，所以有两种收集方法：\n\n- 排水法：收集到的气体更纯\n- 向上排空气法：收集到的气体更干燥\n\n排水法收集时，要等气泡**连续均匀**冒出再开始收集，否则会混入装置内的空气。`,
        quiz: {
          type: 'multi',
          q: '关于排水法收集氧气，下列说法正确的是（多选）',
          options: [
            { text: '等气泡连续均匀冒出后再收集', correct: true },
            { text: '刚有气泡冒出就立刻收集', correct: false },
            { text: '收集满后先把导管移出水面，再熄灭酒精灯', correct: true },
            { text: '收集满后先熄灭酒精灯，再移出导管', correct: false }
          ],
          explain: '先熄灯后移导管会让水倒吸进热的试管，导致试管炸裂。所以必须先移导管、后熄灯。'
        }
      },
      {
        title: '三、怎么验证收集满了',
        body: `把**带火星的木条**放在集气瓶口：木条复燃，说明氧气已收集满。\n\n这是氧气的检验方法，也是它的化学性质之一——**助燃性**。`,
        quiz: {
          type: 'fill',
          q: '检验氧气是否收集满，应把什么放在集气瓶口？',
          accept: ['带火星的木条', '带火星木条', '燃着的木条'],
          explain: '带火星的木条复燃是氧气的特征现象。注意与检验二氧化碳的澄清石灰水区分开。'
        }
      }
    ]
  };

  let lesson = null;
  let sel = 0;
  let preview = null;
  let timer = null;

  const $ = id => document.getElementById(id);

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return JSON.parse(JSON.stringify(SAMPLE));
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(lesson)); } catch (e) { /* ignore */ }
  }

  function blankSlide() {
    return { title: '新的一页', body: '在这里写正文。行内公式用 $...$，独立公式用 $$...$$，化学式写 $\\ce{2H2 + O2 -> 2H2O}$。', quiz: null };
  }

  /* ---------- 左栏：页列表 ---------- */
  function renderList() {
    const box = $('cw-list');
    box.innerHTML = '';
    lesson.slides.forEach((s, i) => {
      const b = document.createElement('div');
      b.className = 'cw-item' + (i === sel ? ' on' : '');
      b.innerHTML = `<span class="n">${i + 1}</span>
        <span class="t">${s.title || '未命名'}</span>
        ${s.quiz ? '<span class="q">题</span>' : ''}`;
      b.onclick = () => { sel = i; renderList(); renderEditor(); refreshPreview(); };
      box.appendChild(b);
    });
  }

  function move(dir) {
    const to = sel + dir;
    if (to < 0 || to >= lesson.slides.length) return;
    const [x] = lesson.slides.splice(sel, 1);
    lesson.slides.splice(to, 0, x);
    sel = to;
    commit();
  }

  /* ---------- 中栏：编辑器 ---------- */
  function renderEditor() {
    const s = lesson.slides[sel];
    if (!s) { $('cw-editor').innerHTML = '<p class="hint">还没有页面，点左栏「新建一页」。</p>'; return; }
    const q = s.quiz;
    const type = q ? q.type : 'none';

    let html = `
      <div class="field">
        <label>本页标题</label>
        <input type="text" id="cw-title" value="${escAttr(s.title)}">
      </div>
      <div class="field">
        <label>正文　<span class="hint">行内 $...$　独立 $$...$$　换行分段</span></label>
        <textarea id="cw-body" spellcheck="false">${escHtml(s.body)}</textarea>
        <div class="btn-row" style="margin-top:6px">
          <button class="btn ghost mini" data-ins="inline">插入 $\\ce{}$</button>
          <button class="btn ghost mini" data-ins="display">插入 $$...$$</button>
        </div>
      </div>
      <div class="field">
        <label>页面互动题</label>
        <select id="cw-qtype">
          <option value="none"${type === 'none' ? ' selected' : ''}>无（纯讲解页）</option>
          <option value="single"${type === 'single' ? ' selected' : ''}>单选题</option>
          <option value="multi"${type === 'multi' ? ' selected' : ''}>多选题</option>
          <option value="fill"${type === 'fill' ? ' selected' : ''}>填空题</option>
        </select>
      </div>`;

    if (q) {
      html += `<div class="field"><label>题干</label>
        <textarea id="cw-q" class="short" spellcheck="false">${escHtml(q.q || '')}</textarea></div>`;

      if (q.type === 'fill') {
        html += `<div class="field"><label>可接受答案　<span class="hint">一行一个，或英文逗号分隔</span></label>
          <textarea id="cw-accept" class="short" spellcheck="false">${escHtml((q.accept || []).join('\n'))}</textarea></div>`;
      } else {
        html += `<div class="field"><label>选项　<span class="hint">勾选正确项</span></label>
          <div class="cw-opts" id="cw-opts">`;
        (q.options || []).forEach((o, i) => {
          html += `<div class="cw-opt" data-i="${i}">
            <input type="${q.type === 'single' ? 'radio' : 'checkbox'}" name="cw-correct" ${o.correct ? 'checked' : ''}>
            <input type="text" class="opt-text" value="${escAttr(o.text)}" placeholder="选项 ${String.fromCharCode(65 + i)}">
            <button class="del" title="删除">×</button>
          </div>`;
        });
        html += `</div>
          <button class="btn ghost mini" id="cw-addopt" style="margin-top:6px">+ 添加选项</button></div>`;
      }
      html += `<div class="field"><label>解析（答完后显示）</label>
        <textarea id="cw-explain" class="short" spellcheck="false">${escHtml(q.explain || '')}</textarea></div>`;
    }

    html += `<div class="btn-row" style="margin-top:4px">
        <button class="btn ghost mini" id="cw-dup">复制本页</button>
        <button class="btn ghost mini" id="cw-del">删除本页</button>
      </div>`;

    $('cw-editor').innerHTML = html;
    bindEditor(s);
  }

  function escHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function escAttr(s) { return escHtml(s).replace(/"/g, '&quot;'); }

  function bindEditor(s) {
    const touch = () => commit(true);

    $('cw-title').oninput = e => { s.title = e.target.value; renderList(); refreshPreview(); save(); };
    $('cw-body').oninput = e => { s.body = e.target.value; refreshPreview(); save(); };

    $('cw-qtype').onchange = e => {
      const t = e.target.value;
      if (t === 'none') s.quiz = null;
      else {
        s.quiz = {
          type: t,
          q: s.quiz ? s.quiz.q : '在这里写题干',
          options: t === 'fill' ? [] : (s.quiz && s.quiz.options && s.quiz.options.length
            ? s.quiz.options
            : [{ text: '', correct: true }, { text: '', correct: false }, { text: '', correct: false }, { text: '', correct: false }]),
          accept: t === 'fill' ? (s.quiz && s.quiz.accept) || [] : [],
          explain: s.quiz ? s.quiz.explain : ''
        };
      }
      commit();
    };

    if (s.quiz) {
      $('cw-q').oninput = e => { s.quiz.q = e.target.value; refreshPreview(); save(); };

      if (s.quiz.type === 'fill') {
        $('cw-accept').oninput = e => {
          s.quiz.accept = e.target.value.split(/[\n,，]/).map(x => x.trim()).filter(Boolean);
          refreshPreview(); save();
        };
      } else {
        $('cw-opts').querySelectorAll('.cw-opt').forEach(row => {
          const i = +row.dataset.i;
          const chk = row.querySelector('input[type=radio],input[type=checkbox]');
          const txt = row.querySelector('.opt-text');
          chk.onchange = () => {
            if (s.quiz.type === 'single') {
              s.quiz.options.forEach((o, k) => o.correct = (k === i));
            } else {
              s.quiz.options[i].correct = chk.checked;
            }
            refreshPreview(); save();
          };
          txt.oninput = () => { s.quiz.options[i].text = txt.value; refreshPreview(); save(); };
          row.querySelector('.del').onclick = () => {
            s.quiz.options.splice(i, 1);
            commit();
          };
        });
        $('cw-addopt').onclick = () => {
          s.quiz.options.push({ text: '', correct: false });
          commit();
        };
      }
      $('cw-explain').oninput = e => { s.quiz.explain = e.target.value; refreshPreview(); save(); };
    }

    $('cw-dup').onclick = () => {
      lesson.slides.splice(sel + 1, 0, JSON.parse(JSON.stringify(s)));
      sel++; commit();
    };
    $('cw-del').onclick = () => {
      if (lesson.slides.length <= 1) return toast('至少要保留一页');
      lesson.slides.splice(sel, 1);
      sel = Math.max(0, sel - 1);
      commit();
    };

    $('cw-editor').querySelectorAll('[data-ins]').forEach(b => {
      b.onclick = () => {
        const ta = $('cw-body');
        const ins = b.dataset.ins === 'inline' ? '$\\ce{}$' : '\n$$\n\n$$\n';
        const p = ta.selectionStart;
        ta.value = ta.value.slice(0, p) + ins + ta.value.slice(ta.selectionEnd);
        s.body = ta.value;
        ta.focus();
        ta.selectionStart = ta.selectionEnd = p + ins.length - (b.dataset.ins === 'inline' ? 1 : 3);
        refreshPreview(); save();
      };
    });

    function commit(keepScroll) {
      save();
      renderList();
      renderEditor();
      refreshPreview();
    }
  }

  /* ---------- 预览 ---------- */
  function refreshPreview() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const box = $('cw-prev');
      if (!box || !window.LessonPlayer) return;
      if (lesson.slides.length === 0) { box.innerHTML = '<p class="hint">还没有页面</p>'; return; }
      preview = LessonPlayer.create(box, lesson, {});
      preview.go(sel);
    }, 260);
  }

  /* ---------- 导出 ---------- */
  async function fetchText(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
    return r.text();
  }

  async function fontDataUri(name) {
    const r = await fetch('vendor/katex/fonts/' + name + '.woff2');
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < buf.length; i += CH) {
      bin += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
    }
    return 'data:font/woff2;base64,' + btoa(bin);
  }

  const FONTS = ['KaTeX_Main-Regular', 'KaTeX_Main-Bold', 'KaTeX_Main-Italic',
    'KaTeX_Math-Italic', 'KaTeX_AMS-Regular', 'KaTeX_Size1-Regular',
    'KaTeX_Size2-Regular', 'KaTeX_Size3-Regular', 'KaTeX_Size4-Regular'];

  async function exportHtml() {
    const btn = $('cw-export');
    const old = btn.textContent;
    btn.disabled = true;
    try {
      btn.textContent = '打包中…';
      const [katexJs, mhchemJs, katexCss, playerJs] = await Promise.all([
        fetchText('vendor/katex/katex.min.js'),
        fetchText('vendor/katex/mhchem.min.js'),
        fetchText('vendor/katex/katex.min.css'),
        fetchText('js/lesson-player.js')
      ]);

      btn.textContent = '内嵌字体…';
      let css = katexCss;
      for (const f of FONTS) {
        const uri = await fontDataUri(f);
        if (uri) css = css.split('fonts/' + f + '.woff2').join(uri);
      }

      const payload = JSON.stringify(lesson).replace(/</g, '\\u003c');
      const guard = s => String(s).replace(/<\/script/gi, '<\\/script');

      const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(lesson.title)}</title>
<style>${css}</style>
<style>${window.LessonPlayer.CSS}
html,body{margin:0;height:100%;background:#eef1f6}
#lp{max-width:900px;height:100%;margin:0 auto;box-shadow:0 0 40px rgba(16,24,40,.12)}
</style>
</head>
<body>
<div id="lp"></div>
<script>${guard(katexJs)}</script>
<script>${guard(mhchemJs)}</script>
<script>${guard(playerJs)}</script>
<script>LessonPlayer.create(document.getElementById('lp'), ${payload}, {});</script>
</body>
</html>`;

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (lesson.title || '互动课件').replace(/[\\/:*?"<>|]/g, '_') + '.html';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('已导出单文件课件（离线可播，' + Math.round(html.length / 1024) + ' KB）');
    } catch (e) {
      toast('导出失败：' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  /* ---------- 初始化 ---------- */
  function init() {
    lesson = load();
    sel = 0;

    $('cw-title-input').value = lesson.title || '';
    $('cw-title-input').oninput = e => { lesson.title = e.target.value; save(); refreshPreview(); };

    $('cw-add').onclick = () => {
      lesson.slides.splice(sel + 1, 0, blankSlide());
      sel++; commitAll();
    };
    $('cw-up').onclick = () => move(-1);
    $('cw-down').onclick = () => move(1);
    $('cw-sample').onclick = () => {
      lesson = JSON.parse(JSON.stringify(SAMPLE));
      sel = 0;
      $('cw-title-input').value = lesson.title;
      commitAll();
      toast('已载入示例课件');
    };
    $('cw-export').onclick = exportHtml;
    $('cw-reset').onclick = () => {
      lesson = { title: '未命名课件', slides: [blankSlide()] };
      sel = 0;
      $('cw-title-input').value = lesson.title;
      commitAll();
    };

    renderList();
    renderEditor();
    refreshPreview();
  }

  function commitAll() {
    save();
    renderList();
    renderEditor();
    refreshPreview();
    $('cw-title-input').value = lesson.title || '';
  }

  window.Courseware = { init };
})();
