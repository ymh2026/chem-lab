# 源码说明（超级实验室）

这是 `vr_lab/super/` 的镜像，方便二次开发。**不是独立可运行工程**：GLB 资产与 `node_modules` 仍在工作区里。

## 目录

| 文件 | 作用 |
|---|---|
| `main.js` | 实验台引擎：Three.js 场景、25 件 GLB 器材、11 步 SOP、滴定堆叠（烧杯→搅拌器→铁架台底座）、拆解、双手 / WebXR、HUD、天平 / 滴定 / pH 模型 |
| `extras.js` | 渲染管线与画质、8 组机位 / 巡游、25 件仪器检查、pH 校准、滴定门控与自动曲线、曲线大屏/交点注释、电子白板、四卡联动、液滴/微观、可拖动读数窗/微观窗、先学后做门、酸/碱式滴定管、手动称量/手动容量计算、竖屏、统一 Shell |
| `workspaces.js` | 学理逐节导航 / 数据 / 应用 / 案例 / 6 个插件实现（含读数误差分析） |
| `data.js` | 抗酸剂计量数据、9 个全球案例、8 组机位、`STORIES` 12 幕滴定/8 幕前处理/5 幕校准、插件目录 |
| `index.template.html` | 设计系统、DOM 骨架与全部 CSS |
| `build.mjs` | esbuild 打包 + GLB gzip/base64 内联，产出单文件 HTML |

## 重新构建（推荐在工作区）

```powershell
cd <工作区>
node vr_lab/super/build.mjs
```

依赖：

- Node 18+
- `vr_lab/build/node_modules` 里的 `three@0.170` 与 `esbuild`
- `vr_lab/lab_kit/out/lab_kit.glb`（25 件器材）
- `merge_lab/work/asset.glb`（4 个药片）

`build.mjs` 里的 `KIT` / `KIT2` / `ESBUILD` 是绝对/相对路径；换机器时改这三处即可。

## 最小改动路径

- **换机位 / 字幕**：`data.js` → `SHOTS`
- **改检查聚焦**：`extras.js` → `CHECK_CAMS`、`startInspect()`
- **改滴定门控/称样量**：`extras.js` → `openTitGate()`、`effCap()`、`massOf()`
- **改曲线/交点**：`extras.js` → `drawBigCurve()`、`openCurveBig()`；数据仍由 `K` 与 `phFull()` 驱动
- **改分镜**：`data.js` → `STORIES.titration` / `STORIES.prep`（`cam`、`act`、`lens`、`title`、`text`）
- **改仪器动作**：`extras.js` → `DEVICE_ACTIONS`、`CONTROL_MAP`、`doDeviceAction()`
- **换药品数据**：`data.js` → `DRUGS`（保留 `M`、`k` 计量比、`gas`）
- **加案例**：`data.js` → `CASES`
- **加插件**：`data.js` 的 `PLUGINS` + `workspaces.js` 的 `buildPlugin(api, id)`
- **改画质 / 玻璃降级**：`extras.js` → `setQuality()`、`setGlassLite()`
- **改视觉系统**：`index.template.html` 顶部 CSS 变量与各组件

## 运行时接口

```js
window.__APP__    // S、roots、partsByItem、camera、renderer、runDemo、runStep、focusItem...
window.SUPERLAB   // X、API、goShot、startTour、openWS、enterMicro、setQuality...
```

插件可用的 `api` 见交付说明 §12.3。
