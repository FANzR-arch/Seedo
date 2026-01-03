$ErrorActionPreference = "SilentlyContinue"

# Define Win32 API
$code = @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public class Win32 {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", SetLastError = true)]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
}
"@

Add-Type -TypeDefinition $code -Language CSharp

$lastHwnd = [IntPtr]::Zero

while ($true) {
    try {
        $hwnd = [Win32]::GetForegroundWindow()

        if ($hwnd -ne $lastHwnd) {
            $lastHwnd = $hwnd

            $pidOut = 0
            [Win32]::GetWindowThreadProcessId($hwnd, [ref]$pidOut) | Out-Null
            $processId = $pidOut

            if ($processId -gt 0) {
                $proc = Get-Process -Id $processId -ErrorAction SilentlyContinue

                if ($proc) {
                    $sb = New-Object System.Text.StringBuilder 256
                    [Win32]::GetWindowText($hwnd, $sb, $sb.Capacity) | Out-Null
                    $title = $sb.ToString()

                    $obj = @{
                        ProcessName = $proc.ProcessName
                        Title = $title
                        Path = $proc.Path
                        Timestamp = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                    }

                    Write-Output (ConvertTo-Json $obj -Compress)
                    # Flush to ensure Node.js receives it immediately
                    [Console]::Out.Flush()
                }
            }
        }
    } catch {
        # Ignore individual errors to keep loop alive
    }
    
    Start-Sleep -Milliseconds 500
}
