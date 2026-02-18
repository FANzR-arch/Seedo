import os
import shutil
import sqlite3
import csv
import datetime
import glob
from pathlib import Path
from urllib.parse import urlparse
import sys

# Try to import openpyxl
try:
    from openpyxl import load_workbook
except ImportError:
    print("Error: openpyxl module not found. Please install it using 'pip install openpyxl'")
    sys.exit(1)

# Configuration
CSV_PATH = r"C:\Users\Van Phoil\Desktop\新建文件夹 (2)\Tai数据(2025年02月-2026年02月)-时段.csv"
XLSX_PATH = r"C:\Users\Van Phoil\Desktop\新建文件夹 (2)\Tai网页统计数据(2025年02月-2026年02月).xlsx"
APP_IDENTIFIER = "com.seedo.desktop"

def get_db_path():
    # Try typical locations for Tauri AppData
    home = Path.home()
    
    # Common paths on Windows
    possible_paths = [
        home / "AppData" / "Local" / APP_IDENTIFIER / "seedo.db",
        home / "AppData" / "Roaming" / APP_IDENTIFIER / "seedo.db",
        # Dev path check
        Path("data/seedo.db") 
    ]
    
    for p in possible_paths:
        if p.exists():
            return p
    
    print("Could not find seedo.db automatically.")
    print("Checked paths:")
    for p in possible_paths:
        print(f" - {p}")
    
    # Fallback: ask user or exit? For now, exit.
    return None

def backup_db(db_path):
    backup_path = db_path.with_name("seedo.db.bak")
    print(f"Backing up database to {backup_path}...")
    shutil.copy2(db_path, backup_path)
    print("Backup complete.")

def parse_time(time_str):
    # Format from CSV: 02/03/2025 14:00:00 (MM/DD/YYYY HH:MM:SS)
    try:
        dt = datetime.datetime.strptime(time_str, "%m/%d/%Y %H:%M:%S")
        ts = int(dt.timestamp() * 1000)
        if ts < 1700000000000: # Simple sanity check for 2023+
             print(f"DEBUG: LOW TIMESTAMP DETECTED for {time_str}: {ts}")
        return ts
    except ValueError:
        return None

import winreg

def find_app_path(app_name):
    # 0. Pre-process name (handle .exe)
    base_name = app_name.lower()
    if not base_name.endswith(".exe"):
        exe_name = f"{app_name}.exe"
    else:
        exe_name = app_name

    # 1. Common System Paths (Fastest)
    system_root = os.environ.get('SystemRoot', 'C:\\Windows')
    candidates = [
        os.path.join(system_root, exe_name),
        os.path.join(system_root, 'System32', exe_name),
        os.path.join(system_root, 'SysWOW64', exe_name),
    ]
    for c in candidates:
        if os.path.exists(c): return c

    # 2. Registry App Paths
    # Try both original name and with .exe
    names_to_try = [app_name, exe_name] if app_name != exe_name else [app_name]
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
                        if path:
                            path = path.strip('"') # Remove quotes
                            if os.path.exists(path):
                                return path
                except OSError:
                    pass

    # 3. Hardcoded / Heuristic Paths
    # WeChat
    if "wechat" in base_name or "weixin" in base_name:
        candidates = [
            r"D:\Program Files\Tencent\Weixin\Weixin.exe", # User specific
            r"D:\Program Files\Tencent\WeChat\WeChat.exe",
            r"C:\Program Files (x86)\Tencent\WeChat\WeChat.exe"
        ]
        for c in candidates:
            if os.path.exists(c): return c
            
    # QQ
    if "qq" in base_name:
         candidates = [
            r"D:\Program Files\Tencent\QQNT\QQ.exe",
            r"C:\Program Files\Tencent\QQNT\QQ.exe"
        ]
         for c in candidates:
            if os.path.exists(c): return c
            
    # Dev App
    if "antigravity" in base_name:
        dev_path = r"d:\00_Formula\03_Coding\20260110_Seedo_v2\apps\desktop\src-tauri\target\debug\Antigravity.exe"
        if os.path.exists(dev_path): return dev_path

    # Local App Data (VS Code, Chrome User)
    local_app_data = os.environ.get('LOCALAPPDATA', '')
    if local_app_data:
        user_candidates = [
            os.path.join(local_app_data, r"Programs\Microsoft VS Code\Code.exe"),
            os.path.join(local_app_data, r"Google\Chrome\Application\chrome.exe"),
        ]
        if "code" in base_name and os.path.exists(user_candidates[0]): return user_candidates[0]
        if "chrome" in base_name and os.path.exists(user_candidates[1]): return user_candidates[1]

    # Program Files (Edge, Chrome, Firefox)
    pf_candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files\Mozilla Firefox\firefox.exe",
        r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe"
    ]
    if "msedge" in base_name and os.path.exists(pf_candidates[0]): return pf_candidates[0]
    if "chrome" in base_name and os.path.exists(pf_candidates[1]): return pf_candidates[1]
    if "firefox" in base_name:
        for c in pf_candidates[2:4]: 
             if os.path.exists(c): return c

    # 4. Try shutil.which (Last resort, check PATH)
    path = shutil.which(exe_name)
    if path: return path
    
    return None

