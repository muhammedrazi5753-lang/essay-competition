// The judge API can ONLY ever select: entry_code, essay, word_count/char_count and the
// judge's own scores. No query in this file touches name, phone, whatsapp or institution.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.js';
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

router.post('/login', loginLimiter, async (req, res) => {
  const user = await checkLogin('judge', req.body?.username, req.body?.password);
  if (!user) return res.status(401).json({ error: 'Invalid username or password' });
  issueSession(res, 'judge', user);
  res.json({ ok: true, username: user.username });
});

router.post('/logout', (req, res) => {
  clearSession(res, 'judge');
  res.json({ ok: true });
});

router.get('/me', auth, (req, res) => res.json({ username: req.user.username }));

router.get('/essays', auth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT s.entry_code AS entryCode, s.word_count AS wordCount,
              COALESCE(sc.status, 'pending') AS status, sc.total
       FROM assignments a
       JOIN submissions s ON s.id = a.submission_id
       LEFT JOIN scores sc ON sc.submission_id = s.id
       ORDER BY s.entry_code`
    )
    .all();
  res.json({ essays: rows, rubric: RUBRIC });
});

router.get('/essays/:code', auth, (req, res) => {
  if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
  const row = db
    .prepare(
      `SELECT s.id, s.entry_code AS entryCode, s.essay, s.word_count AS wordCount, s.char_count AS charCount
       FROM assignments a JOIN submissions s ON s.id = a.submission_id
       WHERE s.entry_code = ?`
    )
    .get(req.params.code);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const score =
    db
      .prepare('SELECT content, language, originality, total, notes, status FROM scores WHERE submission_id = ?')
      .get(row.id) || null;
  const { id, ...essay } = row;
  res.json({ ...essay, score, rubric: RUBRIC });
});

router.put('/essays/:code/score', auth, (req, res) => {
  if (!CODE_RE.test(req.params.code)) return res.status(400).json({ error: 'Bad code' });
  const sub = db
    .prepare(
      `SELECT s.id FROM assignments a JOIN submissions s ON s.id = a.submission_id WHERE s.entry_code = ?`
    )
    .get(req.params.code);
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
  const existing = db.prepare('SELECT status FROM scores WHERE submission_id = ?').get(sub.id);
  const status = submit || existing?.status === 'submitted' ? 'submitted' : 'draft';

  db.prepare(
    `INSERT INTO scores (submission_id, content, language, originality, total, notes, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(submission_id) DO UPDATE SET
       content = excluded.content, language = excluded.language, originality = excluded.originality,
       total = excluded.total, notes = excluded.notes, status = excluded.status, updated_at = excluded.updated_at`
  ).run(sub.id, values.content, values.language, values.originality, total, notes, status, new Date().toISOString());

  res.json({ ok: true, total, status });
});

export default router;
