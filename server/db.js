import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SETTINGS, DEFAULT_ADMIN } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, 'data');

fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(DATA_DIR, 'competition.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  role          TEXT PRIMARY KEY CHECK (role IN ('admin','judge')),
  username      TEXT NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  must_change   INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_code     TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  phone_key      TEXT NOT NULL UNIQUE,
  whatsapp       TEXT NOT NULL,
  institution    TEXT NOT NULL,
  essay          TEXT NOT NULL,
  word_count     INTEGER NOT NULL,
  char_count     INTEGER NOT NULL,
  ai_risk_score  INTEGER,
  ai_verdict     TEXT,
  ai_explanation TEXT,
  ai_source      TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  assigned_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
  submission_id INTEGER PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
  content       INTEGER,
  language      INTEGER,
  originality   INTEGER,
  total         INTEGER,
  notes         TEXT,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted')),
  updated_at    TEXT NOT NULL
);
`);

export function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) out[row.key] = row.value;
  return out;
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

// Seeds defaults on first run. Safe to call on every start.
export function ensureSeed({ resetAdmin = false } = {}) {
  const have = new Set(db.prepare('SELECT key FROM settings').all().map((r) => r.key));
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (!have.has(k)) setSetting(k, v);
  }
  const admin = db.prepare("SELECT role FROM users WHERE role = 'admin'").get();
  if (!admin || resetAdmin) {
    const hash = bcrypt.hashSync(DEFAULT_ADMIN.password, 12);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (role, username, password_hash, must_change, token_version, updated_at)
       VALUES ('admin', ?, ?, 1, 0, ?)
       ON CONFLICT(role) DO UPDATE SET
         username = excluded.username,
         password_hash = excluded.password_hash,
         must_change = 1,
         token_version = users.token_version + 1,
         updated_at = excluded.updated_at`
    ).run(DEFAULT_ADMIN.username, hash, now);
    return true;
  }
  return false;
}
