(function(){
  var idx = window.__PAGE_INDEX = __INDEX__;
  function send(m){ try{ if(parent && parent!==window) parent.postMessage(m,'*'); }catch(e){} }
  function ready(){ send({type:'deck:ready', index:idx, title:document.title}); }
  if(document.readyState==='complete') ready();
  else window.addEventListener('load', ready);
  document.addEventListener('keydown', function(e){
    if(e.key==='ArrowRight') send({type:'deck:nav', dir:'next'});
    if(e.key==='ArrowLeft')  send({type:'deck:nav', dir:'prev'});
  });
})();
