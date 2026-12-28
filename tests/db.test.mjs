import test from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID as uuid } from 'node:crypto';
import { openDb, rpc, asCaller } from './local/db.mjs';
const db = await openDb();
const pub = { ip: '1.1.1.1' }; const S = {};
for (const r of ['super_admin', 'admin', 'raffle_operator', 'viewer']) {
  const id = uuid(); S[r] = { uid: id };
  await db.query('insert into auth.users(id,email) values($1,$2)', [id, `${r}@example.test`]);
  await db.query('insert into admins(user_id,email,role) values($1,$2,$3)', [id, `${r}@example.test`, r]);
}
const stranger = { uid: uuid() };
const emps = Array.from({ length: 30 }, (_, i) => ({ code: ` rf${1000 + i} `, name: `Mr. Emp ${i}`, designation: 'PSO', region: i % 2 ? 'North' : 'South', dsm_code: 'D' + (i % 5), pso_code: 'P' + i, team: 'T' }));
const key = async () => (await rpc(db, S.admin, 'admin_settings')).access_key;
const upload = (who, name) => asCaller(db, who, (t) => t.query("insert into storage.objects(bucket_id,name) values('family-day',$1)", [name]));
const start = async (code, k, who = pub) => rpc(db, who, 'lookup_employee', { p_code: code, p_key: k ?? await key() });
async function register(code, relationship, name, o = {}) {
  const who = { ip: o.ip || '9.9.' + Math.floor(Math.random() * 250) + '.1' };
  const l = await start(code, undefined, who); const t = await rpc(db, who, 'request_upload', { p_session: l.session });
  await upload(who, t.path);
  const a = { p_session: l.session, p_submission: o.sub || uuid(), p_relationship: relationship, p_name: name, p_path: t.path, p_consent_photo: o.photo ?? true, p_consent_display: o.display ?? true };
  return { args: a, who, res: await rpc(db, who, 'submit_family_member', a) };
}
const denied = (p) => assert.rejects(p, /not_authorized|permission denied/);

