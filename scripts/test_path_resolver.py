import winreg
import os
import shutil

def find_app_path(app_name):
    # 1. Try App Paths in Registry (HKLM and HKCU)
    # Registry path: SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\app_name
    
    sub_keys = [
        f"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{app_name}",
        f"SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{app_name}" # 32-bit on 64-bit
    ]

    for root in [winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER]:
        for sub_key in sub_keys:
            try:
                with winreg.OpenKey(root, sub_key) as key:
                    path, _ = winreg.QueryValueEx(key, "")
                    if path and os.path.exists(path):
                        return path
            except OSError:
                pass

    # 2. Try Uninstall Keys (Scan for DisplayName or InstallLocation)
    uninstall_keys = [
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
    ]
    
    for root in [winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER]:
        for sub_key_path in uninstall_keys:
            try:
                # Add access rights
                with winreg.OpenKey(root, sub_key_path, 0, winreg.KEY_READ) as key:
                    for i in range(0, winreg.QueryInfoKey(key)[0]):
                        try:
                            skey_name = winreg.EnumKey(key, i)
                            with winreg.OpenKey(key, skey_name) as skey:
                                try:
                                    display_name = winreg.QueryValueEx(skey, "DisplayName")[0]
                                    # print(f"DEBUG: Found app {display_name}") # Too noisy
                                    
                                    base_name = app_name.lower().replace(".exe", "")
                                    
                                    # Check exact match or containment
                                    if base_name == display_name.lower() or base_name in display_name.lower().split():
                                         # Try to get InstallLocation
                                         try:
                                             install_loc = winreg.QueryValueEx(skey, "InstallLocation")[0]
                                             if install_loc:
                                                 p = os.path.join(install_loc, app_name)
                                                 if os.path.exists(p):
                                                     return p
                                                 # Try adding .exe if missing
                                                 if os.path.exists(os.path.join(install_loc, base_name + ".exe")):
                                                     return os.path.join(install_loc, base_name + ".exe")
                                         except:
                                             pass
                                         
                                         # Try to get DisplayIcon
                                         try:
                                             display_icon = winreg.QueryValueEx(skey, "DisplayIcon")[0]
                                             if display_icon:
                                                 # Icon path might have quotes or index
                                                 clean_icon = display_icon.split(',')[0].strip('"')
                                                 if clean_icon.lower().endswith(".exe") and os.path.exists(clean_icon):
                                                     return clean_icon
                                         except:
                                             pass
                                         
                                except OSError:
                                    pass
                        except OSError:
                            pass
            except OSError:
                pass
    
    # 3. Common Directories Heuristic
    # Most user apps are in:
    # - C:\Program Files
    # - C:\Program Files (x86)
    # - %LOCALAPPDATA%\Programs (e.g. VS Code, Obsidian)
    
    common_dirs = [
        os.environ.get("ProgramFiles"),
        os.environ.get("ProgramFiles(x86)"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs"),
        r"D:\Program Files", # User specific
        r"D:\Program Files (x86)"
    ]
    
    # Clean app name (remove .exe)
    base_name = app_name.lower().replace(".exe", "")
    
    for d in common_dirs:
        if not d or not os.path.exists(d):
            continue
            
        # Look for folder matching base_name
        # e.g. "WeChat" in "C:\Program Files (x86)\Tencent\WeChat" -> hard.
        # "Obsidian" in "...\Obsidian"
        
        # Simple scan: Check if d/base_name/app_name exists
        # e.g. .../Obsidian/Obsidian.exe
        p1 = os.path.join(d, base_name, app_name)
        if os.path.exists(p1):
            return p1
            
        # Recursive scan depth 2?
        # e.g. Tencent/WeChat/WeChat.exe
        try:
             for root, dirs, files in os.walk(d):
                 # Don't go too deep
                 if root.count(os.sep) - d.count(os.sep) > 2:
                     continue
                 
                 if app_name in files:
                     return os.path.join(root, app_name)
        except:
            pass

    # 4. Specific Heuristics for common Chinese apps
    # Tencent often installs in C:\Program Files (x86)\Tencent\WeChat\WeChat.exe
    if "wechat" in base_name or "weixin" in base_name:
        candidates = [
            r"C:\Program Files (x86)\Tencent\WeChat\WeChat.exe",
            r"D:\Program Files (x86)\Tencent\WeChat\WeChat.exe",
            r"D:\Program Files\Tencent\WeChat\WeChat.exe"
        ]
        for c in candidates:
            if os.path.exists(c):
                return c

    if "qq" in base_name:
        candidates = [
            r"C:\Program Files (x86)\Tencent\QQ\Bin\QQ.exe",
            r"D:\Program Files (x86)\Tencent\QQ\Bin\QQ.exe",
            r"D:\Program Files\Tencent\QQ\Bin\QQ.exe"
        ]
        for c in candidates:
            if os.path.exists(c):
                return c

    # 5. Start Menu Shortcuts?
    # Scanning start menu lnk files is powerful but requires win32com or parsing LNK
    # Let's skip complexity for now unless needed.

    # 4. Try shutil.which (PATH)
    path = shutil.which(app_name)
    if path:
        return path
        
    return None

def main():
    test_apps = [
        "msedge.exe",
        "chrome.exe",
        "WeChat.exe",
        "Weixin.exe",
        "QQ.exe",
        "Obsidian.exe",
        "Code.exe",
        "explorer.exe",
        "Antigravity.exe" # Likely not in registry
    ]
    
    print("--- Testing App Path Resolution ---")
    for app in test_apps:
        found = find_app_path(app)
        print(f"{app}: {found}")

if __name__ == "__main__":
    main()
