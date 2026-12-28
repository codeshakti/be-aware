import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'

const seed = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)))

function addColumn(db, table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
  if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

export function openDb(path) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, firstname TEXT NOT NULL, lastname TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE, country TEXT NOT NULL DEFAULT '', password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS orgs(id INTEGER PRIMARY KEY, owner_id INTEGER REFERENCES users(id), name TEXT NOT NULL,
      nif TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
      body TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      reason TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS admin_log(id INTEGER PRIMARY KEY, admin_id INTEGER, action TEXT NOT NULL, target TEXT NOT NULL,
      created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `)
  // Migraciones para bases creadas por versiones anteriores
  addColumn(db, 'users', 'verified', 'INTEGER NOT NULL DEFAULT 0')
  addColumn(db, 'users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0')
  addColumn(db, 'projects', 'hidden', 'INTEGER NOT NULL DEFAULT 0')

  if (!db.prepare('SELECT 1 FROM orgs').get()) {
    const org = db.prepare('INSERT INTO orgs(name, website, country, description) VALUES (?,?,?,?)')
    const project = db.prepare('INSERT INTO projects(org_id, name, description, country, website, image) VALUES (?,?,?,?,?,?)')
    const ids = {}
    for (const o of seed('orgs.json')) ids[o.CompanyName] = org.run(o.CompanyName, o.website, o.country, o.description).lastInsertRowid
    for (const p of seed('projects.json')) {
      ids[p.CompanyName] ??= org.run(p.CompanyName, p.url ?? '', p.country, '').lastInsertRowid
      project.run(ids[p.CompanyName], p.CompanyName, p.text, p.country, p.url ?? '', p.image ?? '')
    }
  }
  return db
}
