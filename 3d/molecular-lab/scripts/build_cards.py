# -*- coding: utf-8 -*-
"""把 30 个分子排成可打印的结构卡片（A4）。

产出 cards/cards.html：
  - 第 1-5 页：3D 结构卡片，每页 2×3 = 6 张
  - 第 6-7 页：2D 结构式速查（RDKit 矢量 SVG）

前置：
  - molecules/*.sdf（build_molecules.py 生成）
  - cards/3d/<slug>.png（由浏览器从交互页面截取的白底图）

用法：python scripts/build_cards.py
"""
import io
import json
import os
import sys

from PIL import Image
from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D

RDLogger.DisableLog("rdApp.*")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, "manifest.json")
SHOT_DIR = os.path.join(ROOT, "cards", "3d")
OUT_DIR = os.path.join(ROOT, "cards")
OUT_HTML = os.path.join(OUT_DIR, "cards.html")

PER_PAGE = 6          # 3D 卡片：2 列 × 3 行
SVG_PER_PAGE = 15     # 2D 结构式：3 列 × 5 行
CARD_W_PX = 760       # 3D 图统一宽度（96dpi 下约 20cm 打印精度足够）


def crop_white(src_path, dst_path, pad=24):
    """把白底图裁到内容外接框，去掉大片留白，让卡片里图形更大。"""
    im = Image.open(src_path).convert("RGB")
    gray = im.convert("L")
    # 反向二值：内容为白，背景为黑
    mask = gray.point(lambda v: 255 if v < 245 else 0)
    bbox = mask.getbbox()
    if not bbox:
        im.save(dst_path)
        return
    l, t, r, b = bbox
    l, t = max(0, l - pad), max(0, t - pad)
    r, b = min(im.width, r + pad), min(im.height, b + pad)
    im.crop((l, t, r, b)).save(dst_path)


def mol_svg(smiles, w=300, h=210, add_h=False):
    """生成 2D 结构式 SVG 文本（透明背景，细线，打印用）。

    add_h=True 时画出全部氢原子：像 H2O/NH3/CH4 这类重原子仅一个的分子，
    骨架式只会画成一个元素符号，看不出成键关系。
    """
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        return ""
    if add_h:
        mol = Chem.AddHs(mol)
    try:
        AllChem.Compute2DCoords(mol)
    except Exception:  # noqa: BLE001
        pass
    d = rdMolDraw2D.MolDraw2DSVG(w, h)
    opts = d.drawOptions()
    opts.clearBackground = False
    opts.bondLineWidth = 2
    opts.padding = 0.06
    opts.addStereoAnnotation = False
    rdMolDraw2D.PrepareAndDrawMolecule(d, mol)
    d.FinishDrawing()
    svg = d.GetDrawingText()
    # 去掉 XML 声明，便于内联
    return svg[svg.find("<svg"):]


# 每个分子的 SMILES（与 build_molecules.py 保持一致）
SMILES = {
    "h2o": "O", "nh3": "N", "co2": "O=C=O", "so2": "O=S=O", "so3": "O=S(=O)=O",
    "h2s": "S", "hcl": "Cl", "h2o2": "OO", "n2": "N#N", "o2": "O=O", "cl2": "ClCl",
    "h2so4": "OS(=O)(=O)O", "hno3": "O[N+](=O)[O-]", "h3po4": "OP(=O)(O)O",
    "ch4": "C", "c2h4": "C=C", "c2h2": "C#C", "benzene": "c1ccccc1",
    "toluene": "Cc1ccccc1", "phenol": "Oc1ccccc1", "bromoethane": "CCBr",
    "ethanol": "CCO", "acetaldehyde": "CC=O", "acetic_acid": "CC(=O)O",
    "ethyl_acetate": "CCOC(C)=O", "acetone": "CC(C)=O", "formaldehyde": "C=O",
    "glycine": "NCC(=O)O", "glucose": "OCC1OC(O)C(O)C(O)C1O",
    "benzoic_acid": "OC(=O)c1ccccc1",
}


