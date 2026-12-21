// =====================================================================
//  COMPETITION CONFIGURATION  (നിയമാവലി / settings)
//  ---------------------------------------------------------------
//  These are only the FIRST-RUN DEFAULTS. After the first start they are
//  stored in the database and can be edited from  /admin  -> "Rules".
//  >>> REPLACE THE PLACEHOLDER RULES BELOW BEFORE DEPLOYING <<<
// =====================================================================

export const COMPETITION = {
  organizer: "SSF Da'wa Sector Markaz Malik Deenar Parappalli",
  titleMl: 'ഉപന്യാസ രചനാ മത്സരം',
  titleEn: 'Essay Writing Competition',
  entryPrefix: 'MKD', // entry codes look like MKD-4829
};

// Lines beginning with * are shown as bullet points.
export const DEFAULT_RULES = `*സമസ്തയുടെ ആദർശം അംഗീകരിക്കുന്ന ദഅ് വ, ശരീഅത്ത് സ്ഥാപനങ്ങളിലെ വിദ്യാർത്ഥികൾക്കാണ് അവസരം.
*രചന മൗലികമായിരിക്കണം.
*AI ഉപയോഗിച്ച് തയ്യാറാക്കിയ രചനകൾ അയോഗ്യമാക്കപ്പെടാം.`;

export const DEFAULT_SETTINGS = {
  rules: DEFAULT_RULES,
  topic: 'സമസ്ത സാധ്യമാക്കിയ മത, സാമൂഹിക മുന്നേറ്റം',
  word_limit: '1000',
  language: 'Malayalam',
  // ISO 8601 with offset. 5 January 2027, 6:00 PM IST.
  deadline: '2027-01-05T18:00:00+05:30',
};

// Judge scoring rubric. "Total" is always calculated by the server.
export const RUBRIC = [
  { key: 'content', labelMl: 'ഉള്ളടക്കം', labelEn: 'Content', max: 40 },
  { key: 'language', labelMl: 'ഭാഷ', labelEn: 'Language', max: 30 },
  { key: 'originality', labelMl: 'മൗലികത', labelEn: 'Originality', max: 30 },
];

export const DEFAULT_ADMIN = { username: 'ADMIN', password: 'PASSWORD' };
export const MIN_WORDS = 10;
export const MAX_ESSAY_CHARS = 20000;
