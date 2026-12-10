# 发布与维护

## 本地预览

```bash
# 仓库根目录
python -m http.server 8000
# 浏览器打开 http://127.0.0.1:8000/
```

单文件课件（`interactive/*/index.html`）双击即可，不需要服务。

> Windows 上如果 `python` 指向 Microsoft Store 的占位程序，用 `py -m http.server 8000`。

## 新增一个成品

1. **选目录**
   - 3D / 结构 → `3d/<name>/`
   - 交互课件 → `interactive/<name>/`
   - 静态图 / SVG → `viz/<name>/`
   - 渲染脚本 → `render/<name>/`
   - 成片 → `video/`
2. **放成品**：入口统一命名为 `index.html`（单文件优先）。
3. **写 README**：说明解决什么教学问题、怎么运行、边界与已知限制。
4. **更新门户**：在根 `index.html` 对应 section 加一张卡片。
5. **更新总 README**：在能力矩阵补一行。

## 知识库改动

数据是分片 JSON，改完必须重建索引：

```bash
node knowledge/build.mjs           # 生成 all.js 与 data/index.json
node knowledge/build.mjs --check   # 只校验，不写文件
```

`--check` 会检查必填字段、id 格式与重复、中英文非空、`related` 指向是否存在。任何一项不过就整体失败，并列出全部问题。

`knowledge/all.js` 和 `knowledge/data/index.json` 是生成物，**要一起提交**——它们是"双击 `knowledge/index.html` 就能用"的前提。

## GitHub Pages

- 入口：仓库根 `index.html`（门户），知识库在 `knowledge/index.html`。
- 部署方式：**从分支部署**（`Settings → Pages → Build and deployment → Source: Deploy from a branch → main / (root)`）。
- 公开仓库免费；私有仓库需要 GitHub Pro 才能公开访问 Pages。
- 推送 `main` 后 1–2 分钟生效，地址形如 `https://<用户名>.github.io/chem-lab/`。

之所以用分支部署而不是 Actions：整个站点是纯静态文件，没有任何构建步骤，分支部署零配置、零权限要求，也不会因为 CI 改动而中断发布。

## 可选：加回 CI

`docs/ci/` 下放了两份现成的 GitHub Actions 配置，**没有放进 `.github/workflows/`**，因为推送工作流文件需要 token 带 `workflow` 权限范围，而当前的 `gh` 登录只有 `repo`/`gist`/`read:org`。

需要 CI 时：

```bash
gh auth refresh -h github.com -s workflow     # 浏览器确认一次
mkdir -p .github/workflows
cp docs/ci/validate.yml .github/workflows/    # 每次 push 校验知识库
cp docs/ci/pages.yml .github/workflows/       # 改用 Actions 部署 Pages
```

注意：启用 `pages.yml` 后要把 Pages 的 Source 从「分支」改成「GitHub Actions」，两种方式不能同时开。

## 提交规范

```
feat(3d): 新增 XX 分子
fix(electrochem): 修正滴定终点判定
docs(knowledge): 补充 8 条平衡知识点
```

## 大文件

- 单文件 > 50 MB 用 Git LFS，或改放 Release 附件。
- 模型资产（GLB）优先内联进单文件 HTML，避免路径断裂。
- 不提交 `node_modules/`、`.deps/`、`__pycache__/`、构建缓存。
- 教材扫描页、教辅原图不要提交（见 [`copyright.md`](copyright.md)）。
