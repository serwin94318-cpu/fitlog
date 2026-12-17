import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';

export const cx = (...a) => a.filter(Boolean).join(' ');

// ---------- 全螢幕底部抽屜 ----------
export function Sheet({ open, onClose, title, children, action, full = true }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/70 fade-in" onClick={onClose} />
      <div className={cx('relative bg-bg border-t border-line rounded-t-3xl flex flex-col sheet-in', full ? 'h-[94dvh]' : 'max-h-[90dvh]')}>
        <div className="flex items-center gap-2 px-4 pt-3 pb-3 border-b border-line">
          <button className="icon-btn" onClick={onClose} aria-label="關閉"><X size={22} /></button>
          <h2 className="flex-1 text-lg font-semibold truncate">{title}</h2>
          {action}
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-safe">{children}</div>
      </div>
    </div>
  );
}

// ---------- 確認對話框 + Toast ----------
const DialogCtx = createContext(null);
export const useDialog = () => useContext(DialogCtx);

export function DialogProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const [toast, setToast] = useState(null);
  const tRef = useRef();
  const confirm = useCallback((opts) => new Promise((resolve) => setDlg({ ...opts, resolve })), []);
  const notify = useCallback((msg, kind = 'ok') => {
    clearTimeout(tRef.current);
    setToast({ msg, kind, k: Date.now() });
    tRef.current = setTimeout(() => setToast(null), 2600);
  }, []);
  const close = (v) => { dlg?.resolve(v); setDlg(null); };
  return (
    <DialogCtx.Provider value={{ confirm, notify }}>
      {children}
      {dlg && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/75 fade-in" onClick={() => close(false)} />
          <div className="relative w-full max-w-sm card p-5 pop-in">
            <h3 className="text-lg font-semibold">{dlg.title}</h3>
            {dlg.message && <p className="mt-2 text-muted text-[15px] leading-relaxed">{dlg.message}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button className="btn btn-ghost" onClick={() => close(false)}>{dlg.cancelText || '取消'}</button>
              <button className={cx('btn', dlg.danger ? 'btn-danger' : 'btn-primary')} onClick={() => close(true)}>{dlg.okText || '確定'}</button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div key={toast.k} className="fixed left-1/2 -translate-x-1/2 top-safe z-[70] pointer-events-none w-[min(92vw,420px)]">
          <div className={cx('pop-in rounded-2xl px-4 py-3 text-[15px] font-medium shadow-xl border text-center',
            toast.kind === 'err' ? 'bg-red-950 border-red-500/50 text-red-200' : 'bg-[#0f2418] border-accent/60 text-white')}>{toast.msg}</div>
        </div>
      )}
    </DialogCtx.Provider>
  );
}

// ---------- 小元件 ----------
export function Segmented({ value, options, onChange }) {
  return (
    <div className="grid bg-bg border border-line rounded-xl p-1" style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('h-10 rounded-lg text-[15px] font-medium transition', value === o.value ? 'bg-accent text-black' : 'text-muted')}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, fmt = (v) => v, label }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="step-btn" aria-label={`減少${label || ''}`} onClick={() => onChange(Math.max(min, value - step))}><Minus size={18} /></button>
      <div className="min-w-[3.5rem] text-center font-semibold tabular-nums">{fmt(value)}</div>
      <button type="button" className="step-btn" aria-label={`增加${label || ''}`} onClick={() => onChange(Math.min(max, value + step))}><Plus size={18} /></button>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="w-full flex items-center gap-3 py-3 text-left">
      <div className="flex-1">
        <div className="text-[16px]">{label}</div>
        {hint && <div className="text-[13px] text-muted">{hint}</div>}
      </div>
      <span className={cx('w-12 h-7 rounded-full relative transition', checked ? 'bg-accent' : 'bg-line')}>
        <span className={cx('absolute top-1 w-5 h-5 rounded-full bg-white transition-all', checked ? 'left-6' : 'left-1')} />
      </span>
    </button>
  );
}

export function Chip({ active, children, onClick, className }) {
  return (
    <button type="button" onClick={onClick}
      className={cx('shrink-0 h-9 px-4 rounded-full border text-[14px] font-medium transition',
        active ? 'bg-white text-black border-white' : 'border-line text-muted bg-card', className)}>{children}</button>
  );
}

export function Empty({ icon: Icon, title, text, children }) {
  return (
    <div className="card border-dashed p-8 text-center flex flex-col items-center">
      {Icon && <Icon size={36} className="text-line2 mb-3" />}
      <div className="font-semibold">{title}</div>
      {text && <div className="text-muted text-[14px] mt-1">{text}</div>}
      {children}
    </div>
  );
}

export const Section = ({ title, right, children, className }) => (
  <section className={cx('mt-6', className)}>
    <div className="flex items-end justify-between mb-2 px-1">
      <h2 className="text-[13px] font-semibold text-muted">{title}</h2>
      {right}
    </div>
    {children}
  </section>
);
