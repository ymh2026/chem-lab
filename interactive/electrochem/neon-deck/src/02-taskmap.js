(function(){
  var NODES = {
    A:{p:'P03 · 1 页',
       name:'拆开一节电池',
       goal:'搞清楚一节干电池里，电子从哪一层出来、到哪一层去。',
       deliv:'一张带电极标注的拆解图；一次"先猜后揭晓"的记录。',
       judge:'哪一层是负极、哪一层只是导电——这两件事最容易被写混。',
       sec:'第四章 第一节 原电池'},
    B:{p:'P04–P06 · 3 页',
       name:'让电流走起来',
       goal:'把两个半电池接成能持续供电的装置，而不是一次性的"锌片自己溶掉"。',
       deliv:'原电池装置图；电子、离子两条迁移路线；你亲手验证过的三个形成条件。',
       judge:'电子走外电路、离子走内电路——两条路线不能画成一条。',
       sec:'第四章 第一节 原电池'},
    C:{p:'P07–P09 · 3 页',
       name:'把铜镀上去',
       goal:'用电流把铜整齐镀到零件表面，并且厚度可控。',
       deliv:'电镀装置方案；电流 × 时间与镀层厚度的定量关系。',
       judge:'待镀件接哪一极；阳极为什么必须是铜而不是石墨。',
       sec:'第四章 第二节 电解池'},
    D:{p:'P10–P11 · 2 页',
       name:'拆开海水',
       goal:'电解饱和食盐水，判定两极产物，并说清你凭什么这么判。',
       deliv:'两极产物对照表；离子放电顺序与它的依据。',
       judge:'谁先放电，取决于离子浓度与电极材料，不只是"活动性顺序"。',
       sec:'第四章 第二节 电解池'},
    E:{p:'P12–P14 · 3 页',
       name:'船体为什么烂了',
       goal:'判断钢板上这处锈坑，是析氢腐蚀还是吸氧腐蚀。',
       deliv:'腐蚀类型判定图；含液滴实验现象的电化学模型。',
       judge:'两种腐蚀的电极反应式差在哪、发生条件差在哪。',
       sec:'第四章 第三节 金属的腐蚀与防护'},
    F:{p:'P15–P19 · 5 页',
       name:'竞标：防腐方案',
       goal:'给船长一份能落地的防护方案，并说清你否掉了什么、为什么。',
       deliv:'方案书：4 个部位 × 3 种手段，含取舍理由与被否方案。',
       judge:'哪种手段在哪个部位"技术上可行、工程上不划算"。',
       sec:'第四章 第三节 金属的腐蚀与防护'}
  };
  var card = document.getElementById('card');
  var nodes = Array.prototype.slice.call(document.querySelectorAll('.node'));
  function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }

  function cell(label, val, hl){
    return '<div class="cell"><dt>'+label+'</dt><dd'+(hl?' class="hl"':'')+'>'+esc(val)+'</dd></div>';
  }
  function pick(k){
    var d = NODES[k]; if(!d) return;
    nodes.forEach(function(n){ n.classList.toggle('on', n.dataset.node===k); });
    card.innerHTML =
      '<div class="id"><b>'+k+'</b><span>'+esc(d.name)+'<br>'+esc(d.p)+'</span></div>'+
      cell('目标', d.goal) +
      cell('交付物', d.deliv, true) +
      cell('要做的判断', d.judge) +
      cell('教材位置', d.sec);
  }
  nodes.forEach(function(n){
    n.addEventListener('click', function(){ pick(n.dataset.node); });
    n.addEventListener('keydown', function(e){
      if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pick(n.dataset.node); }
    });
  });
  document.addEventListener('keydown', function(e){
    var k = (e.key||'').toUpperCase();
    if('ABCDEF'.indexOf(k)>-1) pick(k);
  });
  pick('A');
})();
