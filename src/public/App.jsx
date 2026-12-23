import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../shared/api.js';
import { countWords, countChars, cleanPaste, formatIST } from '../shared/text.js';
import { Alert, Button, Field, Spinner, cx, inputCls } from '../shared/ui.jsx';

const DRAFT_KEY = 'essay_draft_v1';
const EMPTY = { name: '', phone: '', whatsapp: '', institution: '' };

function loadDraft() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY)) || null;
  } catch {
    return null;
  }
}
function saveDraft(d) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* storage unavailable */
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [cfg, setCfg] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    api('/api/public/config')
      .then((c) => setCfg({ ...c, clockOffset: Date.parse(c.serverNow) - Date.now() }))
      .catch((e) => setLoadError(e.message));
  }, []);

  return (
    <div className="min-h-screen">
      <Header cfg={cfg} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-16 pt-6">
        {loadError && <Alert kind="error">സൈറ്റ് ലോഡ് ചെയ്യാനായില്ല. പേജ് റിഫ്രഷ് ചെയ്യുക. ({loadError})</Alert>}
        {!cfg && !loadError && <Spinner label="ലോഡ് ചെയ്യുന്നു…" />}
        {cfg && (
          result ? (
            <Receipt result={result} cfg={cfg} />
          ) : (
            <>
              <RulesCard cfg={cfg} />
              <EntryForm cfg={cfg} onDone={setResult} />
            </>
          )
        )}
      </main>
      <footer className="border-t border-stone-300/60 px-4 py-6 text-center text-sm text-stone-500">
        {cfg?.organizer || "SSF Da'wa Sector Markaz Malik Deenar Parappalli"}
      </footer>
    </div>
  );
}

function Header({ cfg }) {
  const organizer = (cfg?.organizer || '').trim();
  const hasDefaultOrganizer =
    !organizer || organizer === "SSF Da'wa Sector Markaz Malik Deenar Parappalli";

  return (
    <header className="hero-pattern border-b-4 border-gold-500 text-white">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-6 text-left sm:gap-5 sm:py-9">
        <img
          src="/logo.png"
          alt="SSF Da'wa Sector Markaz Malik Deenar Parappalli Logo"
          className="h-16 w-16 flex-none rounded-full border-2 border-gold-400 bg-white/95 object-contain p-1 shadow-md sm:h-24 sm:w-24 sm:p-1.5"
        />
        <div className="min-w-0 flex-1">
          {hasDefaultOrganizer ? (
            <p className="leading-tight text-gold-400">
              <span className="block text-sm font-bold tracking-[0.12em] sm:text-xl sm:tracking-[0.16em]">
                SSF Da'wa Sector
              </span>
              <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-[0.14em] text-gold-300/95 sm:text-xs sm:tracking-[0.18em]">
                Markaz Malik Deenar Parappalli
              </span>
            </p>
          ) : (
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-400 sm:text-sm">
              {organizer}
            </p>
          )}
          <h1 className="mt-2 font-serif text-2xl font-bold leading-snug sm:text-5xl sm:leading-tight">
            {cfg?.titleMl || 'ഉപന്യാസ രചനാ മത്സരം'}
          </h1>
          <p className="mt-0.5 text-sm text-brand-100 sm:mt-1 sm:text-lg">
            {cfg?.titleEn || 'Essay Writing Competition'}
          </p>
        </div>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- rules
function Countdown({ deadline, offset }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 20000);
    return () => clearInterval(t);
  }, [offset]);
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0) return <span className="font-semibold text-red-700">സമയപരിധി കഴിഞ്ഞു</span>;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return (
    <span className="font-semibold text-brand-800">
      ബാക്കി: {d} ദിവസം {h} മണിക്കൂർ {m} മിനിറ്റ്
    </span>
  );
}

