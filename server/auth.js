import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from './db.js';

function loadSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, '.jwt_secret');
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    const s = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(file, s, { mode: 0o600 });
    return s;
  }
}
const SECRET = loadSecret();

const COOKIE_SECURE =
  process.env.COOKIE_SECURE !== undefined
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production';

const SESSION_HOURS = 8;
const cookieName = (role) => `${role}_session`;
const cookiePath = (role) => `/api/${role}`; // cookie is only ever sent to its own API

// A hash to compare against when the user does not exist, so timing is similar.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export function issueSession(res, role, user) {
  const token = jwt.sign({ role, tv: user.token_version }, SECRET, {
    expiresIn: `${SESSION_HOURS}h`,
  });
  res.cookie(cookieName(role), token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: COOKIE_SECURE,
    path: cookiePath(role),
    maxAge: SESSION_HOURS * 3600 * 1000,
  });
}

export function clearSession(res, role) {
  res.clearCookie(cookieName(role), {
    httpOnly: true,
    sameSite: 'strict',
    secure: COOKIE_SECURE,
    path: cookiePath(role),
  });
}

export function getUser(role) {
  return db.prepare('SELECT * FROM users WHERE role = ?').get(role);
}

export async function checkLogin(role, username, password) {
  const user = getUser(role);
  const u = String(username ?? '').trim();
  const p = String(password ?? '');
  const hash = user ? user.password_hash : DUMMY_HASH;
  const passOk = await bcrypt.compare(p, hash);
  const nameOk = user && user.username.toLowerCase() === u.toLowerCase();
  return user && passOk && nameOk ? user : null;
}

export function requireRole(role, { allowMustChange = false } = {}) {
  return (req, res, next) => {
    const token = req.cookies?.[cookieName(role)];
    if (!token) return res.status(401).json({ error: 'Not signed in' });
    let payload;
    try {
      payload = jwt.verify(token, SECRET);
    } catch {
      return res.status(401).json({ error: 'Session expired' });
    }
    const user = getUser(role);
    if (!user || payload.role !== role || payload.tv !== user.token_version) {
      return res.status(401).json({ error: 'Session expired' });
    }
    if (role === 'admin' && user.must_change && !allowMustChange) {
      return res.status(403).json({ error: 'Change the default password first', mustChange: true });
    }
    req.user = user;
    next();
  };
}

export function hashPassword(pw) {
  return bcrypt.hashSync(pw, 12);
}
