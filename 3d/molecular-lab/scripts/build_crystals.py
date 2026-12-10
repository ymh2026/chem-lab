# -*- coding: utf-8 -*-
"""高中化学典型晶体晶胞生成器

对每个结构生成两种视图 × 两种格式：
  - 单晶胞（教科书视图） / 2×2×2 扩展超胞
  - CIF（带晶胞参数，适合离子/金属晶体的球堆积；3Dmol 可画晶胞框）
  - XYZ（原子间无显式键，3Dmol 按距离自动成键，适合共价/分子晶体看骨架）

用法：python scripts/build_crystals.py

说明：晶胞参数与原子分数坐标取常见晶体学数据/教科书标准值，原子位置理想化，
用于课堂结构教学。干冰的分子取向做了简化，已标注「示意」。石墨按六方晶胞
（γ = 120°）建立。
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "crystals")
MANIFEST = os.path.join(ROOT, "manifest.json")


# ----------------------------------------------------------------- 工具函数
def dedupe(unit_atoms, wrap=True):
    """单胞内分数坐标去重；wrap=False 时保留原坐标（分子晶体需要保持分子完整）。"""
    out = []
    for sym, f in unit_atoms:
        ff = [c % 1.0 for c in f] if wrap else list(f)
        if any(sym == s and all(abs(ff[k] - t[k]) < 1e-4 for k in range(3)) for s, t in out):
            continue
        out.append((sym, ff))
    return out


def supercell(atoms, reps):
    out = []
    for i in range(reps[0]):
        for j in range(reps[1]):
            for k in range(reps[2]):
                for sym, f in atoms:
                    out.append((sym, [f[0] + i, f[1] + j, f[2] + k]))
    return out


def cell_matrix(a, b, c, alpha=90.0, beta=90.0, gamma=90.0):
    """分数坐标 -> 笛卡尔坐标的变换矩阵（行向量为 a/b/c 基矢）。"""
    al, be, ga = (math.radians(x) for x in (alpha, beta, gamma))
    ax = a
    bx, by = b * math.cos(ga), b * math.sin(ga)
    cx = c * math.cos(be)
    cy = c * (math.cos(al) - math.cos(be) * math.cos(ga)) / math.sin(ga)
    cz = math.sqrt(max(c * c - cx * cx - cy * cy, 0.0))
    return [(ax, 0.0, 0.0), (bx, by, 0.0), (cx, cy, cz)]


def frac_to_cart(f, m):
    return (
        f[0] * m[0][0] + f[1] * m[1][0] + f[2] * m[2][0],
        f[0] * m[0][1] + f[1] * m[1][1] + f[2] * m[2][1],
        f[0] * m[0][2] + f[1] * m[1][2] + f[2] * m[2][2],
    )


def write_cif(path, name, cell, angles, atoms, formula):
    a, b, c = cell
    al, be, ga = angles
    lines = [
        f"data_{name}",
        "# 由 chem-3d-lab/scripts/build_crystals.py 生成",
        f"_chemical_formula_sum   '{formula}'",
        f"_cell_length_a          {a:.4f}",
        f"_cell_length_b          {b:.4f}",
        f"_cell_length_c          {c:.4f}",
        f"_cell_angle_alpha       {al:.2f}",
        f"_cell_angle_beta        {be:.2f}",
        f"_cell_angle_gamma       {ga:.2f}",
        "_symmetry_space_group_name_H-M   'P 1'",
        "_symmetry_Int_Tables_number      1",
        "loop_",
        "_symmetry_equiv_pos_as_xyz",
        "  'x, y, z'",
        "loop_",
        "_atom_site_label",
        "_atom_site_type_symbol",
        "_atom_site_fract_x",
        "_atom_site_fract_y",
        "_atom_site_fract_z",
    ]
    for idx, (sym, f) in enumerate(atoms, 1):
        lines.append(f"{sym}{idx:<4} {sym:<3} {f[0]:.6f} {f[1]:.6f} {f[2]:.6f}")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


def write_sdf(path, name, atoms, m, orders=None):
    """写带显式键表的 SDF（V2000）。

    键由本脚本按共价半径判断，避免 3Dmol.js 对 XYZ 做距离成键时把
    石墨的层间（3.35 Å）也连上。
    """
    orders = orders or {}
    cart = [frac_to_cart(f, m) for _, f in atoms]
    syms = [s for s, _ in atoms]
    cov = {"C": 0.76, "O": 0.66, "Na": 1.66, "Cl": 1.02, "Cu": 1.32}

    bonds = []
    n = len(atoms)
    for i in range(n):
        for j in range(i + 1, n):
            d = math.dist(cart[i], cart[j])
            lim = (cov.get(syms[i], 0.77) + cov.get(syms[j], 0.77)) * 1.25
            if 0.4 < d < lim:
                order = orders.get((syms[i], syms[j])) or orders.get((syms[j], syms[i])) or 1
                bonds.append((i + 1, j + 1, order))

    lines = [
        name,
        "  chem-3d-lab  build_crystals.py",
        f"{name} explicit bonds",
        f"{n:3d}{len(bonds):3d}  0  0  0  0  0  0  0  0999 V2000",
    ]
    for (x, y, z), s in zip(cart, syms):
        lines.append(f"{x:10.4f}{y:10.4f}{z:10.4f} {s:<3} 0  0  0  0  0  0  0  0  0  0  0  0")
    for a, b, o in bonds:
        lines.append(f"{a:3d}{b:3d}{o:3d}  0  0  0  0")
    lines.append("M  END")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    return len(bonds)


# ---------------------------------------------------------------- 结构定义
# (slug, 中文名, 化学式, 晶胞 a,b,c, 角度 α,β,γ, 单胞原子, 超胞倍数, 说明, 类型, 是否按距离成键)
STRUCTURES = [
    (
        "nacl", "氯化钠晶胞", "NaCl", (5.6402, 5.6402, 5.6402), (90, 90, 90),
        [("Na", [0, 0, 0]), ("Na", [0, .5, .5]), ("Na", [.5, 0, .5]), ("Na", [.5, .5, 0]),
         ("Cl", [.5, 0, 0]), ("Cl", [0, .5, 0]), ("Cl", [0, 0, .5]), ("Cl", [.5, .5, .5])],
        (2, 2, 2),
        "离子晶体；Cl⁻ 位于棱角与面心，Na⁺ 填入八面体空隙，两者配位数均为 6",
        "离子晶体", False,
    ),
    (
        "diamond", "金刚石晶胞", "C", (3.567, 3.567, 3.567), (90, 90, 90),
        [("C", [0, 0, 0]), ("C", [.5, .5, 0]), ("C", [.5, 0, .5]), ("C", [0, .5, .5]),
         ("C", [.25, .25, .25]), ("C", [.75, .75, .25]), ("C", [.75, .25, .75]), ("C", [.25, .75, .75])],
        (2, 2, 2),
        "共价晶体；每个碳以 sp³ 杂化与 4 个碳成键，形成空间网状结构",
        "共价晶体", True,
    ),
    (
        "graphite", "石墨层状结构", "C", (2.461, 2.461, 6.708), (90, 90, 120),
        [("C", [0, 0, 0]), ("C", [1 / 3, 2 / 3, 0]),
         ("C", [0, 0, .5]), ("C", [2 / 3, 1 / 3, .5])],
        (3, 3, 2),
        "混合型晶体；层内 sp² 杂化共价键、层间范德华力，可导电",
        "混合晶体", True,
    ),
    (
        "copper", "铜的面心立方晶胞", "Cu", (3.615, 3.615, 3.615), (90, 90, 90),
        [("Cu", [0, 0, 0]), ("Cu", [.5, .5, 0]), ("Cu", [.5, 0, .5]), ("Cu", [0, .5, .5])],
        (3, 3, 3),
        "金属晶体；面心立方最密堆积，配位数 12",
        "金属晶体", False,
    ),
]

# 干冰（分子晶体，Pa-3）：C 在面心立方位置，每个 CO2 分子的 O=C=O 轴
# 沿四条不同体对角线方向（这是 Pa-3 结构的特征），取向已做理想化处理
X = 0.118
_axes = [
    ((0, 0, 0), (1, 1, 1)),
    ((0, .5, .5), (1, -1, -1)),
    ((.5, 0, .5), (-1, 1, -1)),
    ((.5, .5, 0), (-1, -1, 1)),
]
_dry = []
for _c, (_dx, _dy, _dz) in _axes:
    _dry.append(("C", list(_c)))
    for _sgn in (1, -1):
        _dry.append(("O", [_c[0] + _sgn * _dx * X,
                           _c[1] + _sgn * _dy * X,
                           _c[2] + _sgn * _dz * X]))
STRUCTURES.append((
    "dry_ice", "干冰晶胞（示意）", "CO2", (5.62, 5.62, 5.62), (90, 90, 90),
    [(_s, list(_f)) for _s, _f in _dry], (2, 2, 2),
    "分子晶体；CO2 分子内为共价键（O=C=O 直线形），分子间靠范德华力；分子取向已理想化",
    "分子晶体", True,
))

# 有些结构的「单胞」太小、看不出特征，默认视图改用能说明问题的范围
BASE_REPS = {
    "graphite": (3, 3, 1),   # 单个晶胞只有 4 个原子，展开成 3×3 才看得到六元环
    "diamond": (2, 2, 2),    # 单胞 8 个原子键被截断，展开后才能看出空间网状
}

# 需要强调键级的结构（干冰中的 C=O 画成双键）
BOND_ORDERS = {
    "dry_ice": {("C", "O"): 2},
}

# 这些结构不折回分数坐标：折回会把分子拆开（干冰的 O 会跑到对侧）
NO_WRAP = {"dry_ice"}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ok, failed = [], []

    for slug, name, formula, cell, angles, unit_atoms, reps, note, kind, bonded in STRUCTURES:
        try:
            base = dedupe(unit_atoms, wrap=(slug not in NO_WRAP))
            m = cell_matrix(cell[0], cell[1], cell[2], *angles)

            entry = {
                "slug": slug, "ok": True, "name": name, "formula": formula,
                "group": "晶体", "kind": kind, "note": note,
                "cell": [round(v, 4) for v in cell],
                "angles": list(angles),
                "supercell": list(reps),
                "bonded": bonded,
            }

            base_rep = BASE_REPS.get(slug, (1, 1, 1))
            for suffix, rep in (("", base_rep), ("-big", reps)):
                atoms = supercell(base, rep)
                cell_super = tuple(cell[i] * rep[i] for i in range(3))
                cif_path = os.path.join(OUT_DIR, f"{slug}{suffix}.cif")
                write_cif(cif_path, f"{slug}{suffix}", cell_super, angles, atoms, formula)
                key = "file" if not suffix else "bigFile"
                entry[key] = f"crystals/{slug}{suffix}.cif"

                if bonded:
                    sdf_path = os.path.join(OUT_DIR, f"{slug}{suffix}.sdf")
                    write_sdf(sdf_path, f"{slug}{suffix}", atoms, m, BOND_ORDERS.get(slug))
                    entry["sdf" if not suffix else "sdfBig"] = f"crystals/{slug}{suffix}.sdf"
                entry["atoms" if not suffix else "atoms_big"] = len(atoms)

            comp = {}
            for sym, _ in base:
                comp[sym] = comp.get(sym, 0) + 1
            entry["composition"] = comp
            ok.append(entry)
            print(f"  OK   {slug:<10} {formula:<5} 单胞 {entry['atoms']:>3} / 扩展 {entry['atoms_big']:>4}  "
                  f"{'XYZ 成键' if bonded else 'CIF 球堆积'}")
        except Exception as exc:  # noqa: BLE001
            failed.append({"slug": slug, "ok": False, "error": str(exc)})
            print(f"  FAIL {slug:<10} {exc}")

    manifest = {}
    if os.path.exists(MANIFEST):
        try:
            with open(MANIFEST, encoding="utf-8") as fh:
                manifest = json.load(fh)
        except Exception:  # noqa: BLE001
            manifest = {}
    manifest.setdefault("molecules", [])
    manifest["crystals"] = ok
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)

    print(f"\n生成 {len(ok)} 个晶体结构，失败 {len(failed)} 个")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
