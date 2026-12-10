# -*- coding: utf-8 -*-
"""高中化学分子 3D 结构生成器

用 RDKit 从 SMILES 生成带氢原子的三维构象（ETKDG 嵌入 + MMFF94 力场优化），
输出 SDF 供 3Dmol.js 在网页中渲染。

用法：python scripts/build_molecules.py
"""
import json
import os
import sys

from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem, rdMolDescriptors

RDLogger.DisableLog("rdApp.*")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "molecules")
MANIFEST = os.path.join(ROOT, "manifest.json")

# slug, 中文名, SMILES, 分组, 说明（面向高中化学）
MOLECULES = [
    # ---------------- 无机小分子 ----------------
    ("h2o", "水", "O", "无机", "V 形，键角约 104.5°"),
    ("nh3", "氨", "N", "无机", "三角锥形，键角约 107°"),
    ("co2", "二氧化碳", "O=C=O", "无机", "直线形，非极性分子"),
    ("so2", "二氧化硫", "O=S=O", "无机", "V 形，极性分子"),
    ("so3", "三氧化硫", "O=S(=O)=O", "无机", "平面三角形"),
    ("h2s", "硫化氢", "S", "无机", "V 形，与水分子构型相似"),
    ("hcl", "氯化氢", "Cl", "无机", "直线形，极性共价键"),
    ("h2o2", "过氧化氢", "OO", "无机", "非平面结构，两个 O—H 不在同一平面"),
    ("n2", "氮气", "N#N", "无机", "三键，键能很大"),
    ("o2", "氧气", "O=O", "无机", "双键"),
    ("cl2", "氯气", "ClCl", "无机", "非极性共价键"),
    ("h2so4", "硫酸", "OS(=O)(=O)O", "无机", "两个羟基 + 两个 S=O"),
    ("hno3", "硝酸", "O[N+](=O)[O-]", "无机", "平面结构"),
    ("h3po4", "磷酸", "OP(=O)(O)O", "无机", "四面体中心的磷"),

    # ---------------- 有机分子 ----------------
    ("ch4", "甲烷", "C", "有机", "正四面体，键角 109°28′"),
    ("c2h4", "乙烯", "C=C", "有机", "平面结构，含碳碳双键"),
    ("c2h2", "乙炔", "C#C", "有机", "直线形，含碳碳三键"),
    ("benzene", "苯", "c1ccccc1", "有机", "平面正六边形，六个碳碳键完全相同"),
    ("toluene", "甲苯", "Cc1ccccc1", "有机", "苯环 + 甲基"),
    ("phenol", "苯酚", "Oc1ccccc1", "有机", "苯环上连羟基"),
    ("bromoethane", "溴乙烷", "CCBr", "有机", "卤代烃，可发生取代和消去"),
    ("ethanol", "乙醇", "CCO", "有机", "含羟基，能与钠反应"),
    ("acetaldehyde", "乙醛", "CC=O", "有机", "含醛基 —CHO"),
    ("acetic_acid", "乙酸", "CC(=O)O", "有机", "含羧基 —COOH"),
    ("ethyl_acetate", "乙酸乙酯", "CCOC(C)=O", "有机", "酯基，水解反应"),
    ("acetone", "丙酮", "CC(C)=O", "有机", "羰基，最简单的酮"),
    ("formaldehyde", "甲醛", "C=O", "有机", "平面结构，醛基"),
    ("glycine", "甘氨酸", "NCC(=O)O", "有机", "最简单的氨基酸，两性"),
    ("glucose", "葡萄糖（环状）", "OCC1OC(O)C(O)C(O)C1O", "有机", "六元环，多羟基醛"),
    ("benzoic_acid", "苯甲酸", "OC(=O)c1ccccc1", "有机", "苯环 + 羧基"),
]


def build_one(slug, name, smiles, group, note):
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        return {"slug": slug, "ok": False, "error": "SMILES 解析失败"}
    mol = Chem.AddHs(mol)

    params = AllChem.ETKDGv3()
    params.randomSeed = 0xF00D
    if AllChem.EmbedMolecule(mol, params) != 0:
        params.useRandomCoords = True
        if AllChem.EmbedMolecule(mol, params) != 0:
            return {"slug": slug, "ok": False, "error": "三维嵌入失败"}

    optimized = False
    if AllChem.MMFFHasAllMoleculeParams(mol):
        AllChem.MMFFOptimizeMolecule(mol, maxIters=500)
        optimized = True
    else:
        AllChem.UFFOptimizeMolecule(mol, maxIters=500)

    mol.SetProp("_Name", name)
    path = os.path.join(OUT_DIR, slug + ".sdf")
    writer = Chem.SDWriter(path)
    writer.write(mol)
    writer.close()

    conf = mol.GetConformer()
    zs = [conf.GetAtomPosition(i).z for i in range(mol.GetNumAtoms())]
    return {
        "slug": slug,
        "ok": True,
        "name": name,
        "formula": rdMolDescriptors.CalcMolFormula(mol),
        "group": group,
        "note": note,
        "atoms": mol.GetNumAtoms(),
        "bonds": mol.GetNumBonds(),
        "forcefield": "MMFF94" if optimized else "UFF",
        "planarity_z": round(max(zs) - min(zs), 3),
        "file": f"molecules/{slug}.sdf",
    }


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ok, failed = [], []
    for entry in MOLECULES:
        res = build_one(*entry)
        (ok if res.get("ok") else failed).append(res)
        if res.get("ok"):
            print(f"  OK   {res['name']:<16} {res['formula']:<10} {res['atoms']:>3} atoms  {res['forcefield']}")
        else:
            print(f"  FAIL {entry[0]:<16} {res.get('error')}")

    manifest = {
        "generated_by": "RDKit ETKDGv3 + MMFF94",
        "molecules": ok,
        "failed": failed,
    }
    with open(MANIFEST, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(f"\n生成 {len(ok)} 个分子，失败 {len(failed)} 个")
    print(f"清单：{MANIFEST}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
