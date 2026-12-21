import { useEffect } from 'react';

export const cx = (...a) => a.filter(Boolean).join(' ');

export const inputCls =
  'w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-stone-400 ' +
  'focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 disabled:bg-stone-100';

export function Field({ label, sub, error, htmlFor, children, className }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-stone-800">
        {label}
        {sub && <span className="ml-1.5 font-normal text-stone-500">{sub}</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

const variants = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 focus-visible:ring-brand-600 disabled:bg-stone-300',
  gold: 'bg-gold-500 text-white hover:bg-gold-600 focus-visible:ring-gold-500 disabled:bg-stone-300',
  outline: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 focus-visible:ring-stone-400',
  danger: 'bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-600 disabled:bg-stone-300',
  ghost: 'text-brand-700 hover:bg-brand-50 focus-visible:ring-brand-600',
};

export function Button({ variant = 'primary', className, type = 'button', ...p }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed',
        variants[variant],
        className
      )}
      {...p}
    />
  );
}

const alertCls = {
  info: 'border-brand-200 bg-brand-50 text-brand-900',
  error: 'border-red-200 bg-red-50 text-red-900',
  success: 'border-green-200 bg-green-50 text-green-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-900',
};
export function Alert({ kind = 'info', children, className }) {
  if (!children) return null;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cx('rounded-lg border px-4 py-3 text-sm', alertCls[kind], className)}>
      {children}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return <p className="py-10 text-center text-stone-500">{label}</p>;
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-8" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={cx('w-full rounded-2xl bg-white shadow-xl', wide ? 'max-w-3xl' : 'max-w-lg')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
          <h2 className="font-serif text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-2xl leading-none text-stone-500 hover:text-stone-800">
            ×
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Badge({ tone = 'stone', children }) {
  const tones = {
    stone: 'bg-stone-100 text-stone-700',
    green: 'bg-green-100 text-green-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-800',
    brand: 'bg-brand-100 text-brand-800',
  };
  return <span className={cx('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone])}>{children}</span>;
}

export function aiTone(verdict) {
  if (!verdict) return 'stone';
  if (verdict.startsWith('High')) return 'red';
  if (verdict.startsWith('Medium')) return 'amber';
  return 'green';
}
