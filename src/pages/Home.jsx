import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, CircleUserRound, Gift, MapPin, UserPlus } from 'lucide-react';
import { call, configured } from '../lib/api';
import { useLang } from '../lib/i18n';
import { Hills, TopBar, eventDay } from '../components/Shell';
import { Credit } from '../components/Ui';

const DAY = 86400000;
function Countdown({ at }) {
  const { lang, t } = useLang(); const [now, setNow] = useState(Date.now());
  useEffect(() => { const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, []);
  const left = new Date(at).getTime() - now; const num = (n) => n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { minimumIntegerDigits: 2 });
  if (left <= 0) return <p className="font-display text-2xl font-semibold">{left > -DAY ? t.today : t.over}</p>;
  const parts = [[Math.floor(left / DAY), t.days], [Math.floor(left / 3600000) % 24, t.hours], [Math.floor(left / 60000) % 60, t.minutes], [Math.floor(left / 1000) % 60, t.seconds]];
  return <div role="timer" aria-label={t.countdown}><p className="mb-3 font-semibold text-white/90">{t.countdown}</p>
    <div className="grid grid-cols-4 gap-2 sm:gap-3">{parts.map(([n, label]) => <div key={label} className="rounded-xl bg-white px-1 py-3 text-brand"><b className="block font-display text-2xl tabular-nums sm:text-4xl">{num(n)}</b><span className="text-sm text-ink">{label}</span></div>)}</div></div>;
}
export default function Home() {
  const { lang, t } = useLang(); const { search } = useLocation(); const [params] = useSearchParams(); const [info, setInfo] = useState(null);
  useEffect(() => { if (configured) call('event_info').then((i) => { setInfo(i); document.title = i.event_name; }).catch(() => {}); }, []);
  // Links and QR codes shared before the home page existed go straight to the form.
  if (params.get('k')) return <Navigate to={`/register${search}`} replace />;
  const closed = info && !info.open;
  const Cta = ({ className }) => closed ? <p className="font-semibold">{t.closed}</p> : <Link to="/register" className={`btn btn-lg ${className}`}><UserPlus size={22} />{t.homeCta}</Link>;
  return <div className="min-h-dvh pb-10"><header><TopBar wide />
    <div className="hero relative overflow-hidden border-t-4 border-gold px-4 pb-24 pt-10 text-white sm:pb-32 sm:pt-16"><div className="mx-auto grid max-w-[calc(64rem-2rem)] items-center gap-8 md:grid-cols-[1.2fr_1fr]">
      <div><h1 className="text-4xl font-bold leading-tight sm:text-5xl">{info?.event_name || 'Renata Family Day'}</h1><p className="mt-3 text-xl text-white/90">{t.homeLead}</p>
        <ul className="mt-5 space-y-2 text-lg"><li className="flex items-center gap-2.5"><CalendarDays size={22} className="shrink-0 text-gold" /><span><span className="sr-only">{t.date}: </span>{eventDay(info, lang) || (info ? `${t.date}: ${t.tba}` : "\u2026")}</span></li><li className="flex items-center gap-2.5"><MapPin size={22} className="shrink-0 text-gold" /><span><span className="sr-only">{t.venue}: </span>{info?.venue || (info ? `${t.venue}: ${t.tba}` : "\u2026")}</span></li></ul>
        <div className="mt-7"><Cta className="btn-gold w-full sm:w-auto" /></div></div>
      {info?.starts_at && <div className="rounded-2xl border border-white/25 bg-white/10 p-5 text-center"><Countdown at={info.starts_at} /></div>}
    </div><Hills /></div></header>
    <main className="mx-auto grid max-w-5xl gap-4 px-4 pt-6 md:grid-cols-[1.4fr_1fr]">
      <section className="card p-5 sm:p-7"><h2 className="flex items-center gap-2.5 text-xl font-bold"><UserPlus className="text-brand" />{t.homeReg}</h2><p className="mt-1">{t.sub}</p>
        <ol className="mt-4 space-y-3">{t.steps.map((s, i) => <li key={s} className="flex gap-3"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-display font-semibold text-white">{(i + 1).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</span><span className="pt-0.5 text-lg">{s}</span></li>)}</ol>
        {!closed && <Link to="/register" className="btn btn-primary mt-5">{t.start}<ArrowRight size={18} /></Link>}</section>
      <div className="grid content-start gap-4"><section className="card flex items-center gap-4 p-5"><img src={`${import.meta.env.BASE_URL}frames/sylhet-a-small.webp`} alt="" className="h-28 w-28 shrink-0" /><div><h2 className="flex items-center gap-2 text-xl font-bold"><CircleUserRound className="shrink-0 text-brand" />{t.frame}</h2><p className="mt-1">{t.frameSub}</p><Link to="/frame" className="btn btn-primary mt-3">{t.makeFrame}<ArrowRight size={18} /></Link></div></section>
      <section className="card p-5"><h2 className="flex items-center gap-2.5 text-xl font-bold"><Gift className="text-leaf" />{t.raffle}</h2><p className="mt-3 inline-block rounded-full bg-gold/30 px-3 py-1 font-semibold">{t.soon}</p><p className="mt-3 text-lg">{t.raffleText}</p></section></div>
    </main><p className="mx-auto mt-8 max-w-md px-6 text-center text-sm text-ink/75">{t.privacy}</p><Credit /></div>;
}
