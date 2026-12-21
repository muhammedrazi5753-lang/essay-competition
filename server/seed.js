// Usage:
//   npm run seed                      -> create tables + default settings + ADMIN/PASSWORD (only if missing)
//   npm run seed -- --reset-admin     -> EMERGENCY: reset the admin login back to ADMIN / PASSWORD
import 'dotenv/config';
import { initDb, ensureSeed, pool } from './db.js';

async function main() {
  const reset = process.argv.includes('--reset-admin');
  await initDb();
  const created = await ensureSeed({ resetAdmin: reset });
  if (created) {
    console.log(
      reset
        ? 'Admin login has been reset to  ADMIN / PASSWORD  (you will be forced to change it).'
        : 'Created default admin account  ADMIN / PASSWORD  (you will be forced to change it at first login).'
    );
  } else {
    console.log('Database is ready. Admin account already exists (use --reset-admin to reset it).');
  }
}

main()
  .catch((err) => {
    console.error('[seed error]', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());