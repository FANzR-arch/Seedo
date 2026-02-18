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
    
    print("\n--- Event Count ---")
    cursor.execute("SELECT count(*) FROM events")
    print(f"Total events: {cursor.fetchone()[0]}")
    
    cursor.execute("SELECT count(*) FROM events WHERE source='desktop'")
    print(f"Desktop events: {cursor.fetchone()[0]}")
    
    cursor.execute("SELECT app_or_domain, path FROM events WHERE source='desktop' AND path IS NOT NULL LIMIT 5")
    rows = cursor.fetchall()
    print("\n--- Sample Desktop Events with Path ---")
    for r in rows:
        print(r)

    conn.close()

if __name__ == "__main__":
    check()
