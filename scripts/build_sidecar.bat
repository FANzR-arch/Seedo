@echo off
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat" -arch=amd64
cd /d "%~dp0..\src-native"
"C:\Users\Van Phoil\.cargo\bin\cargo.exe" build --release
if %errorlevel% neq 0 exit /b %errorlevel%
echo Build Successful!
