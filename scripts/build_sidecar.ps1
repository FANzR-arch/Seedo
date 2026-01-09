$vsDevCmd = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat"
if (-not (Test-Path $vsDevCmd)) {
    Write-Error "VsDevCmd.bat not found at $vsDevCmd"
    exit 1
}

Write-Host "Setting up Visual Studio Environment..."
& $vsDevCmd -arch=amd64 -host_arch=amd64

Write-Host "Building Rust Sidecar..."
Set-Location "$PSScriptRoot\..\src-native"
& "C:\Users\Van Phoil\.cargo\bin\cargo.exe" build --release

if ($LASTEXITCODE -eq 0) {
    Write-Host "Build Successful!" -ForegroundColor Green
} else {
    Write-Error "Build Failed"
}
