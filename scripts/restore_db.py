
import shutil
import os
from pathlib import Path

APP_IDENTIFIER = "com.seedo.desktop"

def get_db_path():
    home = Path.home()
    possible_paths = [
        home / "AppData" / "Roaming" / APP_IDENTIFIER / "seedo.db",
        home / "AppData" / "Local" / APP_IDENTIFIER / "seedo.db",
    ]
    for p in possible_paths:
        if p.exists():
            return p
    return None

def restore():
    db_path = get_db_path()
    if not db_path:
        print("DB not found")
        return
        
    bak_path = db_path.with_name("seedo.db.bak")
    if not bak_path.exists():
        print(f"Backup not found: {bak_path}")
        return
        
    print(f"Restoring {bak_path} to {db_path}...")
    try:
        # Close any open connections? The script is standalone.
        shutil.copy2(bak_path, db_path)
        print("Restore complete.")
    except Exception as e:
        print(f"Restore failed: {e}")

if __name__ == "__main__":
    restore()
