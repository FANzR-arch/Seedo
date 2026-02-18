
import sqlite3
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

def check():
    db_path = get_db_path()
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    print("Checking for ANY WeChat/Weixin path in DB...")
    cursor.execute("""
        SELECT app_or_domain, path, count(*) 
        FROM events 
        WHERE (app_or_domain LIKE 'WeChat%' OR app_or_domain LIKE 'Weixin%')
          AND path IS NOT NULL AND path != ''
        GROUP BY app_or_domain, path
    """)
    rows = cursor.fetchall()
    if rows:
        for r in rows:
            print(f"Found: {r}")
    else:
        print("No valid paths found for WeChat/Weixin in DB.")

    conn.close()

if __name__ == "__main__":
    check()
