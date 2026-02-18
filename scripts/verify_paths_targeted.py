import sqlite3
import os
from pathlib import Path

APP_IDENTIFIER = "com.seedo.desktop"

def get_db_path():
    home = Path.home()
    possible_paths = [
        home / "AppData" / "Roaming" / APP_IDENTIFIER / "seedo.db",
        home / "AppData" / "Local" / APP_IDENTIFIER / "seedo.db",
        Path("data/seedo.db") 
    ]
    for p in possible_paths:
        if p.exists():
            return p
    return None

def check():
    db_path = get_db_path()
    print(f"Checking DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    apps_to_check = ['WeChat%', 'Weixin%', 'QQ%', 'Antigravity%', 'msedge%', 'Code%']
    
    print("\n--- Checking Specific Apps for Paths ---")
    for app in apps_to_check:
        cursor.execute(f"SELECT app_or_domain, path, title FROM events WHERE app_or_domain LIKE ? AND source='desktop' LIMIT 3", (app,))
        rows = cursor.fetchall()
        if rows:
            for r in rows:
                print(f"Found {app}: {r}")
        else:
            print(f"No events found for {app}")

    conn.close()

if __name__ == "__main__":
    check()
