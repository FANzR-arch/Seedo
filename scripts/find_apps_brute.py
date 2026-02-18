import os
import concurrent.futures

def find_file_in_dir(root_dir, target_names):
    found = {}
    print(f"Scanning {root_dir}...")
    try:
        for root, dirs, files in os.walk(root_dir):
            for name in files:
                if name in target_names:
                    full_path = os.path.join(root, name)
                    print(f"FOUND: {name} -> {full_path}")
                    found[name] = full_path
                    # optimization: if found all, stop? NO, continue to find best match?
                    # actually just return first match for now to speed up
            
            # Optimization: Skip Windows, ProgramData, etc if scanning root
            if "Windows" in dirs:
                dirs.remove("Windows")
    except Exception as e:
        pass
    return found

def main():
    targets = ["WeChat.exe", "QQ.exe", "Antigravity.exe", "Obsidian.exe"]
    search_roots = [
        os.environ.get("ProgramFiles"),
        os.environ.get("ProgramFiles(x86)"),
        r"D:\Program Files",
        r"D:\Program Files (x86)",
        r"D:\Software",
        r"C:\Software"
    ]
    
    # Filter existing roots
    search_roots = [d for d in search_roots if d and os.path.exists(d)]
    
    print(f"Searching for {targets} in {search_roots}")
    
    with concurrent.futures.ThreadPoolExecutor() as executor:
        futures = {executor.submit(find_file_in_dir, root, targets): root for root in search_roots}
        for future in concurrent.futures.as_completed(futures):
            res = future.result()
            print(f"Result from {futures[future]}: {res}")

if __name__ == "__main__":
    main()
