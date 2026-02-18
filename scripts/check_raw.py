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
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    print("--- RAW Timestamp Check ---")
    cursor.execute("SELECT start_ts, source, app_or_domain FROM events WHERE source='desktop' LIMIT 5")
    for r in cursor.fetchall():
        print(r)
        
    print("--- XLSX Check ---")
    cursor.execute("SELECT start_ts, source, app_or_domain FROM events WHERE source='browser' LIMIT 5")
    for r in cursor.fetchall():
        print(r)
    conn.close()

if __name__ == "__main__":
    check()
