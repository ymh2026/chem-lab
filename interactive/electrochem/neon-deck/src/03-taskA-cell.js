(function(){
  /* ---------- 六层说明 ---------- */
  var LAYERS = {
    L1:{code:'L1',name:'铜帽（正极接线端）',
      sub:'外接正极，把正极那侧的电子接出去。',
      eq:'不参与电极反应',
      why:'它只负责导电与接线。把铜帽当成"正极反应物"，是画拆解图时最常见的误判之一。'},
    L2:{code:'L2',name:'密封层（沥青，留排气孔）',
      sub:'封住电解液，防止干涸与漏液。',
      eq:'不参与电极反应',
      why:'放电会生成 NH₃，所以密封层必须留一个极小的排气孔。密封一旦失效：电解液吸潮或干涸，内阻上升，电压往下掉。'},
    L3:{code:'L3',name:'碳棒（石墨，集流体）',
      sub:'只导电，不反应。',
      eq:'不参与电极反应',
      why:'它把正极混合物里的电子导到铜帽。选石墨是因为导电、且化学性质稳定——它是"通道"，不是"反应物"。'},
    L4:{code:'L4',name:'正极混合物（MnO₂ + 石墨粉）',
      sub:'MnO₂ 得电子被还原，这一层是正极。',
      eq:'2MnO<sub>2</sub> + 2NH<sub>4</sub><sup>+</sup> + 2e<sup>−</sup> = Mn<sub>2</sub>O<sub>3</sub> + 2NH<sub>3</sub> + H<sub>2</sub>O',
      why:'Mn 由 +4 降为 +3，得电子、被还原。掺石墨粉是因为 MnO₂ 本身导电性差，必须靠石墨搭出导电网络；生成的 NH₃ 会与 Zn²⁺ 结合成 [Zn(NH₃)₂]²⁺。'},
    L5:{code:'L5',name:'隔离层（纸 / 淀粉糊）',
      sub:'吸附电解液，让离子迁移，同时隔开正负极防内短路。',
      eq:'离子通道：NH<sub>4</sub><sup>+</sup> 向正极迁移',
      why:'它吸满 NH₄Cl、ZnCl₂ 溶液。NH₄⁺ 从这里迁向正极被不断消耗——所以"干"电池用久了会真的变干，这不是比喻。'},
    L6:{code:'L6',name:'锌筒（兼作负极与外壳）',
      sub:'Zn 失电子被氧化，这一层是负极，同时就是电池外壳。',
      eq:'Zn − 2e<sup>−</sup> = Zn<sup>2+</sup>',
      why:'锌既当负极又当外壳：一旦被腐蚀穿孔就漏液。这也是干电池不能过放电、废旧电池不能久放的原因。'}
  };
  var note = document.getElementById('layerNote');
  var rows = Array.prototype.slice.call(document.querySelectorAll('.row'));
  var groups = Array.prototype.slice.call(document.querySelectorAll('.dcell .layer'));
  function draw(k){
    var d = LAYERS[k]; if(!d) return;
    note.dataset.state = 'on';
    note.innerHTML =
      '<div class="note-head"><span class="mono">'+d.code+'</span><span class="note-name">'+d.name+'</span></div>'+
      '<p class="note-sub">'+d.sub+'</p>'+
      '<div class="eq mono">'+d.eq+'</div>'+
      '<div class="note-body">'+
        '<div><p class="note-lb">作用</p><p class="note-sub">'+d.sub+'</p></div>'+
        '<div><p class="note-lb">为什么 / 易错</p><p class="note-why">'+d.why+'</p></div>'+
      '</div>';
    rows.forEach(function(r){ r.classList.toggle('on', r.dataset.layer===k); });
    groups.forEach(function(g){ g.classList.toggle('on', g.dataset.layer===k); });
  }
  rows.concat(groups).forEach(function(el){
    el.addEventListener('click', function(){ draw(el.dataset.layer); });
    el.addEventListener('keydown', function(e){
      if(e.key==='Enter'||e.key===' '){ e.preventDefault(); draw(el.dataset.layer); }
    });
  });
  draw('L1');

  /* ---------- 先猜后揭晓 ---------- */
  var ans = {q1:null, q2:null};
  var step = 0;
  var TRUTH = {q1:'锌筒', q2:'正极混合物'};
  var STEPS = [
    {h:'第 1 步 · 失电子的是锌筒（负极）',
     body:'Zn − 2e<sup>−</sup> = Zn<sup>2+</sup>。判据：锌是活泼金属，失电子、被氧化，作负极。',
     eq:'Zn − 2e<sup>−</sup> = Zn<sup>2+</sup>',
     pick:'q1'},
    {h:'第 2 步 · 得电子的是正极混合物里的 MnO₂（正极）',
     body:'MnO₂ 中 Mn 从 +4 降到 +3，得电子、被还原，所以含 MnO₂ 的这一层作正极。',
     eq:'2MnO<sub>2</sub> + 2NH<sub>4</sub><sup>+</sup> + 2e<sup>−</sup> = Mn<sub>2</sub>O<sub>3</sub> + 2NH<sub>3</sub> + H<sub>2</sub>O',
     pick:'q2'},
    {h:'第 3 步 · 碳棒只集流，不反应',
     body:'石墨把电子导到铜帽，本身不参与电极反应。把碳棒选成"失电子"或"得电子"的那一层，是这道题最常见的误判——它只是导线的一段，长在电池里面。',
     eq:'不参与电极反应', pick:null},
    {h:'第 4 步 · 意义：电子走外面，离子走里面',
     body:'电子：锌筒 → 外电路 → 铜帽；离子：NH₄⁺ 向正极迁移并被消耗。NH₄⁺ 越用越少、电解液变干、内阻上升——这就是"电池用旧了电压会掉"的原因，也是下一页要"接一个能持续供电的装置"的理由。',
     eq:'电子走外电路 · 离子走内电路', pick:null}
  ];
  var cmp = document.getElementById('cmp');
  var nx = document.getElementById('nextStep');
  var rs = document.getElementById('reset');
  var prog = document.getElementById('prog');
  var reveal = document.getElementById('reveal');

  function refreshBtn(){
    cmp.disabled = !(ans.q1 && ans.q2);
  }
  document.querySelectorAll('.opts').forEach(function(box){
    var q = box.dataset.q;
    box.querySelectorAll('.opt').forEach(function(btn){
      btn.addEventListener('click', function(){
        if(step>0) return;
        box.querySelectorAll('.opt').forEach(function(b){ b.setAttribute('aria-pressed','false'); });
        btn.setAttribute('aria-pressed','true');
        ans[q] = btn.dataset.v;
        refreshBtn();
      });
    });
  });

  function renderStep(){
    var s = STEPS[step-1];
    var box = document.createElement('div');
    box.className = 'rv';
    var verdict = '';
    if(s.pick && ans[s.pick]){
      var chosen = ans[s.pick];
      var truth = TRUTH[s.pick];
      verdict = (chosen===truth)
        ? '<span class="verdict ok">[ OK ] 你选对了：'+esc(chosen)+'</span>'
        : '<span class="verdict bad">[ CHECK ] 你选的是「'+esc(chosen)+'」，实际是「'+esc(truth)+'」</span>';
    }
    box.innerHTML = verdict+'<h4>'+s.h+'</h4><p>'+s.body+'</p>'+
      (s.eq ? '<div class="eq mono">'+s.eq+'</div>' : '');
    reveal.appendChild(box);
    prog.textContent = step+' / '+STEPS.length;
    box.scrollIntoView({block:'nearest'});
  }
  function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }

  cmp.addEventListener('click', function(){
    if(!ans.q1 || !ans.q2) return;
    step = 1;
    reveal.innerHTML = '';
    renderStep();
    cmp.hidden = true;
    rs.hidden = false;
    if(step < STEPS.length) nx.hidden = false;
  });
  nx.addEventListener('click', function(){
    if(step < 1 || step >= STEPS.length) return;
    step++;
    renderStep();
    if(step >= STEPS.length){ nx.hidden = true; nx.textContent = '已全部对照'; }
    else { nx.textContent = '下一步'; }
  });
  rs.addEventListener('click', function(){
    ans = {q1:null,q2:null}; step = 0;
    reveal.innerHTML = '';
    document.querySelectorAll('.opt').forEach(function(b){ b.setAttribute('aria-pressed','false'); });
    cmp.hidden = false; cmp.disabled = true;
    nx.hidden = true; nx.textContent = '下一步';
    rs.hidden = true;
    prog.textContent = '0 / 4';
  });
})();
