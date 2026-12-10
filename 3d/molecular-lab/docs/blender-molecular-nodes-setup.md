# Blender 5.2.5 + Molecular Nodes 安装记录

记录本机实际装了什么、每步怎么验证、踩了哪些坑，便于重装或换机复现。

## 结果

| 项 | 值 |
|---|---|
| Blender | **5.2.5 LTS**（2026-11-24 构建） |
| 安装位置 | `C:\Users\ncx\Apps\Blender\blender-5.2.5-windows-x64\`（便携版 zip 解压，未写注册表） |
| Python | 内嵌 3.13.13 |
| Molecular Nodes | **520.3.0**（Blender 官方扩展平台 `blender_org` 仓库） |
| 扩展目录 | `%APPDATA%\Blender Foundation\Blender\5.2\extensions\blender_org\molecularnodes` |
| 依赖库目录 | `%APPDATA%\Blender Foundation\Blender\5.2\extensions\.local\lib\python3.13\site-packages` |
| DSH 识别 | ✅ `blender_health` 显示 `✅ 5.2.5（BLENDER_EEVEE / GPV3）` |

## 安装步骤

### 1. Blender（国内镜像，约 3 分钟）

`github.com` 在这台机器上只有 ~27 KB/s，官方站点也慢，改用清华镜像：

```powershell
$url='https://mirrors.tuna.tsinghua.edu.cn/blender/release/Blender5.2/blender-5.2.5-windows-x64.zip'
curl.exe -sSL -o "$env:TEMP\blender.zip" $url          # 406 MB，实测 3.85 MB/s
Expand-Archive "$env:TEMP\blender.zip" -DestinationPath 'C:\Users\ncx\Apps\Blender' -Force
```

### 2. Molecular Nodes（官方扩展平台，约 4 分钟）

**不要**从 GitHub Releases 下 zip：那个包 125.6 MB，按 27 KB/s 要一个多小时（实测下到 49 MB 超时失败）。
Blender 官方扩展平台 `extensions.blender.org` 有同一个版本，走 Cloudflare，实测 **537 KB/s**：

```powershell
$exe='C:\Users\ncx\Apps\Blender\blender-5.2.5-windows-x64\blender.exe'

# 先打开「允许在线访问」，否则 repo_sync 会报
# RuntimeError: Online access required to check for updates
& $exe -b --python-expr "import bpy; bpy.context.preferences.system.use_online_access=True; bpy.ops.wm.save_userpref()"

# 安装并启用
& $exe --command extension install molecularnodes -s -e
```

> 注意 `-r blender` 不是合法参数；安装源由偏好里的仓库配置决定，这里不需要显式指定。
> 下载进度会以 `PROGRESS ['Downloading ...', 'BYTE', ...]` 刷屏，最后出现 `STATUS Installed` 即成功。

### 3. 告诉 DSH Blender 在哪

插件按「环境变量 → settings.json → 全盘扫描」的顺序找。**settings.json 这条路最省事**：

```
C:\Users\ncx\.dsh\data\dsh-blender-studio\settings.json
{ "blenderPath": "C:\\Users\\ncx\\Apps\\Blender\\blender-5.2.5-windows-x64\\blender.exe" }
```

## 踩过的三个坑

### 坑 1：`_cutil` / `_fblas` DLL 加载失败

```
ImportError: DLL load failed while importing _cutil: 找不到指定的模块。
ImportError: DLL load failed while importing _fblas: 找不到指定的模块。
```

原因：扩展安装器**没有把 wheel 里的 `*.libs` 目录解出来**（只有 `pandas.libs` 解了），
而 MDANalysis / scipy 的 C 扩展依赖里面的
`msvcp140-a4c2....dll`（`msvc-runtime` 的哈希命名）与 `libscipy_openblas-....dll`。

修法：从扩展自带的 wheel 里把 `.libs` 补出来，并把关键 DLL 复制到 Blender 程序目录
（应用目录始终在 DLL 搜索路径里，最稳）：

```python
# 遍历 extension/wheels/*.whl，把 *.libs/ 下的文件解到 site-packages
# 然后把 libscipy_openblas-*.dll 与 msvcp140-*.dll 复制到 Blender 根目录
```

另一条路（副作用是 `os.add_dll_directory` 句柄会被回收，实测不稳定）：
`%APPDATA%\Blender Foundation\Blender\5.2\scripts\startup\fix_extension_dlls.py`
会把句柄存进 `builtins` 保活，可作为兜底保留。

### 坑 2：`read_factory_settings` 会触发扩展重装

在脚本里调用 `bpy.ops.wm.read_factory_settings(use_empty=True)` 会重置偏好，
Blender 随即尝试清理/重装扩展，刷出上百行 `Failed to remove ... PermissionError`，
**并且真的会删掉刚补出来的 `scipy.libs`**。

→ 清场请用 `bpy.data.objects.remove(..., do_unlink=True)`，不要用 `read_factory_settings`。

### 坑 3：settings.json 带 BOM 会被静默忽略

PowerShell 5.1 的 `Set-Content -Encoding UTF8` 会写 UTF-8 **BOM**，
插件的 `JSON.parse` 直接抛异常并 `catch` 回默认值 —— 表现就是「路径明明写了却检测不到」。

```powershell
# 正确写法（无 BOM）
[System.IO.File]::WriteAllText($f, $json, (New-Object System.Text.UTF8Encoding($false)))
```

## 验证记录

```
# 1) 依赖可用
blender -b --python-expr "import scipy, MDAnalysis, biotite; print(scipy.__version__, MDAnalysis.__version__)"
→ 1.18.1 2.11.0

# 2) 导入分子
blender -b --python scripts/test_mn_import.py -- cards\_test_h2o.pdb
→ MN_TEST RESULT PASS verts 3
   节点组：Color Chain / Color Segment / MN__test_h2o.pdb / Select Chain / ...

# 3) 渲染（Cycles CPU，720×720，24 采样，约 20 秒）
blender -b --python scripts/render_molecule.py -- cards\_test_benzene.pdb shots\blender-benzene.png 24
→ RENDER OK
```

`import_molecule` 的关键参数（默认 `method='fetch'` 会去 PDB 按 code 下载，
所以本地文件必须显式指定 `method='local'`，否则报 `Error: No code given to fetch`）：

```python
bpy.ops.mn.import_molecule(
    method="local", filepath=pdb, file_format="pdb",   # bcif / cif / pdb
    style="ball_and_stick",                            # spheres/cartoon/surface/ribbon/sticks
    node_setup=True,
)
```

## 已知未完成

- **默认导入是白模**：MN 生成的几何在节点树里用自带材质，`object.material_slots` 为空。
  网格上有名为 `Color` 的顶点色属性，但要让它真正生效需要接进 MN 的节点树
  （或改用 MN 自带的样式/材质算子）。这一步留给分子动画环节做。
- Live Bridge 未连（需要开着 Blender GUI 并启用插件里的桥接服务），
  当前所有操作都走 `-b` 无头 CLI。
- 本机只有 Intel 核显，EEVEE 需要 GPU 上下文，生产渲染统一走 **Cycles CPU**。
