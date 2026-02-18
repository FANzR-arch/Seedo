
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

def find_wechat_path():
    # Found via DB check: D:\Program Files\Tencent\Weixin\Weixin.exe
    known_path = r"D:\Program Files\Tencent\Weixin\Weixin.exe"
    if os.path.exists(known_path):
        return known_path

    candidates = [
        r"D:\Program Files\Tencent\WeChat\WeChat.exe",
        r"C:\Program Files (x86)\Tencent\WeChat\WeChat.exe",
        r"C:\Program Files\Tencent\WeChat\WeChat.exe",
        r"D:\Program Files (x86)\Tencent\WeChat\WeChat.exe"
    ]
    for c in candidates:
        if os.path.exists(c): return c
        
    # Try registry
    try:
        key_path = r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\WeChat"
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, key_path) as key:
            install_loc, _ = winreg.QueryValueEx(key, "InstallLocation")
            if install_loc:
                exe_path = os.path.join(install_loc, "WeChat.exe")
                if os.path.exists(exe_path): return exe_path
    except:
        pass
        
    # Ask user for input or assume a standard one if found via 'where'
    path = shutil.which("WeChat.exe")
    if path: return path

    return None

def fix():
    db_path = get_db_path()
    if not db_path:
        print("DB not found")
        return

    print(f"Fixing DB at {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # 1. Fix Weixin Path
    # 'Weixin' in DB likely comes from import. It should map to WeChat.exe path.
    wechat_path = find_wechat_path()
    if wechat_path:
        print(f"Found WeChat Path: {wechat_path}")
        
        # Debug: Check target rows
        cursor.execute("SELECT app_or_domain, path FROM events WHERE app_or_domain LIKE 'Weixin%' AND (path IS NULL OR path = '')")
        targets = cursor.fetchall()
        print(f"Target rows to fix: {len(targets)}")
        for t in targets[:3]:
            print(f" - {t}")
            
        # Fix
        cursor.execute("UPDATE events SET path = ? WHERE app_or_domain LIKE 'Weixin%' AND (path IS NULL OR path = '')", (wechat_path,))
        print(f"Updated Weixin path. Rows affected: {cursor.rowcount}")
        
        # Also fix 'WeChat' if missing path
        cursor.execute("UPDATE events SET path = ? WHERE app_or_domain LIKE 'WeChat%' AND (path IS NULL OR path = '')", (wechat_path,))
        print(f"Updated WeChat path. Rows affected: {cursor.rowcount}")

    else:
        print("Could not find WeChat path on system.")

    # 2. Merge Duplicates (Name.exe -> Name)
    # Find all apps that end with .exe
    cursor.execute("SELECT DISTINCT app_or_domain FROM events WHERE source='desktop' AND app_or_domain LIKE '%.exe'")
    rows = cursor.fetchall()
    
    merged_count = 0
    for r in rows:
        name_exe = r[0]
        name_base = name_exe[:-4] # Remove .exe
        
        # Only merge if base name is reasonable (not empty)
        if len(name_base) > 1:
            # Update all events: source='desktop' AND app_or_domain='Name.exe' -> 'Name'
            # Note: We must ensure 'Name' also gets the path if 'Name.exe' had one
            
            # 2a. Get path from .exe record if base record has none
            cursor.execute("SELECT MAX(path) FROM events WHERE app_or_domain = ? AND source='desktop'", (name_exe,))
            path_exe = cursor.fetchone()[0]
            
            if path_exe:
                 # Update base records that are missing path
                 cursor.execute("UPDATE events SET path = ? WHERE app_or_domain = ? AND source='desktop' AND (path IS NULL OR path = '')", (path_exe, name_base))
            
            # 2b. Rename .exe events to base name
            cursor.execute("UPDATE events SET app_or_domain = ? WHERE app_or_domain = ? AND source='desktop'", (name_base, name_exe))
            merged_count += 1
            # print(f"Merged {name_exe} -> {name_base}")
            
    print(f"Merged {merged_count} .exe applications to their base names.")
    
    conn.commit()
    conn.close()

if __name__ == "__main__":
    fix()
