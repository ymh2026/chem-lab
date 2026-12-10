# chem-lab · 化学教学可视化实验室

一个面向中学化学（并逐步扩展到物理、生物）的**开源教学可视化仓库**：3D 分子与晶体、Blender 渲染管线、成片视频、可离线运行的交互式课件，以及一套结构化的**化学全球知识库**。

所有成品都尽量做到「双击就能用、不依赖网络、不依赖服务器」；需要本地服务的会写明一行启动命令。

> **仓库定位**：不是课件压缩包，而是可复现的**教学资产 + 生成脚本 + 知识图谱**。每个目录都带 README，说明它解决什么教学问题、边界在哪里。

---

## 能力矩阵

| 能力 | 代表成品 | 目录 | 运行方式 |
|---|---|---|---|
| **微观视角可视化** | 电离 / 沉淀 / 电解 / 扩散 / 三态 / 平衡，6 个粒子场景 | [`micro`](micro/) | 浏览器直接打开 |
| **分子结构模型库** | 30 分子 + 5 晶体，球棍 / 空间填充 / 线框 / 晶胞 | [`molecules`](molecules/) | 浏览器直接打开 |
| **化学方程式库** | 46 条方程，9 类，mhchem 实时排版、可复制 LaTeX | [`equations`](equations/) | 浏览器直接打开 |
| **3D 分子 / 晶体** | 30 个分子 + 5 类晶体，离线 3Dmol.js | [`3d/molecular-lab`](3d/molecular-lab/) | `start.bat` 或本地静态服务 |
| **3D 爆炸图 / 结构拆解** | pH 电极、pH 模块、Arduino UNO 交互爆炸图 | [`3d/exploded`](3d/exploded/) | 浏览器直接打开 |
| **3D 虚拟实验室** | 25 件器皿、滴定 SOP、WebXR 单文件应用 | [`3d/superlab`](3d/superlab/) | 浏览器直接打开 |
| **渲染管线** | Blender 书页立体、分子静帧、PPE 建模脚本 | [`render/blender`](render/blender/) | `blender -b -P …` |
| **视频 / 静帧** | 课件成片截图、联系表 | [`video`](video/) | 直接查看 |
| **交互式课件** | 电化学大单元、燃烧条件探究、3D 电能 | [`interactive`](interactive/) | 浏览器直接打开 |
| **教学工具箱** | 方程式 / 装置图 / 粒子反应 / 3D / 课件导出 | [`interactive/teachkit`](interactive/teachkit/) | `start.bat`（端口 8770） |
| **化学可视化** | 装置 SVG、粒子碰撞示意、结构卡片 PDF | 分散于各目录 | — |
| **理化生可视化** | 物理 / 生物模块规划与接入规范 | [`physics-bio`](physics-bio/) | — |
| **化学全球知识库** | 双语知识点图谱 + 静态检索页（74 点 / 7 类） | [`knowledge`](knowledge/) | 打开 `knowledge/index.html` |

---

## 快速开始

```bash
git clone https://github.com/ymh2026/chem-lab.git
cd chem-lab
```

- **只想看**：打开根目录 [`index.html`](index.html)——一个纯静态门户，列出全部成品。
- **微观视角**：直接打开 `micro/index.html`，6 个场景切换，拖参数看变化。
- **分子结构**：直接打开 `molecules/index.html`，35 个结构可旋转、可切换表示、可导出 PNG。
- **方程式**：直接打开 `equations/index.html`，按类型检索，一键复制 LaTeX。
- **3D 分子实验台**：进 `3d/molecular-lab/`，双击 `start.bat`（或 `python -m http.server 8765`）。
- **教学工具箱**：进 `interactive/teachkit/`，双击 `start.bat`（或 `python -m http.server 8770`）。
- **知识库**：直接打开 `knowledge/index.html`（纯前端，数据在 `knowledge/data/*.json`）。
- **单文件课件**：`interactive/electrochem/`、`interactive/combustion/`、`interactive/electrochem-3d/` 下的 HTML 双击即开。

> 需要本地服务的原因只有一个：浏览器的 `file://` 安全策略禁止 `fetch` 读取本地 JSON/SDF。不是缺少依赖。
> `micro` / `molecules` / `equations` 已经把数据打进 `.js`，所以能双击直接打开。

---

## 目录结构

```
chem-lab/
├─ index.html                  门户页（GitHub Pages 首页）
├─ micro/                      微观视角可视化（6 个粒子场景）
├─ molecules/                  分子结构模型库（35 个结构，build-data.mjs 生成 data.js）
├─ equations/                  化学方程式库（46 条，mhchem 排版）
├─ 3d/
│  ├─ molecular-lab/           分子与晶体交互实验台（离线）
│  ├─ exploded/                Three.js 结构爆炸图
│  └─ superlab/                3D 虚拟实验室（单文件）
├─ interactive/
│  ├─ electrochem/             电化学大单元课件（3 套）+ neon-deck 源码
│  ├─ combustion/              燃烧条件探究 · 数智交互探究台
│  ├─ electrochem-3d/          化学反应与电能 · 3D 交互课件
│  └─ teachkit/                化学课件工具箱（5 模块）
├─ viz/
│  └─ cl2/                     氯气制备装置图（SVG/PNG）
├─ render/
│  └─ blender/                 Blender 渲染与建模脚本
├─ video/                      成片静帧与联系表
├─ knowledge/
│  ├─ schema/                  知识点 JSON Schema
│  ├─ data/                    知识点数据集（按主题分片）
│  ├─ build.mjs                构建 + 校验脚本（生成 index.json 与 all.js）
│  └─ index.html               静态检索页
├─ physics-bio/                物理 / 生物可视化接入规划
└─ docs/                       发布、版权、贡献说明
```

---

## 设计原则

1. **离线优先**：渲染库、字体、数据全部本地化；在线 CDN 只作为可选增强。
2. **边界如实写**：示意模型不冒充定量模拟，理想晶体不冒充实验结构，扫描页不冒充自绘插图。
3. **可复现**：每个 3D 资产都附生成脚本（RDKit / Blender / 参数化 SVG），不是只交图。
4. **教学优先**：先回答「这个成品在课堂上解决哪一步」，再谈技术。
5. **版权干净**：教材扫描页、未授权插图**不进仓库**；需要时在本地自备。

详见 [`docs/copyright.md`](docs/copyright.md)。

---

## 许可

- **代码**（脚本、页面逻辑）：[MIT](LICENSE)
- **文档与知识库数据**：CC BY 4.0
- **教学课件**：各目录 README 单独说明；未标注的按 CC BY-NC 4.0

---

## 维护

```bash
# 本地预览门户
python -m http.server 8000

# 校验知识库（74 个知识点 / 7 个分类）
node knowledge/build.mjs --check

# 重新生成分子结构数据（改了 3d/molecular-lab 下的 SDF 后运行）
node molecules/build-data.mjs
```

发布流程见 [`docs/publishing.md`](docs/publishing.md)。
