@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
if "%~1"=="" (
  set "OUT_DIR=%ROOT%..\DoneGate"
) else (
  set "OUT_DIR=%~1"
)
echo [DoneGate V4] 正在生成去设计/去调研的极简省 Token 公开运行版 -> %OUT_DIR%
node "%ROOT%skill\build-public.mjs" --out "%OUT_DIR%"
if errorlevel 1 exit /b 1
echo [DoneGate V4] 正在对极简公开版执行独立闭环自检...
node "%OUT_DIR%\skill\check-escapes.mjs" --self-check
if errorlevel 1 exit /b 1
echo [DoneGate V4] 极简公开版构建与自检全部通过！
endlocal
