import sqlite3
import os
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

def verify():
    db_path = get_db_path()
    if not db_path:
        print("DB not found")
        return

    print(f"Verifying DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Count by source
    cursor.execute("SELECT source, COUNT(*) FROM events GROUP BY source")
    rows = cursor.fetchall()
    
    print("--- Event Counts by Source ---")
    total = 0
    for source, count in rows:
        print(f"{source}: {count}")
        total += count
    print(f"Total Events: {total}")
    
    # Check recent
    print("\n--- Recent Imported Events (Browser) - OLDEST ---")
    cursor.execute("SELECT datetime(start_ts / 1000, 'unixepoch', 'localtime'), (end_ts - start_ts) / 1000 AS duration_s, title FROM events WHERE source='browser' ORDER BY start_ts ASC LIMIT 5")
    for r in cursor.fetchall():
        print(r)

    print("\n--- Recent Imported Events (Desktop) - OLDEST ---")
    cursor.execute("SELECT datetime(start_ts / 1000, 'unixepoch', 'localtime'), (end_ts - start_ts) / 1000 AS duration_s, app_or_domain, title FROM events WHERE source='desktop' ORDER BY start_ts ASC LIMIT 5")
    for r in cursor.fetchall():
        print(r)

    conn.close()

if __name__ == "__main__":
    verify()
