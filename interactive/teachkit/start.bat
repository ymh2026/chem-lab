@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   化学课件工具箱  —  本地服务
echo   ---------------------------------
echo   地址: http://127.0.0.1:8770/index.html
echo   关闭本窗口即停止服务
echo.
start "" "http://127.0.0.1:8770/index.html"
where python >nul 2>nul && (
  python -m http.server 8770 --bind 127.0.0.1
  goto :eof
)
where py >nul 2>nul && (
  py -3 -m http.server 8770 --bind 127.0.0.1
  goto :eof
)
echo.
echo   [!] 没找到 python。请任选一种方式起本地服务：
echo       - 安装 Python 后重新双击本文件
echo       - 或在此文件夹运行:  npx --yes serve -l 8770
echo.
pause
