use frameshift_command_core::{db::Database, journal};
fn main() {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    if args.len() != 2 {
        eprintln!("Usage: audit_import <read-only journal directory> <new SQLite database path>");
        std::process::exit(2);
    }
    let db_path = std::path::Path::new(&args[1]);
    if db_path.exists() {
        eprintln!("Use a new database path; existing data is preserved.");
        std::process::exit(2);
    }
    let mut db = Database::open(db_path).expect("Database initialization failed");
    let imported =
        journal::scan(&mut db, std::path::Path::new(&args[0]), true).expect("Import failed");
    let second =
        journal::scan(&mut db, std::path::Path::new(&args[0]), true).expect("Repeat import failed");
    assert_eq!(second, 0, "Repeated import must not change balances");
    println!("Imported {imported} events; repeated scan added {second}; {} commanders; {} parse diagnostics",db.state.commanders.len(),db.diagnostics().unwrap().len());
    for c in db.state.commanders.values() {
        println!(
            "{}: {} material records, {} ships, {} engineers, {} active missions",
            c.mode,
            c.materials.len(),
            c.ships.len(),
            c.engineers.len(),
            c.missions
                .values()
                .filter(|m| m["status"] == "Active")
                .count()
        );
    }
}
