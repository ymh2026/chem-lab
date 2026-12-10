# -*- coding: utf-8 -*-
"""Build a single self-contained index.html from the rendered frames."""
import base64, io, os
from PIL import Image

ROOT = r"C:\Users\ncx\Documents\deepseek-harness\default-workspace\chem-popup"
OUT = os.path.join(ROOT, "out")

def embed(name, width=880, quality=86):
    p = os.path.join(OUT, name)
    im = Image.open(p).convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
    b = buf.getvalue()
    print("  {:<16} {}x{}  {:.0f} KB".format(name, im.width, im.height, len(b) / 1024))
    return "data:image/jpeg;base64," + base64.b64encode(b).decode("ascii")

print("embedding frames…")
F36 = embed("hero_f036.png")
F78 = embed("hero_f078.png")
F120 = embed("hero_f120.png")

HTML = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>书页立体 · 锌铜原电池 — 人教版化学选择性必修1</title>
<style>
:root{
  --ink:#0e0d0c; --copper:#c8734b; --cu:#3e6ea8; --zn:#8f9498;
  --line:rgba(255,255,255,.09); --muted:#9a938a;
}
*{box-sizing:border-box}
html,body{margin:0;background:var(--ink);color:#efe9df;
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,-apple-system,sans-serif;
  -webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;
  background:
    radial-gradient(900px 620px at 50% -8%,rgba(200,115,75,.15),transparent 62%),
    radial-gradient(760px 560px at 84% 44%,rgba(62,110,168,.10),transparent 60%),
    radial-gradient(700px 700px at 8% 80%,rgba(120,86,60,.09),transparent 62%)}
.wrap{position:relative;z-index:1;max-width:1000px;margin:0 auto;padding:54px 22px 70px}

.kicker{display:flex;align-items:center;gap:10px;font-size:12px;letter-spacing:.15em;color:var(--muted)}
.kicker i{width:24px;height:1px;background:var(--copper);display:inline-block;opacity:.85}
h1{font-family:"Songti SC","Noto Serif SC",Georgia,serif;font-weight:600;
  font-size:clamp(29px,5.2vw,50px);line-height:1.18;margin:16px 0 12px;letter-spacing:.01em}
