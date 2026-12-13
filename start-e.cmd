@echo off
setlocal
rem Place this checkout at E:\PeakCut\app so private data stays outside Git.
if /i not "%~dp0"=="E:\PeakCut\app\" (
  echo Run this launcher from E:\PeakCut\app
  exit /b 1
)
cd /d "%~dp0" || exit /b 1
set "BASE=E:\PeakCut\runtime"
set "TEMP=%BASE%\tmp"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "PEAKCUT_DATA=%BASE%\data"
set "PEAKCUT_MODELS=%BASE%\models"
set "PIP_CACHE_DIR=%BASE%\pip"
set "HF_HOME=%BASE%\huggingface"
set "TORCH_HOME=%BASE%\torch"
set "XDG_CACHE_HOME=%BASE%\cache"
set "PYTHONNOUSERSITE=1"
set "PYTHONPYCACHEPREFIX=%BASE%\bytecode"
set "PATH=%BASE%\bin;%PATH%"
if not exist "%TEMP%" mkdir "%TEMP%"
if not exist "%TEMP%" exit /b 1
where ffmpeg >nul 2>&1 || (
  echo Put ffmpeg and ffprobe in E:\PeakCut\runtime\bin or on PATH.
  exit /b 1
)
where ffprobe >nul 2>&1 || exit /b 1
if /i "%~1"=="engines" goto engines
set "PY=%BASE%\venv\Scripts\python.exe"
if not exist "%PY%" (
  python -m venv "%BASE%\venv" || exit /b 1
)
if not exist "%BASE%\venv\ready.txt" goto install
fc /b requirements.txt "%BASE%\venv\ready.txt" >nul && goto run
:install
"%PY%" -m pip install -r requirements.txt || exit /b 1
copy /y requirements.txt "%BASE%\venv\ready.txt" >nul
:run
echo Choose E:\PeakCut for browser exports.
"%PY%" -m studio.server
exit /b %errorlevel%
:engines
py -3.11 -m studio.engines
exit /b %errorlevel%
