# -*- coding: utf-8 -*-
"""
霓虹制图 · 电化学分页课件构建器
================================
源文件全部在 src/，build.py 只负责拼接：

  src/neon.css               设计令牌（唯一真源：改这里所有页同步）
  src/common.js              页面 ↔ 播放器协议
  src/player.html            播放器（HUD / 页码 / ←→ 翻页）
  src/<NN-slug>.body.html    第 N 页内容
  src/<NN-slug>.js           第 N 页脚本（可缺省）

运行：  python build.py
输出：  index.html + pages/<NN-slug>.html
        每页自包含（CSS/JS 内联），可单独双击打开。
"""
import base64
import mimetypes
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = SRC / "assets"
OUT = ROOT / "pages"

# 页面里写 __ASSET:p04-cell.png__，构建时替换为 data URI，
# 这样 pages/*.html 仍然自包含（可单独双击打开，不依赖相对路径）。
ASSET_RE = re.compile(r"__ASSET:([A-Za-z0-9_.\-]+)__")


def inline_assets(html: str) -> str:
    def repl(m):
        name = m.group(1)
        p = ASSETS / name
        if not p.exists():
            print("  ! asset 缺失，保留占位：", name)
            return m.group(0)
        mime = mimetypes.guess_type(p.name)[0] or "application/octet-stream"
        b64 = base64.b64encode(p.read_bytes()).decode("ascii")
        print("  + inline %-24s %6.1f KB → %6.1f KB base64"
              % (name, p.stat().st_size / 1024, len(b64) / 1024))
        return "data:%s;base64,%s" % (mime, b64)

    return ASSET_RE.sub(repl, html)

CSS = (SRC / "neon.css").read_text(encoding="utf-8")
COMMON_JS = (SRC / "common.js").read_text(encoding="utf-8")
UI_JS = (SRC / "ui.js").read_text(encoding="utf-8")
PLAYER = (SRC / "player.html").read_text(encoding="utf-8")

TPL = (
    '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
    '<title>__TITLE__</title>\n<style>\n' + CSS + '\n</style>\n</head>\n'
    '<body data-page="__INDEX__">\n'
    '<div class="grid-layer"></div><div class="glow-a"></div><div class="glow-b"></div>'
    '<div class="vignette"></div>\n'
    '<main class="stage">\n__BODY__\n</main>\n'
    '<script>\n' + COMMON_JS + '\n' + UI_JS + '\n__EXTRA_JS__\n</script>\n</body>\n</html>\n'
)

# (页码, 文件名 slug, <title>)
PAGES = [
    (1, "01-cover", "P01 · 化学反应与电能 · 封面"),
    (2, "02-taskmap", "P02 · 六份交付物 · 任务地图"),
    (3, "03-taskA-cell", "P03 · 任务A · 锌锰干电池拆解"),
    (4, "04-taskB-galvanic", "P04 · 任务B · 铜锌原电池"),
    (5, "05-taskB-conditions", "P05 · 任务B · 原电池三条件"),
    (6, "06-taskB-judge", "P06 · 任务B · 装置判定"),
    (7, "07-taskC-plating", "P07 · 任务C · 电镀装置"),
    (8, "08-taskC-steps", "P08 · 任务C · 电镀过程"),
    (9, "09-taskC-calc", "P09 · 任务C · 电镀计算"),
    (10, "10-taskD-brine", "P10 · 任务D · 氯碱电解"),
    (11, "11-taskD-order", "P11 · 任务D · 放电顺序"),
    (12, "12-taskE-rust", "P12 · 任务E · 吸氧腐蚀"),
    (13, "13-taskE-compare", "P13 · 任务E · 两类腐蚀"),
    (14, "14-taskE-protect", "P14 · 任务E · 电化学保护"),
    (15, "15-taskF-board", "P15 · 任务F · 竞标任务板"),
    (16, "16-taskF-plan", "P16 · 任务F · 方案卡"),
    (17, "17-taskF-risk", "P17 · 任务F · 风险与取舍"),
    (18, "18-taskF-defense", "P18 · 任务F · 答辩清单"),
    (19, "19-summary", "P19 · 收束 · 交付验收"),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for index, slug, title in PAGES:
        body = inline_assets((SRC / (slug + ".body.html")).read_text(encoding="utf-8"))
        jsf = SRC / (slug + ".js")
        js = jsf.read_text(encoding="utf-8") if jsf.exists() else ""
        html = (
            TPL.replace("__TITLE__", title)
            .replace("__BODY__", body)
            .replace("__EXTRA_JS__", js)
            .replace("__INDEX__", str(index))
        )
        p = OUT / (slug + ".html")
        p.write_text(html, encoding="utf-8", newline="\n")
        print("written  pages/%-22s %5.1f KB" % (p.name, p.stat().st_size / 1024))

    idx = ROOT / "index.html"
    idx.write_text(PLAYER, encoding="utf-8", newline="\n")
    print("written  index.html              %5.1f KB" % (idx.stat().st_size / 1024))


if __name__ == "__main__":
    main()
