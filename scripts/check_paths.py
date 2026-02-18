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
    
    print("--- Recent Events (Likely Valid/Native) ---")
    # Get events from last 2 hours (assuming user has used app recently)
    # or just get events where path IS NOT NULL
    
    cursor.execute("SELECT app_or_domain, path, title FROM events WHERE source='desktop' AND path IS NOT NULL AND path != '' LIMIT 5")
    rows = cursor.fetchall()
    if rows:
        for r in rows:
            print(r)
    else:
        print("No events with path found.")
        
    print("\n--- Imported Events (Missing Path?) ---")
    cursor.execute("SELECT app_or_domain, path, title FROM events WHERE source='desktop' AND (path IS NULL OR path = '') LIMIT 5")
    rows = cursor.fetchall()
    for r in rows:
        print(r)
        
    conn.close()

if __name__ == "__main__":
    check()
