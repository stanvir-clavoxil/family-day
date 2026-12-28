import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Gift, LayoutDashboard, LogOut, Settings as Cog, Users, UsersRound } from 'lucide-react';
import { call, configured, errorText, sb } from '../../lib/api';
import { Credit, Notice, Spinner } from '../../components/Ui';
import Dashboard from './Dashboard';
import Members from './Members';
import Employees from './Employees';
import Settings from './Settings';
const Raffle = lazy(() => import('./Raffle'));
const Logo = () => <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Renata PLC" className="h-10" />;
function Login({ note }) {
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(note || ''); const [busy, setBusy] = useState(false);
  return <div className="hero grid min-h-dvh grid-cols-1 grid-rows-[1fr_auto_1fr] justify-items-center p-4"><form className="card row-start-2 w-full max-w-sm space-y-4 p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(''); const { error } = await sb.auth.signInWithPassword(f); if (error) setErr(/fetch|network/i.test(error.message) ? 'No connection. Try again.' : 'The email or password is not correct.'); setBusy(false); }}>
    <Logo /><h1 className="text-xl font-bold">Family Day admin</h1><label className="block"><span className="label">Email</span><input className="field" type="email" autoComplete="username" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
    <label className="block"><span className="label">Password</span><input className="field" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label><Notice>{err}</Notice><button className="btn btn-lg btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><Credit className="row-start-3 self-end pt-4 text-white/80" name="text-white" /></div>;
}
const Bare = ({ children }) => <div className="min-h-dvh pb-4">{children}<Credit /></div>;
export default function Admin() {
  const [uid, setUid] = useState(undefined); const [me, setMe] = useState(undefined); const [err, setErr] = useState('');
  useEffect(() => { if (!sb) return undefined; sb.auth.getSession().then(({ data }) => setUid(data.session?.user.id || null)); const { data } = sb.auth.onAuthStateChange((_, s) => setUid(s?.user.id || null)); return () => data.subscription.unsubscribe(); }, []);
  useEffect(() => { setMe(undefined); setErr(''); if (uid) call('me').then((m) => setMe(m || null)).catch((e) => setErr(errorText(e))); }, [uid]);
  if (!configured) return <Bare><div className="p-8"><Notice>The database is not connected yet. See SETUP.md.</Notice></div></Bare>;
  if (uid === undefined) return <Spinner />; if (!uid) return <Login />;
  if (err) return <Bare><div className="mx-auto max-w-md p-8"><Notice>{err}</Notice></div></Bare>; if (me === undefined) return <Spinner />;
  const out = () => sb.auth.signOut({ scope: 'local' });
  if (me === null) return <Bare><div className="mx-auto max-w-md space-y-4 p-8"><Notice>This login has no access to Family Day. Ask the super admin to add it.</Notice><button className="btn btn-line" onClick={out}>Sign out</button></div></Bare>;
  const write = ['super_admin', 'admin'].includes(me.role); const op = me.role === 'raffle_operator';
  const nav = [['', LayoutDashboard, 'Dashboard'], !op && ['family', UsersRound, 'Family Members'], !op && ['employees', Users, 'Employees'], ['raffle', Gift, 'Raffle Draw'], write && ['settings', Cog, 'Settings']].filter(Boolean);
  return <div className="min-h-dvh"><header className="border-b-4 border-gold bg-white"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2"><Logo /><nav className="order-3 flex w-full gap-1 overflow-x-auto lg:order-none lg:w-auto lg:flex-1">
      {nav.map(([to, I, text]) => <NavLink key={to} end to={`/admin${to && `/${to}`}`} className={({ isActive }) => `flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3 font-semibold ${isActive ? 'bg-brand text-white' : 'text-brand hover:bg-mist'}`}><I size={18} />{text}</NavLink>)}</nav>
      <span className="ml-auto hidden text-sm md:inline">{me.email}</span><button className="btn btn-line ml-auto md:ml-0" onClick={out}><LogOut size={16} />Sign out</button></div></header>
    <main className="mx-auto max-w-[1500px] p-3 sm:p-5"><Suspense fallback={<Spinner />}><Routes><Route index element={<Dashboard />} />{!op && <><Route path="family" element={<Members write={write} />} /><Route path="employees" element={<Employees write={write} />} /></>}
      <Route path="raffle" element={<Raffle write={write || op} admin={write} superAdmin={me.role === 'super_admin'} />} />{write && <Route path="settings" element={<Settings superAdmin={me.role === 'super_admin'} />} />}<Route path="*" element={<Navigate to="/admin" replace />} /></Routes></Suspense></main><Credit className="sticky top-[100vh] px-4 pb-4 pt-2 text-ink/70" /></div>;
}
