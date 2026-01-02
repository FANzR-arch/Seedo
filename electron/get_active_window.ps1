<#
.SYNOPSIS
[INPUT]  ：Windows User32 API
[OUTPUT] ：Clean JSON { ProcessName, Title }
[POS]    ：数据采集探针，由 tracker.js 调用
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
        [void][Win32]::GetWindowText($hwnd, $title, 256)  # 抑制返回值
        
        $processId = 0
        [void][Win32]::GetWindowThreadProcessId($hwnd, [ref]$processId)  # 抑制返回值
        
        if ($processId -ne 0) {
            $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
            if ($process) {
                $path = ""
                try { $path = $process.MainModule.FileName } catch {}
                
                $result = @{
                    Title       = $title.ToString()
                    ProcessName = $process.ProcessName
                    Path        = $path
                }
                $result | ConvertTo-Json
            }
        }
    }
}
catch {
    # 静默处理异常
}
