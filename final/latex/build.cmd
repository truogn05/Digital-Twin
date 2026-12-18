@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo [1/4] xelatex pass 1...
xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex >nul
if errorlevel 1 goto :fail

echo [2/4] bibtex main...
bibtex --enable-installer main >nul
if errorlevel 1 goto :fail

echo [3/4] xelatex pass 2...
xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex >nul
if errorlevel 1 goto :fail

echo [4/4] xelatex pass 3...
xelatex --enable-installer -interaction=nonstopmode -halt-on-error main.tex >nul
if errorlevel 1 goto :fail

echo.
echo BUILD SUCCESS: %~dp0main.pdf
start "" "%~dp0main.pdf"
pause
exit /b 0

:fail
echo.
echo [ERROR] Bien dich that bai! Kiem tra chi tiet tai: %~dp0main.log
pause
exit /b 1