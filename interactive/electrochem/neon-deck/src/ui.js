/* 霓虹制图 · 共用交互件
 * 被 pages/*.html 内联；每个页面只用自己的数据调用，不重复实现逻辑。
 * 依赖：无。挂到 window.Ui。
 */
(function (global) {
  'use strict';

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function fmt(n, d) {
    if (!isFinite(n)) return '—';
    d = d == null ? 0 : d;
    var s = n.toFixed(d);
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  /* ---------------------------------------------------------------- 部件点选
   * Ui.parts({ svg, selector, data, keys, readout:{root,state,code,hint,body}, idle, onSelect })
   */
  function parts(o) {
    var svg = o.svg;
    var groups = [].slice.call(svg.querySelectorAll(o.selector || '[data-part]'));
    var ro = o.readout || {};
    var idle = o.idle || { code: 'IDLE', hint: '未选中 · 点图或按数字键', body: '' };
    var cur = null;

    function paint(id) {
      var p = id ? o.data[id] : null;
      groups.forEach(function (g) {
        g.classList.toggle('on', !!p && g.getAttribute('data-part') === id);
      });
      if (ro.root) ro.root.setAttribute('data-state', p ? 'on' : 'idle');
      if (ro.code) ro.code.textContent = p ? p.code : idle.code;
      if (ro.hint) ro.hint.textContent = p ? p.hint : idle.hint;
      if (ro.body) ro.body.textContent = p ? p.body : idle.body;
      cur = p ? id : null;
      if (o.onSelect) o.onSelect(cur);
    }

    groups.forEach(function (g) {
      var id = g.getAttribute('data-part');
      g.addEventListener('click', function (e) {
        e.stopPropagation();
        paint(cur === id ? null : id);
      });
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          paint(cur === id ? null : id);
        }
      });
    });

    document.addEventListener('keydown', function (e) {
      var map = o.keys || {};
      if (map[e.key]) {
        var id = map[e.key];
        paint(cur === id ? null : id);
      } else if (e.key === 'Escape') {
        paint(null);
      }
    });

    paint(null);
    return { select: paint, current: function () { return cur; } };
  }

  /* ---------------------------------------------------------------- 选择题
   * Ui.choice({ root, options:[{text, ok, why}], multi:false, onDone(sel, correct) })
   */
  function choice(o) {
    var root = o.root;
    var wrap = el('div', 'q-opts');
    root.appendChild(wrap);
    var verdict = el('p', 'verdict mono', '');
    root.appendChild(verdict);
    var picked = [];
    var done = false;

    o.options.forEach(function (opt, i) {
      var b = el('button', 'q-opt mono');
      b.type = 'button';
      b.innerHTML = '<span class="q-idx">' + (i + 1) + '</span><span class="q-txt">' + opt.text + '</span>';
      b.addEventListener('click', function () {
        if (done) return;
        if (o.multi) {
          var at = picked.indexOf(i);
          if (at >= 0) picked.splice(at, 1); else picked.push(i);
        } else {
          picked = [i];
        }
        [].forEach.call(wrap.children, function (c, j) {
          c.classList.toggle('sel', picked.indexOf(j) >= 0);
        });
        if (!o.multi) commit();
      });
      wrap.appendChild(b);
    });

    if (o.multi) {
      var go = el('button', 'btn mono', '确认');
      go.type = 'button';
      go.addEventListener('click', commit);
      root.appendChild(go);
    }

    function commit() {
      if (!picked.length) return;
      done = true;
      var correct = picked.every(function (i) { return o.options[i].ok; }) &&
        picked.length === o.options.filter(function (x) { return x.ok; }).length;
      [].forEach.call(wrap.children, function (c, j) {
        var isOk = o.options[j].ok;
        c.classList.toggle('ok', isOk);
        c.classList.toggle('bad', picked.indexOf(j) >= 0 && !isOk);
        c.disabled = true;
      });
      var why = picked.map(function (i) { return o.options[i].why; }).filter(Boolean)[0] || '';
      verdict.textContent = (correct ? '[ OK ] ' : '[ CHECK ] ') + why;
      verdict.setAttribute('data-state', correct ? 'ok' : 'bad');
      if (o.onDone) o.onDone(picked, correct);
    }

    return { reset: function () { done = false; picked = []; } };
  }

  /* ---------------------------------------------------------------- 条件开关
   * Ui.conditions({ root, items:[{id,label,note,on}], onChange(states, allOk) })
   */
  function conditions(o) {
    var root = o.root;
    var states = {};
    o.items.forEach(function (it) { states[it.id] = !!it.on; });
    var rows = [];

    o.items.forEach(function (it) {
      var row = el('button', 'cond mono');
      row.type = 'button';
      row.innerHTML = '<span class="cond-dot"></span><span class="cond-lb">' + it.label +
        '</span><span class="cond-nt">' + (it.note || '') + '</span>';
      row.addEventListener('click', function () {
        states[it.id] = !states[it.id];
        row.classList.toggle('on', states[it.id]);
        emit();
      });
      row.classList.toggle('on', !!it.on);
      rows.push(row);
      root.appendChild(row);
    });

    function allOk() {
      return o.items.every(function (it) { return it.on ? states[it.id] : !states[it.id]; });
    }
    function emit() { if (o.onChange) o.onChange(states, allOk()); }

    emit();
    return { states: states, allOk: allOk };
  }

  /* ---------------------------------------------------------------- 排序
   * Ui.sorter({ root, items:[{id,text}], answer:[id...], onCheck(ok, order) })
   * 点一下入队，再点一下出队；底部按钮核对。
   */
  function sorter(o) {
    var root = o.root;
    var pool = el('div', 'sort-pool');
    var seq = el('div', 'sort-seq');
    var bar = el('div', 'sort-bar');
    root.appendChild(pool);
    root.appendChild(seq);
    root.appendChild(bar);

    var order = [];
    var byId = {};
    o.items.forEach(function (it) { byId[it.id] = it; });

    function draw() {
      pool.innerHTML = '';
      o.items.forEach(function (it) {
        if (order.indexOf(it.id) >= 0) return;
        var t = el('button', 'sort-chip mono', it.text);
        t.type = 'button';
        t.addEventListener('click', function () { order.push(it.id); draw(); });
        pool.appendChild(t);
      });
      seq.innerHTML = '';
      if (!order.length) {
        seq.appendChild(el('span', 'sort-hint mono', '按放电顺序点击左侧 →'));
      }
      order.forEach(function (id, i) {
        var t = el('button', 'sort-chip in mono', '<b>' + (i + 1) + '</b> ' + byId[id].text);
        t.type = 'button';
        t.addEventListener('click', function () { order.splice(i, 1); draw(); });
        seq.appendChild(t);
      });
      if (o.onChange) o.onChange(order);
    }

    var btn = el('button', 'btn mono', '核对顺序');
    btn.type = 'button';
    var out = el('span', 'sort-verdict mono', '');
    bar.appendChild(btn);
    bar.appendChild(out);

    btn.addEventListener('click', function () {
      if (!order.length) return;
      var ok = order.length === o.answer.length && order.every(function (id, i) {
        return id === o.answer[i];
      });
      out.textContent = ok ? '[ OK ] 顺序正确' : '[ CHECK ] 再看一次：' + (o.hint || '想想谁先放电');
      out.setAttribute('data-state', ok ? 'ok' : 'bad');
      if (o.onCheck) o.onCheck(ok, order);
    });

    draw();
    return { order: function () { return order.slice(); } };
  }

  /* ---------------------------------------------------------------- 分步
   * Ui.stepper({ root, steps:[{title, body}], onStep(i) }) → root 内自动建 nav
   */
  function stepper(o) {
    var root = o.root;
    var head = el('div', 'step-head mono');
    var body = el('p', 'step-body');
    var nav = el('div', 'step-nav');
    var prev = el('button', 'btn mono', '◀ 上一步');
    var next = el('button', 'btn mono', '下一步 ▶');
    var prog = el('span', 'step-prog mono', '');
    prev.type = 'button'; next.type = 'button';
    nav.appendChild(prev); nav.appendChild(next); nav.appendChild(prog);
    root.appendChild(head); root.appendChild(body); root.appendChild(nav);

    var i = 0;
    function paint() {
      var s = o.steps[i];
      head.textContent = s.title;
      body.textContent = s.body;
      prog.textContent = (i + 1) + ' / ' + o.steps.length;
      prev.disabled = i === 0;
      next.disabled = i === o.steps.length - 1;
      next.textContent = i === o.steps.length - 1 ? '已到最后' : '下一步 ▶';
      if (o.onStep) o.onStep(i);
    }
    prev.addEventListener('click', function () { if (i > 0) { i--; paint(); } });
    next.addEventListener('click', function () { if (i < o.steps.length - 1) { i++; paint(); } });
    paint();
    return { go: function (n) { i = Math.max(0, Math.min(o.steps.length - 1, n)); paint(); } };
  }

  /* ---------------------------------------------------------------- 计算器
   * Ui.calc({ root, inputs:[{key,label,min,max,step,value,unit}], compute(v)->rows })
   */
  function calc(o) {
    var root = o.root;
    var grid = el('div', 'calc-grid');
    var out = el('div', 'calc-out');
    root.appendChild(grid);
    root.appendChild(out);
    var v = {};

    o.inputs.forEach(function (inp) {
      var wrap = el('label', 'calc-in');
      var nm = el('span', 'calc-lb mono', inp.label);
      var val = el('b', 'calc-val mono', '');
      var sl = document.createElement('input');
      sl.type = 'range';
      sl.min = inp.min; sl.max = inp.max; sl.step = inp.step || 1;
      sl.value = inp.value;
      v[inp.key] = parseFloat(inp.value);
      val.textContent = inp.value + (inp.unit || '');
      sl.addEventListener('input', function () {
        v[inp.key] = parseFloat(sl.value);
        val.textContent = sl.value + (inp.unit || '');
        emit();
      });
      wrap.appendChild(nm);
      wrap.appendChild(sl);
      wrap.appendChild(val);
      grid.appendChild(wrap);
    });

    function emit() {
      var rows = o.compute(v) || [];
      out.innerHTML = '';
      rows.forEach(function (r) {
        var row = el('div', 'calc-row');
        row.appendChild(el('span', 'calc-k mono', r.k));
        row.appendChild(el('span', 'calc-v mono', r.v + (r.unit ? ' ' + r.unit : '')));
        out.appendChild(row);
      });
    }
    emit();
    return { value: function () { return v; } };
  }

  global.Ui = {
    parts: parts, choice: choice, conditions: conditions,
    sorter: sorter, stepper: stepper, calc: calc, fmt: fmt, el: el
  };
})(window);
