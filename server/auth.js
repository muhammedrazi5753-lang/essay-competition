import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pool } from './db.js';

const EPHEMERAL_SECRET = crypto.randomBytes(48).toString('hex');

function loadSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) {
    return process.env.JWT_SECRET;
  }
  console.warn('[warn] JWT_SECRET is not set (or < 32 chars). Using an ephemeral secret for this process.');
  return EPHEMERAL_SECRET;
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

export async function getUser(role) {
  const { rows } = await pool.query('SELECT * FROM users WHERE role = $1', [role]);
  return rows[0] || null;
}

export async function checkLogin(role, username, password) {
  const user = await getUser(role);
  const u = String(username ?? '').trim();
  const p = String(password ?? '');
  const hash = user ? user.password_hash : DUMMY_HASH;
  const passOk = await bcrypt.compare(p, hash);
  const nameOk = user && user.username.toLowerCase() === u.toLowerCase();
  return user && passOk && nameOk ? user : null;
}

export function requireRole(role, { allowMustChange = false } = {}) {
  return async (req, res, next) => {
    try {
      const token = req.cookies?.[cookieName(role)];
      if (!token) return res.status(401).json({ error: 'Not signed in' });
      let payload;
      try {
        payload = jwt.verify(token, SECRET);
      } catch {
        return res.status(401).json({ error: 'Session expired' });
      }
      const user = await getUser(role);
      if (!user || payload.role !== role || payload.tv !== user.token_version) {
        return res.status(401).json({ error: 'Session expired' });
      }
      if (role === 'admin' && user.must_change && !allowMustChange) {
        return res.status(403).json({ error: 'Change the default password first', mustChange: true });
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function hashPassword(pw) {
  return bcrypt.hash(pw, 12);
}