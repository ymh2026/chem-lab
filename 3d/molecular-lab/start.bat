@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  高中化学 3D 分子与晶体 - 交互实验台
echo  服务地址: http://127.0.0.1:8765/index.html
echo  关闭此窗口即停止服务
echo ============================================
start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:8765/index.html"
python -m http.server 8765 --bind 127.0.0.1
