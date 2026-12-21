import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../shared/api.js';
import { formatIST } from '../shared/text.js';
import LoginForm from '../shared/LoginForm.jsx';
import { Alert, Badge, Button, Field, Modal, Spinner, aiTone, cx, inputCls } from '../shared/ui.jsx';

const A = '/api/admin';

export default function App() {
  const [auth, setAuth] = useState({ state: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const me = await api(`${A}/me`);
      setAuth({ state: 'in', ...me });
    } catch {
      setAuth({ state: 'out' });
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  if (auth.state === 'loading') return <Spinner />;
  if (auth.state === 'out') {
    return <LoginForm title="Organizer Console" subtitle="Authorised organizers only" endpoint={`${A}/login`} onSuccess={refresh} />;
  }
  if (auth.mustChange) return <ForceChange onDone={refresh} />;
  return <Dashboard username={auth.username} onLogout={() => api(`${A}/logout`, { method: 'POST' }).then(() => setAuth({ state: 'out' }))} onRenamed={refresh} />;
}

// ------------------------------------------------------------ first login
function ForceChange({ onDone }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Alert kind="warn" className="mb-4">
        <strong>You are using the default login (ADMIN / PASSWORD).</strong> Anyone can guess this. Choose your own username and a strong password to continue.
      </Alert>
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <AccountForm forced onDone={onDone} />
      </div>
    </div>
  );
}

function AccountForm({ forced, defaultUsername = '', onDone }) {
  const [f, setF] = useState({ currentPassword: '', newUsername: forced ? '' : defaultUsername, newPassword: '', confirm: '' });
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setMsg({});
    if (f.newPassword !== f.confirm) return setMsg({ kind: 'error', text: 'The two new passwords do not match' });
    if (forced && !f.newPassword) return setMsg({ kind: 'error', text: 'Choose a new password' });
    setBusy(true);
    try {
      await api(`${A}/account`, {
        method: 'PUT',
        body: { currentPassword: f.currentPassword, newUsername: f.newUsername, newPassword: f.newPassword },
      });
      setMsg({ kind: 'success', text: 'Saved.' });
      setF((s) => ({ ...s, currentPassword: '', newPassword: '', confirm: '' }));
      onDone?.();
    } catch (err) {
      setMsg({ kind: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="font-serif text-xl font-bold text-brand-800">{forced ? 'Set your admin login' : 'Admin username & password'}</h2>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <Field label="Current password" htmlFor="cp">
        <input id="cp" type="password" autoComplete="current-password" className={inputCls} value={f.currentPassword} onChange={set('currentPassword')} required />
      </Field>
      <Field label="New username" htmlFor="nu">
        <input id="nu" className={inputCls} value={f.newUsername} onChange={set('newUsername')} autoComplete="username" minLength={3} maxLength={50} required />
      </Field>
      <Field label={forced ? 'New password' : 'New password'} sub={forced ? '(min 8 characters)' : '(leave empty to keep current)'} htmlFor="np">
        <input id="np" type="password" autoComplete="new-password" className={inputCls} value={f.newPassword} onChange={set('newPassword')} minLength={8} required={forced} />
      </Field>
      <Field label="Confirm new password" htmlFor="cf">
        <input id="cf" type="password" autoComplete="new-password" className={inputCls} value={f.confirm} onChange={set('confirm')} required={forced || !!f.newPassword} />
      </Field>
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
    </form>
  );
}

// ------------------------------------------------------------ dashboard
const TABS = [
  ['subs', 'Entries'],
  ['judging', 'Assign to judge'],
  ['results', 'Scores'],
  ['judge', 'Judge login'],
  ['rules', 'Rules'],
  ['security', 'Account & Security'],
];

function Dashboard({ username, onLogout, onRenamed }) {
  const [tab, setTab] = useState('subs');
  return (
    <div className="min-h-screen">
      <header className="border-b-4 border-gold-500 bg-brand-900 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <h1 className="font-serif text-lg font-bold sm:text-xl">Organizer Console</h1>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-brand-100 sm:inline">{username}</span>
            <button onClick={onLogout} className="rounded-lg border border-white/30 px-3 py-1.5 hover:bg-white/10">Sign out</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3" aria-label="Sections">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cx('whitespace-nowrap rounded-t-lg px-4 py-2 text-sm font-medium', tab === k ? 'bg-paper text-brand-900' : 'text-brand-100 hover:bg-white/10')}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {tab === 'subs' && <Submissions />}
        {tab === 'judging' && <Assign />}
        {tab === 'results' && <Results />}
        {tab === 'judge' && <JudgeAccount />}
        {tab === 'rules' && <Rules />}
        {tab === 'security' && (
          <div className="max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <AccountForm defaultUsername={username} onDone={onRenamed} />
          </div>
        )}
      </main>
    </div>
  );
}

function useLoad(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    return api(path).then(setData).catch((e) => setError(e.message));
  }, [path]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, reload: load };
}

const Table = ({ children }) => (
  <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
    <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
  </div>
);
const Th = ({ children, className }) => <th className={cx('whitespace-nowrap bg-stone-50 px-3 py-2.5 font-semibold text-stone-600', className)}>{children}</th>;
const Td = ({ children, className }) => <td className={cx('border-t border-stone-100 px-3 py-2.5 align-top', className)}>{children}</td>;

// ------------------------------------------------------------ entries
function Submissions() {
  const { data, error, reload } = useLoad(`${A}/submissions`);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.submissions || []).filter(
      (r) => !s || [r.entry_code, r.name, r.phone, r.whatsapp, r.institution].some((v) => String(v).toLowerCase().includes(s))
    );
  }, [data, q]);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-bold">Entries <span className="font-sans text-base font-normal text-stone-500">({data.submissions.length})</span></h2>
        <div className="flex flex-wrap gap-2">
          <input className={cx(inputCls, 'w-56 py-2')} placeholder="Search name, code, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
          <a href={`${A}/export.csv`} className="inline-flex items-center rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">Export CSV</a>
        </div>
      </div>
      <Table>
        <thead>
          <tr><Th>Code</Th><Th>Name</Th><Th>Phone</Th><Th>WhatsApp</Th><Th>Institution</Th><Th>Words</Th><Th>AI check</Th><Th>Submitted</Th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="cursor-pointer hover:bg-brand-50" onClick={() => setOpen(r.entry_code)}>
              <Td className="font-mono font-semibold text-brand-800">{r.entry_code}</Td>
              <Td>{r.name}</Td>
              <Td>{r.phone}</Td>
              <Td>{r.whatsapp}</Td>
              <Td>{r.institution}</Td>
              <Td>{r.word_count}</Td>
              <Td><Badge tone={aiTone(r.ai_verdict)}>{r.ai_risk_score ?? '–'}% · {(r.ai_verdict || '').replace(' AI Likelihood', '')}</Badge></Td>
              <Td className="whitespace-nowrap">{formatIST(r.created_at)}</Td>
            </tr>
          ))}
          {!rows.length && <tr><Td className="py-8 text-center text-stone-500" colSpan={8}>No entries yet.</Td></tr>}
        </tbody>
      </Table>
      {open && <EntryModal code={open} onClose={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

function EntryModal({ code, onClose }) {
  const { data, error, reload } = useLoad(`${A}/submissions/${code}`);
  const [busy, setBusy] = useState(false);
  async function recheck() {
    setBusy(true);
    try { await api(`${A}/submissions/${code}/recheck`, { method: 'POST' }); await reload(); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Entry ${code}`} onClose={onClose} wide>
      {error && <Alert kind="error">{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && (
        <div className="space-y-4">
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {[['Name', data.name], ['Institution', data.institution], ['Phone', data.phone], ['WhatsApp', data.whatsapp],
              ['Submitted', formatIST(data.created_at)], ['Words / characters', `${data.word_count} / ${data.char_count}`]].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-stone-100 py-1"><dt className="text-stone-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2"><strong>AI-content check</strong><Badge tone={aiTone(data.ai_verdict)}>{data.ai_risk_score}% · {data.ai_verdict}</Badge></div>
              <Button variant="outline" onClick={recheck} disabled={busy} className="px-3 py-1.5">{busy ? 'Checking…' : 'Re-run check'}</Button>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200"><div className={cx('h-full', data.ai_risk_score >= 65 ? 'bg-red-600' : data.ai_risk_score >= 35 ? 'bg-amber-500' : 'bg-green-600')} style={{ width: `${data.ai_risk_score}%` }} /></div>
            <p className="mt-2 text-stone-700">{data.ai_explanation}</p>
            <p className="mt-1 text-xs text-stone-500">Source: {data.ai_source}. Automated detection is only a hint and can be wrong, especially for Malayalam. Always review manually before disqualifying anyone.</p>
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold text-stone-600">Essay</h3>
            <div className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-lg border border-stone-200 bg-[#fffdf8] p-4 font-serif text-base leading-8">{data.essay}</div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------ assignment
function Assign() {
  const { data, error, reload } = useLoad(`${A}/submissions`);
  const [sel, setSel] = useState(new Set());
  const [filter, setFilter] = useState('all');
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => (data?.submissions || []).filter((r) => filter === 'all' || (filter === 'assigned' ? r.assigned : !r.assigned)), [data, filter]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const toggle = (c) => setSel((s) => { const n = new Set(s); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const allShown = rows.length > 0 && rows.every((r) => sel.has(r.entry_code));
  const toggleAll = () => setSel(allShown ? new Set() : new Set(rows.map((r) => r.entry_code)));

  async function run(path, body, label) {
    setBusy(true); setMsg({});
    try {
      const r = await api(`${A}/${path}`, { method: 'POST', body });
      setMsg({ kind: 'success', text: `${label}: ${r.assigned ?? r.unassigned} essay(s).` });
      setSel(new Set());
      await reload();
    } catch (e) { setMsg({ kind: 'error', text: e.message }); } finally { setBusy(false); }
  }

  const unassignedCount = data.submissions.filter((r) => !r.assigned).length;

  return (
    <div className="space-y-4">
      <h2 className="font-serif text-xl font-bold">Assign essays to the judge</h2>
      <p className="text-sm text-stone-600">The judge only ever sees the Entry Code and the essay text. Names, phone numbers and institutions are never sent to the judge portal.</p>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || !sel.size} onClick={() => run('assign', { entryCodes: [...sel] }, 'Assigned')}>Assign selected ({sel.size})</Button>
        <Button variant="gold" disabled={busy || !unassignedCount} onClick={() => run('assign', { all: true }, 'Assigned')}>Assign all unassigned ({unassignedCount})</Button>
        <Button variant="outline" disabled={busy || !sel.size} onClick={() => run('unassign', { entryCodes: [...sel] }, 'Removed from judge')}>Unassign selected</Button>
        <select className={cx(inputCls, 'ml-auto w-auto py-2')} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
          <option value="all">All</option><option value="unassigned">Not assigned</option><option value="assigned">Assigned</option>
        </select>
      </div>
      <Table>
        <thead><tr><Th className="w-10"><input type="checkbox" checked={allShown} onChange={toggleAll} aria-label="Select all shown" className="h-4 w-4 accent-brand-700" /></Th><Th>Entry code</Th><Th>Words</Th><Th>Assigned</Th><Th>Judge status</Th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-brand-50">
              <Td><input type="checkbox" checked={sel.has(r.entry_code)} onChange={() => toggle(r.entry_code)} aria-label={`Select ${r.entry_code}`} className="h-4 w-4 accent-brand-700" /></Td>
              <Td className="font-mono font-semibold text-brand-800">{r.entry_code}</Td>
              <Td>{r.word_count}</Td>
              <Td>{r.assigned ? <Badge tone="brand">Assigned</Badge> : <Badge>Not assigned</Badge>}</Td>
              <Td>{r.score_status === 'submitted' ? <Badge tone="green">Scored · {r.score_total}</Badge> : r.score_status === 'draft' ? <Badge tone="amber">Draft</Badge> : r.assigned ? <Badge>Pending</Badge> : '–'}</Td>
            </tr>
          ))}
          {!rows.length && <tr><Td colSpan={5} className="py-8 text-center text-stone-500">Nothing to show.</Td></tr>}
        </tbody>
      </Table>
    </div>
  );
}

// ------------------------------------------------------------ results
function Results() {
  const { data, error } = useLoad(`${A}/results`);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  const done = data.results.filter((r) => r.status === 'submitted');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-bold">Judge scores <span className="font-sans text-base font-normal text-stone-500">({done.length} of {data.results.length} scored)</span></h2>
        <a href={`${A}/results.csv`} className="inline-flex items-center rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">Export CSV</a>
      </div>
      <Table>
        <thead><tr><Th>Rank</Th><Th>Code</Th><Th>Name</Th><Th>Institution</Th>{data.rubric.map((r) => <Th key={r.key}>{r.labelEn} /{r.max}</Th>)}<Th>Total</Th><Th>Status</Th><Th>Judge notes</Th></tr></thead>
        <tbody>
          {data.results.map((r, i) => (
            <tr key={r.entry_code} className="hover:bg-brand-50">
              <Td className="font-semibold">{r.status === 'submitted' ? i + 1 : '–'}</Td>
              <Td className="font-mono font-semibold text-brand-800">{r.entry_code}</Td>
              <Td>{r.name}</Td><Td>{r.institution}</Td>
              {data.rubric.map((c) => <Td key={c.key}>{r[c.key] ?? '–'}</Td>)}
              <Td className="font-bold">{r.total ?? '–'}</Td>
              <Td>{r.status === 'submitted' ? <Badge tone="green">Submitted</Badge> : r.status === 'draft' ? <Badge tone="amber">Draft</Badge> : <Badge>Pending</Badge>}</Td>
              <Td className="max-w-xs whitespace-pre-wrap">{r.notes}</Td>
            </tr>
          ))}
          {!data.results.length && <tr><Td colSpan={9} className="py-8 text-center text-stone-500">No essays have been assigned to the judge yet.</Td></tr>}
        </tbody>
      </Table>
    </div>
  );
}

// ------------------------------------------------------------ judge login
function JudgeAccount() {
  const { data, error, reload } = useLoad(`${A}/judge-account`);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState({});
  useEffect(() => { if (data) setUsername(data.username); }, [data]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;

  async function save(e) {
    e.preventDefault(); setMsg({});
    try {
      await api(`${A}/judge-account`, { method: 'PUT', body: { username, password } });
      setPassword(''); setMsg({ kind: 'success', text: 'Judge login saved. Any judge who was signed in has been signed out.' });
      reload();
    } catch (err) { setMsg({ kind: 'error', text: err.message }); }
  }
  return (
    <form onSubmit={save} className="max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="font-serif text-xl font-bold text-brand-800">Judge portal login</h2>
      <p className="text-sm text-stone-600">The judge signs in at the <code className="rounded bg-stone-100 px-1">/judge</code> address with these details. {data.configured ? 'Passwords are stored hashed, so the current one cannot be shown; leave the password empty to keep it.' : 'No judge login exists yet. Create one.'}</p>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <Field label="Judge username" htmlFor="ju"><input id="ju" className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={50} required autoComplete="off" /></Field>
      <Field label="Judge password" sub={data.configured ? '(leave empty to keep current)' : '(min 8 characters)'} htmlFor="jp"><input id="jp" type="text" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required={!data.configured} autoComplete="off" /></Field>
      <Button type="submit">Save judge login</Button>
    </form>
  );
}

// ------------------------------------------------------------ rules
const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function Rules() {
  const { data, error } = useLoad(`${A}/settings`);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({});
  useEffect(() => { if (data) setF({ rules: data.rules, topic: data.topic, wordLimit: data.wordLimit, language: data.language, deadline: toLocalInput(data.deadline) }); }, [data]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!f) return <Spinner />;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault(); setMsg({});
    try {
      await api(`${A}/settings`, { method: 'PUT', body: { ...f, wordLimit: Number(f.wordLimit), deadline: new Date(f.deadline).toISOString() } });
      setMsg({ kind: 'success', text: 'Saved. The public page now shows the updated rules.' });
    } catch (err) { setMsg({ kind: 'error', text: err.message }); }
  }
  return (
    <form onSubmit={save} className="max-w-2xl space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="font-serif text-xl font-bold text-brand-800">Competition rules (നിയമാവലി)</h2>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      <Field label="Rules text" sub="(start a line with * to make a bullet point)" htmlFor="r">
        <textarea id="r" rows={9} className={cx(inputCls, 'font-serif leading-7')} value={f.rules} onChange={set('rules')} required />
      </Field>
      <Field label="Topic" htmlFor="t"><input id="t" className={inputCls} value={f.topic} onChange={set('topic')} required /></Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Word limit" htmlFor="w"><input id="w" type="number" min={50} max={10000} className={inputCls} value={f.wordLimit} onChange={set('wordLimit')} required /></Field>
        <Field label="Language" htmlFor="l"><input id="l" className={inputCls} value={f.language} onChange={set('language')} required /></Field>
        <Field label="Deadline" sub="(your device time)" htmlFor="d"><input id="d" type="datetime-local" className={inputCls} value={f.deadline} onChange={set('deadline')} required /></Field>
      </div>
      <p className="text-sm text-stone-500">New submissions are refused automatically after the deadline. Move the deadline later to reopen submissions.</p>
      <Button type="submit">Save rules</Button>
    </form>
  );
}
