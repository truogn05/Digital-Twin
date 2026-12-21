@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo [1/2] xelatex pass 1...
xelatex -interaction=nonstopmode -halt-on-error main.tex >nul
if errorlevel 1 goto :fail

findstr /c:"\bibdata" main.aux >nul
if not errorlevel 1 (
    echo [+] bibtex main...
    bibtex main >nul
    if errorlevel 1 goto :fail
    echo [+] xelatex pass 2...
    xelatex -interaction=nonstopmode -halt-on-error main.tex >nul
    if errorlevel 1 goto :fail
)

echo [2/2] xelatex pass 2...
xelatex -interaction=nonstopmode -halt-on-error main.tex >nul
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