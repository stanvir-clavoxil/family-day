import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BadgeCheck, Check, Download, FileText, Search, UserPlus } from 'lucide-react';
import { call, configured, upload } from '../lib/api';
import { REL, useLang } from '../lib/i18n';
import { confirmationCard } from '../lib/card';
import { safe, save, savePdf } from '../lib/files';
import { Face, Notice, Spinner } from '../components/Ui';
import PhotoPicker from '../components/PhotoPicker';

const store = { get: () => { try { return sessionStorage.getItem('fd-key') || ''; } catch { return ''; } }, set: (k) => { try { sessionStorage.setItem('fd-key', k); } catch { /* private mode */ } } };
const netOr = (e) => (/fetch|network|upload|timeout/i.test(e?.message || '') ? 'network' : 'generic');
function Hills() { return <svg aria-hidden="true" viewBox="0 0 1200 90" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-10 w-full sm:h-14"><path fill="#7cbc77" d="M0 50C200 0 420 80 640 34S1040 10 1200 44V90H0z" /><path fill="#3E8E41" d="M0 70C260 26 420 88 700 58S1080 46 1200 66V90H0z" /></svg>; }
function Shell({ info, children }) {
  const { lang, setLang, t } = useLang();
  return <div className="min-h-dvh pb-8"><header><div className="bg-white"><div className="mx-auto flex max-w-xl items-center justify-between px-4 py-2.5"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Renata PLC" className="h-11" />
      <button type="button" className="btn btn-line" lang={lang === 'en' ? 'bn' : 'en'} onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}>{lang === 'en' ? 'বাংলা' : 'English'}</button></div></div>
    <div className="hero relative overflow-hidden border-t-4 border-gold px-4 pb-14 pt-5 text-center text-white sm:pb-20"><p className="font-display text-3xl font-bold">{info?.event_name || 'Renata Family Day'}</p>
      {(info?.event_date || info?.venue) && <p className="mt-1 text-white/90">{[info.event_date, info.venue].filter(Boolean).join(', ')}</p>}<Hills /></div></header>
    <main className="mx-auto max-w-xl px-3 pt-4">{children}</main><p className="mx-auto mt-6 max-w-md px-6 text-center text-sm text-ink/75">{t.privacy}</p></div>;
}
export default function Register() {
  const { t } = useLang(); const [params] = useSearchParams(); const [key] = useState(() => { const k = params.get('k') || store.get(); if (k) store.set(k); return k; });
  const [info, setInfo] = useState(null); const [fatal, setFatal] = useState(!configured ? 'not_connected' : !key ? 'no_link' : '');
  const [code, setCode] = useState(''); const [emp, setEmp] = useState(null); const [session, setSession] = useState(null); const [codeErr, setCodeErr] = useState(''); const [checking, setChecking] = useState(false);
  const [rel, setRel] = useState(''); const [name, setName] = useState(''); const [photo, setPhoto] = useState(null); const [ok1, setOk1] = useState(false); const [ok2, setOk2] = useState(false);
  const [tried, setTried] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [card, setCard] = useState(null); const [done, setDone] = useState([]); const [finished, setFinished] = useState(false);
  const sub = useRef(crypto.randomUUID()); const lock = useRef(false); const seq = useRef(0); const sent = useRef(null); const top = useRef(); const relBox = useRef();

  async function find(c, { quiet } = {}) {
    const n = ++seq.current; if (!c && !quiet) return setCodeErr('e_code'); setChecking(true); setCodeErr('');
    try { const r = await call('lookup_employee', { p_code: c, p_key: key }); if (n !== seq.current) return;
      if (r.ok) { setEmp(r.employee); setSession(r.session); setCode(r.employee.code); return r.session; }
      if (['bad_link', 'closed'].includes(r.error)) setFatal(r.error); else if (!quiet) setCodeErr(r.error);
    } catch (e) { if (n === seq.current && !quiet) setCodeErr(netOr(e)); } finally { if (n === seq.current) setChecking(false); }
  }
  useEffect(() => { if (!configured) return; call('event_info').then((i) => { setInfo(i); document.title = i.event_name; if (!i.open) setFatal('closed'); }).catch(() => {}); if (key && params.get('p') === '1') find('', { quiet: true }); }, []); // eslint-disable-line
  // Looks the employee up by itself once a full code has been typed.
  useEffect(() => { if (emp || !/^[A-Z]{1,3}\d{4,}$/.test(code)) return; const h = setTimeout(() => find(code), 900); return () => clearTimeout(h); }, [code, emp]); // eslint-disable-line
  const missing = { code: !emp, rel: !rel, name: name.trim().length < 2, photo: !photo, consent: !ok1 };

  async function submit(e) {
    e.preventDefault(); if (lock.current) return; setTried(true); setErr('');
    const first = Object.keys(missing).find((k) => missing[k]); if (first) { document.getElementById(`f-${first}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    lock.current = true; setBusy(true);
    try {
      let s = session, r;
      for (let i = 0; i < 2; i++) {
        // After a dropped connection the same upload and submission number are reused, so nothing is saved twice.
        if (sent.current?.blob !== photo.blob || sent.current.session !== s) { const u = await call('request_upload', { p_session: s }); if (u.ok) { await upload(u.path, photo.blob); sent.current = { blob: photo.blob, session: s, path: u.path }; } else r = u; }
        if (!r) r = await call('submit_family_member', { p_session: s, p_submission: sub.current, p_relationship: rel, p_name: name, p_path: sent.current.path, p_consent_photo: ok1, p_consent_display: ok2 });
        if (r.error !== 'session_expired' || i) break; s = await find(emp.code); if (!s) break; r = null;
      }
      if (!r?.ok) { if (r?.error === 'closed') setFatal('closed'); setErr(r?.error === 'photo_missing' ? 'network' : r?.error || 'generic'); if (r?.error === 'photo_missing') sent.current = null; return; }
      const clean = name.trim().replace(/\s+/g, ' ');
      const jpg = await confirmationCard({ event: info?.event_name || 'Renata Family Day', photo: photo.url, name: clean, employeeName: emp.name, employeeCode: emp.code, region: emp.region, familyId: r.family_id, labels: { success: t.success, relationship: t.r[rel], employee: t.employee, code: t.code, region: t.region, id: t.id } });
      setCard({ jpg, url: URL.createObjectURL(jpg), file: safe(`${r.family_id}_${clean}`), alt: `${t.success}. ${clean}, ${t.r[rel]}, ${emp.name}, ${emp.code}, ${emp.region}. ${t.id}: ${r.family_id}` }); setDone((d) => [...d, { id: r.family_id, name: clean, rel }]); window.scrollTo(0, 0);
    } catch (x) { setErr(netOr(x)); } finally { lock.current = false; setBusy(false); }
  }
  function another() { sub.current = crypto.randomUUID(); sent.current = null; setCard(null); setRel(''); setName(''); setPhoto(null); setOk1(false); setOk2(false); setTried(false); setErr(''); setTimeout(() => relBox.current?.scrollIntoView({ block: 'center' }), 50); }

  if (fatal) return <Shell info={info}><div className="card p-6 text-center text-lg" role="alert">{t[fatal]}</div></Shell>;
  if (finished) return <Shell info={info}><div className="card p-7 text-center"><BadgeCheck className="mx-auto text-leaf" size={60} /><h1 className="mt-3 text-2xl font-bold">{t.thanks}</h1><p className="mt-1 text-lg">{t.thanksSub}</p>
    <ul className="mt-5 divide-y divide-brand/10 rounded-xl bg-mist px-4 text-left">{done.map((d) => <li key={d.id} className="flex justify-between gap-3 py-3"><span><b>{d.name}</b><br />{t.r[d.rel]}</span><span className="font-semibold text-brand">{d.id}</span></li>)}</ul></div></Shell>;
  if (card) return <Shell info={info}><div className="card p-4" ref={top}><h1 className="sr-only">{t.success}</h1><img src={card.url} alt={card.alt} className="mx-auto w-full max-w-sm rounded-xl shadow-md" />
    <div className="mt-4 grid grid-cols-2 gap-3"><button className="btn btn-line" onClick={() => save(card.jpg, `${card.file}.jpg`)}><Download size={18} />{t.jpg}</button><button className="btn btn-line" onClick={() => savePdf(card.jpg, `${card.file}.pdf`)}><FileText size={18} />{t.pdf}</button></div>
    <button className="btn btn-lg btn-primary mt-4 w-full" onClick={another}><UserPlus size={22} />{t.add}</button><button className="btn btn-lg btn-gold mt-3 w-full" onClick={() => { setFinished(true); window.scrollTo(0, 0); }}>{t.finish}</button></div></Shell>;
  const bad = (k) => tried && missing[k] && <p role="alert" className="mt-2 font-medium text-red-700">{t[`e_${{ rel: 'relation' }[k] || k}`]}</p>;
  const Tick = ({ on, set, id, children }) => <label id={id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${on ? 'border-leaf bg-green-50' : 'border-ink/20'}`}><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-leaf" /><span>{children}</span></label>;
  return <Shell info={info}><form noValidate onSubmit={submit} className="card space-y-6 p-4 sm:p-6"><div className="text-center"><h1 className="text-xl font-bold">{t.title}</h1><p>{t.sub}</p></div>
    <section id="f-code"><label className="label" htmlFor="code">{t.code}</label>
      {emp ? <div className="flex items-center gap-3 rounded-2xl border-2 border-leaf bg-green-50 p-3"><Face src={emp.photo} name={emp.name} className="h-20 w-16 text-xl" /><div className="min-w-0 flex-1" role="status"><p className="flex items-center gap-1 text-sm font-semibold text-green-800"><Check size={16} />{t.verified}</p><p className="font-display font-semibold leading-tight">{emp.name}</p><p className="text-sm">{emp.designation}</p><p className="text-sm">{emp.code}, {emp.region}</p></div>
          <button type="button" className="btn btn-line" onClick={() => { seq.current++; setEmp(null); setSession(null); setCode(''); }}>{t.change}</button></div>
        : <><div className="flex gap-2"><input id="code" className="field text-lg font-semibold uppercase placeholder:font-normal placeholder:normal-case" autoComplete="off" autoCapitalize="characters" spellCheck="false" maxLength={15} placeholder={t.codeHint} value={code} aria-invalid={!!codeErr} aria-describedby="code-err"
            onChange={(e) => { seq.current++; setChecking(false); setCodeErr(''); setCode(e.target.value.toUpperCase().replace(/\s/g, '')); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(code); } }} />
          <button type="button" className="btn btn-primary min-h-12" disabled={checking} onClick={() => find(code)}><Search size={18} />{checking ? t.finding : t.find}</button></div><div id="code-err">{codeErr ? <p role="alert" className="mt-2 font-medium text-red-700">{t[codeErr]}</p> : bad('code')}</div></>}</section>
    <fieldset id="f-rel" ref={relBox}><legend className="label">{t.relation}</legend><div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{REL.map((k) => <label key={k} className={`flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 text-lg font-semibold focus-within:outline-3 focus-within:outline-gold ${rel === k ? 'border-brand bg-brand text-white' : 'border-brand/25 bg-white'} ${k === 'other' ? 'col-span-2 sm:col-span-1' : ''}`}><input type="radio" name="rel" className="sr-only" checked={rel === k} onChange={() => setRel(k)} />{t.r[k]}</label>)}</div>{bad('rel')}</fieldset>
    <section id="f-name"><label className="label" htmlFor="name">{t.name}</label><input id="name" className="field text-lg" autoComplete="off" maxLength={80} placeholder={t.nameHint} value={name} onChange={(e) => setName(e.target.value)} />{bad('name')}</section>
    <section id="f-photo"><p className="label">{t.photo}</p><PhotoPicker value={photo} onChange={setPhoto} invalid={tried && !photo} />{bad('photo')}</section>
    <section className="space-y-2.5">{Tick({ on: ok1, set: setOk1, id: 'f-consent', children: ['son', 'daughter', 'other'].includes(rel) ? t.consentChild : t.consent })}{bad('consent')}{Tick({ on: ok2, set: setOk2, children: t.display })}</section>
    <Notice>{err && (t[err] || t.generic)}</Notice><button className="btn btn-lg btn-primary w-full text-lg" disabled={busy}>{busy ? t.sending : t.submit}</button></form></Shell>;
}
