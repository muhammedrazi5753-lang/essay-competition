// Small shared helpers (server side)

export function countWords(text) {
  const t = (text || '').trim();
  return t ? t.split(/\s+/).length : 0;
}

export function countChars(text) {
  return Array.from(text || '').length;
}

// Keeps ZWJ / ZWNJ (U+200D / U+200C) because Malayalam chillu letters need them.
export function cleanEssay(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\u00A0/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function cleanLine(text, max = 200) {
  return String(text ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\u200B\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function phoneDigits(phone) {
  return String(phone ?? '').replace(/\D/g, '');
}

export function validPhone(phone) {
  const raw = String(phone ?? '');
  if (!/^\+?[0-9\s\-()]{7,24}$/.test(raw)) return false;
  const d = phoneDigits(raw).length;
  return d >= 7 && d <= 15;
}

// CSV with protection against spreadsheet formula injection.
export function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) lines.push(r.map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n'; // BOM so Excel reads Malayalam correctly
}

export function istString(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  } catch {
    return iso;
  }
}

export const CODE_RE = /^[A-Z0-9-]{4,16}$/;
