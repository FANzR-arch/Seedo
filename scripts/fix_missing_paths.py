
import sqlite3
import os
import shutil
import winreg
from pathlib import Path

APP_IDENTIFIER = "com.seedo.desktop"

def get_db_path():
    home = Path.home()
    possible_paths = [
        home / "AppData" / "Local" / APP_IDENTIFIER / "seedo.db",
        home / "AppData" / "Roaming" / APP_IDENTIFIER / "seedo.db",
        Path("data/seedo.db") 
    ]
    for p in possible_paths:
        if p.exists():
            return p
    return None

def find_app_path_improved(app_name):
    base_name = app_name.lower()
    if not base_name.endswith(".exe"):
        exe_name = f"{app_name}.exe"
    else:
        exe_name = app_name

    # 1. Common System Paths
    system_root = os.environ.get('SystemRoot', 'C:\\Windows')
    candidates = [
        os.path.join(system_root, exe_name),
        os.path.join(system_root, 'System32', exe_name),
        os.path.join(system_root, 'SysWOW64', exe_name),
    ]
    for c in candidates:
        if os.path.exists(c): return c

    # 2. Registry App Paths (Try both with and without .exe)
    names_to_try = [app_name, exe_name]
    sub_keys_templates = [
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{}",
        r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\{}"
    ]
    
    for name in names_to_try:
        for template in sub_keys_templates:
            sub_key = template.format(name)
            for root in [winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER]:
                try:
                    with winreg.OpenKey(root, sub_key) as key:
                        path, _ = winreg.QueryValueEx(key, "")
                        # Registry path might have quotes or args, clean it
                        if path:
                            path = path.strip('"')
                            if os.path.exists(path):
                                return path
                except OSError:
                    pass

    # 3. Common User Apps (VS Code, Chrome, Edge User Install)
    local_app_data = os.environ.get('LOCALAPPDATA', '')
    if local_app_data:
        user_candidates = [
            os.path.join(local_app_data, r"Programs\Microsoft VS Code\Code.exe"),
            os.path.join(local_app_data, r"Google\Chrome\Application\chrome.exe"),
        ]
        if "code" in base_name:
            if os.path.exists(user_candidates[0]): return user_candidates[0]
        if "chrome" in base_name:
            if os.path.exists(user_candidates[1]): return user_candidates[1]

    # 4. Program Files (Edge, Chrome, Firefox)
    pf_candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Mozilla Firefox\firefox.exe",
        r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe",
        r"C:\Program Files\Internet Explorer\iexplore.exe"
    ]
    
    if "msedge" in base_name:
        if os.path.exists(pf_candidates[0]): return pf_candidates[0]
    if "chrome" in base_name:
        if os.path.exists(pf_candidates[1]): return pf_candidates[1]
    if "firefox" in base_name:
        for c in pf_candidates[2:4]: 
             if os.path.exists(c): return c

    # 5. Fallback to shutil.which
    path = shutil.which(exe_name)
    if path: return path
    
    return None

def fix_paths():
    db_path = get_db_path()
    if not db_path:
        print("DB not found")
        return

    print(f"Fixing paths in DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Get distinct apps with missing paths
    cursor.execute("""
        SELECT DISTINCT app_or_domain 
        FROM events 
        WHERE source='desktop' AND (path IS NULL OR path = '')
    """)
    rows = cursor.fetchall()
    print(f"Found {len(rows)} distinct apps with missing paths.")
    
    count_updated = 0
    for row in rows:
        app_name = row[0]
        if not app_name: continue
        
        path = find_app_path_improved(app_name)
        if path:
            print(f"Resolved: {app_name} -> {path}")
            cursor.execute("""
                UPDATE events 
                SET path = ? 
                WHERE app_or_domain = ? AND source='desktop' AND (path IS NULL OR path = '')
            """, (path, app_name))
            count_updated += 1
        else:
            # print(f"Could not resolve: {app_name}")
            pass
            
    conn.commit()
    print(f"Updated paths for {count_updated} apps.")
    conn.close()

if __name__ == "__main__":
    fix_paths()
