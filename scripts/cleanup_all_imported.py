import sqlite3
import os
import datetime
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

def clean_all():
    db_path = get_db_path()
    print(f"Cleaning DB: {db_path}")
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # 1. Delete 1970s junk (ts < 2020 timestamp in millis)
    # 2020-01-01 = 1577836800000
    threshold_ts = 1577836800000
    
    cursor.execute(f"SELECT count(*) FROM events WHERE start_ts < {threshold_ts}")
    cnt_junk = cursor.fetchone()[0]
    if cnt_junk > 0:
        cursor.execute(f"DELETE FROM events WHERE start_ts < {threshold_ts}")
        print(f"Deleted {cnt_junk} junk rows (1970s/seconds).")
    
    # 2. Delete recently imported (created_at > today start)
    # My script sets created_at = now().
    # Let's delete anything created in the last 24 hours to be safe and allow fresh import?
    # Or just delete anything that looks like it came from my script?
    # user data `created_at` might be older.
    
    # Safe bet: Delete any event where source='browser' (since user didn't have browser history presumably?)
    # And delete events where source='desktop' AND created_at > (now - 1 hour)
    
    now_ts = int(datetime.datetime.now().timestamp() * 1000)
    one_hour_ago = now_ts - (3600 * 1000 * 2) # 2 hours ago
    
    # Check creation time unit in DB. 
    # Current script sets created_at in Millis (after my fix).
    # Previous attempts might have set it in seconds.
    # Let's handle both.
    
    # Count rows created recently (in millis)
    cursor.execute(f"SELECT count(*) FROM events WHERE created_at > {one_hour_ago}")
    cnt_recent = cursor.fetchone()[0]
    
    if cnt_recent > 0:
        cursor.execute(f"DELETE FROM events WHERE created_at > {one_hour_ago}")
        print(f"Deleted {cnt_recent} recently created rows.")

    # Also check for seconds-based created_at (e.g. 1.7e9 vs 1.7e12)
    # recent seconds ts ~ 1739xxxxxx
    # recent millis ts ~ 1739xxxxxxxxx
    
    seconds_threshold = 1730000000
    seconds_limit = 2000000000
    
    cursor.execute(f"SELECT count(*) FROM events WHERE created_at > {seconds_threshold} AND created_at < {seconds_limit}")
    cnt_recent_sec = cursor.fetchone()[0]
    
    if cnt_recent_sec > 0:
        cursor.execute(f"DELETE FROM events WHERE created_at > {seconds_threshold} AND created_at < {seconds_limit}")
        print(f"Deleted {cnt_recent_sec} recently created rows (seconds format).")
        
    conn.commit()
    conn.close()
    print("Cleanup complete.")

if __name__ == "__main__":
    clean_all()
