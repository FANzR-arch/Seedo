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

def clean():
    db_path = get_db_path()
    print(f"Cleaning DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Threshold: 1e12 (2001-09-09)
    threshold = 1000000000000
    
    cursor.execute(f"SELECT count(*) FROM events WHERE start_ts < {threshold}")
    count = cursor.fetchone()[0]
    print(f"Found {count} bad rows (timestamps < {threshold})")
    
    if count > 0:
        cursor.execute(f"DELETE FROM events WHERE start_ts < {threshold}")
        conn.commit()
        print("Deleted bad rows.")
    else:
        print("No bad rows found.")
        
    conn.close()

if __name__ == "__main__":
    clean()