def import_csv(conn, csv_path):
    print(f"Importing CSV: {csv_path}")
    if not os.path.exists(csv_path):
        print("CSV Path does not exist!")
        return

    cursor = conn.cursor()
    
    success_count = 0
    skip_count = 0
    
    try:
        with open(csv_path, 'r', encoding='utf-8-sig') as f: # utf-8-sig to handle BOM
            reader = csv.DictReader(f)
            row_count = 0
            for row in reader:
                row_count += 1
                if row_count < 5:
                    print(f"CSV Row {row_count}: {row}")
                
                # Columns: 时段,应用,描述,时长,分类
                time_str = row.get('时段')
                app_name = row.get('应用')
                title = row.get('描述')
                duration_str = row.get('时长') # seconds
                category = row.get('分类')
                
                if not time_str or not app_name:
                    print(f"Skipping row {row_count}: Missing time or app")
                    continue
                    
                # Normalize App Name (Remove .exe)
                if app_name.lower().endswith('.exe'):
                    app_name = app_name[:-4]

                start_ts = parse_time(time_str)
                if start_ts is None:
                    print(f"Skipping row {row_count}: invalid time: {time_str}")
                    skip_count += 1
                    continue
                    
                try:
                    duration = int(duration_str)
                except (ValueError, TypeError):
                    duration = 0
                
                end_ts = start_ts + duration * 1000 # Convert duration to millis
                
                # Resolve Path for Icon
                app_path = find_app_path(app_name)
                
                if row_count < 5:
                     print(f"DEBUG: Resolved {app_name} -> {app_path}")

                # 1. Handle Category Logic
                if category and category not in ['未知', 'Unclassified', 'None', '', 'Unknown']:
                     # Sync category to categories table
                    cursor.execute(
                        "INSERT OR IGNORE INTO categories (id, name, color, icon_type, icon_value) VALUES (?, ?, ?, 'emoji', '📦')",
                        (category, category, "#888888") # Default gray
                    )
                    
                    # Sync category rule
                    cursor.execute(
                        "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) VALUES (?, ?, 1) ON CONFLICT(app_or_domain) DO UPDATE SET category_id=excluded.category_id",
                        (app_name, category)
                    )

                if row_count < 5:
                    print(f"DEBUG: start_ts for row {row_count}: {start_ts}")

                # 2. Insert Event
                cursor.execute(
                    """
                    INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, path, is_redacted, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    ('desktop', start_ts, end_ts, app_name, title, app_path, 0, int(datetime.datetime.now().timestamp() * 1000))
                )
                success_count += 1
                if success_count % 1000 == 0:
                     print(f"CSV Imported {success_count} rows...")
                     
        conn.commit()
    except Exception as e:
        print(f"CSV Import Error: {e}")
        
    print(f"CSV Import: {success_count} success, {skip_count} skipped.")

def import_xlsx(conn, xlsx_path):
    print(f"Importing XLSX: {xlsx_path}")
    cursor = conn.cursor()
    
    try:
        wb = load_workbook(xlsx_path) # Remove read_only=True to ensure dimensions are read
    except Exception as e:
        print(f"Error loading workbook: {e}")
        return

    success_count = 0
    fail_count = 0
    
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        print(f"Processing sheet: {sheet_name}. Max row: {ws.max_row}")
        
        row_idx = 0
        for row in ws.iter_rows(min_row=2, values_only=True):
            row_idx += 1
            if row_idx < 5:
                print(f"XLSX Row {row_idx}: {row}")
                
            if not row or row[0] is None:
                continue
                
            # Heuristic mapping
            ts_val = row[0]
            start_ts = None
            
            if isinstance(ts_val, datetime.datetime):
                start_ts = int(ts_val.timestamp() * 1000)
            elif isinstance(ts_val, str):
                start_ts = parse_time(ts_val)
            
            if start_ts is None:
                print(f"Skipping row {row_idx}: No start_ts from {ts_val} (Type: {type(ts_val)})")
                fail_count += 1
                continue
            
            # 0:Time, 1:Title, 2:URL, 3:Duration
            title = row[1] if len(row) > 1 else "Unknown"
            url = row[2] if len(row) > 2 else ""
            duration = row[3] if len(row) > 3 else 0
            
            app_or_domain = ""
            if url:
                try:
                    parsed = urlparse(url)
                    app_or_domain = parsed.netloc
                except:
                    app_or_domain = "Unknown"
            else:
                # If no URL, maybe title is useful, but we need app_or_domain for schema
                app_or_domain = "Browser"

            if not app_or_domain:
                 app_or_domain = "Browser"

            try:
                duration_int = int(duration) if duration else 0
            except:
                duration_int = 0
                
            end_ts = start_ts + duration_int * 1000 # Convert duration to millis
            
            try:
                cursor.execute(
                    """
                    INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, is_redacted, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    ('web', start_ts, end_ts, app_or_domain, title, url, 0, int(datetime.datetime.now().timestamp() * 1000))
                )
                success_count += 1
                if success_count % 1000 == 0:
                     print(f"XLSX Imported {success_count} rows...")
            except Exception as e:
                print(f"Insert Error at row {row_idx}: {e}")
                fail_count += 1

    conn.commit()
    print(f"XLSX Import: {success_count} success, {fail_count} failed.")

def main():
    print("--- Seedo History Import Tool ---")
    
    # 1. Find DB
    db_path = get_db_path()
    if not db_path:
        print("Error: Database not found.")
        return
    print(f"Target Database: {db_path}")
    
    # 2. Backup
    backup_db(db_path)
    
    # 3. Connect
    conn = sqlite3.connect(db_path)
    
    # 4. Import CSV
    if os.path.exists(CSV_PATH):
        import_csv(conn, CSV_PATH)
    else:
        print(f"CSV file not found: {CSV_PATH}")
        
    # 5. Import XLSX
    if os.path.exists(XLSX_PATH):
        import_xlsx(conn, XLSX_PATH)
    else:
        print(f"XLSX file not found: {XLSX_PATH}")
        
    conn.close()
    print("Done.")

if __name__ == "__main__":
    main()
