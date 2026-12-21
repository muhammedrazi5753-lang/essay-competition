import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pool, getSettings, setSetting } from '../db.js';
import {
  requireRole, checkLogin, issueSession, clearSession, getUser, hashPassword,
} from '../auth.js';
import { cleanLine, CODE_RE, toCsv, istString } from '../util.js';
import { RUBRIC } from '../config.js';
import { deepCheck, externalCheckConfigured, heuristicCheck, verdictFor } from '../ai.js';
import bcrypt from 'bcryptjs';

const router = Router();
const auth = requireRole('admin');
const authAllowDefault = requireRole('admin', { allowMustChange: true });

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed attempts. Try again in 15 minutes.' },
});

// ---------- session ----------
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const user = await checkLogin('admin', req.body?.username, req.body?.password);
    if (!user) return res.status(401).json({ error: 'Invalid username or password' });
    issueSession(res, 'admin', user);
    res.json({ ok: true, username: user.username, mustChange: !!user.must_change });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearSession(res, 'admin');
  res.json({ ok: true });
});

router.get('/me', authAllowDefault, (req, res) => {
  res.json({ username: req.user.username, mustChange: !!req.user.must_change });
});

// ---------- account & security ----------
function validateNewCredentials({ username, password, requirePassword }) {
  if (username !== undefined && (username.length < 3 || username.length > 50)) {
    return 'Username must be 3-50 characters';
  }
  if (requirePassword || password) {
    if (!password || password.length < 8) return 'Password must be at least 8 characters';
    if (password.length > 200) return 'Password is too long';
    if (/^password$/i.test(password)) return 'Choose a password that is not "PASSWORD"';
    if (username && password.toLowerCase() === username.toLowerCase()) {
      return 'Password must be different from the username';
    }
  }
  return null;
}

router.put('/account', authAllowDefault, async (req, res, next) => {
  try {
    const current = String(req.body?.currentPassword ?? '');
    if (!(await bcrypt.compare(current, req.user.password_hash))) {
      return res.status(403).json({ error: 'Current password is incorrect' });
    }
    const newUsername = req.body?.newUsername !== undefined ? cleanLine(req.body.newUsername, 50) : req.user.username;
    const newPassword = req.body?.newPassword ? String(req.body.newPassword) : '';
    // while still on the default credentials a NEW password is mandatory
    const err = validateNewCredentials({
      username: newUsername,
      password: newPassword,
      requirePassword: !!req.user.must_change,
    });
    if (err) return res.status(400).json({ error: err });
    if (req.user.must_change && /^admin$/i.test(newUsername) && !newPassword) {
      return res.status(400).json({ error: 'Set a new password' });
    }

    const hash = newPassword ? await hashPassword(newPassword) : req.user.password_hash;
    await pool.query(
      `UPDATE users
       SET username = $1, password_hash = $2, must_change = 0,
           token_version = token_version + 1, updated_at = $3
       WHERE role = 'admin'`,
      [newUsername, hash, new Date().toISOString()]
    );
    const updatedUser = await getUser('admin');
    issueSession(res, 'admin', updatedUser); // keep this browser signed in
    res.json({ ok: true, username: newUsername });
  } catch (err) {
    next(err);
  }
});

// Everything below requires a non-default password.
router.use(auth);

// ---------- judge credentials ----------
router.get('/judge-account', async (req, res, next) => {
  try {
    const j = await getUser('judge');
    res.json({ configured: !!j, username: j?.username || '' });
  } catch (err) {
    next(err);
  }
});

router.put('/judge-account', async (req, res, next) => {
  try {
    const username = cleanLine(req.body?.username, 50);
    const password = req.body?.password ? String(req.body.password) : '';
    const existing = await getUser('judge');
    const err = validateNewCredentials({ username, password, requirePassword: !existing });
    if (err) return res.status(400).json({ error: err });
    const now = new Date().toISOString();
    if (!existing) {
      const hash = await hashPassword(password);
      await pool.query(
        `INSERT INTO users (role, username, password_hash, must_change, token_version, updated_at)
         VALUES ('judge', $1, $2, 0, 0, $3)`,
        [username, hash, now]
      );
    } else {
      const hash = password ? await hashPassword(password) : existing.password_hash;
      await pool.query(
        `UPDATE users
         SET username = $1, password_hash = $2, token_version = token_version + 1, updated_at = $3
         WHERE role = 'judge'`,
        [username, hash, now]
      );
    }
    res.json({ ok: true, username });
  } catch (err) {
    next(err);
  }
});

