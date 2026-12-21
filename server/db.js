import pg from 'pg';
import bcrypt from 'bcryptjs';
import { DEFAULT_SETTINGS, DEFAULT_ADMIN } from './config.js';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.warn('Warning: DATABASE_URL is not set');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Supabase SQL Editor-ൽ ടേബിളുകൾ ഉണ്ടാക്കിയാലും, സുരക്ഷയ്ക്കായി ഈ ഫംഗ്ഷൻ വിളിക്കാം.
export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      role          TEXT PRIMARY KEY CHECK (role IN ('admin','judge')),
      username      TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      must_change   INTEGER NOT NULL DEFAULT 0,
      token_version INTEGER NOT NULL DEFAULT 0,
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id             BIGSERIAL PRIMARY KEY,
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
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS assignments (
      submission_id BIGINT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
      assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS scores (
      submission_id BIGINT PRIMARY KEY REFERENCES submissions(id) ON DELETE CASCADE,
      content       INTEGER,
      language      INTEGER,
      originality   INTEGER,
      total         INTEGER,
      notes         TEXT,
      status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted')),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  const { rows } = await pool.query('SELECT key, value FROM settings');
  for (const row of rows) {
    out[row.key] = row.value;
  }
  return out;
}

export async function setSetting(key, value) {
  await pool.query(
    `INSERT INTO settings (key, value)
     VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, String(value)]
  );
}

// Seeds defaults on first run. Safe to call on every start.
export async function ensureSeed({ resetAdmin = false } = {}) {
  const { rows: existingSettings } = await pool.query('SELECT key FROM settings');
  const have = new Set(existingSettings.map((r) => r.key));

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    if (!have.has(k)) {
      await setSetting(k, v);
    }
  }

  const { rows: adminRows } = await pool.query(
    "SELECT role FROM users WHERE role = 'admin'"
  );
  const admin = adminRows[0];

  if (!admin || resetAdmin) {
    const hash = bcrypt.hashSync(DEFAULT_ADMIN.password, 12);
    const now = new Date().toISOString();

    await pool.query(
      `INSERT INTO users (role, username, password_hash, must_change, token_version, updated_at)
       VALUES ('admin', $1, $2, 1, 0, $3)
       ON CONFLICT (role) DO UPDATE SET
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash,
         must_change = 1,
         token_version = users.token_version + 1,
         updated_at = EXCLUDED.updated_at`,
      [DEFAULT_ADMIN.username, hash, now]
    );
    return true;
  }
  return false;
}