# 化学式按中学教材习惯书写（RDKit 的 Hill 排序会把氨写成 H3N，不适合教学）
FORMULA = {
    "h2o": "H₂O", "nh3": "NH₃", "co2": "CO₂", "so2": "SO₂", "so3": "SO₃",
    "h2s": "H₂S", "hcl": "HCl", "h2o2": "H₂O₂", "n2": "N₂", "o2": "O₂", "cl2": "Cl₂",
    "h2so4": "H₂SO₄", "hno3": "HNO₃", "h3po4": "H₃PO₄",
    "ch4": "CH₄", "c2h4": "C₂H₄", "c2h2": "C₂H₂", "benzene": "C₆H₆",
    "toluene": "C₇H₈", "phenol": "C₆H₆O", "bromoethane": "C₂H₅Br",
    "ethanol": "C₂H₆O", "acetaldehyde": "C₂H₄O", "acetic_acid": "C₂H₄O₂",
    "ethyl_acetate": "C₄H₈O₂", "acetone": "C₃H₆O", "formaldehyde": "CH₂O",
    "glycine": "C₂H₅NO₂", "glucose": "C₆H₁₂O₆", "benzoic_acid": "C₇H₆O₂",
}


def formula_of(m):
    return FORMULA.get(m["slug"], m.get("formula", ""))


