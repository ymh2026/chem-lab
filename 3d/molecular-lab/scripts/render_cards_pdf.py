# -*- coding: utf-8 -*-
"""直接合成可打印的分子结构卡片 PDF（不依赖浏览器）。

A4 300dpi 排版用 PIL 绘制，PyMuPDF 负责把每页 PNG 与 2D 结构式 SVG 组装成 PDF。

  - 第 1-5 页：3D 结构卡片（2 列 × 3 行）
  - 第 6-7 页：2D 结构式速查（3 列 × 5 行）

用法：python scripts/render_cards_pdf.py
前置：molecules 已生成、cards/3d/<slug>.png 已截好
"""
import json
import os
import sys

import pymupdf
from PIL import Image, ImageDraw, ImageFont

from build_cards import FORMULA, SMILES, mol_svg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, "manifest.json")
SHOT_DIR = os.path.join(ROOT, "cards", "3d")
OUT_DIR = os.path.join(ROOT, "cards")
OUT_PDF = os.path.join(OUT_DIR, "高中化学分子结构卡片.pdf")
TMP_DIR = os.path.join(OUT_DIR, ".pages")

DPI = 150
A4_W, A4_H = int(8.27 * DPI), int(11.69 * DPI)   # 1240 × 1753
MARGIN = 42
GAP = 16
HEAD_H = 46

C_BORDER = (209, 213, 219)
C_HEAD = (107, 114, 128)
C_NAME = (17, 24, 39)
C_FORMULA = (37, 99, 235)
C_NOTE = (75, 85, 99)
C_META = (156, 163, 175)
C_BG = (255, 255, 255)

FONT_DIR = r"C:\Windows\Fonts"
_font_cache = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in _font_cache:
        path = os.path.join(FONT_DIR, "msyhbd.ttc" if bold else "msyh.ttc")
        _font_cache[key] = ImageFont.truetype(path, size)
    return _font_cache[key]


SUB_MAP = {"₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
           "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9"}


def draw_formula(draw, xy, text, size, color):
    """画化学式：字母正常大小，数字画成下标。

    FORMULA 里用的是 Unicode 下标字符，微软雅黑缺这些字形（会显示成方块），
    这里先归一化成 ASCII 数字，再由本函数自己缩小下移绘制。
    """
    x, y = xy
    big = font(size, bold=True)
    small = font(int(size * 0.66), bold=True)
    for raw in text:
        ch = SUB_MAP.get(raw, raw)
        if ch.isdigit():
            draw.text((x, y + size * 0.30), ch, font=small, fill=color)
            x += small.getlength(ch)
        else:
            draw.text((x, y), ch, font=big, fill=color)
            x += big.getlength(ch)
    return x


def formula_width(draw, text, size):
    big = font(size, bold=True)
    small = font(int(size * 0.66), bold=True)
    w = 0.0
    for raw in text:
        ch = SUB_MAP.get(raw, raw)
        w += small.getlength(ch) if ch.isdigit() else big.getlength(ch)
    return w


def wrap_cjk(draw, text, fnt, max_w):
    """按宽度折行（中文逐字断行）。"""
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur); cur = ""
            continue
        if draw.textlength(cur + ch, font=fnt) > max_w and cur:
            lines.append(cur); cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines


def rounded(draw, box, r, outline=None, width=1, fill=None):
    draw.rounded_rectangle(box, radius=r, outline=outline, width=width, fill=fill)


def page_header(draw, left, right):
    f = font(16)
    draw.text((MARGIN, 18), left, font=f, fill=C_HEAD)
    rw = draw.textlength(right, font=f)
    draw.text((A4_W - MARGIN - rw, 18), right, font=f, fill=C_HEAD)
    draw.line([(MARGIN, 42), (A4_W - MARGIN, 42)], fill=(229, 231, 235), width=1)


