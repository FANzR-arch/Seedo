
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
    print(f"Checking DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    print("\n--- Checking Antigravity Duplicates ---")
    cursor.execute("SELECT app_or_domain, path, count(*) FROM events WHERE app_or_domain LIKE 'antigravity%' GROUP BY app_or_domain, path")
    rows = cursor.fetchall()
    for r in rows:
        print(r)

    print("\n--- Checking Weixin/WeChat ---")
    cursor.execute("SELECT app_or_domain, path, count(*) FROM events WHERE app_or_domain LIKE 'weixin%' OR app_or_domain LIKE 'WeChat%' GROUP BY app_or_domain, path")
    rows = cursor.fetchall()
    for r in rows:
        print(r)

    print("\n--- Checking General .exe Duplicates (Top 10) ---")
    # Find names that exist with and without .exe
    cursor.execute("""
        SELECT REPLACE(app_or_domain, '.exe', '') as base, count(DISTINCT app_or_domain) as variants
        FROM events 
        WHERE source='desktop'
        GROUP BY base
        HAVING variants > 1
        LIMIT 10
    """)
    rows = cursor.fetchall()
    for r in rows:
        print(f"Potential Duplicate: {r[0]} (Variants: {r[1]})")
        
    conn.close()

if __name__ == "__main__":
    check()
