<#
.SYNOPSIS
[INPUT]  ：Windows User32 API (GetLastInputInfo)
[OUTPUT] ：Idle Time in Seconds (Int)
[POS]    ：离座检测探针，由 tracker.js 调用
#>
Add-Type @'
using System;
using System.Runtime.InteropServices;

public struct LASTINPUTINFO {
    public uint cbSize;
    public uint dwTime;
}

public class Win32 {
    [DllImport("user32.dll")]
    public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
    
    [DllImport("kernel32.dll")]
    public static extern uint GetTickCount();
}
'@

$lii = New-Object LASTINPUTINFO
$lii.cbSize = [System.Runtime.InteropServices.Marshal]::SizeOf($lii)

if ([Win32]::GetLastInputInfo([ref]$lii)) {
    $tickCount = [Win32]::GetTickCount()
    $idleTicks = $tickCount - $lii.dwTime
    $idleSeconds = [Math]::Floor($idleTicks / 1000)
    Write-Output $idleSeconds
}
else {
    Write-Output 0
}
