# Blender 渲染与建模脚本

从 bpy 脚本到成片，重点是**可复现**：每个场景都有完整脚本，不靠手工摆。

## 脚本

| 脚本 | 用途 |
|---|---|
| `build_popup.py` | 书页立体弹起：教材页面上建 1:1 器皿，逐件弹起 + 相机微距拍摄 |
| `build_html.py` | 把渲染帧压成 880 px、base64 内嵌，生成单文件网页 |
| `build_ppe.py` | 个人防护装备（PPE）建模 |
| `check_gog.py` / `check_ph.py` | 模型检查（护目镜、pH 器件） |
| `render_molecule.py` | 分子静帧渲染（配合 Molecular Nodes） |

## 运行

```bash
# 通用：无头渲染
blender -b -P build_popup.py -- --render

# 分子静帧（48 spp）
blender -b --python render_molecule.py -- tests/benzene.pdb shots/out.png 48
```

`build_popup.py` 用环境变量控制输出：`POPUP_RENDER`、`POPUP_W/H`、`POPUP_SPP`、`POPUP_FRAME`、`POPUP_SEQ`、`POPUP_SHOT`、`POPUP_ENER`、`POPUP_RT`。

## 踩过的坑（改脚本前先看）

1. **灯光按物理量级给**：1 m 距离、0.2 m 面光源，key 灯 9–11 W 就够；给 900 W 全白。调亮度优先改 `POPUP_ENER`。
2. **玻璃只留棱线**：EEVEE 里实心杯壁要么看不见、要么糊成雾。只建杯沿环与液面线，杯壁交给液体轮廓。
3. **接地阴影用薄片**：`Transparent BSDF` + 深色 `Diffuse` 按径向 Mix。**不要**用 Principled + Alpha，会出一圈白边。
4. **父子关系用 `matrix_parent_inverse = Matrix.Identity(4)`**，否则子物体被钉在世界坐标。
5. **不要用 headless 的 `shots=[...]` 做 lookdev**：那条路径会换灯并强制 Standard 色彩管理，和你场景无关。
6. **存文件务必 UTF-8**：PowerShell 5.1 的 `Get-Content/Set-Content` 会把中文标签转乱码。
7. Blender 5.3 在部分 Intel 核显上退出时崩（`igxelpicd64.dll`），图已写盘，退出码可忽略。

## 依赖

- Blender 4.x / 5.x（脚本兼容 EEVEE 与 Cycles）
- Molecular Nodes（分子导入，可选）
- `build_popup.py` 需要自备书页扫描图；本仓库**不附带教材页**，见 `docs/copyright.md`。
