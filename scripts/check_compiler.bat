@echo off
echo Testing MSVC Environment...
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat" -arch=amd64
where cl
if %errorlevel% neq 0 (
    echo [FAIL] cl.exe not found in MSVC env
) else (
    echo [PASS] cl.exe found
)

echo.
echo Testing GNU Environment...
WHERE gcc
if %errorlevel% neq 0 (
    echo [FAIL] gcc not found in PATH
) else (
    echo [PASS] gcc found
)
