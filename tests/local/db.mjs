// In-process Postgres with the few Supabase pieces the app relies on.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
export async function openDb(dir) {
  const db = new PGlite(dir);
  await db.exec(`
    do $$ begin create role anon nologin; create role authenticated nologin; exception when duplicate_object then null; end $$;
    create schema if not exists auth; create schema if not exists storage;
    grant usage on schema public, auth, storage to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text);
    create or replace function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub')::uuid $$;
    create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;`);
  await db.exec(readFileSync(new URL('../../supabase/setup.sql', import.meta.url), 'utf8'));
  return db;
}
// Runs fn as an API caller would: restricted role, JWT claims and request headers set.
export const asCaller = (db, { uid = null, ip = '10.0.0.1' }, fn) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims',$1,true), set_config('request.headers',$2,true)`,
    [uid ? JSON.stringify({ sub: uid }) : '', JSON.stringify({ 'cf-connecting-ip': ip })]);
  await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
  return fn(tx);
});
export async function rpc(db, who, name, args = {}) {
  if (!/^[a-z_]+$/.test(name)) throw new Error('bad name');
  const k = Object.keys(args); if (k.some((x) => !/^[a-z_]+$/.test(x))) throw new Error('bad arg');
  const types = Object.fromEntries((await db.query(`select unnest(proargnames) n, unnest(proargtypes::oid[])::regtype::text t from pg_proc where proname=$1 and pronamespace='public'::regnamespace`, [name])).rows.map((r) => [r.n, r.t]));
  const vals = k.map((x) => (types[x] === 'jsonb' && args[x] != null ? JSON.stringify(args[x]) : args[x]));
  const sql = `select public.${name}(${k.map((x, i) => `${x} => $${i + 1}::${types[x] || 'text'}`).join(', ')}) r`;
  return asCaller(db, who, async (tx) => (await tx.query(sql, vals)).rows[0]?.r ?? null);
}
