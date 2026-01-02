<#
.SYNOPSIS
[INPUT]  ：ExePath, OutputPath
[OUTPUT] ："OK" or Error Message
[POS]    ：图标提取器，由 tracker.js 异步调用
#>
param(
    [string]$ProcessPath,
    [string]$OutputPath
)

try {
    Add-Type -AssemblyName System.Drawing
    
    if (-not (Test-Path $ProcessPath)) {
        throw "File not found: $ProcessPath"
    }

    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($ProcessPath)
    if ($null -eq $icon) {
        throw "No icon found"
    }

    $bitmap = $icon.ToBitmap()
    $bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    
    $bitmap.Dispose()
    $icon.Dispose()
    
    Write-Output "OK"
}
catch {
    Write-Error $_.Exception.Message
}
