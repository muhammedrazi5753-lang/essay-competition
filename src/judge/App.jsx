import { useCallback, useEffect, useState } from 'react';
import { api } from '../shared/api.js';
import LoginForm from '../shared/LoginForm.jsx';
import { Alert, Badge, Button, Spinner, cx, inputCls } from '../shared/ui.jsx';

const J = '/api/judge';

export default function App() {
  const [auth, setAuth] = useState({ state: 'loading' });
  const [open, setOpen] = useState(null); // entry code being judged

  const refresh = useCallback(async () => {
    try {
      const me = await api(`${J}/me`);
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
    return <LoginForm title="Judging Portal" subtitle="ജഡ്ജുമാർക്ക് മാത്രം" endpoint={`${J}/login`} onSuccess={refresh} />;
  }

  const logout = () => api(`${J}/logout`, { method: 'POST' }).then(() => { setOpen(null); setAuth({ state: 'out' }); });
  return (
    <div className="min-h-screen">
      <header className="border-b-4 border-gold-500 bg-brand-900 text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <h1 className="font-serif text-lg font-bold sm:text-xl">Judging Portal · വിധിനിർണ്ണയം</h1>
          <button onClick={logout} className="rounded-lg border border-white/30 px-3 py-1.5 text-sm hover:bg-white/10">Sign out</button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">
        {open ? <Judge code={open} onBack={() => setOpen(null)} onExpired={() => setAuth({ state: 'out' })} /> : <List onOpen={setOpen} onExpired={() => setAuth({ state: 'out' })} />}
      </main>
    </div>
  );
}

function statusBadge(s, total) {
  if (s === 'submitted') return <Badge tone="green">Submitted · {total}</Badge>;
  if (s === 'draft') return <Badge tone="amber">Draft saved</Badge>;
  return <Badge>Pending</Badge>;
}

function List({ onOpen, onExpired }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api(`${J}/essays`).then(setData).catch((e) => (e.status === 401 ? onExpired() : setError(e.message)));
  }, [onExpired]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;
  const done = data.essays.filter((e) => e.status === 'submitted').length;
  return (
    <div className="space-y-4">
      <h2 className="font-serif text-xl font-bold">
        നിങ്ങൾക്ക് നൽകിയ രചനകൾ <span className="font-sans text-base font-normal text-stone-500">({done} / {data.essays.length} പൂർത്തിയായി)</span>
      </h2>
      {!data.essays.length && <Alert>ഇതുവരെ രചനകളൊന്നും നൽകിയിട്ടില്ല. No essays have been assigned to you yet.</Alert>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.essays.map((e) => (
          <li key={e.entryCode}>
            <button onClick={() => onOpen(e.entryCode)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-brand-500 hover:shadow">
              <div>
                <div className="font-mono text-2xl font-bold text-brand-800">{e.entryCode}</div>
                <div className="text-sm text-stone-500">{e.wordCount} വാക്കുകൾ</div>
              </div>
              {statusBadge(e.status, e.total)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Judge({ code, onBack, onExpired }) {
  const [d, setD] = useState(null);
  const [vals, setVals] = useState({});
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('pending');

  useEffect(() => {
    api(`${J}/essays/${code}`)
      .then((r) => {
        setD(r);
        setVals(Object.fromEntries(r.rubric.map((c) => [c.key, r.score?.[c.key] ?? ''])));
        setNotes(r.score?.notes || '');
        setStatus(r.score?.status || 'pending');
      })
      .catch((e) => (e.status === 401 ? onExpired() : setMsg({ kind: 'error', text: e.message })));
  }, [code, onExpired]);

  if (!d) return msg.text ? <Alert kind="error">{msg.text}</Alert> : <Spinner />;

  const total = d.rubric.reduce((s, c) => s + (Number(vals[c.key]) || 0), 0);
  const maxTotal = d.rubric.reduce((s, c) => s + c.max, 0);

  async function save(submit) {
    setBusy(true);
    setMsg({});
    try {
      const r = await api(`${J}/essays/${code}/score`, { method: 'PUT', body: { ...vals, notes, submit } });
      setStatus(r.status);
      setMsg({ kind: 'success', text: submit ? 'സ്കോർ സമർപ്പിച്ചു. Score submitted.' : 'ഡ്രാഫ്റ്റ് സേവ് ചെയ്തു. Draft saved.' });
    } catch (e) {
      if (e.status === 401) return onExpired();
      setMsg({ kind: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="text-sm font-medium text-brand-700 hover:underline">← പട്ടികയിലേക്ക് മടങ്ങുക</button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-3xl font-bold text-brand-800">{d.entryCode}</h2>
        <div className="flex items-center gap-3 text-sm text-stone-600">
          <span>{d.wordCount} വാക്കുകൾ (words)</span>
          <span>{d.charCount} അക്ഷരങ്ങൾ</span>
          {statusBadge(status, total)}
        </div>
      </div>

      <article className="whitespace-pre-wrap rounded-2xl border border-stone-200 bg-[#fffdf8] p-5 font-serif text-lg leading-9 shadow-sm sm:p-7">{d.essay}</article>

      <section className="space-y-4 rounded-2xl border-2 border-gold-400 bg-white p-5 shadow-sm">
        <h3 className="font-serif text-lg font-bold text-brand-800">മൂല്യനിർണ്ണയം · Scoring</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          {d.rubric.map((c) => (
            <label key={c.key} className="block">
              <span className="mb-1.5 block text-sm font-medium">{c.labelMl} <span className="font-normal text-stone-500">{c.labelEn} (0–{c.max})</span></span>
              <input type="number" inputMode="numeric" min={0} max={c.max} step={1} className={inputCls} value={vals[c.key]}
                onChange={(e) => setVals((v) => ({ ...v, [c.key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <div className="flex items-baseline justify-between rounded-lg bg-brand-50 px-4 py-3">
          <span className="font-medium">ആകെ · Total</span>
          <span className="text-3xl font-bold text-brand-800">{total}<span className="text-base font-normal text-stone-500"> / {maxTotal}</span></span>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">കുറിപ്പ് <span className="font-normal text-stone-500">Notes / remarks</span></span>
          <textarea rows={4} maxLength={2000} className={cx(inputCls, 'leading-7')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={busy} onClick={() => save(false)}>ഡ്രാഫ്റ്റ് സേവ് ചെയ്യുക</Button>
          <Button variant="gold" disabled={busy} onClick={() => save(true)}>{status === 'submitted' ? 'സ്കോർ പുതുക്കുക · Update' : 'സമർപ്പിക്കുക · Submit'}</Button>
        </div>
      </section>
    </div>
  );
}