test('import, re-import and code clean-up', async () => {
  assert.deepEqual(await rpc(db, S.admin, 'admin_import_employees', { p_rows: emps }), { added: 30, updated: 0 });
  assert.deepEqual(await rpc(db, S.admin, 'admin_import_employees', { p_rows: emps }), { added: 0, updated: 30 });
});
test('public cannot read tables or call staff functions', async () => {
  for (const t of ['employees', 'family_members', 'settings', 'admins', 'upload_tickets']) for (const w of [pub, stranger, S.admin]) await denied(asCaller(db, w, (x) => x.query(`select * from ${t}`)));
  for (const f of ['admin_members', 'admin_employees', 'admin_settings', 'raffle_list']) { await denied(rpc(db, pub, f)); await denied(rpc(db, stranger, f)); }
  await denied(rpc(db, pub, 'eligible_participants', { p_rules: {} })); await denied(rpc(db, S.admin, 'audit', { p_action: 'x' }));
});
test('viewer and raffle operator limits', async () => {
  await denied(rpc(db, S.viewer, 'admin_delete_members', { p_ids: [] })); await denied(rpc(db, S.raffle_operator, 'admin_members'));
  await denied(rpc(db, S.viewer, 'raffle_create', { p_name: 'x' })); await denied(rpc(db, S.admin, 'admin_set_team', { p_email: 'viewer@example.test', p_role: 'admin' }));
  assert.equal((await rpc(db, S.viewer, 'admin_settings')).access_key, undefined);
});
test('public short link: no key needed, name only, limits still apply', async () => {
  const i = await rpc(db, pub, 'event_info'); assert.equal(i.public_link, true); assert.equal(i.access_key, undefined);
  await rpc(db, S.admin, 'admin_set_employee_photos', { p_photos: [{ code: 'RF1000', photo: 'data:image/jpeg;base64,AAAA' }] });
  const l = await start('rf1000', ''); assert.equal(l.ok, true); assert.equal(l.employee.photo, null); assert.ok((await start('RF1000')).employee.photo);
  assert.equal((await start('RF1000', 'old-link')).ok, true); assert.equal((await start('', '')).error, 'not_found'); assert.equal((await start('RF9999', '')).error, 'not_found');
  const w = { ip: '6.6.6.7' }; let r; for (let n = 0; n < 151; n++) r = await start('RF1001', '', w); assert.equal(r.error, 'rate_limited');
  await rpc(db, S.admin, 'admin_save_settings', { p: { starts_at: '2027-01-15T09:00:00+06:00' } }); assert.equal(new Date((await rpc(db, pub, 'event_info')).starts_at).toISOString(), '2027-01-15T03:00:00.000Z');
  await rpc(db, S.admin, 'admin_save_settings', { p: { venue: 'Sylhet' } }); assert.ok((await rpc(db, pub, 'event_info')).starts_at);
  await rpc(db, S.admin, 'admin_save_settings', { p: { starts_at: '' } }); assert.equal((await rpc(db, pub, 'event_info')).starts_at, null);
});
test('lookup with the short link turned off: link, code, minimal fields, private invite', async () => {
  await rpc(db, S.admin, 'admin_save_settings', { p: { public_link: false } });
  assert.equal((await start('RF1000', 'wrong')).error, 'bad_link'); assert.equal((await start('RF1000', '')).error, 'bad_link');
  assert.equal((await start('RF9999')).error, 'not_found');
  const l = await start(' rf1000 '); assert.deepEqual(Object.keys(l.employee).sort(), ['code', 'designation', 'name', 'photo', 'region']);
  const inv = (await rpc(db, S.admin, 'admin_employees'))[3];
  assert.equal((await start('', inv.invite_token)).employee.code, inv.code);
  assert.equal((await start('RF1000', inv.invite_token)).ok, inv.code === 'RF1000');
});
test('guessing is rate limited', async () => {
  const w = { ip: '6.6.6.6' }; let r; for (let i = 0; i < 61; i++) r = await start('RF77' + i, undefined, w);
  assert.equal(r.error, 'rate_limited'); assert.equal((await start('RF1000', undefined, w)).error, 'rate_limited'); assert.equal((await start('RF1000')).ok, true);
});
test('uploads need an issued ticket', async () => {
  await assert.rejects(upload(pub, 'family/evil.jpg'), /row-level security/); await assert.rejects(upload(S.raffle_operator, 'family/x.jpg'), /row-level security/);
  await upload(S.admin, 'prizes/x.jpg'); await assert.rejects(upload(S.raffle_operator, 'prizes/y.jpg'), /row-level security/);
  assert.equal((await asCaller(db, pub, (t) => t.query('select * from storage.objects'))).rows.length, 0);
});
test('register, inherit, repeat, duplicate, consent, bad input', async () => {
  const a = await register('RF1001', 'wife', 'Mrs. Fatema  Begum'); assert.equal(a.res.ok, true); assert.match(a.res.family_id, /^RFD-\d{4}$/);
  assert.equal((await rpc(db, a.who, 'submit_family_member', a.args)).family_id, a.res.family_id);
  const d = await register('RF1001', 'wife', 'fatema begum'); assert.equal(d.res.ok, true);
  for (const n of ['রহিম', 'করিম', 'Son C']) assert.equal((await register('RF1001', 'son', n)).res.ok, true);
  const list = await rpc(db, S.admin, 'admin_members'); const m = list.find((x) => x.family_id === a.res.family_id);
  assert.deepEqual([m.region, m.dsm_code, m.pso_code, m.team, m.full_name], ['North', 'D1', 'P1', 'T', 'Mrs. Fatema Begum']);
  assert.equal(list.find((x) => x.family_id === d.res.family_id).duplicate_of, a.res.family_id); assert.equal(list.length, 5);
  assert.equal(list.filter((x) => x.duplicate_of).length, 1);
  assert.equal((await register('RF1001', 'son', 'X Y', { photo: false })).res.error, 'consent_required');
  assert.equal((await register('RF1001', 'cousin', 'X Y')).res.error, 'invalid'); assert.equal((await register('RF1001', 'son', ' . ')).res.error, 'invalid');
  assert.equal((await rpc(db, a.who, 'submit_family_member', { ...a.args, p_submission: uuid() })).error, 'photo_missing');
  assert.equal((await rpc(db, a.who, 'submit_family_member', { ...a.args, p_session: uuid() })).error, 'session_expired');
});
test('dashboard counts follow the data', async () => {
  let d = await rpc(db, S.viewer, 'admin_dashboard'); assert.deepEqual([d.employees, d.family, d.wives, d.sons, d.participants, d.duplicates], [30, 5, 2, 3, 35, 1]);
  const dup = (await rpc(db, S.admin, 'admin_members')).find((x) => x.duplicate_of);
  await rpc(db, S.admin, 'admin_update_members', { p_ids: [dup.id], p_action: 'reject' });
  d = await rpc(db, S.viewer, 'admin_dashboard'); assert.deepEqual([d.family, d.wives, d.participants], [4, 1, 34]);
  assert.equal(d.regions.reduce((s, r) => s + r.family, 0), 4);
  const del = await rpc(db, S.admin, 'admin_delete_members', { p_ids: [dup.id] }); assert.equal(del.deleted, 1); assert.equal(del.paths.length, 1);
});
test('admin add and edit', async () => {
  await assert.rejects(rpc(db, S.admin, 'admin_save_member', { p_id: null, p: { employee_code: 'RF1', full_name: 'A B', relationship: 'son' } }), /employee_not_found/);
  const r = await rpc(db, S.admin, 'admin_save_member', { p_id: null, p: { employee_code: 'rf1002', full_name: 'Abdul Karim', relationship: 'father' } });
  await rpc(db, S.admin, 'admin_save_member', { p_id: r.id, p: { employee_code: 'RF1003', full_name: 'Abdul Karim', relationship: 'father', consent_photo: true, photo_path: 'family/new.jpg' } });
  const m = (await rpc(db, S.admin, 'admin_members')).find((x) => x.id === r.id); assert.deepEqual([m.employee_code, m.pso_code, m.photo_path], ['RF1003', 'P3', 'family/new.jpg']);
});
test('raffle: 50 unique winners, rules, consent, redraw', async () => {
  const id = await rpc(db, S.admin, 'raffle_create', { p_name: 'Grand', p_count: 50 });
  await rpc(db, S.admin, 'raffle_save_prizes', { p_draw: id, p_rows: [{ number: 1, name: 'Car' }, { number: 50, name: 'Mug' }] });
  await assert.rejects(rpc(db, S.raffle_operator, 'raffle_draw', { p_draw: id }), /not_enough_participants/);
  assert.equal((await rpc(db, S.raffle_operator, 'raffle_state', { p_draw: id })).prizes.filter((p) => p.winner).length, 0);
  for (let i = 0; i < 60; i++) await register('RF10' + String(i % 28).padStart(2, '0'), i % 2 ? 'son' : 'daughter', 'Child ' + i, { display: i % 3 !== 0 });
  let all = await rpc(db, S.admin, 'admin_members'); assert.equal(all.filter((m) => m.eligible).length, 1); // pending are not eligible
  const rejected = all.at(-1); await rpc(db, S.admin, 'admin_update_members', { p_ids: all.map((m) => m.id), p_action: 'approve' });
  await rpc(db, S.admin, 'admin_update_members', { p_ids: [rejected.id], p_action: 'reject' });
  await rpc(db, S.raffle_operator, 'raffle_draw', { p_draw: id });
  let st = await rpc(db, S.raffle_operator, 'raffle_state', { p_draw: id });
  assert.deepEqual([st.prizes.length, st.prizes[0].number, st.prizes[0].name, st.prizes.at(-1).name], [50, 50, 'Mug', 'Car']);
  const ids = st.prizes.map((p) => p.winner.member_id); assert.equal(new Set(ids).size, 50); assert.ok(!ids.includes(rejected.id));
  for (const p of st.prizes) { const m = all.find((x) => x.id === p.winner.member_id); assert.equal(p.winner.may_show, m.consent_photo && m.consent_display); if (!p.winner.may_show) assert.equal(p.winner.photo_path, null); }
  await assert.rejects(rpc(db, S.raffle_operator, 'raffle_draw', { p_draw: id }), /already_drawn/);
  const w = st.prizes[0].winner; await assert.rejects(rpc(db, S.raffle_operator, 'raffle_redraw', { p_winner: w.id, p_reason: '' }), /reason_required/);
  await rpc(db, S.raffle_operator, 'raffle_redraw', { p_winner: w.id, p_reason: 'Not present' });
  st = await rpc(db, S.raffle_operator, 'raffle_state', { p_draw: id }); assert.ok(!ids.includes(st.prizes[0].winner.member_id));
  await denied(rpc(db, S.raffle_operator, 'raffle_delete', { p_draw: id }));
});
test('one prize per family, employees included, previous winners excluded', async () => {
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { one_per_family: true, include_employees: true, exclude_previous: false } } });
  const id = await rpc(db, S.admin, 'raffle_create', { p_name: 'Two', p_count: 30 }); await rpc(db, S.admin, 'raffle_draw', { p_draw: id });
  assert.equal(new Set((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes.map((p) => p.winner.employee_code)).size, 30);
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { one_per_family: false, include_employees: false, exclude_previous: true } } });
  const c = await rpc(db, S.admin, 'raffle_create', { p_name: 'Three', p_count: 50 }); await assert.rejects(rpc(db, S.admin, 'raffle_draw', { p_draw: c }), /not_enough/);
});
test('draw is even across participants', async () => {
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { exclude_previous: false } } });
  const c = {}; for (let i = 0; i < 300; i++) { const id = await rpc(db, S.admin, 'raffle_create', { p_name: 'f', p_count: 1 }); await rpc(db, S.admin, 'raffle_draw', { p_draw: id }); const w = (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes[0].winner.family_id; c[w] = (c[w] || 0) + 1; }
  assert.ok(Object.keys(c).length > 50, `only ${Object.keys(c).length} distinct`); assert.ok(Math.max(...Object.values(c)) < 18);
});
test('closing registration and changing the link', async () => {
  const old = await key(); await rpc(db, S.admin, 'admin_save_settings', { p: { new_key: true } }); assert.equal((await start('RF1000', old)).error, 'bad_link');
  await rpc(db, S.admin, 'admin_save_settings', { p: { registration_open: false } }); assert.equal((await start('RF1000')).error, 'closed');
});
test('setup script can be run again without losing data', async () => {
  const { readFileSync } = await import('node:fs'); const n = (await rpc(db, S.admin, 'admin_members')).length;
  await db.exec(readFileSync('supabase/setup.sql', 'utf8')); assert.equal((await rpc(db, S.admin, 'admin_members')).length, n);
});
test('every update and delete has a where clause, as Supabase requires', async () => {
  const { readFileSync } = await import('node:fs'); const sql = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
  const found = [...sql.matchAll(/\b(update\s+(?!set\b|on\b|of\b)[a-z_.]+(\s+[a-z]+)?\s+set\b|delete\s+from\b)[^;]*/gi)].map((m) => m[0]); assert.ok(found.length >= 14, String(found.length));
  assert.deepEqual(found.filter((q) => !/\bwhere\b/i.test(q)).map((q) => q.slice(0, 80)), []);
});
test('gift list upload: admins only, replaces the list, keeps matching photos', async () => {
  const rows = (...n) => n.map((name, i) => ({ number: i + 1, name })); const up = (who, d, r) => rpc(db, who, 'raffle_upload_gifts', { p_draw: d, p_name: 'Gifts', p_rows: r });
  for (const who of [S.raffle_operator, S.viewer, {}]) { await denied(up(who, null, rows('Car'))); await denied(rpc(db, who, 'raffle_create', { p_name: 'x' })); }
  const { id } = await up(S.super_admin, null, rows('Car', 'TV', 'Fan', 'Mug')); await denied(up(S.raffle_operator, id, rows('X'))); await denied(rpc(db, S.raffle_operator, 'raffle_save_prizes', { p_draw: id, p_rows: rows('X') })); await denied(rpc(db, S.raffle_operator, 'raffle_delete', { p_draw: id }));
  await rpc(db, S.admin, 'raffle_save_prizes', { p_draw: id, p_rows: [1, 2, 4].map((n) => ({ number: n, photo_path: `prizes/${n}.jpg` })) });
  const r = await up(S.admin, id, rows('Car', ' Smart   TV ', 'Fan')); assert.deepEqual(r.old_photos.sort(), ['prizes/2.jpg', 'prizes/4.jpg']);
  const st = await rpc(db, S.raffle_operator, 'raffle_state', { p_draw: id }); assert.deepEqual(st.prizes.map((p) => [p.number, p.name, p.photo_path]), [[3, 'Fan', null], [2, 'Smart TV', null], [1, 'Car', 'prizes/1.jpg']]);
  for (const bad of [[], [{ number: 2, name: 'A' }], [{ number: 1, name: 'A' }, { number: 1, name: 'B' }], [{ number: 1, name: ' ' }], rows('x'.repeat(81)), {}]) await assert.rejects(up(S.admin, id, bad), /invalid_gifts/);
  assert.equal((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes.length, 3);
  await rpc(db, S.raffle_operator, 'raffle_draw', { p_draw: id }); await assert.rejects(up(S.admin, id, rows('Car')), /already_drawn/);
});
test('participant list: admins only, checked, matched, and the only source of winners', async () => {
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { one_per_family: false, exclude_previous: false } } });
  const id = await rpc(db, S.admin, 'raffle_create', { p_name: 'List', p_count: 5 }); const up = (rows, save = true, who = S.admin) => rpc(db, who, 'raffle_upload_participants', { p_draw: id, p_rows: rows, p_save: save });
  const guest = { row: 2, name: 'Guest One' }; for (const who of [S.raffle_operator, S.viewer, {}, pub]) { await denied(up([guest], false, who)); await denied(rpc(db, who, 'raffle_clear_participants', { p_draw: id })); }
  for (const f of ['resolve_participants', 'list_snapshot']) await denied(rpc(db, S.admin, f, f === 'list_snapshot' ? { p_draw: id, p_participant: 'x' } : { p_rows: [] })); await assert.rejects(asCaller(db, S.admin, (t) => t.query('select * from raffle_participants')), /permission denied/);
  for (const bad of [[], {}, Array(5001).fill(guest)]) await assert.rejects(up(bad), /invalid_participants/);
  const bad = [{ row: 2, name: 'X' }, { row: 3, name: 'Some Body', relationship: 'cousin' }, { row: 4, name: 'Not Emp', code: 'RF1001' }, { row: 5, name: 'A Son', relationship: 'son' }];
  assert.deepEqual((await up(bad, false)).problems.map((x) => x.why), ['name', 'relationship', 'other_name', 'no_employee']); await assert.rejects(up(bad), /invalid_participants/);
  const ms = (await rpc(db, S.admin, 'admin_members')).filter((m) => m.status === 'approved' && m.photo_path); const yes = ms.find((m) => m.consent_photo && m.consent_display), no = ms.find((m) => !m.consent_display);
  const rows = [guest, { row: 3, name: 'emp 4', code: 'rf 1004' }, { row: 4, name: yes.full_name, code: yes.employee_code, relationship: yes.relationship }, { row: 5, name: 'anything', family_id: no.family_id, consent: true },
    { row: 6, name: 'New Son', code: 'RF1005', relationship: 'son' }, { row: 7, name: 'New Wife', employee_name: 'Outside Person', relationship: 'wife', consent: true }, { row: 8, name: 'GUEST  one' }];
  const chk = await up(rows, false); assert.deepEqual([chk.people, chk.staff, chk.registered, chk.hidden, chk.left_out, chk.repeats, chk.problems], [6, 1, 2, 1, 0, [{ row: 8, name: 'GUEST one' }], []]);
  let st = await rpc(db, S.admin, 'raffle_state', { p_draw: id }); assert.equal(st.participants, 0); assert.ok(st.eligible > 50); await up(rows);
  st = await rpc(db, S.admin, 'raffle_state', { p_draw: id }); assert.deepEqual([st.participants, st.eligible], [6, 6]);
  await rpc(db, S.admin, 'admin_update_members', { p_ids: [yes.id], p_action: 'reject' }); assert.equal((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).eligible, 5); assert.equal((await up(rows, false)).left_out, 1);
  await rpc(db, S.admin, 'admin_update_members', { p_ids: [yes.id], p_action: 'approve' }); await rpc(db, S.raffle_operator, 'raffle_draw', { p_draw: id }); await assert.rejects(up(rows), /already_drawn/); await assert.rejects(rpc(db, S.admin, 'raffle_clear_participants', { p_draw: id }), /already_drawn/);
  const seen = {}; const look = async () => { for (const { winner: w } of (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes) seen[w.name] = [w.kind, w.employee_name, w.may_show]; }; await look();
  const one = (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes[0].winner; await rpc(db, S.admin, 'raffle_redraw', { p_winner: one.id, p_reason: 'Not present' }); await look(); await assert.rejects(rpc(db, S.admin, 'raffle_redraw', { p_winner: (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes[0].winner.id, p_reason: 'Not present' }), /not_enough/);
  assert.deepEqual(seen, { 'Guest One': ['guest', 'Guest One', true], 'Mr. Emp 4': ['employee', 'Mr. Emp 4', true], [yes.full_name]: ['family', yes.employee_name, true], [no.full_name]: ['family', no.employee_name, false], 'New Son': ['family', 'Mr. Emp 5', false], 'New Wife': ['family', 'Outside Person', true] });
});
test('participant list: 50 winners from 400, one per family, and going back to registrations', async () => {
  const id = await rpc(db, S.admin, 'raffle_create', { p_name: 'Big list', p_count: 50 }); const rows = Array.from({ length: 400 }, (_, i) => ({ row: i + 2, name: `Person ${i}`, code: `ZZ${i % 60}`, relationship: 'other', employee_name: `Boss ${i % 60}` }));
  await rpc(db, S.admin, 'raffle_upload_participants', { p_draw: id, p_rows: rows, p_save: true }); await rpc(db, S.admin, 'raffle_clear_participants', { p_draw: id }); assert.equal((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).participants, 0);
  await rpc(db, S.admin, 'raffle_upload_participants', { p_draw: id, p_rows: rows, p_save: true }); await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { one_per_family: true } } }); assert.equal((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).eligible, 60);
  await rpc(db, S.admin, 'raffle_draw', { p_draw: id }); const w = (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes.map((p) => p.winner); assert.equal(new Set(w.map((x) => x.employee_code)).size, 50); assert.ok(w.every((x) => /^ZZ/.test(x.employee_code)));
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { one_per_family: false } } });
});
test('final draw: trial results are ignored and nobody wins twice, even after redraws', async () => {
  await rpc(db, S.admin, 'admin_save_settings', { p: { rules: { exclude_previous: false, one_per_family: false } } }); const rows = Array.from({ length: 213 }, (_, i) => ({ row: i + 2, code: `YY${i}`, name: `Final Person ${i}`, relationship: 'self' }));
  const make = async (name) => { const id = await rpc(db, S.admin, 'raffle_create', { p_name: name, p_count: 50 }); await rpc(db, S.admin, 'raffle_upload_participants', { p_draw: id, p_rows: rows, p_save: true }); return id; }; const codes = async (id) => (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes.map((p) => p.winner.employee_code);
  const trials = [await make('Trial'), await make('Trial 2')]; for (const t of trials) await rpc(db, S.admin, 'raffle_draw', { p_draw: t }); const before = await codes(trials[0]);
  for (let k = 0; k < 20; k++) { const id = await make(`Final ${k}`); assert.equal((await rpc(db, S.admin, 'raffle_state', { p_draw: id })).eligible, 213); await rpc(db, S.admin, 'raffle_draw', { p_draw: id }); assert.equal(new Set(await codes(id)).size, 50);
    if (k) continue; const out = []; for (let i = 0; i < 30; i++) { const w = (await rpc(db, S.admin, 'raffle_state', { p_draw: id })).prizes[i % 50].winner; out.push(w.employee_code); await rpc(db, S.admin, 'raffle_redraw', { p_winner: w.id, p_reason: 'Not present' }); } const now = await codes(id); assert.equal(new Set(now).size, 50); assert.ok(out.every((x) => !now.includes(x))); }
  assert.deepEqual(await codes(trials[0]), before);
});
