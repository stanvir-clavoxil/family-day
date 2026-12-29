// Local stand-in for Supabase (auth, rpc, private storage) for testing on this computer only.
//   node tests/local/server.mjs            keeps data in .local-data
//   MEMORY=1 node tests/local/server.mjs   starts empty every time
import http from 'node:http'; import { createHmac, randomBytes, randomUUID } from 'node:crypto'; import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import path from 'node:path';
import { asCaller, openDb, rpc } from './db.mjs';
const PORT = +(process.env.PORT || 54321); const DIR = path.resolve('.local-data'); const MEM = !!process.env.MEMORY; if (!MEM) mkdirSync(path.join(DIR, 'files'), { recursive: true });
const db = await openDb(MEM ? undefined : path.join(DIR, 'pg')); const mem = new Map(); const SECRET = randomBytes(32);
const fp = (n) => path.join(DIR, 'files', n.replace(/[^a-z0-9.-]/gi, '_')); const files = { put: (n, b) => (MEM ? mem.set(n, b) : writeFileSync(fp(n), b)), get: (n) => { try { return MEM ? mem.get(n) : readFileSync(fp(n)); } catch { return null; } }, del: (n) => (MEM ? mem.delete(n) : rmSync(fp(n), { force: true })) };
// Test-only accounts; they exist nowhere except in this local database.
for (const [email, role] of [['owner@example.test', 'super_admin'], ['operator@example.test', 'raffle_operator'], ['viewer@example.test', 'viewer']]) {
  await db.query("insert into auth.users(email,password) values($1,'local-test-only') on conflict do nothing", [email]);
  await db.query('insert into admins(user_id,email,role) select id,email,$2 from auth.users where email=$1 on conflict do nothing', [email, role]); }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const mac = (s) => createHmac('sha256', SECRET).update(s).digest('base64url');
const token = (sub) => { const s = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}`; return `${s}.${mac(s)}`; };
const who = (req) => { const t = (req.headers.authorization || '').replace('Bearer ', '').split('.'); const uid = t.length === 3 && mac(`${t[0]}.${t[1]}`) === t[2] ? JSON.parse(Buffer.from(t[1], 'base64url')).sub : null; return { uid, ip: req.headers['x-test-ip'] || '127.0.0.1' }; };
const session = (u) => ({ access_token: token(u.id), token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: u.id, user: { id: u.id, email: u.email, aud: 'authenticated', app_metadata: {}, user_metadata: {} } });
http.createServer(async (req, res) => {
  const send = (c, b, h = {}) => { res.writeHead(c, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-upsert', 'access-control-allow-methods': '*', 'content-type': 'application/json', ...h }); res.end(Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
  if (req.method === 'OPTIONS') return send(200, {}); const u = new URL(req.url, 'http://x'); const p = decodeURIComponent(u.pathname); const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks); const json = () => (raw.length ? JSON.parse(raw) : {});
  try {
    if (p === '/auth/v1/token') { const b = json(); const r = (await db.query(b.refresh_token ? 'select * from auth.users where id=$1' : 'select * from auth.users where email=$1 and password=$2', b.refresh_token ? [b.refresh_token] : [b.email, b.password])).rows[0]; return r ? send(200, session(r)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
    if (p.startsWith('/auth/v1/logout')) return send(200, {});
    if (p === '/auth/v1/user' && req.method === 'PUT') { const { password } = json(); const r = (await db.query('select * from auth.users where id=$1', [who(req).uid])).rows[0]; if (!r) return send(401, {}); if (r.password === password) return send(422, { error_code: 'same_password', msg: 'New password should be different from the old password.' }); await db.query('update auth.users set password=$1 where id=$2', [password, r.id]); return send(200, session(r).user); }
    if (p === '/auth/v1/user') { const r = (await db.query('select * from auth.users where id=$1', [who(req).uid])).rows[0]; return r ? send(200, session(r).user) : send(401, {}); }
    if (p.startsWith('/rest/v1/rpc/')) return send(200, await rpc(db, who(req), p.slice(13), json()));
    const S = '/storage/v1/object/'; if (p.startsWith(S)) {
      const rest = p.slice(S.length);
      if (req.method === 'GET' && rest.startsWith('sign/family-day/')) { const n = rest.slice(16); const [e, m] = (u.searchParams.get('token') || '').split('.'); const b = files.get(n); return +e > Date.now() && m === mac(n + e) && b ? send(200, b, { 'content-type': 'image/jpeg' }) : send(400, { error: 'invalid' }); }
      if (req.method === 'POST' && rest === 'sign/family-day') { const { paths, expiresIn } = json(); const ok = new Set((await asCaller(db, who(req), (t) => t.query('select name from storage.objects where name=any($1)', [paths]))).rows.map((r) => r.name)); return send(200, paths.map((n) => { const e = Date.now() + expiresIn * 1000; return ok.has(n) ? { path: n, signedURL: `/object/sign/family-day/${n}?token=${e}.${mac(n + e)}`, error: null } : { path: n, signedURL: null, error: 'not found' }; })); }
      if (req.method === 'POST' && rest.startsWith('family-day/')) { const n = rest.slice(11); let body = raw; const bd = /boundary=(.+)$/.exec(req.headers['content-type'] || ''); if (bd) { const parts = raw.toString('latin1').split(`--${bd[1]}`); const f = parts.find((x) => /filename=/.test(x)); body = Buffer.from(f.slice(f.indexOf('\r\n\r\n') + 4, -2), 'latin1'); } if (body[0] !== 0xff || body.length > 3145728) return send(415, { message: 'invalid_mime_type' }); await asCaller(db, who(req), (t) => t.query("insert into storage.objects(bucket_id,name) values('family-day',$1)", [n])); files.put(n, body); return send(200, { Id: randomUUID(), Key: `family-day/${n}` }); }
      if (req.method === 'DELETE' && rest === 'family-day') { const { prefixes } = json(); const r = await asCaller(db, who(req), (t) => t.query('delete from storage.objects where name=any($1) returning name', [prefixes])); r.rows.forEach((x) => files.del(x.name)); return send(200, r.rows); } }
    send(404, { message: 'not found' });
  } catch (e) { send(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message, details: e.detail || null }); }
}).listen(PORT, '127.0.0.1', () => console.log(`local backend on http://localhost:${PORT}`));
