const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'data', 'crm.sqlite');
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

function migrate() {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  const dir = path.join(__dirname, '..', 'db', 'migrations');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const filename of files) {
    const done = db.prepare('SELECT filename FROM schema_migrations WHERE filename = ?').get(filename);
    if (!done) {
      db.exec('BEGIN');
      try {
        db.exec(fs.readFileSync(path.join(dir, filename), 'utf8'));
        db.prepare('INSERT INTO schema_migrations(filename) VALUES (?)').run(filename);
        db.exec('COMMIT');
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    }
  }
}
module.exports = { db, migrate };
