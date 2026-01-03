<#
.SYNOPSIS
[INPUT]  ：Windows User32 API
[OUTPUT] ：Window ID (ProcessName + Title Hash)
[POS]    ：轻量级窗口标识检测，用于快速判断窗口是否切换
#>
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class Win32 {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@

try {
    $hwnd = [Win32]::GetForegroundWindow()
    if ($hwnd -ne [IntPtr]::Zero) {
        $title = New-Object System.Text.StringBuilder 256
        [void][Win32]::GetWindowText($hwnd, $title, 256)
        
        $processId = 0
        [void][Win32]::GetWindowThreadProcessId($hwnd, [ref]$processId)
        
        if ($processId -ne 0) {
            $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
            if ($process) {
                # 返回进程名和标题的简单哈希，用于快速比较
                $id = "$($process.ProcessName)|$($title.ToString())"
                Write-Output $id
            }
        }
    }
}
catch {
    Write-Output ""
}

