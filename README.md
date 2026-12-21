# Essay Writing Competition – SSF Da'wa Sector Markaz Malik Deenar Parappalli

Public registration + essay page (`/`), organizer dashboard (`/admin`) and blind-judging portal (`/judge`).
Stack: Vite + React + Tailwind, Express + SQLite (better-sqlite3), bcrypt-hashed credentials, httpOnly session cookies.

Full setup guide in Malayalam: **SETUP-malayalam.md**

```bash
npm install
cp .env.example .env
npm run build
npm run seed      # creates DB + ADMIN / PASSWORD (forced change at first login)
npm start         # http://localhost:3000
```

- Edit default rules/topic/deadline in `server/config.js` (first run) or later from `/admin` -> Rules.
- Reset a lost admin password: `npm run seed -- --reset-admin`
- AI check: heuristics always on; optional second opinion via `ANTHROPIC_API_KEY` or `AI_DETECTOR_URL` (see `.env.example`).
- Needs a Node host with a persistent disk (set `DATA_DIR`). It cannot run on static hosts.
