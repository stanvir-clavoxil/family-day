import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
const SECONDS = 3; const B = import.meta.env.BASE_URL;
const visitor = () => !window.location.hash.startsWith('#/admin');
// The Family Day banner, shown each time a visitor opens the site. Staff pages never show it.
export default function Welcome() {
  const box = useRef(); const [on, setOn] = useState(visitor); const [ready, setReady] = useState(false);
  useEffect(() => { const back = (e) => { if (e.persisted && visitor()) { setReady(false); setOn(true); } }; window.addEventListener('pageshow', back); return () => window.removeEventListener('pageshow', back); }, []);
  // The three seconds start once the picture can be seen. A slow connection never holds the visitor up.
  useEffect(() => { if (!on) return undefined; if (ready && !box.current.open) { box.current.showModal(); box.current.focus(); } const h = setTimeout(() => setOn(false), ready ? SECONDS * 1000 : 5000); return () => clearTimeout(h); }, [on, ready]);
  if (!on) return null; const close = () => setOn(false);
  return <dialog ref={box} tabIndex={-1} data-testid="welcome" aria-label="Welcome to Family Day" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }} className="m-auto w-[min(calc(100vw-2.5rem),1000px,calc((100dvh-4rem)*1.895))] max-w-none overflow-visible bg-transparent outline-none! backdrop:bg-brand-dark/70">
    <div className="pop relative"><img src={`${B}welcome.webp`} srcSet={`${B}welcome-small.webp 900w, ${B}welcome.webp 1590w`} sizes="(max-width: 1040px) 95vw, 1000px" width="1590" height="839" onLoad={() => setReady(true)} onError={close} className="block h-auto w-full rounded-[2.6%/4.9%] shadow-2xl ring-3 ring-white" alt="Welcome to Family Day. Clavoxil, Amoxicillin + Clavulanic Acid, 625 mg Tablet and 375 mg Tablet." />
      <button type="button" onClick={close} aria-label="Close banner" className="absolute left-[98%] top-[3.1%] flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full! border-2 border-white bg-[#0a4a1c] text-white"><X size={22} strokeWidth={3} /></button></div></dialog>;
}
