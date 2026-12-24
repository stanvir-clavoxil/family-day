import { useState } from 'react';
import { call, removeFiles, uploadAs } from '../../lib/api';
import { REL, relName } from '../../lib/i18n';
import PhotoPicker from '../../components/PhotoPicker';
import { Face, Modal, Notice } from '../../components/Ui';
import { useAction } from './hooks';
export default function MemberForm({ member, employeeCode = '', photoUrl, onClose, onSaved }) {
  const [f, setF] = useState({ employee_code: member?.employee_code || employeeCode, relationship: member?.relationship || '', full_name: member?.full_name || '', consent_photo: member?.consent_photo || false, consent_display: member?.consent_display || false, raffle_excluded: member?.raffle_excluded || false });
  const [photo, setPhoto] = useState(null); const { busy, msg, run } = useAction(); const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const save = (e) => { e.preventDefault(); run(async () => { let path = null; if (photo) path = await uploadAs('family', photo.blob); let r; try { r = await call('admin_save_member', { p_id: member?.id || null, p: { ...f, ...(path && { photo_path: path }) } }); } catch (x) { if (path) removeFiles([path]).catch(() => {}); throw x; } if (r.old_photo) await removeFiles([r.old_photo]); onSaved(r); }); };
  const tick = (k, text) => <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand" checked={f[k]} onChange={(e) => set(k, e.target.checked)} /><span>{text}</span></label>;
  return <Modal title={member ? `Edit ${member.family_id}` : 'Add family member'} onClose={onClose}><form onSubmit={save} className="space-y-4">
    <label className="block"><span className="label">Employee code</span><input className="field uppercase" required value={f.employee_code} onChange={(e) => set('employee_code', e.target.value)} /></label>
    <label className="block"><span className="label">Relationship</span><select className="field" required value={f.relationship} onChange={(e) => set('relationship', e.target.value)}><option value="">Choose…</option>{REL.map((k) => <option key={k} value={k}>{relName(k)}</option>)}</select></label>
    <label className="block"><span className="label">Full name</span><input className="field" required minLength={2} maxLength={80} value={f.full_name} onChange={(e) => set('full_name', e.target.value)} /></label>
    <div>{member?.photo_path && !photo && <Face src={photoUrl} name={member.full_name} className="mb-3 h-32 w-[6.4rem]" />}<PhotoPicker value={photo} onChange={setPhoto} /></div>
    {tick('consent_photo', 'The family member, or a parent or guardian, agreed to photo and name storage')}{tick('consent_display', 'They agreed to be shown on the raffle screen')}{member && tick('raffle_excluded', 'Leave out of the raffle')}
    <Notice>{msg?.text}</Notice><button className="btn btn-lg btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></form></Modal>;
}
