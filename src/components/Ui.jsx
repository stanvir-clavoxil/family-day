import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { initials } from '../lib/card';
export const Spinner = () => <div className="flex justify-center py-16" role="status" aria-label="Loading"><span className="h-9 w-9 animate-spin rounded-full border-4 border-brand/20 border-t-brand" /></div>;
export const Notice = ({ kind = 'error', children }) => children ? <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-[15px] font-medium ${kind === 'error' ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-900'}`}>{children}</p> : null;
export function Face({ src, name, className = 'h-12 w-10' }) {
  return src ? <img src={src} alt={name} loading="lazy" className={`${className} shrink-0 rounded-lg bg-mist object-cover`} />
    : <span aria-hidden="true" className={`${className} inline-flex shrink-0 items-center justify-center rounded-lg bg-brand/10 font-display font-semibold text-brand`}>{initials(name)}</span>;
}
export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(); const close = useRef(onClose); close.current = onClose;
  useEffect(() => { const prev = document.activeElement; ref.current.showModal(); return () => prev?.focus?.(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); close.current?.(); }} className={`m-auto w-[calc(100%-1.5rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[94dvh] overflow-y-auto rounded-2xl bg-white p-4 text-ink shadow-2xl backdrop:bg-brand-dark/60 sm:p-6`}>
    <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2>{onClose && <button type="button" className="btn-mini" onClick={onClose} aria-label="Close"><X size={18} /></button>}</div>{children}</dialog>;
}
export const Confirm = ({ title, text, action, danger, busy, onYes, onNo }) => <Modal title={title} onClose={onNo}><p className="mb-5">{text}</p>
  <div className="flex justify-end gap-2"><button className="btn btn-line" onClick={onNo}>Cancel</button><button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onYes}>{action}</button></div></Modal>;
// Developer credit. The sticky offset keeps it at the bottom of short pages without changing the page's own layout.
export const Credit = ({ className = 'sticky top-[100vh] px-4 pt-6 text-ink/70', name = 'text-brand', size = 'text-xs' }) => <footer lang="en" className={`text-center ${size} tracking-wide ${className}`}>This Portal is Developed by <span className={`whitespace-nowrap font-semibold ${name}`}>Sharif Tanvir</span></footer>;
