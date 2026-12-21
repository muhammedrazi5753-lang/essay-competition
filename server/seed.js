// Usage:
//   npm run seed                      -> create tables + default settings + ADMIN/PASSWORD (only if missing)
//   npm run seed -- --reset-admin     -> EMERGENCY: reset the admin login back to ADMIN / PASSWORD
import 'dotenv/config';
import { ensureSeed } from './db.js';

const reset = process.argv.includes('--reset-admin');
const created = ensureSeed({ resetAdmin: reset });
if (created) {
  console.log(
    reset
      ? 'Admin login has been reset to  ADMIN / PASSWORD  (you will be forced to change it).'
      : 'Created default admin account  ADMIN / PASSWORD  (you will be forced to change it at first login).'
  );
} else {
  console.log('Database is ready. Admin account already exists (use --reset-admin to reset it).');
}
