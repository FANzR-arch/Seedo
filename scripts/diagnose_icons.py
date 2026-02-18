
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

def diagnose():
    db_path = get_db_path()
    if not db_path:
        print("DB not found")
        return

    print(f"Diagnosing DB at {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # 1. Total Desktop Events
    cursor.execute("SELECT count(*) FROM events WHERE source='desktop'")
    total = cursor.fetchone()[0]
    
    # 2. Events with Path
    cursor.execute("SELECT count(*) FROM events WHERE source='desktop' AND path IS NOT NULL AND path != ''")
    with_path = cursor.fetchone()[0]
    
    print(f"Total Desktop Events: {total}")
    print(f"Events with Path: {with_path} ({with_path/total*100:.1f}%)")
    
    # 3. Top Apps MISSING Path
    print("\n--- Top Apps MISSING Path (Top 20) ---")
    cursor.execute("""
        SELECT app_or_domain, count(*) as c 
        FROM events 
        WHERE source='desktop' AND (path IS NULL OR path = '')
        GROUP BY app_or_domain
        ORDER BY c DESC
        LIMIT 20
    """)
    rows = cursor.fetchall()
    if not rows:
        print("None! All apps have paths?")
    for r in rows:
        print(f"{r[0]}: {r[1]}")
        
    # 4. Top Apps WITH Path (Sample)
    print("\n--- Sample Apps WITH Path ---")
    cursor.execute("""
        SELECT app_or_domain, path, count(*) as c 
        FROM events 
        WHERE source='desktop' AND path IS NOT NULL AND path != ''
        GROUP BY app_or_domain
        ORDER BY c DESC
        LIMIT 10
    """)
    rows = cursor.fetchall()
    for r in rows:
        print(f"{r[0]}: {r[1]}")

    conn.close()

if __name__ == "__main__":
    diagnose()