def main():
    with open(MANIFEST, encoding="utf-8") as fh:
        manifest = json.load(fh)
    mols = manifest.get("molecules", [])
    if not mols:
        print("manifest.json 里没有分子，先跑 build_molecules.py")
        return 1

    # 1) 裁图 + 生成 SVG
    cropped = 0
    for m in mols:
        slug = m["slug"]
        src = os.path.join(SHOT_DIR, slug + ".png")
        if os.path.exists(src):
            crop_white(src, src)
            cropped += 1
        if slug in SMILES:
            # 重原子不超过 1 个的分子（水、氨、氯化氢、甲烷…）需要显式氢才看得见键
            heavy = Chem.MolFromSmiles(SMILES[slug])
            need_h = heavy is not None and heavy.GetNumHeavyAtoms() <= 1
            m["_svg"] = mol_svg(SMILES[slug], add_h=need_h)
    print(f"裁图 {cropped} 张，生成 2D 结构式 {sum(1 for m in mols if m.get('_svg'))} 个")

    # 2) 3D 卡片页
    pages = [mols[i:i + PER_PAGE] for i in range(0, len(mols), PER_PAGE)]
    card_pages = []
    for pi, page in enumerate(pages, 1):
        cards = []
        for m in page:
            slug = m["slug"]
            img = f"3d/{slug}.png"
            has_img = os.path.exists(os.path.join(OUT_DIR, img))
            cards.append(f"""
      <div class="card">
        <div class="shot">{'<img src="' + img + '" alt="">' if has_img else '<div class="noimg">无图</div>'}</div>
        <div class="head"><span class="name">{m['name']}</span><span class="formula">{formula_of(m)}</span></div>
        <div class="note">{m.get('note', '')}</div>
        <div class="meta">{m.get('atoms', '')} 原子 · {m.get('bonds', '')} 键</div>
      </div>""")
        card_pages.append(f"""
  <section class="page">
    <div class="phead"><span>高中化学 · 分子结构卡片</span><span>{pi} / {len(pages)}</span></div>
    <div class="grid3d">{''.join(cards)}
    </div>
  </section>""")

    # 3) 2D 结构式速查页
    svg_pages = [mols[i:i + SVG_PER_PAGE] for i in range(0, len(mols), SVG_PER_PAGE)]
    svg_sections = []
    for pi, page in enumerate(svg_pages, 1):
        cells = []
        for m in page:
            cells.append(f"""
      <div class="svgcell">
        <div class="sformula">{formula_of(m)}</div>
        <div class="svgwrap">{m.get('_svg', '')}</div>
        <div class="sname">{m['name']}</div>
      </div>""")
        svg_sections.append(f"""
  <section class="page">
    <div class="phead"><span>高中化学 · 结构式速查</span><span>附 {pi} / {len(svg_pages)}</span></div>
    <div class="grid2d">{''.join(cells)}
    </div>
  </section>""")

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>高中化学 分子结构卡片</title>
<style>
  @page {{ size: A4 portrait; margin: 8mm; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; background: #6b7280;
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }}
  .page {{
    width: 194mm; height: 277mm; margin: 6mm auto; background: #fff;
    padding: 0; page-break-after: always; break-after: page;
    display: flex; flex-direction: column; overflow: hidden;
  }}
  .page:last-child {{ page-break-after: auto; }}
  .phead {{
    display: flex; justify-content: space-between; align-items: baseline;
    font-size: 8.5pt; color: #6b7280; padding: 2mm 3mm 1.5mm;
    border-bottom: 0.3mm solid #e5e7eb; flex: none;
  }}
  /* ---- 3D 卡片 ---- */
  .grid3d {{
    display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr);
    gap: 3mm; padding: 3mm; flex: 1; min-height: 0;
  }}
  .card {{
    border: 0.35mm solid #d1d5db; border-radius: 2.5mm; padding: 2.5mm;
    display: flex; flex-direction: column; overflow: hidden; min-height: 0;
  }}
  .shot {{ flex: 1; display: flex; align-items: center; justify-content: center; min-height: 0; }}
  .shot img {{ max-width: 100%; max-height: 100%; object-fit: contain; }}
  .noimg {{ color: #9ca3af; font-size: 9pt; }}
  .head {{
    display: flex; align-items: baseline; justify-content: space-between;
    gap: 2mm; border-top: 0.25mm solid #f3f4f6; padding-top: 1.5mm;
  }}
  .name {{ font-size: 11.5pt; font-weight: 700; color: #111827; }}
  .formula {{ font-size: 9.5pt; color: #2563eb; font-family: Consolas, monospace; }}
  .note {{ font-size: 7.6pt; color: #4b5563; line-height: 1.45; margin-top: 1mm; }}
  .meta {{ font-size: 6.8pt; color: #9ca3af; margin-top: auto; padding-top: 1mm; }}
  /* ---- 2D 速查 ---- */
  .grid2d {{
    display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(5, 1fr);
    gap: 2mm; padding: 3mm; flex: 1; min-height: 0;
  }}
  .svgcell {{
    border: 0.3mm solid #e5e7eb; border-radius: 2mm; padding: 1.5mm;
    display: flex; flex-direction: column; align-items: center;
  }}
  .sformula {{ font-size: 8.5pt; color: #2563eb; font-family: Consolas, monospace; }}
  .svgwrap {{ flex: 1; width: 100%; display: flex; align-items: center; justify-content: center; }}
  .svgwrap svg {{ max-width: 100%; max-height: 100%; height: auto; }}
  .sname {{ font-size: 8pt; color: #374151; }}
  @media screen {{
    .page {{ box-shadow: 0 4px 24px rgba(0,0,0,.35); }}
  }}
  @media print {{
    body {{ background: #fff; }}
    .page {{ margin: 0; box-shadow: none; width: auto; height: 277mm; }}
  }}
</style>
</head>
<body>
{''.join(card_pages)}
{''.join(svg_sections)}
</body>
</html>
"""
    with open(OUT_HTML, "w", encoding="utf-8") as fh:
        fh.write(html)
    print(f"已生成 {OUT_HTML}")
    print(f"  3D 卡片 {len(mols)} 张 / {len(pages)} 页；2D 速查 {len(svg_pages)} 页")
    return 0


if __name__ == "__main__":
    sys.exit(main())
