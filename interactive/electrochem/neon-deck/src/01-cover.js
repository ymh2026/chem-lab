(function(){
  var HOT = {
    bay:{code:'H-01 / 备用电源舱',
      text:'舱内是 12 组锌锰干电池与 2 组燃料电池，负责主推进停机后的应急供电。任务 A 要你回答：一节干电池的电，究竟来自哪一层的什么反应；它为什么不能充电。'},
    hull:{code:'H-03 / 船体钢板',
      text:'水线附近是腐蚀最凶的位置。任务 E、F 要你判断：这处锈坑是析氢腐蚀还是吸氧腐蚀，并给出一份能落到四个部位的防护方案。'},
    prop:{code:'H-02 / 螺旋桨',
      text:'铜合金桨叶，靠电解海水形成的保护层抗蚀。任务 C、D 要你算清楚：镀层厚度与电流、时间是什么关系；电解饱和食盐水时两极到底放出什么。'}
  };
  var ro = document.getElementById('readout');
  var roCode = document.getElementById('ro-code');
  var roText = document.getElementById('ro-text');
  var hots = Array.prototype.slice.call(document.querySelectorAll('.hot'));
  function pick(key){
    var d = HOT[key]; if(!d) return;
    hots.forEach(function(h){ h.classList.toggle('on', h.dataset.hot===key); });
    ro.dataset.state = 'on';
    roCode.textContent = d.code;
    roText.textContent = d.text;
  }
  hots.forEach(function(h){
    h.addEventListener('click', function(){ pick(h.dataset.hot); });
    h.addEventListener('keydown', function(e){
      if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pick(h.dataset.hot); }
    });
  });
  document.addEventListener('keydown', function(e){
    var map = {'1':'bay','2':'hull','3':'prop'};
    if(map[e.key]) pick(map[e.key]);
  });
})();
