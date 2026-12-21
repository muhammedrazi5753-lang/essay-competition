export const countWords = (t) => {
  const s = (t || '').trim();
  return s ? s.split(/\s+/).length : 0;
};
export const countChars = (t) => Array.from(t || '').length;

// Paste hygiene. Keeps ZWJ/ZWNJ (U+200D/U+200C): Malayalam chillu letters need them.
export function cleanPaste(t) {
  return String(t)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B\u2060\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

export function formatIST(iso, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: 'Asia/Kolkata' }).format(new Date(iso));
  } catch {
    return iso;
  }
}