// ---------- rules & settings ----------
router.get('/settings', async (req, res, next) => {
  try {
    const s = await getSettings();
    res.json({
      rules: s.rules,
      topic: s.topic,
      wordLimit: Number(s.word_limit),
      language: s.language,
      deadline: s.deadline,
      aiSecondOpinion: externalCheckConfigured(),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', async (req, res, next) => {
  try {
    const b = req.body || {};
    const rules = String(b.rules ?? '').slice(0, 10000);
    const topic = cleanLine(b.topic, 300);
    const language = cleanLine(b.language, 60);
    const wordLimit = Number(b.wordLimit);
    const deadline = new Date(b.deadline);
    if (!rules.trim()) return res.status(400).json({ error: 'Rules cannot be empty' });
    if (!topic || !language) return res.status(400).json({ error: 'Topic and language are required' });
    if (!Number.isInteger(wordLimit) || wordLimit < 50 || wordLimit > 10000) {
      return res.status(400).json({ error: 'Word limit must be between 50 and 10000' });
    }
    if (Number.isNaN(deadline.getTime())) return res.status(400).json({ error: 'Invalid deadline' });
    await setSetting('rules', rules);
    await setSetting('topic', topic);
    await setSetting('language', language);
    await setSetting('word_limit', wordLimit);
    await setSetting('deadline', deadline.toISOString());
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- submissions ----------
const LIST_SQL = `
  SELECT s.id, s.entry_code, s.name, s.phone, s.whatsapp, s.institution, s.word_count,
         s.ai_risk_score, s.ai_verdict, s.created_at,
         (a.submission_id IS NOT NULL) AS assigned,
         sc.status AS score_status, sc.total AS score_total
  FROM submissions s
  LEFT JOIN assignments a ON a.submission_id = s.id
  LEFT JOIN scores sc ON sc.submission_id = s.id
  ORDER BY s.id DESC`;

router.get('/submissions', async (req, res, next) => {
  try {
    const { rows } = await pool.query(LIST_SQL);
    const formatted = rows.map((r) => ({ ...r, assigned: !!r.assigned }));
    res.json({ submissions: formatted });
  } catch (err) {
    next(err);
  }
});

router.get('/submissions/:code', async (req, res, next) => {
  try {
    if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
    const { rows } = await pool.query('SELECT * FROM submissions WHERE entry_code = $1', [req.params.code]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    delete row.phone_key;
    res.json(row);
  } catch (err) {
    next(err);
  }
});

router.post('/submissions/:code/recheck', async (req, res, next) => {
  try {
    if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
    const { rows } = await pool.query('SELECT id, essay FROM submissions WHERE entry_code = $1', [req.params.code]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });
    const h = heuristicCheck(row.essay);
    await pool.query(
      `UPDATE submissions
       SET ai_risk_score = $1, ai_verdict = $2, ai_explanation = $3, ai_source = 'heuristic'
       WHERE id = $4`,
      [h.score, verdictFor(h.score), h.explanation, row.id]
    );
    await deepCheck(row.id);
    const updated = await pool.query(
      'SELECT ai_risk_score, ai_verdict, ai_explanation, ai_source FROM submissions WHERE id = $1',
      [row.id]
    );
    res.json(updated.rows[0]);
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM submissions ORDER BY id');
    const csv = toCsv(
      ['Entry Code', 'Name', 'Phone', 'WhatsApp', 'Institution', 'Submitted (IST)', 'Words', 'Characters',
       'AI Risk %', 'AI Verdict', 'AI Explanation', 'Essay'],
      rows.map((r) => [
        r.entry_code, r.name, r.phone, r.whatsapp, r.institution, istString(r.created_at),
        r.word_count, r.char_count, r.ai_risk_score, r.ai_verdict, r.ai_explanation, r.essay,
      ])
    );
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="essay-submissions.csv"',
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// ---------- assignment to judge (by anonymous entry code only) ----------
router.post('/assign', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const all = req.body?.all === true;
    let codes = Array.isArray(req.body?.entryCodes) ? req.body.entryCodes.map(String) : [];
    codes = [...new Set(codes)].filter((c) => CODE_RE.test(c)).slice(0, 5000);
    const now = new Date().toISOString();

    await client.query('BEGIN');
    let ids = [];
    if (all) {
      const { rows } = await client.query('SELECT id FROM submissions');
      ids = rows.map((r) => r.id);
    } else if (codes.length > 0) {
      const { rows } = await client.query(
        'SELECT id FROM submissions WHERE entry_code = ANY($1::text[])',
        [codes]
      );
      ids = rows.map((r) => r.id);
    }

    let changed = 0;
    for (const id of ids) {
      const info = await client.query(
        `INSERT INTO assignments (submission_id, assigned_at)
         VALUES ($1, $2)
         ON CONFLICT (submission_id) DO NOTHING`,
        [id, now]
      );
      changed += info.rowCount || 0;
    }
    await client.query('COMMIT');
    res.json({ ok: true, assigned: changed });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

router.post('/unassign', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const codes = (Array.isArray(req.body?.entryCodes) ? req.body.entryCodes.map(String) : []).filter((c) =>
      CODE_RE.test(c)
    );
    await client.query('BEGIN');
    let changed = 0;
    if (codes.length > 0) {
      const info = await client.query(
        `DELETE FROM assignments
         WHERE submission_id IN (
           SELECT id FROM submissions WHERE entry_code = ANY($1::text[])
         )`,
        [codes]
      );
      changed = info.rowCount || 0;
    }
    await client.query('COMMIT');
    res.json({ ok: true, unassigned: changed });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// ---------- results ----------
const RESULTS_SQL = `
  SELECT s.entry_code, s.name, s.institution, s.word_count,
         sc.content, sc.language, sc.originality, sc.total, sc.notes, sc.status, sc.updated_at
  FROM assignments a
  JOIN submissions s ON s.id = a.submission_id
  LEFT JOIN scores sc ON sc.submission_id = s.id
  ORDER BY (sc.status = 'submitted') DESC, sc.total DESC, s.entry_code`;

router.get('/results', async (req, res, next) => {
  try {
    const { rows } = await pool.query(RESULTS_SQL);
    res.json({ rubric: RUBRIC, results: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/results.csv', async (req, res, next) => {
  try {
    const { rows } = await pool.query(RESULTS_SQL);
    const csv = toCsv(
      ['Rank', 'Entry Code', 'Name', 'Institution', 'Status', ...RUBRIC.map((r) => r.labelEn), 'Total', 'Judge Notes'],
      rows.map((r, i) => [
        r.status === 'submitted' ? i + 1 : '',
        r.entry_code, r.name, r.institution, r.status || 'not scored',
        r.content, r.language, r.originality, r.total, r.notes,
      ])
    );
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="judging-results.csv"',
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

export default router;