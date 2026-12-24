import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { Notice, Spinner } from '../../components/Ui';
import { useLoad } from './hooks';
export default function Dashboard() {
  const { data: d, error, reload } = useLoad('admin_dashboard'); useEffect(() => { const i = setInterval(() => document.visibilityState === 'visible' && reload(), 30000); return () => clearInterval(i); }, [reload]);
  if (!d) return error ? <Notice>{error}</Notice> : <Spinner />;
  const Big = ({ n, text, c = 'text-brand' }) => <div className="card p-4"><p className={`font-display text-4xl font-bold ${c}`}>{n}</p><p>{text}</p></div>;
  const kinds = [['Wives', d.wives], ['Husbands', d.husbands], ['Sons', d.sons], ['Daughters', d.daughters], ['Parents', d.parents], ['Other family members', d.others]];
  return <div className="space-y-5"><div className="flex items-center justify-between"><h1 className="text-2xl font-bold">Dashboard</h1><button className="btn btn-line" onClick={reload}><RefreshCw size={16} />Refresh</button></div><Notice>{error}</Notice>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Big n={d.employees} text="Total employees" /><Big n={d.family} text="Registered family members" c="text-leaf" /><Big n={d.participants} text="Expected participants" /><Big n={d.families} text="Employees with family registered" /></div>
    <div className="card grid grid-cols-3 divide-brand/10 p-2 sm:grid-cols-6 sm:divide-x">{kinds.map(([k, n]) => <div key={k} className="p-3 text-center"><p className="font-display text-2xl font-bold">{n}</p><p className="text-sm">{k}</p></div>)}</div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Big n={d.pending} text="Waiting for approval" c="text-amber-700" /><Big n={d.duplicates} text="Possible duplicates" c="text-red-700" /><Big n={d.attended} text="Marked as attended" /><Big n={d.eligible} text="Eligible for raffle now" /></div>
    <section className="card overflow-x-auto"><h2 className="p-4 text-lg font-semibold">Family participation by region</h2><table className="tbl"><thead><tr><th>Region</th><th>Employees</th><th>With family registered</th><th>Participation</th><th>Family members</th><th>Expected participants</th></tr></thead><tbody>
      {d.regions.map((r) => { const p = r.employees ? Math.round((r.families / r.employees) * 100) : 0; return <tr key={r.region}><td className="font-semibold">{r.region || 'No region'}</td><td>{r.employees}</td><td>{r.families}</td><td><span className="flex items-center gap-2"><span className="h-2.5 w-28 overflow-hidden rounded-full bg-brand/15"><span className="block h-full bg-leaf" style={{ width: `${Math.min(p, 100)}%` }} /></span>{p}%</span></td><td>{r.family}</td><td>{r.employees + r.family}</td></tr>; })}
      {!d.regions.length && <tr><td colSpan={6}>No employees yet. Import the employee list on the Employees page.</td></tr>}</tbody></table></section></div>;
}
