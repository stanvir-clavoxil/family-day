import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Download, Images, RotateCw, Share2 } from 'lucide-react';
import { canvas, decode, loadImage, rotate90, toBlob } from '../lib/image';
import { save } from '../lib/files';
import { useLang } from '../lib/i18n';
import { Credit, Notice } from '../components/Ui';
import { TopBar } from '../components/Shell';

// x, y, r: centre and radius of each frame's photo opening, as a share of the picture's width.
export const FRAMES = { a: [0.4829, 0.4916, 0.3162], b: [0.49, 0.4669, 0.3018], i: [0.4852, 0.4725, 0.3066], j: [0.4884, 0.5092, 0.3361], p: [0.486, 0.4916, 0.3337] };
const SIZE = 1254; const file = (k, small) => `${import.meta.env.BASE_URL}frames/sylhet-${k}${small ? '-small' : ''}.webp`; const label = (k) => `Sylhet-${k.toUpperCase()}`;
const START = { zoom: 1, x: 0.5, y: 0.5 };
function clamp(src, v, r) { // the photo always fills the opening
  const d = 2 * (r * SIZE + 4); const s = (d / Math.min(src.width, src.height)) * v.zoom; const hx = d / (2 * s * src.width), hy = d / (2 * s * src.height);
  return { zoom: v.zoom, s, x: Math.min(1 - hx, Math.max(hx, v.x)), y: Math.min(1 - hy, Math.max(hy, v.y)) };
}
function draw(cv, frame, key, src, view) {
  const c = cv.getContext('2d'); const [x, y, r] = FRAMES[key]; c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, SIZE, SIZE);
  if (src) { const v = clamp(src, view, r); c.save(); c.beginPath(); c.arc(x * SIZE, y * SIZE, r * SIZE + 4, 0, Math.PI * 2); c.clip(); c.drawImage(src, x * SIZE - v.x * src.width * v.s, y * SIZE - v.y * src.height * v.s, src.width * v.s, src.height * v.s); c.restore(); }
  c.drawImage(frame, 0, 0, SIZE, SIZE);
}
export default function Frame() {
  const { t } = useLang(); const [key, setKey] = useState(''); const [frame, setFrame] = useState(null); const [src, setSrc] = useState(null); const [view, setView] = useState(START); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const cv = useRef(); const pts = useRef(new Map()); const r = key && FRAMES[key][2];
  useEffect(() => { document.title = `${t.frame} - Renata Family Day`; }, [t]);
  useEffect(() => { if (!key) return; let on = true; setErr(''); loadImage(file(key)).then((img) => on && setFrame({ key, img })).catch(() => on && setErr('network')); return () => { on = false; }; }, [key]);
  const ready = frame?.key === key && !!key;
  useEffect(() => { if (ready) draw(cv.current, frame.img, key, src, view); }, [ready, frame, key, src, view]);
  const pick = async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr(''); try { const s = await decode(f, 2400); setSrc(s); setView(START); } catch { setErr('photo_bad'); } };
  const pan = (dx, dy, grow = 1) => setView((v) => { const c = clamp(src, v, r); return clamp(src, { zoom: Math.min(4, Math.max(1, v.zoom * grow)), x: c.x - dx / (c.s * src.width), y: c.y - dy / (c.s * src.height) }, r); });
  const move = (e) => {
    const p = pts.current; if (!src || !p.has(e.pointerId)) return; const old = [...p.values()].map((v) => ({ ...v })); p.set(e.pointerId, { x: e.clientX, y: e.clientY }); const now = [...p.values()];
    const mid = (a) => [a.reduce((s, v) => s + v.x, 0) / a.length, a.reduce((s, v) => s + v.y, 0) / a.length]; const a = mid(old), b = mid(now); const k = SIZE / cv.current.getBoundingClientRect().width;
    const dist = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y); pan((b[0] - a[0]) * k, (b[1] - a[1]) * k, now.length === 2 && dist(old) > 10 ? dist(now) / dist(old) : 1);
  };
  const drop = (e) => pts.current.delete(e.pointerId);
  const nudge = (e) => { const d = { ArrowLeft: [-25, 0], ArrowRight: [25, 0], ArrowUp: [0, -25], ArrowDown: [0, 25] }[e.key]; if (d && src) { e.preventDefault(); pan(...d); } };
  const name = `Renata_Family_Day_${key && label(key)}.jpg`;
  const make = async () => { const c = canvas(SIZE, SIZE); draw(c, frame.img, key, src, view); return toBlob(c, 0.93); };
  const act = (fn) => async () => { setBusy(true); setErr(''); try { await fn(await make()); } catch (e) { if (e?.name !== 'AbortError') setErr('generic'); } finally { setBusy(false); } };
  const canShare = (() => { try { return !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })();
  const input = (capture) => <input type="file" className="sr-only" accept="image/*,.heic,.heif" {...(capture ? { capture: 'user' } : {})} onChange={pick} data-testid={capture ? 'frame-camera' : 'frame-gallery'} />; const ring = 'cursor-pointer focus-within:outline-3 focus-within:outline-gold';
  return <div className="min-h-dvh pb-10"><header className="border-b-4 border-gold"><TopBar wide /></header>
    <main className="mx-auto max-w-5xl px-4 pt-4"><Link to="/" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand"><ArrowLeft size={18} />{t.back}</Link>
      <h1 className="text-2xl font-bold sm:text-3xl">{t.frame}</h1><p className="mt-1 text-lg">{t.frameSub}</p>
      <div className="mt-5 grid gap-5 md:grid-cols-[1fr_1.1fr]"><div className="space-y-5">
        <fieldset className="card p-4 sm:p-5"><legend className="sr-only">{t.region}</legend><p aria-hidden="true" className="label">{t.pickRegion}</p><div className="grid grid-cols-3 gap-2.5">{Object.keys(FRAMES).map((k) => <label key={k} className={`cursor-pointer rounded-xl border-2 p-1.5 text-center font-semibold focus-within:outline-3 focus-within:outline-gold ${key === k ? 'border-brand bg-brand text-white' : 'border-brand/20 bg-white'}`}><input type="radio" name="region" className="sr-only" checked={key === k} onChange={() => { setKey(k); setView((v) => ({ ...v })); }} /><img src={file(k, true)} alt="" className="aspect-square w-full rounded-lg bg-white" />{label(k)}</label>)}</div></fieldset>
        {key && <section className="card p-4 sm:p-5"><p className="label">{t.pickPhoto}</p><div className="grid grid-cols-2 gap-3"><label className={`btn btn-line ${ring}`}><Camera size={18} />{t.take}{input(true)}</label><label className={`btn ${src ? 'btn-line' : 'btn-primary'} ${ring}`}><Images size={18} />{t.choose}{input(false)}</label></div><p className="mt-3 text-sm">{t.framePrivate}</p></section>}</div>
        {key && <section className="card self-start p-4 sm:p-5"><canvas ref={cv} width={SIZE} height={SIZE} tabIndex={src ? 0 : -1} aria-label={src ? t.drag : t.frame} data-ready={ready && !!src} onKeyDown={nudge} className={`mx-auto block aspect-square w-full max-w-md rounded-xl bg-mist ${src ? 'cursor-grab' : ''}`} style={{ touchAction: src ? 'none' : 'auto' }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />
          {src && <><p className="mt-3 text-center">{t.drag}</p><div className="my-3 flex items-center gap-3"><label className="flex flex-1 items-center gap-3 font-semibold">{t.zoom}<input type="range" min="1" max="4" step="0.01" value={view.zoom} onChange={(e) => setView((v) => clamp(src, { ...v, zoom: +e.target.value }, r))} className="h-10 w-full accent-brand" /></label><button type="button" className="btn btn-line" onClick={() => { setSrc(rotate90(src)); setView(START); }}><RotateCw size={18} />{t.rotate}</button></div>
            <div className="grid gap-3"><button type="button" className="btn btn-lg btn-primary" disabled={busy || !ready} onClick={act((b) => save(b, name))}><Download size={20} />{t.savePic}</button>{canShare && <button type="button" className="btn btn-lg btn-gold" disabled={busy || !ready} onClick={act((b) => navigator.share({ files: [new File([b], name, { type: 'image/jpeg' })] }))}><Share2 size={20} />{t.share}</button>}</div></>}</section>}
      </div><div className="mt-4"><Notice>{err && t[err]}</Notice></div></main><Credit /></div>;
}
