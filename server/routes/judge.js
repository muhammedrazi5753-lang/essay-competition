// The judge API can ONLY ever select: entry_code, essay, word_count/char_count and the
// judge's own scores. No query in this file touches name, phone, whatsapp or institution.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pool } from '../db.js';
import { requireRole, checkLogin, issueSession, clearSession } from '../auth.js';
import { RUBRIC } from '../config.js';
import { CODE_RE } from '../util.js';

const router = Router();
const auth = requireRole('judge');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed attempts. Try again in 15 minutes.' },
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const user = await checkLogin('judge', req.body?.username, req.body?.password);
    if (!user) return res.status(401).json({ error: 'Invalid username or password' });
    issueSession(res, 'judge', user);
    res.json({ ok: true, username: user.username });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearSession(res, 'judge');
  res.json({ ok: true });
});

router.get('/me', auth, (req, res) => res.json({ username: req.user.username }));

router.get('/essays', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT s.entry_code AS "entryCode", s.word_count AS "wordCount",
              COALESCE(sc.status, 'pending') AS status, sc.total
       FROM assignments a
       JOIN submissions s ON s.id = a.submission_id
       LEFT JOIN scores sc ON sc.submission_id = s.id
       ORDER BY s.entry_code`
    );
    res.json({ essays: rows, rubric: RUBRIC });
  } catch (err) {
    next(err);
  }
});

router.get('/essays/:code', auth, async (req, res, next) => {
  try {
    if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
    const { rows } = await pool.query(
      `SELECT s.id, s.entry_code AS "entryCode", s.essay,
              s.word_count AS "wordCount", s.char_count AS "charCount"
       FROM assignments a
       JOIN submissions s ON s.id = a.submission_id
       WHERE s.entry_code = $1`,
      [req.params.code]
    );
    const row = rows[0];
    if (!row) return res.status(404).json({ error: 'Not found' });

    const scoreRes = await pool.query(
      'SELECT content, language, originality, total, notes, status FROM scores WHERE submission_id = $1',
      [row.id]
    );
    const score = scoreRes.rows[0] || null;

    const { id, ...essay } = row;
    res.json({ ...essay, score, rubric: RUBRIC });
  } catch (err) {
    next(err);
  }
});

router.put('/essays/:code/score', auth, async (req, res, next) => {
  try {
    if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
    const subRes = await pool.query(
      `SELECT s.id
       FROM assignments a
       JOIN submissions s ON s.id = a.submission_id
       WHERE s.entry_code = $1`,
      [req.params.code]
    );
    const sub = subRes.rows[0];
    if (!sub) return res.status(404).json({ error: 'Not found' });

    const submit = req.body?.submit === true;
    const values = {};
    for (const r of RUBRIC) {
      const raw = req.body?.[r.key];
      if (raw === '' || raw === null || raw === undefined) {
        if (submit) return res.status(400).json({ error: `${r.labelEn} score is required to submit` });
        values[r.key] = null;
        continue;
      }
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > r.max) {
        return res.status(400).json({ error: `${r.labelEn} must be a whole number from 0 to ${r.max}` });
      }
      values[r.key] = n;
    }
    const total = RUBRIC.reduce((s, r) => s + (values[r.key] ?? 0), 0);
    const notes = String(req.body?.notes ?? '').slice(0, 2000);

    const existingRes = await pool.query(
      'SELECT status FROM scores WHERE submission_id = $1',
      [sub.id]
    );
    const existing = existingRes.rows[0];
    const status = submit || existing?.status === 'submitted' ? 'submitted' : 'draft';

    await pool.query(
      `INSERT INTO scores (submission_id, content, language, originality, total, notes, status, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (submission_id) DO UPDATE SET
         content = EXCLUDED.content,
         language = EXCLUDED.language,
         originality = EXCLUDED.originality,
         total = EXCLUDED.total,
         notes = EXCLUDED.notes,
         status = EXCLUDED.status,
         updated_at = EXCLUDED.updated_at`,
      [sub.id, values.content, values.language, values.originality, total, notes, status, new Date().toISOString()]
    );

    res.json({ ok: true, total, status });
  } catch (err) {
    next(err);
  }
});

export default router;