function RulesCard({ cfg }) {
  const lines = cfg.rules.split('\n').map((l) => l.trim()).filter(Boolean);
  const deadlineText = formatIST(cfg.deadline, { dateStyle: 'long', timeStyle: 'short' }) + ' IST';
  const info = [
    ['വിഷയം · Topic', cfg.topic],
    ['വാക്കുകളുടെ പരിധി · Word limit', `${cfg.wordLimit}`],
    ['ഭാഷ · Language', cfg.language],
    ['അവസാന തീയതി · Deadline', deadlineText],
  ];
  return (
    <section aria-labelledby="rules-h" className="overflow-hidden rounded-2xl border-2 border-gold-400 bg-white shadow-md">
      <div className="flex items-center justify-between gap-3 bg-gold-100 px-5 py-3">
        <h2 id="rules-h" className="font-serif text-xl font-bold text-brand-900 sm:text-2xl">
          മത്സരത്തിന്റെ നിയമാവലി
          <span className="mt-0.5 block font-sans text-sm font-medium text-stone-600">Competition Rules & Guidelines</span>
        </h2>
      </div>
      <div className="space-y-5 p-5">
        <dl className="grid gap-3 sm:grid-cols-2">
          {info.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-brand-50 px-4 py-3">
              <dt className="text-xs font-medium uppercase tracking-wide text-brand-700">{k}</dt>
              <dd className="mt-0.5 text-base font-semibold leading-snug text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          <Countdown deadline={cfg.deadline} offset={cfg.clockOffset} />
        </p>
        <ul className="space-y-2 text-base leading-7">
          {lines.map((l, i) => (
            <li key={i} className="flex gap-2.5">
              <span aria-hidden className="mt-2.5 h-2 w-2 flex-none rounded-full bg-gold-500" />
              <span>{l.replace(/^\*+\s*/, '')}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- form
function EntryForm({ cfg, onDone }) {
  const draft = useMemo(loadDraft, []);
  const [form, setForm] = useState({ ...EMPTY, ...(draft?.form || {}) });
  const [essay, setEssay] = useState(draft?.essay || '');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(draft ? 'restored' : '');
  const taRef = useRef(null);
  const caretRef = useRef(null);

  const words = countWords(essay);
  const chars = countChars(essay);
  const over = words > cfg.wordLimit;
  const closed = Date.now() + cfg.clockOffset > new Date(cfg.deadline).getTime();

  // auto-save draft (debounced)
  useEffect(() => {
    const t = setTimeout(() => {
      if (essay || Object.values(form).some(Boolean)) {
        saveDraft({ form, essay });
        setSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      }
    }, 600);
    return () => clearTimeout(t);
  }, [form, essay]);

  useEffect(() => {
    if (caretRef.current !== null && taRef.current) {
      taRef.current.selectionStart = taRef.current.selectionEnd = caretRef.current;
      caretRef.current = null;
    }
  }, [essay]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function onPaste(e) {
    const text = e.clipboardData?.getData('text/plain');
    if (text === undefined) return;
    e.preventDefault(); // paste plain text only: drops HTML, fonts, colours, hidden characters
    const ta = e.target;
    const cleaned = cleanPaste(text);
    const next = essay.slice(0, ta.selectionStart) + cleaned + essay.slice(ta.selectionEnd);
    caretRef.current = ta.selectionStart + cleaned.length;
    setEssay(next);
  }

  function validate() {
    const e = {};
    const digits = (s) => s.replace(/\D/g, '').length;
    if (form.name.trim().length < 2) e.name = 'പൂർണ്ണ പേര് നൽകുക';
    if (digits(form.phone) < 7 || digits(form.phone) > 15) e.phone = 'ശരിയായ ഫോൺ നമ്പർ നൽകുക';
    if (digits(form.whatsapp) < 7 || digits(form.whatsapp) > 15) e.whatsapp = 'ശരിയായ വാട്സ്ആപ്പ് നമ്പർ നൽകുക';
    if (form.institution.trim().length < 2) e.institution = 'സ്ഥാപനത്തിന്റെ പേര് നൽകുക';
    if (words < 10) e.essay = 'രചന എഴുതുക (കുറഞ്ഞത് 10 വാക്കുകൾ)';
    else if (over) e.essay = `പരമാവധി ${cfg.wordLimit} വാക്കുകൾ മാത്രം അനുവദനീയമാണ്`;
    if (!agree) e.agree = 'തുടരാൻ സമ്മതം രേഖപ്പെടുത്തുക';
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    setServerError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById('form-top')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setBusy(true);
    try {
      const r = await api('/api/public/submit', { method: 'POST', body: { ...form, essay } });
      clearDraft();
      onDone(r);
      requestAnimationFrame(() => {
        document.getElementById('receipt')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err) {
      setServerError(err.message);
      if (err.data?.errors) setErrors(err.data.errors);
    } finally {
      setBusy(false);
    }
  }

  function discardDraft() {
    if (!window.confirm('ഡ്രാഫ്റ്റ് മായ്ക്കണോ? Clear everything you typed?')) return;
    clearDraft();
    setForm(EMPTY);
    setEssay('');
    setSavedAt('');
  }

  if (closed) {
    return <Alert kind="warn">രചനകൾ സ്വീകരിക്കാനുള്ള സമയപരിധി അവസാനിച്ചു. Submissions are now closed.</Alert>;
  }

  const pct = Math.min(100, (words / cfg.wordLimit) * 100);

  return (
    <form onSubmit={submit} noValidate className="space-y-6" id="form-top">
      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="font-serif text-xl font-bold text-brand-800">
          1. രജിസ്ട്രേഷൻ <span className="font-sans text-sm font-medium text-stone-500">Your details</span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="പൂർണ്ണ പേര്" sub="Full name" htmlFor="name" error={errors.name} className="sm:col-span-2">
            <input id="name" className={inputCls} value={form.name} onChange={set('name')} autoComplete="name" maxLength={100} />
          </Field>
          <Field label="ഫോൺ നമ്പർ" sub="Phone" htmlFor="phone" error={errors.phone}>
            <input id="phone" type="tel" inputMode="tel" className={inputCls} value={form.phone} onChange={set('phone')} autoComplete="tel" maxLength={24} />
          </Field>
          <Field label="വാട്സ്ആപ്പ് നമ്പർ" sub="WhatsApp" htmlFor="wa" error={errors.whatsapp}>
            <input id="wa" type="tel" inputMode="tel" className={inputCls} value={form.whatsapp} onChange={set('whatsapp')} maxLength={24} />
          </Field>
          <Field label="സ്ഥാപനം" sub="Institution" htmlFor="inst" error={errors.institution} className="sm:col-span-2">
            <input id="inst" className={inputCls} value={form.institution} onChange={set('institution')} maxLength={150} />
          </Field>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-brand-800">
            2. രചന <span className="font-sans text-sm font-medium text-stone-500">Your essay</span>
          </h2>
          <span className="text-xs text-stone-500">
            {savedAt === 'restored' ? 'ഡ്രാഫ്റ്റ് തിരികെ എടുത്തു' : savedAt && `ഡ്രാഫ്റ്റ് സേവ് ചെയ്തു ${savedAt}`}
          </span>
        </div>
        <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
          വിഷയം: <strong>{cfg.topic}</strong>
        </p>
        <textarea
          ref={taRef}
          value={essay}
          onChange={(e) => setEssay(e.target.value)}
          onPaste={onPaste}
          spellCheck={false}
          lang="ml"
          placeholder="ഇവിടെ നിങ്ങളുടെ രചന ടൈപ്പ് ചെയ്യുക…"
          aria-label="Essay"
          className={cx(
            inputCls,
            'min-h-[22rem] resize-y bg-[#fffdf8] font-serif text-lg leading-8',
            (over || errors.essay) && 'border-red-500 focus:ring-red-600'
          )}
        />
        <div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-200">
            <div className={cx('h-full transition-all', over ? 'bg-red-600' : pct > 90 ? 'bg-amber-500' : 'bg-brand-600')} style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm">
            <span className={cx('font-semibold', over ? 'text-red-700' : 'text-stone-700')}>
              {words} / {cfg.wordLimit} വാക്കുകൾ
            </span>
            <span className="text-stone-500">{chars} അക്ഷരങ്ങൾ (characters)</span>
          </div>
          {errors.essay && <p className="mt-1 text-sm text-red-700">{errors.essay}</p>}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <label className="flex cursor-pointer items-start gap-3 text-base leading-7">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-2 h-5 w-5 flex-none accent-brand-700" />
          <span>ഞാൻ നിയമാവലി വായിച്ചു മനസ്സിലാക്കി. ഇത് എന്റെ സ്വന്തം മൗലിക രചനയാണ്.</span>
        </label>
        {errors.agree && <p className="text-sm text-red-700">{errors.agree}</p>}
        <Alert kind="error">{serverError}</Alert>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="gold" disabled={busy} className="px-8 py-3 text-base">
            {busy ? 'സമർപ്പിക്കുന്നു…' : 'സമർപ്പിക്കുക · Submit'}
          </Button>
          <Button variant="ghost" onClick={discardDraft}>
            ഡ്രാഫ്റ്റ് മായ്ക്കുക
          </Button>
        </div>
        <p className="text-sm text-stone-500">സമർപ്പിച്ച ശേഷം രചന മാറ്റാൻ കഴിയില്ല. Please check your essay before submitting; it cannot be edited afterwards.</p>
      </section>
    </form>
  );
}

// ---------------------------------------------------------------- receipt
function Receipt({ result, cfg }) {
  const [copied, setCopied] = useState(false);
  const when = formatIST(result.submittedAt, { dateStyle: 'long', timeStyle: 'short' }) + ' IST';

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.entryCode);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = result.entryCode;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function download() {
    const txt = [
      cfg.organizer,
      `${cfg.titleMl} / ${cfg.titleEn}`,
      '----------------------------------------',
      `Entry Code : ${result.entryCode}`,
      `Name       : ${result.name}`,
      `Institution: ${result.institution}`,
      `Words      : ${result.wordCount}`,
      `Submitted  : ${when}`,
      '----------------------------------------',
      'Keep this code safe. Results are announced using the Entry Code.',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + txt], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `receipt-${result.entryCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-4">
      <Alert kind="success" className="no-print text-base">
        നിങ്ങളുടെ രചന വിജയകരമായി സമർപ്പിച്ചു. Your essay has been submitted.
      </Alert>
      <div id="receipt" className="scroll-mt-6 rounded-2xl border-2 border-brand-700 bg-white p-6 text-center shadow-md">
        <p className="text-sm font-medium text-stone-500">{cfg.organizer}</p>
        <p className="font-serif text-lg font-bold text-brand-800">{cfg.titleMl}</p>
        <p className="mt-5 text-sm uppercase tracking-widest text-stone-500">നിങ്ങളുടെ എൻട്രി കോഡ് · Entry Code</p>
        <p className="my-2 font-mono text-5xl font-bold tracking-wider text-brand-800 sm:text-6xl">{result.entryCode}</p>
        <dl className="mx-auto mt-5 grid max-w-sm gap-1 text-left text-sm">
          <Row k="പേര് · Name" v={result.name} />
          <Row k="സ്ഥാപനം · Institution" v={result.institution} />
          <Row k="വാക്കുകൾ · Words" v={result.wordCount} />
          <Row k="സമയം · Submitted" v={when} />
        </dl>
        <p className="mt-5 text-sm text-stone-600">ഈ കോഡ് സൂക്ഷിച്ചുവെക്കുക. ഫലപ്രഖ്യാപനം എൻട്രി കോഡ് അടിസ്ഥാനമാക്കിയാണ്.</p>
      </div>
      <div className="no-print flex flex-wrap justify-center gap-3">
        <Button onClick={copy}>{copied ? 'കോപ്പി ചെയ്തു ✓' : 'കോഡ് കോപ്പി ചെയ്യുക'}</Button>
        <Button variant="outline" onClick={() => window.print()}>പ്രിന്റ് / PDF</Button>
        <Button variant="outline" onClick={download}>ഡൗൺലോഡ് (.txt)</Button>
      </div>
    </section>
  );
}

function Row({ k, v }) {
  return (
    <div className="flex justify-between gap-4 border-b border-stone-200 py-1.5">
      <dt className="text-stone-500">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}