h1 em{font-style:normal;color:var(--copper)}
.lede{margin:0;color:#b7afa4;font-size:14.5px;line-height:1.9;max-width:62ch}
.lede b{color:#e9e3d9;font-weight:500}

.stage-wrap{margin:34px 0 0}
.stage{position:relative;border-radius:18px;overflow:hidden;background:#000;
  border:1px solid var(--line);cursor:ew-resize;touch-action:none;line-height:0;
  user-select:none;-webkit-user-select:none;
  box-shadow:0 46px 84px -42px rgba(0,0,0,.95),0 0 0 1px rgba(0,0,0,.55) inset}
.stage img{width:100%;height:auto;display:block;will-change:opacity,transform}
.stage img.base{position:relative;z-index:1}
.stage img.ovl{position:absolute;inset:0;height:100%;z-index:2}
.stage .vig{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(118% 88% at 50% 42%,transparent 54%,rgba(0,0,0,.42) 100%)}
.badge{position:absolute;left:15px;top:15px;display:flex;gap:8px;align-items:center;
  background:rgba(14,13,12,.6);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
  border:1px solid var(--line);border-radius:999px;padding:7px 13px;
  font-size:11px;letter-spacing:.09em;color:#ddd5c8}
.badge s{width:6px;height:6px;border-radius:50%;background:var(--copper);
  box-shadow:0 0 10px var(--copper)}

.ctrl{display:flex;align-items:center;gap:16px;margin-top:15px}
.btn{appearance:none;border:1px solid rgba(200,115,75,.45);background:rgba(200,115,75,.12);
  color:#f0d4c4;font:inherit;font-size:12.5px;letter-spacing:.05em;padding:9px 16px;border-radius:999px;
  cursor:pointer;transition:background .2s,border-color .2s,transform .1s;white-space:nowrap}
.btn:hover{background:rgba(200,115,75,.24);border-color:rgba(200,115,75,.8)}
.btn:active{transform:scale(.97)}
.track{flex:1;display:flex;align-items:center;height:24px}
.track input{-webkit-appearance:none;appearance:none;width:100%;height:2px;border-radius:2px;
  background:rgba(255,255,255,.16);outline:none;cursor:pointer}
.track input::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;border-radius:50%;
  background:#f2e9dd;border:2px solid var(--copper);box-shadow:0 0 13px rgba(200,115,75,.75)}
.track input::-moz-range-thumb{width:11px;height:11px;border-radius:50%;background:#f2e9dd;
  border:2px solid var(--copper)}
.caption{font-size:11.5px;color:var(--muted);letter-spacing:.05em;min-width:66px;text-align:right}

.eqs{display:grid;grid-template-columns:repeat(3,1fr);gap:11px;margin:30px 0 0}
.eq{border:1px solid var(--line);border-radius:13px;padding:15px 15px 16px;
  background:linear-gradient(160deg,rgba(255,255,255,.045),rgba(255,255,255,.012))}
.eq h4{margin:0 0 9px;font-size:10.5px;letter-spacing:.14em;color:var(--muted);font-weight:500}
.eq p{margin:0;font-size:15px;line-height:1.5;
  font-family:"SF Mono",ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace}
.eq.neg{border-top:2px solid var(--zn)} .eq.pos{border-top:2px solid var(--cu)}
.eq.sum{border-top:2px solid var(--copper)}
.eq .n{color:#cfd3d6} .eq .p{color:#7fa8d8} .eq .c{color:var(--copper)}

.sec{margin-top:52px}
.sec h2{font-family:"Songti SC","Noto Serif SC",serif;font-weight:600;font-size:20px;margin:0 0 6px}
.sec p.sub{margin:0 0 16px;color:var(--muted);font-size:12.5px;line-height:1.7}
.strip{display:grid;grid-template-columns:repeat(3,1fr);gap:11px}
.frame{border:1px solid var(--line);border-radius:11px;overflow:hidden;background:#000}
.frame img{width:100%;display:block;aspect-ratio:4/5;object-fit:cover}
.frame span{display:block;padding:8px 11px;font-size:11px;color:var(--muted);
  letter-spacing:.04em;border-top:1px solid var(--line)}

.spec{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;
  background:var(--line);border:1px solid var(--line);border-radius:13px;overflow:hidden}
.spec div{background:#121110;padding:14px 15px}
.spec dt{font-size:10.5px;letter-spacing:.13em;color:var(--muted);margin-bottom:6px}
.spec dd{margin:0;font-size:13px;color:#e4ddd2;line-height:1.55}
.spec dd small{color:var(--muted);display:block;font-size:11px;margin-top:3px}
footer{margin-top:54px;padding-top:20px;border-top:1px solid var(--line);
  display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;
  color:var(--muted);font-size:11.5px;letter-spacing:.03em}

@media(max-width:720px){
  .wrap{padding:36px 15px 50px}
  .eqs,.strip{grid-template-columns:1fr}
  .spec{grid-template-columns:repeat(2,1fr)}
  .ctrl{flex-wrap:wrap;gap:10px}
  .track{order:3;flex-basis:100%}
  .caption{order:2;margin-left:auto}
}
@media(prefers-reduced-motion:reduce){.stage img{transition:none!important}}
</style>
</head>
<body>
<div class="wrap">

  <div class="kicker"><i></i>人教版 · 化学选择性必修1 · 第四章 化学反应与电能</div>
  <h1>让课本里的<em>原电池</em><br>从纸面上立起来</h1>
  <p class="lede">第 96 页的图 4-1 本来是四个平面图形。把它按原尺寸建成模型、同一页纸、同机位再拍回来：
    <b>杯沿收成一条闭口高光，液面接住铜离子，电流表的指针偏到零刻度右侧</b>。拖动滑杆或直接横向拖动画面，看它一帧一帧撑起来。</p>

  <div class="stage-wrap">
    <div class="stage" id="stage">
      <img id="a120" class="base" src="__F120__" alt="书页上的 3D 锌铜原电池">
      <img id="a36"  class="ovl"  src="__F36__"  alt="弹起第 36 帧">
      <img id="a78"  class="ovl"  src="__F78__"  alt="弹起第 78 帧">
      <div class="vig"></div>
      <div class="badge"><s></s>P96 · 图 4-1 · 锌铜原电池</div>
    </div>
    <div class="ctrl">
      <button class="btn" id="play">▶ 播放弹起</button>
      <div class="track"><input id="scrub" type="range" min="0" max="100" value="100"></div>
      <div class="caption" id="cap">第 120 帧</div>
    </div>
  </div>

  <div class="eqs">
    <div class="eq neg"><h4>负极 · 氧化</h4><p>Zn − 2e⁻ → Zn²⁺</p></div>
    <div class="eq pos"><h4>正极 · 还原</h4><p>Cu²⁺ + 2e⁻ → Cu</p></div>
    <div class="eq sum"><h4>总反应</h4><p>Zn + Cu²⁺ → Zn²⁺ + Cu</p></div>
  </div>

  <div class="sec">
    <h2>弹起的三帧</h2>
    <p class="sub">模型是逐件长出来的：烧杯 → 电解液 → 电极 → 盐桥 → 导线 → 电流表 → 电子。</p>
    <div class="strip">
      <div class="frame"><img src="__F36__" alt="第 36 帧"><span>036 · 杯身与指针先起</span></div>
      <div class="frame"><img src="__F78__" alt="第 78 帧"><span>078 · 盐桥接上，回路闭合</span></div>
      <div class="frame"><img src="__F120__" alt="第 120 帧"><span>120 · 稳定态，指针偏转</span></div>
    </div>
  </div>

  <div class="sec">
    <h2>怎么做的</h2>
    <p class="sub">所有位置都来自对 PDF 的实测，不靠目测摆放。</p>
    <dl class="spec">
      <div><dt>取样页</dt><dd>PDF 第 101 页 / 印刷第 96 页<small>跨页 = 101 + 102</small></dd></div>
      <div><dt>插图实测</dt><dd>45.2 × 38.3 mm<small>墨迹包围盒，非留白</small></dd></div>
      <div><dt>页面</dt><dd>A4 · 210 × 297 mm<small>300 dpi 跨页贴图</small></dd></div>
      <div><dt>立体件高度</dt><dd>约 70 mm<small>按原图比例放大 1.82 倍</small></dd></div>
      <div><dt>渲染</dt><dd>Blender 5.3 · EEVEE<small>1080 × 1350 · 32 采样</small></dd></div>
      <div><dt>玻璃处理</dt><dd>只留杯沿与液面线<small>实心薄环，换取干净轮廓</small></dd></div>
      <div><dt>接地阴影</dt><dd>径向渐隐薄片贴纸面<small>配合灯光投影补足接触感</small></dd></div>
      <div><dt>相机</dt><dd>85 mm · f/5.6 · 距 0.50 m<small>方位角 −28°，仰角 24°</small></dd></div>
    </dl>
  </div>

  <footer>
    <span>书页立体 · 锌铜原电池 · 由 DeepSeek Harness 生成</span>
    <span>页码与尺寸取自原书 PDF，未作估算</span>
  </footer>
</div>

<script>
(function(){
  var els = [document.getElementById('a36'),
             document.getElementById('a78'),
             document.getElementById('a120')];
  var scrub = document.getElementById('scrub');
  var cap = document.getElementById('cap');
  var playBtn = document.getElementById('play');
  var stage = document.getElementById('stage');
  var current = 1, raf = null, playing = false;

  function paint(){
    var p = current;
    // 三角权重：36 在 p=0，78 在 p=.5，120 在 p=1，权重和为 1
    var w = [
      Math.max(0, 1 - p / 0.5),
      p <= 0.5 ? p / 0.5 : Math.max(0, 1 - (p - 0.5) / 0.5),
      p <= 0.5 ? 0 : (p - 0.5) / 0.5
    ];
    var scale = 0.972 + 0.028 * p;
    for (var i = 0; i < 3; i++){
      els[i].style.opacity = w[i].toFixed(4);
      els[i].style.transform = 'scale(' + scale.toFixed(4) + ')';
    }
    var label = Math.round(36 + (120 - 36) * p);
    cap.textContent = '第 ' + label + ' 帧';
    scrub.value = Math.round(p * 100);
    scrub.style.background = 'linear-gradient(to right,#c8734b 0%,#c8734b ' +
      (p * 100).toFixed(1) + '%,rgba(255,255,255,.16) ' + (p * 100).toFixed(1) + '%)';
  }

  function set(p){ current = Math.max(0, Math.min(1, p)); paint(); }

  function play(){
    if (raf) cancelAnimationFrame(raf);
    playing = true; playBtn.textContent = '▮▮ 播放中';
    var t0 = performance.now(), dur = 2400;
    set(0);
    (function loop(now){
      var k = Math.min(1, (now - t0) / dur);
      set(1 - Math.pow(1 - k, 3));
      if (k < 1) { raf = requestAnimationFrame(loop); }
      else { playing = false; raf = null; playBtn.textContent = '▶ 再放一次'; }
    })(t0);
  }

  playBtn.addEventListener('click', play);

  scrub.addEventListener('input', function(){
    if (raf){ cancelAnimationFrame(raf); raf = null; playing = false;
      playBtn.textContent = '▶ 播放弹起'; }
    set(scrub.value / 100);
  });

  var drag = false, x0 = 0, p0 = 0;
  stage.addEventListener('pointerdown', function(e){
    drag = true; x0 = e.clientX; p0 = current;
    try { stage.setPointerCapture(e.pointerId); } catch(_) {}
  });
  stage.addEventListener('pointermove', function(e){
    if (!drag) return;
    set(p0 + (e.clientX - x0) / (stage.clientWidth * 0.8));
  });
  stage.addEventListener('pointerup', function(){ drag = false; });
  stage.addEventListener('pointercancel', function(){ drag = false; });

  var seen = false;
  if ('IntersectionObserver' in window){
    new IntersectionObserver(function(es){
      for (var i = 0; i < es.length; i++){
        if (es[i].isIntersecting && !seen){ seen = true; setTimeout(play, 480); }
      }
    }, {threshold: .4}).observe(stage);
  }

  set(1);
})();
</script>
</body>
</html>
"""

HTML = HTML.replace("__F36__", F36).replace("__F78__", F78).replace("__F120__", F120)
dst = os.path.join(ROOT, "index.html")
io.open(dst, "w", encoding="utf-8", newline="\n").write(HTML)
print("\nWROTE %s  %.2f MB" % (dst, os.path.getsize(dst) / 1048576))