# --------------------------------------------------------------- 3D 卡片页
def render_card_page(mols, page_no, total):
    img = Image.new("RGB", (A4_W, A4_H), C_BG)
    d = ImageDraw.Draw(img)
    page_header(d, "高中化学 · 分子结构卡片", f"{page_no} / {total}")

    cols, rows = 2, 3
    grid_top = MARGIN + HEAD_H
    cw = (A4_W - 2 * MARGIN - GAP * (cols - 1)) // cols
    ch = (A4_H - grid_top - MARGIN - GAP * (rows - 1)) // rows

    for i, m in enumerate(mols):
        r, c = divmod(i, cols)
        x0 = MARGIN + c * (cw + GAP)
        y0 = grid_top + r * (ch + GAP)
        rounded(d, [x0, y0, x0 + cw, y0 + ch], 12, outline=C_BORDER, width=2)

        pad = 14
        inner_w = cw - 2 * pad
        # 文本区高度（名称 34 + 说明 2 行 20 + 元信息 18）
        text_h = 34 + 4 + 46 + 20
        shot_h = ch - 2 * pad - text_h

        slug = m["slug"]
        p = os.path.join(SHOT_DIR, slug + ".png")
        if os.path.exists(p):
            shot = Image.open(p).convert("RGB")
            ratio = min((inner_w) / shot.width, shot_h / shot.height)
            nw, nh = max(1, int(shot.width * ratio)), max(1, int(shot.height * ratio))
            shot = shot.resize((nw, nh), Image.LANCZOS)
            img.paste(shot, (x0 + pad + (inner_w - nw) // 2,
                             y0 + pad + (shot_h - nh) // 2))

        ty = y0 + pad + shot_h + 6
        d.text((x0 + pad, ty), m["name"], font=font(30, bold=True), fill=C_NAME)
        fx = x0 + cw - pad
        ftext = FORMULA.get(slug, m.get("formula", ""))
        fw = formula_width(d, ftext, 26)
        draw_formula(d, (fx - fw, ty + 4), ftext, 26, C_FORMULA)

        note_f = font(17)
        lines = wrap_cjk(d, m.get("note", ""), note_f, inner_w)[:2]
        ny = ty + 40
        for ln in lines:
            d.text((x0 + pad, ny), ln, font=note_f, fill=C_NOTE)
            ny += 22

        meta = f"{m.get('atoms', '')} 原子 · {m.get('bonds', '')} 键"
        d.text((x0 + pad, y0 + ch - pad - 20), meta, font=font(15), fill=C_META)

    out = os.path.join(TMP_DIR, f"card-{page_no:02d}.png")
    img.save(out)
    return out


# ------------------------------------------------------------- 2D 结构式页
def render_svg_page(mols, page_no, total):
    img = Image.new("RGB", (A4_W, A4_H), C_BG)
    d = ImageDraw.Draw(img)
    page_header(d, "高中化学 · 结构式速查", f"附 {page_no} / {total}")

    cols, rows = 3, 5
    grid_top = MARGIN + HEAD_H
    cw = (A4_W - 2 * MARGIN - GAP * (cols - 1)) // cols
    ch = (A4_H - grid_top - MARGIN - GAP * (rows - 1)) // rows

    for i, m in enumerate(mols):
        r, c = divmod(i, cols)
        x0 = MARGIN + c * (cw + GAP)
        y0 = grid_top + r * (ch + GAP)
        rounded(d, [x0, y0, x0 + cw, y0 + ch], 10, outline=(229, 231, 235), width=2)

        slug = m["slug"]
        ftext = FORMULA.get(slug, m.get("formula", ""))
        draw_formula(d, (x0 + 14, y0 + 10), ftext, 21, C_FORMULA)

        svg = m.get("_svg") or mol_svg(SMILES.get(slug, ""))
        if svg:
            try:
                doc = pymupdf.open(stream=svg.encode("utf-8"), filetype="svg")
                pm = doc[0].get_pixmap(dpi=200, alpha=True)
                pic = Image.frombytes("RGBA", (pm.width, pm.height), pm.samples)
                white = Image.new("RGBA", pic.size, (255, 255, 255, 255))
                pic = Image.alpha_composite(white, pic).convert("RGB")
                doc.close()
                avail_w, avail_h = cw - 24, ch - 66
                ratio = min(avail_w / pic.width, avail_h / pic.height)
                nw, nh = max(1, int(pic.width * ratio)), max(1, int(pic.height * ratio))
                pic = pic.resize((nw, nh), Image.LANCZOS)
                img.paste(pic, (x0 + 12 + (avail_w - nw) // 2, y0 + 34 + (avail_h - nh) // 2))
            except Exception as exc:  # noqa: BLE001
                print(f"  SVG 渲染失败 {slug}: {exc}")

        name_f = font(18)
        nw_ = d.textlength(m["name"], font=name_f)
        d.text((x0 + (cw - nw_) / 2, y0 + ch - 34), m["name"], font=name_f, fill=(55, 65, 81))

    out = os.path.join(TMP_DIR, f"svg-{page_no:02d}.png")
    img.save(out)
    return out


def main():
    with open(MANIFEST, encoding="utf-8") as fh:
        manifest = json.load(fh)
    mols = manifest.get("molecules", [])
    if not mols:
        print("manifest.json 里没有分子")
        return 1

    os.makedirs(TMP_DIR, exist_ok=True)
    for m in mols:
        slug = m["slug"]
        if slug in SMILES:
            from rdkit import Chem
            heavy = Chem.MolFromSmiles(SMILES[slug])
            need_h = heavy is not None and heavy.GetNumHeavyAtoms() <= 1
            m["_svg"] = mol_svg(SMILES[slug], add_h=need_h)

    page_files = []
    groups = [mols[i:i + 6] for i in range(0, len(mols), 6)]
    for i, g in enumerate(groups, 1):
        page_files.append(render_card_page(g, i, len(groups)))
        print(f"  3D 卡片页 {i}/{len(groups)}")

    svg_groups = [mols[i:i + 15] for i in range(0, len(mols), 15)]
    for i, g in enumerate(svg_groups, 1):
        page_files.append(render_svg_page(g, i, len(svg_groups)))
        print(f"  2D 速查页 {i}/{len(svg_groups)}")

    doc = pymupdf.open()
    for p in page_files:
        page = doc.new_page(width=595.28, height=841.89)   # A4 point
        page.insert_image(page.rect, filename=p)
    doc.set_metadata({"title": "高中化学 分子结构卡片", "author": "chem-3d-lab"})
    doc.save(OUT_PDF, deflate=True)
    doc.close()

    for p in page_files:
        os.remove(p)
    os.rmdir(TMP_DIR)

    print(f"\nPDF: {OUT_PDF}")
    print(f"  {os.path.getsize(OUT_PDF) // 1024} KB，{len(page_files)} 页")
    return 0


if __name__ == "__main__":
    sys.exit(main())
