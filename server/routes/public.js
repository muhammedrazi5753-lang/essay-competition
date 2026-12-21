import { Router } from 'express';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { db, getSettings } from '../db.js';
import { COMPETITION, MIN_WORDS, MAX_ESSAY_CHARS } from '../config.js';
import { cleanEssay, cleanLine, countWords, countChars, phoneDigits, validPhone } from '../util.js';
import { heuristicCheck, verdictFor, deepCheck } from '../ai.js';

const router = Router();

const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.SUBMIT_RATE_LIMIT || 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
});

router.get('/config', (req, res) => {
  const s = getSettings();
  res.set('Cache-Control', 'no-store');
  res.json({
    organizer: COMPETITION.organizer,
    titleMl: COMPETITION.titleMl,
    titleEn: COMPETITION.titleEn,
    rules: s.rules,
    topic: s.topic,
    wordLimit: Number(s.word_limit),
    language: s.language,
    deadline: s.deadline,
    serverNow: new Date().toISOString(),
  });
});

router.post('/submit', submitLimiter, (req, res) => {
  const s = getSettings();
  const wordLimit = Number(s.word_limit);
  if (Date.now() > new Date(s.deadline).getTime()) {
    return res.status(403).json({ error: 'The submission deadline has passed.' });
  }

  const b = req.body || {};
  const name = cleanLine(b.name, 100);
  const phone = cleanLine(b.phone, 24);
  const whatsapp = cleanLine(b.whatsapp, 24);
  const institution = cleanLine(b.institution, 150);
  const essay = cleanEssay(b.essay);

  const errors = {};
  if (name.length < 2) errors.name = 'Name is required';
  if (!validPhone(phone)) errors.phone = 'Enter a valid phone number';
  if (!validPhone(whatsapp)) errors.whatsapp = 'Enter a valid WhatsApp number';
  if (institution.length < 2) errors.institution = 'Institution is required';
  if (essay.length > MAX_ESSAY_CHARS) errors.essay = 'Essay is too long';
  const words = countWords(essay);
  if (words < MIN_WORDS) errors.essay = `Essay must have at least ${MIN_WORDS} words`;
  if (words > wordLimit) errors.essay = `Essay exceeds the ${wordLimit}-word limit`;
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please correct the form', errors });

  const phoneKey = phoneDigits(phone).slice(-10);
  if (db.prepare('SELECT 1 FROM submissions WHERE phone_key = ?').get(phoneKey)) {
    return res
      .status(409)
      .json({ error: 'An entry has already been submitted with this phone number.', errors: { phone: 'Already used' } });
  }

  const ai = heuristicCheck(essay);
  const createdAt = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO submissions
      (entry_code, name, phone, phone_key, whatsapp, institution, essay, word_count, char_count,
       ai_risk_score, ai_verdict, ai_explanation, ai_source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'heuristic', ?)`
  );

  let entryCode;
  let id;
  for (let attempt = 0; attempt < 60; attempt++) {
    // 4-digit codes first; if they are getting crowded, widen automatically.
    const digits = attempt < 30 ? 4 : 5;
    entryCode = `${COMPETITION.entryPrefix}-${crypto.randomInt(10 ** (digits - 1), 10 ** digits)}`;
    try {
      const info = insert.run(
        entryCode, name, phone, phoneKey, whatsapp, institution, essay, words, countChars(essay),
        ai.score, verdictFor(ai.score), ai.explanation, createdAt
      );
      id = Number(info.lastInsertRowid);
      break;
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) {
        if (String(err.message).includes('phone_key')) {
          return res.status(409).json({ error: 'An entry has already been submitted with this phone number.' });
        }
        continue; // entry code collision: try another
      }
      throw err;
    }
  }
  if (!id) return res.status(500).json({ error: 'Could not allocate an entry code. Please retry.' });

  deepCheck(id); // optional background second opinion, never blocks the student

  res.status(201).json({ entryCode, submittedAt: createdAt, wordCount: words, name, institution });
});

export default router;
