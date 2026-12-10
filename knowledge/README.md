# 化学全球知识库

一个可离线打开的双语化学知识库：每个知识点包含中英标题与摘要、要点、关键式子、常见误区、关联知识点，并指回本仓库里可以真正打开的可视化模块。

**直接打开**：[`index.html`](index.html)（双击即可，不需要服务器、不需要联网）。

---

## 现在有多少

| 一级分类 | 条数 | 覆盖 |
| --- | --- | --- |
| 物质结构 | 14 | 原子模型、电子排布、周期律、化学键、VSEPR、杂化、分子间作用力、晶体、配位 |
| 元素化学 | 12 | 卤素、氯、硫、氮、铁、铝、钠、碳、硅、金属活动性、焰色、气体制备 |
| 化学反应原理 | 16 | 氧化还原、离子方程式、计量、焓变、盖斯定律、键能、速率、平衡、K、电离、pH、水解、Ksp |
| 电化学 | 6 | 原电池、电解、电镀、腐蚀、燃料电池、电动势 |
| 有机化学 | 12 | 烃、烷烯炔、芳香烃、卤代烃、醇、醛、羧酸、酯、同分异构、高分子 |
| 化学实验 | 8 | 仪器、安全、过滤结晶、蒸馏、萃取、滴定、气体制备、误差分析 |
| 化学计算 | 6 | 浓度、稀释、产率、微粒数、气体、热化学方程式 |

合计 **74 条**，`knowledge/data/index.json` 里有实时统计。

---

## 目录

```
knowledge/
├── index.html              检索页（唯一需要打开的入口）
├── all.js                  构建产物：window.CHEM_KB，供 file:// 直接加载
├── build.mjs               构建与校验脚本
├── schema/point.schema.json  条目结构定义
└── data/
    ├── 01-structure.json
    ├── 02-elements.json
    ├── 03-reaction.json
    ├── 04-electrochem.json
    ├── 05-organic.json
    ├── 06-lab-calc.json
    └── index.json          构建产物：轻量索引（不含全文，体积小）
```

`all.js` 与 `data/index.json` 都是**生成物**，不要手改——改了会在下次构建时被覆盖。

---

## 改内容

1. 编辑 `data/*.json` 对应文件，新增或修改条目。
2. 重新构建：

```bash
node knowledge/build.mjs
```

3. 只校验不写文件（CI 用）：

```bash
node knowledge/build.mjs --check
```

构建会检查：

- 12 个必填字段是否齐全；
- `id` 是否符合 `域.名称` 格式、是否重复；
- `title` / `summary` / `keyPoints` 的 `zh`、`en` 是否都非空；
- `levels`、`tags` 是否非空，`visual.kind` 是否在允许集合内；
- `related` 指向的知识点是否存在（跨文件前向引用也可以）。

任何一项不过就整体失败并列出全部问题，不会写出半成品。

---

## 条目长什么样

```json
{
  "id": "reaction.redox",
  "subject": "chemistry",
  "domain": "化学反应原理",
  "subdomain": "氧化还原",
  "levels": ["初中", "高中", "AP", "A-Level", "IB"],
  "title": { "zh": "氧化还原反应", "en": "Redox reactions" },
  "summary": { "zh": "…", "en": "…" },
  "keyPoints": { "zh": ["…"], "en": ["…"] },
  "formulas": ["Zn - 2e⁻ → Zn²⁺"],
  "misconceptions": { "zh": ["…"], "en": ["…"] },
  "related": ["electro.galvanic", "elements.iron"],
  "visual": { "kind": "diagram", "ref": "", "lab": "interactive/electrochem-3d" },
  "tags": ["氧化还原", "电子转移", "配平"]
}
```

字段约束见 `schema/point.schema.json`。`visual.ref` 写仓库内相对路径（如 `3d/molecular-lab/molecules/ch4.sdf`），`visual.lab` 写对应交互模块目录（如 `3d/molecular-lab`），没有就留空串。

---

## 设计取舍

- **纯静态、零依赖**：没有构建框架、没有 npm 包，只有 `node:fs`。任何一台装了 Node 的机器都能重建，学生端只需要浏览器。
- **两套产物而非一套**：`all.js` 用 `<script>` 加载，绕开 `file://` 下 `fetch` 被 CORS 拦掉的问题——这是能"双击打开"的关键；`data/index.json` 给以后需要首屏轻量加载或做静态分析的场景用。
- **双语并列而非切换**：中文在前、英文在后同屏显示，方便对照术语（IB / A-Level 学生尤其需要），也避免维护两套内容。
- **误区和要点同级**：误区写得具体（"把'得氧'当成氧化唯一标准"），而不是"注意概念"这种空话——知识库的价值主要在这里。
- **`related` 强制校验**：链接不容易烂掉；构建失败总比页面点进去 404 好。

---

## 许可

内容（`data/*.json`、`index.html`）采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh)；`build.mjs` 与 `schema/` 采用 MIT。
