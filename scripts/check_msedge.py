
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
    
    print("Checking msedge...")
    cursor.execute("SELECT count(*), path FROM events WHERE app_or_domain='msedge' GROUP BY path")
    rows = cursor.fetchall()
    for r in rows:
        print(f"Count: {r[0]}, Path: {r[1]}")
        
    print("Checking explorer.exe...")
    cursor.execute("SELECT count(*), path FROM events WHERE app_or_domain='explorer.exe' GROUP BY path")
    rows = cursor.fetchall()
    for r in rows:
        print(f"Count: {r[0]}, Path: {r[1]}")

    conn.close()

if __name__ == "__main__":
    check()
