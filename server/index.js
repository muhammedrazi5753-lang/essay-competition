import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { initDb, ensureSeed } from './db.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import judgeRoutes from './routes/judge.js';
import { fileURLToPath } from 'node:url';

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: process.env.COOKIE_SECURE === 'true' ? [] : null, // only when served over HTTPS
      },
    },
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '200kb' }));

// ---------- API ----------
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/judge', judgeRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- pages (each one is a separate bundle) ----------
const dist = path.join(ROOT, 'dist');
const publicDir = path.join(ROOT, 'public');
const page = (...parts) => path.join(dist, ...parts, 'index.html');
const privatePage = (name) => (req, res) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Cache-Control': 'no-store' });
  res.sendFile(page(name));
};

if (!fs.existsSync(page())) {
  console.warn('[warn] dist/ not found. Run "npm run build" first.');
}

app.get('/', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(page());
});
app.get(['/admin', '/admin/'], privatePage('admin'));
app.get(['/judge', '/judge/'], privatePage('judge'));
app.get('/favicon.svg', (req, res) => res.sendFile(path.join(dist, 'favicon.svg')));
app.get('/logo.png', (req, res) => {
  const distLogo = path.join(dist, 'logo.png');
  const pubLogo = path.join(publicDir, 'logo.png');
  if (fs.existsSync(distLogo)) return res.sendFile(distLogo);
  if (fs.existsSync(pubLogo)) return res.sendFile(pubLogo);
  return res.status(404).type('text/plain').send('Not found');
});
app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '7d', immutable: true, index: false }));

app.use((req, res) => res.status(404).type('text/plain').send('Not found'));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const port = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await initDb();
    const seeded = await ensureSeed();
    if (seeded) {
      console.log('[setup] Created default admin account  ADMIN / PASSWORD  - you must change it at first login.');
    }
    app.listen(port, () => console.log(`Essay competition server running on http://localhost:${port}`));
  } catch (err) {
    console.error('[startup error] Failed to initialize database:', err);
    process.exit(1);
  }
}

startServer();