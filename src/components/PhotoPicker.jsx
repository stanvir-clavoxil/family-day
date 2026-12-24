import { useEffect, useRef, useState } from 'react';
import { Camera, Crop, Images, RotateCw } from 'lucide-react';
import { Modal } from './Ui';
import { OUT_H, OUT_W, clampView, decode, exportPhoto, paint, rotate90 } from '../lib/image';
import { useLang } from '../lib/i18n';

function Editor({ source, onUse, onCancel }) {
  const { t } = useLang(); const cv = useRef(); const pts = useRef(new Map()); const [src, setSrc] = useState(source); const [busy, setBusy] = useState(false);
  const [view, setView] = useState({ zoom: 1, x: 0.5, y: source.height > source.width * 1.25 ? 0.42 : 0.5 });
  useEffect(() => { const x = cv.current.getContext('2d'); x.clearRect(0, 0, OUT_W, OUT_H); paint(x, src, view); }, [src, view]);
  const move = (e) => {
    const p = pts.current; if (!p.has(e.pointerId)) return; const old = [...p.values()].map((v) => ({ ...v })); p.set(e.pointerId, { x: e.clientX, y: e.clientY }); const now = [...p.values()];
    const mid = (a) => ({ x: a.reduce((s, v) => s + v.x, 0) / a.length, y: a.reduce((s, v) => s + v.y, 0) / a.length }); const a = mid(old), b = mid(now); const k = OUT_W / cv.current.getBoundingClientRect().width;
    const dist = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y); const grow = now.length === 2 && dist(old) > 10 ? dist(now) / dist(old) : 1;
    setView((v) => { const c = clampView(src, v); return clampView(src, { zoom: Math.min(4, Math.max(1, v.zoom * grow)), x: c.x - ((b.x - a.x) * k) / (c.scale * src.width), y: c.y - ((b.y - a.y) * k) / (c.scale * src.height) }); });
  };
  const drop = (e) => pts.current.delete(e.pointerId);
  const nudge = (e) => { const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key]; if (d) { e.preventDefault(); setView((v) => clampView(src, { ...v, x: v.x + d[0], y: v.y + d[1] })); } };
  return <Modal title={t.photo} onClose={onCancel}><p className="mb-3 text-center">{t.drag}</p>
    <canvas ref={cv} width={OUT_W} height={OUT_H} tabIndex={0} aria-label={t.drag} onKeyDown={nudge} className="mx-auto block h-auto max-h-[52dvh] w-auto max-w-full cursor-grab rounded-2xl bg-mist" style={{ touchAction: 'none', aspectRatio: '4/5' }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />
    <div className="my-4 flex items-center gap-3"><label className="flex flex-1 items-center gap-3 font-semibold">{t.zoom}<input type="range" min="1" max="4" step="0.01" value={view.zoom} onChange={(e) => setView((v) => clampView(src, { ...v, zoom: +e.target.value }))} className="h-10 w-full accent-brand" /></label>
      <button type="button" className="btn btn-line" onClick={() => { setSrc(rotate90(src)); setView({ zoom: 1, x: 0.5, y: 0.5 }); }}><RotateCw size={18} />{t.rotate}</button></div>
    <button type="button" className="btn btn-lg btn-primary w-full" disabled={busy} onClick={async () => { setBusy(true); try { onUse(await exportPhoto(src, view)); } finally { setBusy(false); } }}>{t.use}</button></Modal>;
}
export default function PhotoPicker({ value, onChange, invalid }) { // value: {blob,url} | null
  const { t } = useLang(); const [src, setSrc] = useState(null); const [open, setOpen] = useState(false); const [err, setErr] = useState(false);
  const pick = async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr(false); try { setSrc(await decode(f)); setOpen(true); } catch { setErr(true); } };
  const input = (capture) => <input type="file" className="sr-only" accept="image/*,.heic,.heif" {...(capture ? { capture: 'environment' } : {})} onChange={pick} data-testid={capture ? 'camera' : 'gallery'} aria-invalid={invalid} />;
  const ring = 'focus-within:outline-3 focus-within:outline-gold';
  return <div>{value ? <div className="flex items-center gap-4"><img src={value.url} alt={t.photo} className="aspect-[4/5] w-32 rounded-2xl border-4 border-white object-cover shadow" />
      <div className="grid flex-1 gap-2">{src && <button type="button" className="btn btn-line" onClick={() => setOpen(true)}><Crop size={18} />{t.edit}</button>}
        <label className={`btn btn-line cursor-pointer ${ring}`}><Camera size={18} />{t.take}{input(true)}</label><label className={`btn btn-line cursor-pointer ${ring}`}><Images size={18} />{t.replace}{input(false)}</label></div></div>
    : <div className="grid grid-cols-2 gap-3">{[[true, Camera, t.take, 'btn-primary'], [false, Images, t.choose, 'btn-line']].map(([cap, I, text, c]) => <label key={text} className={`btn ${c} ${ring} min-h-24 cursor-pointer flex-col rounded-2xl text-center text-base`}><I size={28} />{text}{input(cap)}</label>)}</div>}
    {err && <p role="alert" className="mt-2 font-medium text-red-700">{t.photo_bad}</p>}
    {open && <Editor source={src} onCancel={() => setOpen(false)} onUse={(blob) => { if (value) URL.revokeObjectURL(value.url); onChange({ blob, url: URL.createObjectURL(blob) }); setOpen(false); }} />}</div>;
}
