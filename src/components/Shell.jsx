import { Link } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { Credit } from './Ui';

export function Hills() { return <svg aria-hidden="true" viewBox="0 0 1200 90" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-10 w-full sm:h-14"><path fill="#7cbc77" d="M0 50C200 0 420 80 640 34S1040 10 1200 44V90H0z" /><path fill="#3E8E41" d="M0 70C260 26 420 88 700 58S1080 46 1200 66V90H0z" /></svg>; }
export function TopBar({ wide }) {
  const { lang, setLang, t } = useLang(); const next = lang === 'en' ? 'bn' : 'en';
  return <div className="bg-white"><div className={`mx-auto flex ${wide ? 'max-w-5xl' : 'max-w-xl'} items-center justify-between px-4 py-2.5`}>
    <Link to="/" aria-label={t.home}><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Renata PLC" className="h-11" /></Link>
    <button type="button" className="btn btn-line" lang={next} onClick={() => setLang(next)}>{lang === 'en' ? 'বাংলা' : 'English'}</button></div></div>;
}
export const eventDay = (info, lang) => info?.event_date || (info?.starts_at ? new Date(info.starts_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
export default function Shell({ info, children }) {
  const { lang, t } = useLang();
  return <div className="min-h-dvh pb-8"><header><TopBar />
    <div className="hero relative overflow-hidden border-t-4 border-gold px-4 pb-14 pt-5 text-center text-white sm:pb-20"><p className="font-display text-3xl font-bold">{info?.event_name || 'Renata Family Day'}</p>
      {(eventDay(info, lang) || info?.venue) && <p className="mt-1 text-white/90">{[eventDay(info, lang), info.venue].filter(Boolean).join(', ')}</p>}<Hills /></div></header>
    <main className="mx-auto max-w-xl px-3 pt-4">{children}</main><p className="mx-auto mt-6 max-w-md px-6 text-center text-sm text-ink/75">{t.privacy}</p><Credit /></div>;
}
