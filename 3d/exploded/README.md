# 结构爆炸图

用 Three.js 做器件级爆炸视图：拖动滑杆控制装配/拆解进度，点部件看名称与作用。

## 文件

| 文件 | 内容 |
|---|---|
| `index.html` | 总入口 / 展会页 |
| `exploded-ph-electrode.html` | pH 玻璃电极拆解 |
| `exploded-ph-module.html` | pH 变送模块拆解 |
| `exploded-uno.html` | Arduino UNO 板级拆解 |
| `gallery.html` | 多图浏览 |
| `preview-*.png` | 各视图预览 |

## 运行

浏览器直接打开。**需要联网**加载 `three@0.160`（jsdelivr CDN）。
若要离线使用，把 `three.module.js` 与 `examples/jsm/` 下载到本地并改 import 路径。

## 教学用法

- 讲「传感器怎么把化学量变成电信号」：从电极 → 模块 → 采集板逐层展开。
- 让学生先猜每个部件的功能，再点开看说明。
- 爆炸进度可停在任意中间态，适合边讲边装。

## 边界

- 结构为**教学简化模型**，尺寸与真实器件不完全一致。
- 不包含电气仿真，不计算信号链路。
