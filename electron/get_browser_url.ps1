<#
.SYNOPSIS
[INPUT]  ：Process Name (chrome/msedge)
[OUTPUT] ：Current URL or Domain
[POS]    ：网站追踪探针，通过 UIAutomation 获取浏览器当前 URL
#>
param(
    [string]$ProcessName
)

try {
    Add-Type -AssemblyName UIAutomationClient
    Add-Type -AssemblyName UIAutomationTypes
    
    # 获取前台窗口
    Add-Type @"
    using System;
    using System.Runtime.InteropServices;
    public class Win32 {
        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();
    }
"@
    
    $hwnd = [Win32]::GetForegroundWindow()
    if ($hwnd -eq [IntPtr]::Zero) {
        Write-Output ""
        exit
    }
    
    $element = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    if ($null -eq $element) {
        Write-Output ""
        exit
    }
    
    # 验证是否为浏览器窗口
    $processName = $element.Current.ProcessId
    $proc = Get-Process -Id $processName -ErrorAction SilentlyContinue
    if ($null -eq $proc -or ($proc.ProcessName -ne $ProcessName)) {
        Write-Output ""
        exit
    }
    
    # 查找地址栏（Edit 控件，Name 可能包含 "地址" 或 "Address"）
    $condition = New-Object System.Windows.Automation.AndCondition(
        (New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
            [System.Windows.Automation.ControlType]::Edit
        )),
        (New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::NameProperty,
            "*地址*"
        ))
    )
    
    $addressBar = $element.FindFirst(
        [System.Windows.Automation.TreeScope]::Descendants,
        $condition
    )
    
    if ($null -eq $addressBar) {
        # 尝试查找所有 Edit 控件，找到包含 URL 的
        $allEdits = $element.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            (New-Object System.Windows.Automation.PropertyCondition(
                [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
                [System.Windows.Automation.ControlType]::Edit
            ))
        )
        
        foreach ($edit in $allEdits) {
            try {
                $valuePattern = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
                if ($null -ne $valuePattern) {
                    $value = $valuePattern.Current.Value
                    if ($value -match '^https?://') {
                        try {
                            $uri = [System.Uri]$value
                            $domain = $uri.Host
                            Write-Output $domain
                            exit
                        } catch {
                            Write-Output $value
                            exit
                        }
                    }
                }
            } catch {
                continue
            }
        }
    } else {
        try {
            $valuePattern = $addressBar.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
            if ($null -ne $valuePattern) {
                $url = $valuePattern.Current.Value
                if ($url) {
                    try {
                        $uri = [System.Uri]$url
                        $domain = $uri.Host
                        Write-Output $domain
                    } catch {
                        Write-Output $url
                    }
                    exit
                }
            }
        } catch {
            # Ignore
        }
    }
    
    Write-Output ""
} catch {
    Write-Output ""
}

