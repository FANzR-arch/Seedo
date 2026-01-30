use rusqlite::Connection;
use std::env;

fn main() {
    let appdata = env::var("APPDATA").unwrap();
    let db_path = format!("{}\\com.seedo.desktop\\seedo.db", appdata);
    
    println!("Opening database: {}", db_path);
    
    let conn = Connection::open(&db_path).unwrap();
    
    println!("\n=== Latest 10 Events ===");
    let mut stmt = conn.prepare(
        "SELECT app_or_domain, title, url, path, start_ts 
         FROM events 
         WHERE source='desktop' 
         ORDER BY start_ts DESC 
         LIMIT 10"
    ).unwrap();
    
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, Option<String>>(2)?,
            row.get::<_, Option<String>>(3)?,
            row.get::<_, i64>(4)?
        ))
    }).unwrap();
    
    for (i, row) in rows.enumerate() {
        if let Ok((app, title, url, path, ts)) = row {
            println!("\n[{}]", i + 1);
            println!("  App: {}", app);
            println!("  Title: {}", title);
            println!("  URL: {:?}", url);
            println!("  Path: {:?}", path);
            println!("  Time: {}", ts);
        }
    }
}
