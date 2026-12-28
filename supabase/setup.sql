-- =====================================================================
-- Renata Family Day - complete database setup.
-- Paste the whole file into Supabase > SQL Editor > Run. Safe to run again.
--
-- Security model: every table has RLS on and NO policies, so nothing is
-- readable through the API directly. All access goes through the functions
-- below, which check the caller (event key / session / staff role) first.
-- =====================================================================

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  event_name text not null default 'Renata Family Day',
  event_date text not null default '',
  venue text not null default '',
  registration_open boolean not null default true,
  access_key text not null default replace(gen_random_uuid()::text, '-', ''),
  rules jsonb not null default '{"include_employees":false,"include_family":true,"relationships":["wife","husband","son","daughter","father","mother","other"],"require_approved":true,"require_attended":false,"exclude_duplicates":true,"one_per_family":false,"exclude_previous":true}'
);
-- public_link: true = anyone with the short web address may register; false = a link key is needed.
alter table public.settings add column if not exists public_link boolean not null default true;
alter table public.settings add column if not exists starts_at timestamptz;
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.admins (
  user_id uuid primary key,
  email text not null,
  role text not null check (role in ('super_admin','admin','raffle_operator','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.employees (
  code text primary key check (code = upper(btrim(code)) and code <> ''),
  name text not null,
  designation text not null default '',
  region text not null default '',
  dsm_code text not null default '',
  pso_code text not null default '',
  team text not null default '',
  location text not null default '',
  photo text,                                   -- small JPEG data URL
  active boolean not null default true,
  attended boolean not null default false,
  invite_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  updated_at timestamptz not null default now()
);

create table if not exists public.reg_sessions (
  token uuid primary key default gen_random_uuid(),
  employee_code text not null references public.employees(code) on delete cascade,
  expires_at timestamptz not null default now() + interval '60 minutes'
);

create table if not exists public.upload_tickets (
  path text primary key,
  session uuid not null references public.reg_sessions(token) on delete cascade,
  used boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.rate_log (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists rate_log_key_at on public.rate_log (key, at);

create sequence if not exists public.family_no;
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  serial bigint not null unique default nextval('public.family_no'),
  family_id text generated always as ('RFD-' || case when serial < 10000 then lpad(serial::text, 4, '0') else serial::text end) stored unique,
  submission_id uuid not null unique default gen_random_uuid(),
  employee_code text not null references public.employees(code),
  relationship text not null check (relationship in ('wife','husband','son','daughter','father','mother','other')),
  full_name text not null check (char_length(full_name) between 2 and 80),
  name_norm text not null,
  region text not null default '',
  dsm_code text not null default '',
  pso_code text not null default '',
  team text not null default '',
  photo_path text,
  consent_photo boolean not null default false,
  consent_display boolean not null default false,
  consent_at timestamptz,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  duplicate_of uuid references public.family_members(id) on delete set null,
  attended boolean not null default false,
  raffle_excluded boolean not null default false,
  source text not null default 'self' check (source in ('self','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists family_members_employee on public.family_members (employee_code, relationship, name_norm);
create index if not exists family_members_dup on public.family_members (duplicate_of);

create table if not exists public.raffle_draws (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'setup' check (status in ('setup','drawn')),
  rules jsonb,
  revealed int not null default 0,
  created_at timestamptz not null default now(),
  drawn_at timestamptz
);
create table if not exists public.raffle_prizes (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.raffle_draws(id) on delete cascade,
  number int not null check (number > 0),
  name text not null,
  photo_path text,
  unique (draw_id, number)
);
-- An uploaded participant list. A draw that has one uses it instead of the registrations.
create table if not exists public.raffle_participants (
  draw_id uuid not null references public.raffle_draws(id) on delete cascade,
  participant text not null,                    -- 'E:<code>', 'F:<uuid>', or 'L:<hash>' for people known only from the list
  row_no int not null,
  name text not null,
  relationship text not null default '',        -- empty for staff and guests
  employee_code text not null default '',
  employee_name text not null default '',
  designation text not null default '',
  region text not null default '',
  consent boolean not null default false,       -- a family member's name may be shown on the screen
  primary key (draw_id, participant)
);
create table if not exists public.raffle_winners (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.raffle_draws(id) on delete cascade,
  prize_id uuid not null references public.raffle_prizes(id) on delete cascade,
  participant text not null,                    -- as in raffle_participants
  employee_code text not null,
  snapshot jsonb not null,                      -- who won, as recorded at the draw
  voided boolean not null default false,
  void_reason text,
  drawn_at timestamptz not null default now(),
  unique (draw_id, participant)                 -- nobody can win twice in a draw
);
create unique index if not exists raffle_one_winner_per_prize on public.raffle_winners (prize_id) where not voided;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  detail jsonb not null default '{}'
);

do $$ declare t text; begin
  foreach t in array array['settings','admins','employees','reg_sessions','upload_tickets','rate_log','family_members','raffle_draws','raffle_prizes','raffle_participants','raffle_winners','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence public.family_no from anon, authenticated;

-- ---------------------------------------------------------------- helpers
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as
$$ select role from admins where user_id = auth.uid() $$;

create or replace function public.require_role(variadic roles text[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(staff_role() = 'super_admin' or staff_role() = any(roles), false) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
end $$;

create or replace function public.audit(p_action text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = public as
$$ insert into audit_log (actor, action, detail)
   values (coalesce((select email from admins where user_id = auth.uid()), 'system'), p_action, p_detail) $$;

create or replace function public.client_ip() returns text language plpgsql stable set search_path = public as $$
declare h jsonb;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  return coalesce(h->>'cf-connecting-ip', nullif(btrim(split_part(coalesce(h->>'x-forwarded-for',''), ',', 1)), ''), 'unknown');
end $$;

-- true = allowed (and counted); false = over the limit
create or replace function public.rate_ok(p_key text, p_max int, p_count boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from rate_log where key = p_key and at > now() - interval '10 minutes') >= p_max then return false; end if;
  if p_count then insert into rate_log (key) values (p_key); end if;
  return true;
end $$;

create or replace function public.clean_name(p text) returns text language sql immutable set search_path = public as
$$ select btrim(regexp_replace(regexp_replace(coalesce(p,''), '[[:cntrl:]<>]', ' ', 'g'), '\s+', ' ', 'g')) $$;

-- "Mrs. Fatema  Begum" and "fatema begum" compare equal
create or replace function public.norm_name(p text) returns text language sql immutable set search_path = public as
$$ select regexp_replace(
     regexp_replace(lower(clean_name(p)), '^((mr|mrs|ms|miss|dr|md|mst|most|mohammad|muhammad|mohammed)(\.\s*|\s+))+', ''),
     '[\s.,''"()_-]+', '', 'g') $$;

create or replace function public.find_duplicate(p_code text, p_rel text, p_name text, p_self uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select id from family_members
   where employee_code = p_code and relationship = p_rel and name_norm = norm_name(p_name)
     and id is distinct from p_self and status <> 'rejected'
   order by created_at limit 1 $$;

-- ---------------------------------------------------------------- public registration
create or replace function public.event_info() returns jsonb
language sql stable security definer set search_path = public as
$$ select jsonb_build_object('event_name', event_name, 'event_date', event_date, 'venue', venue, 'open', registration_open,
     'public_link', public_link, 'starts_at', starts_at) from settings $$;

-- p_key is the shared event key, one employee's private invitation token, or empty when the short link is public.
-- An employee's photo is returned only to someone holding a key or that employee's own link.
create or replace function public.lookup_employee(p_code text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s settings; e employees; ip text := client_ip(); v_code text := upper(regexp_replace(coalesce(p_code,''), '\s', '', 'g')); tok uuid;
begin
  select * into s from settings;
  if not s.registration_open then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if not rate_ok('lookup:' || ip, 150) or not rate_ok('miss:' || ip, 60, false) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if random() < 0.01 then
    delete from rate_log where at < now() - interval '1 day';
    delete from reg_sessions where expires_at < now() - interval '1 day';
  end if;

  if coalesce(p_key,'') = s.access_key or (s.public_link and v_code <> '') then
    select * into e from employees where code = v_code and active;
  else
    select * into e from employees where invite_token = coalesce(p_key,'') and active and (v_code = '' or code = v_code);
    if e.code is null and not exists (select 1 from employees where invite_token = coalesce(p_key,'') and active) then
      perform rate_ok('miss:' || ip, 1000000);
      return jsonb_build_object('ok', false, 'error', case when s.public_link then 'not_found' else 'bad_link' end);
    end if;
  end if;
  if e.code is null then
    perform rate_ok('miss:' || ip, 1000000);
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  insert into reg_sessions (employee_code) values (e.code) returning token into tok;
  return jsonb_build_object('ok', true, 'session', tok, 'employee', jsonb_build_object(
    'code', e.code, 'name', e.name, 'designation', e.designation, 'region', e.region,
    'photo', case when coalesce(p_key,'') in (s.access_key, e.invite_token) then e.photo end));
end $$;

create or replace function public.request_upload(p_session uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_path text;
begin
  if not exists (select 1 from reg_sessions where token = p_session and expires_at > now()) then
    return jsonb_build_object('ok', false, 'error', 'session_expired'); end if;
  if (select count(*) from upload_tickets where session = p_session) >= 40 or not rate_ok('upload:' || client_ip(), 200) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  v_path := 'family/' || gen_random_uuid() || '.jpg';
  insert into upload_tickets (path, session) values (v_path, p_session);
  return jsonb_build_object('ok', true, 'path', v_path);
end $$;

-- Used by the storage policy: a visitor may upload only to a path just issued to them.
create or replace function public.upload_ticket_ok(p_path text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from upload_tickets where path = p_path and not used and created_at > now() - interval '30 minutes') $$;

create or replace function public.submit_family_member(
  p_session uuid, p_submission uuid, p_relationship text, p_name text, p_path text,
  p_consent_photo boolean, p_consent_display boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e employees; m family_members; v_name text := clean_name(p_name);
begin
  select emp.* into e from reg_sessions r join employees emp on emp.code = r.employee_code
   where r.token = p_session and r.expires_at > now();
  if e.code is null then return jsonb_build_object('ok', false, 'error', 'session_expired'); end if;

  -- Serialise per employee so a double tap or two phones cannot race.
  perform pg_advisory_xact_lock(hashtext('family:' || e.code));
  select * into m from family_members where submission_id = p_submission;
  if m.id is not null then
    if m.employee_code <> e.code then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    return jsonb_build_object('ok', true, 'repeat', true, 'family_id', m.family_id, 'created_at', m.created_at);
  end if;

  if not (select registration_open from settings) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_submission is null or char_length(v_name) not between 2 and 80 or norm_name(v_name) = ''
     or coalesce(p_relationship,'') not in ('wife','husband','son','daughter','father','mother','other') then
    return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if p_consent_photo is not true then return jsonb_build_object('ok', false, 'error', 'consent_required'); end if;
  if not exists (select 1 from storage.objects where bucket_id = 'family-day' and name = p_path) then
    return jsonb_build_object('ok', false, 'error', 'photo_missing'); end if;
  update upload_tickets set used = true where path = p_path and session = p_session and not used;
  if not found then return jsonb_build_object('ok', false, 'error', 'photo_missing'); end if;

  insert into family_members (submission_id, employee_code, relationship, full_name, name_norm, region, dsm_code, pso_code, team,
      photo_path, consent_photo, consent_display, consent_at, duplicate_of)
  values (p_submission, e.code, p_relationship, v_name, norm_name(v_name), e.region, e.dsm_code, e.pso_code, e.team,
      p_path, true, coalesce(p_consent_display, false), now(), find_duplicate(e.code, p_relationship, v_name, null))
  returning * into m;
  return jsonb_build_object('ok', true, 'family_id', m.family_id, 'created_at', m.created_at);
end $$;

-- ---------------------------------------------------------------- eligibility
create or replace function public.eligible_participants(p_rules jsonb)
returns table (participant text, employee_code text, member_id uuid)
language sql stable security definer set search_path = public as $$
  select 'E:' || e.code, e.code, null::uuid from employees e
   where coalesce((p_rules->>'include_employees')::boolean, false) and e.active
     and (not coalesce((p_rules->>'require_attended')::boolean, false) or e.attended)
  union all
  select 'F:' || m.id, m.employee_code, m.id from family_members m
   where coalesce((p_rules->>'include_family')::boolean, true)
     and m.status <> 'rejected' and not m.raffle_excluded
     and p_rules->'relationships' ? m.relationship
     and (not coalesce((p_rules->>'require_approved')::boolean, true) or m.status = 'approved')
     and (not coalesce((p_rules->>'require_attended')::boolean, false) or m.attended)
     and (not coalesce((p_rules->>'exclude_duplicates')::boolean, true) or m.duplicate_of is null)
$$;

-- ---------------------------------------------------------------- admin: reads
create or replace function public.me() returns jsonb
language sql stable security definer set search_path = public as
$$ select jsonb_build_object('email', email, 'role', role) from admins where user_id = auth.uid() $$;

create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer','raffle_operator');
  return (with f as (select * from family_members where status <> 'rejected'), e as (select * from employees where active)
  select jsonb_build_object(
    'employees', (select count(*) from e),
    'family', (select count(*) from f),
    'families', (select count(distinct employee_code) from f),
    'wives', (select count(*) from f where relationship = 'wife'),
    'husbands', (select count(*) from f where relationship = 'husband'),
    'sons', (select count(*) from f where relationship = 'son'),
    'daughters', (select count(*) from f where relationship = 'daughter'),
    'parents', (select count(*) from f where relationship in ('father','mother')),
    'others', (select count(*) from f where relationship = 'other'),
    'participants', (select count(*) from e) + (select count(*) from f),
    'pending', (select count(*) from f where status = 'pending'),
    'duplicates', (select count(*) from f where duplicate_of is not null),
    'attended', (select count(*) from e where attended) + (select count(*) from f where attended),
    'eligible', (select count(*) from eligible_participants((select rules from settings))),
    'regions', (select coalesce(jsonb_agg(r order by r->>'region'), '[]') from (
        select jsonb_build_object('region', x.region,
          'employees', (select count(*) from e where e.region = x.region),
          'families', (select count(distinct employee_code) from f where f.region = x.region),
          'family', (select count(*) from f where f.region = x.region)) r
        from (select region from e union select region from f) x) q)));
end $$;

create or replace function public.admin_members() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer');
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'family_id', m.family_id, 'full_name', m.full_name, 'relationship', m.relationship, 'employee_code', m.employee_code,
      'employee_name', e.name, 'designation', e.designation, 'region', m.region, 'dsm_code', m.dsm_code, 'pso_code', m.pso_code, 'team', m.team,
      'photo_path', m.photo_path, 'consent_photo', m.consent_photo, 'consent_display', m.consent_display, 'status', m.status,
      'attended', m.attended, 'raffle_excluded', m.raffle_excluded, 'eligible', el.member_id is not null, 'source', m.source,
      'duplicate_of', d.family_id, 'created_at', m.created_at) order by m.serial), '[]')
    from family_members m join employees e on e.code = m.employee_code
    left join family_members d on d.id = m.duplicate_of
    left join eligible_participants((select rules from settings)) el on el.member_id = m.id);
end $$;

create or replace function public.admin_employees() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer');
  return (select coalesce(jsonb_agg(jsonb_build_object('code', e.code, 'name', e.name, 'designation', e.designation, 'region', e.region,
      'dsm_code', e.dsm_code, 'pso_code', e.pso_code, 'team', e.team, 'active', e.active, 'attended', e.attended, 'has_photo', e.photo is not null,
      'invite_token', case when staff_role() in ('super_admin','admin') then e.invite_token end,
      'family_count', (select count(*) from family_members m where m.employee_code = e.code and m.status <> 'rejected'))
      order by e.region, e.code), '[]') from employees e);
end $$;

create or replace function public.admin_employee_photos(p_codes text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer','raffle_operator');
  return (select coalesce(jsonb_object_agg(code, photo), '{}') from employees where code = any(p_codes) and photo is not null);
end $$;

create or replace function public.admin_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer','raffle_operator');
  return (select to_jsonb(s) - 'id' - case when staff_role() in ('super_admin','admin') then '' else 'access_key' end from settings s);
end $$;

create or replace function public.admin_audit() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin');
  return (select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc), '[]') from (select * from audit_log order by id desc limit 300) a);
end $$;

-- ---------------------------------------------------------------- admin: writes
create or replace function public.admin_save_member(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e employees; m family_members; old_path text; v_name text := clean_name(p->>'full_name');
begin
  perform require_role('admin');
  select * into e from employees where code = upper(btrim(p->>'employee_code'));
  if e.code is null then raise exception 'employee_not_found'; end if;
  if char_length(v_name) not between 2 and 80 or norm_name(v_name) = '' then raise exception 'invalid_name'; end if;
  if p_id is null then
    if p->>'photo_path' is not null and (p->>'consent_photo')::boolean is not true then raise exception 'consent_required'; end if;
    insert into family_members (employee_code, relationship, full_name, name_norm, region, dsm_code, pso_code, team, photo_path,
        consent_photo, consent_display, consent_at, status, source, duplicate_of)
    values (e.code, p->>'relationship', v_name, norm_name(v_name), e.region, e.dsm_code, e.pso_code, e.team, p->>'photo_path',
        coalesce((p->>'consent_photo')::boolean, false), coalesce((p->>'consent_display')::boolean, false), now(), 'approved', 'admin',
        find_duplicate(e.code, p->>'relationship', v_name, null))
    returning * into m;
  else
    select photo_path into old_path from family_members where id = p_id for update;
    if not found then raise exception 'not_found'; end if;
    if coalesce(p->>'photo_path', old_path) is not null and (p->>'consent_photo')::boolean is not true then raise exception 'consent_required'; end if;
    update family_members set employee_code = e.code, relationship = p->>'relationship', full_name = v_name, name_norm = norm_name(v_name),
        region = e.region, dsm_code = e.dsm_code, pso_code = e.pso_code, team = e.team,
        photo_path = coalesce(p->>'photo_path', photo_path),
        consent_photo = coalesce((p->>'consent_photo')::boolean, consent_photo),
        consent_display = coalesce((p->>'consent_display')::boolean, consent_display),
        raffle_excluded = coalesce((p->>'raffle_excluded')::boolean, raffle_excluded),
        duplicate_of = case when employee_code = e.code and relationship = p->>'relationship' and name_norm = norm_name(v_name)
                            then duplicate_of else find_duplicate(e.code, p->>'relationship', v_name, p_id) end,
        updated_at = now()
    where id = p_id returning * into m;
  end if;
  perform audit(case when p_id is null then 'family_added' else 'family_edited' end, jsonb_build_object('family_id', m.family_id));
  return jsonb_build_object('id', m.id, 'family_id', m.family_id, 'old_photo', case when old_path is distinct from m.photo_path then old_path end);
end $$;

-- p_action: approve | reject | pending | attended | absent | not_duplicate
create or replace function public.admin_update_members(p_ids uuid[], p_action text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform require_role('admin');
  if p_action not in ('approve','reject','pending','attended','absent','not_duplicate') then raise exception 'invalid_action'; end if;
  update family_members set
    status = case p_action when 'approve' then 'approved' when 'reject' then 'rejected' when 'pending' then 'pending' else status end,
    attended = case p_action when 'attended' then true when 'absent' then false else attended end,
    duplicate_of = case when p_action = 'not_duplicate' then null else duplicate_of end,
    updated_at = now()
  where id = any(p_ids);
  get diagnostics n = row_count;
  perform audit('family_' || p_action, jsonb_build_object('count', n, 'ids', to_jsonb(p_ids)));
  return n;
end $$;

-- Returns the photo paths so the browser can remove the files as well.
create or replace function public.admin_delete_members(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform require_role('admin');
  with d as (delete from family_members where id = any(p_ids) returning family_id, photo_path)
  select jsonb_build_object('deleted', count(*), 'family_ids', coalesce(jsonb_agg(family_id), '[]'),
         'paths', coalesce(jsonb_agg(photo_path) filter (where photo_path is not null), '[]')) into r from d;
  perform audit('family_deleted', r - 'paths');
  return r;
end $$;

create or replace function public.admin_import_employees(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare added int; total int;
begin
  perform require_role('admin');
  with src as (
    select distinct on (code) * from (select upper(btrim(r->>'code')) code, clean_name(r->>'name') name, clean_name(r->>'designation') designation,
      clean_name(r->>'region') region, clean_name(r->>'dsm_code') dsm_code, clean_name(r->>'pso_code') pso_code, clean_name(r->>'team') team,
      clean_name(r->>'location') location from jsonb_array_elements(p_rows) r) q where code <> '' and name <> ''
  ), up as (
    insert into employees (code, name, designation, region, dsm_code, pso_code, team, location)
    select code, name, designation, region, dsm_code, pso_code, team, location from src
    on conflict (code) do update set name = excluded.name, designation = excluded.designation, region = excluded.region,
      dsm_code = excluded.dsm_code, pso_code = excluded.pso_code, team = excluded.team, location = excluded.location, active = true, updated_at = now()
    returning (xmax = 0) is_new
  ) select count(*) filter (where is_new), count(*) into added, total from up;
  update family_members m set region = e.region, dsm_code = e.dsm_code, pso_code = e.pso_code, team = e.team
    from employees e where e.code = m.employee_code
     and (m.region, m.dsm_code, m.pso_code, m.team) is distinct from (e.region, e.dsm_code, e.pso_code, e.team);
  perform audit('employees_imported', jsonb_build_object('added', added, 'updated', total - added));
  return jsonb_build_object('added', added, 'updated', total - added);
end $$;

create or replace function public.admin_set_employee_photos(p_photos jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform require_role('admin');
  update employees e set photo = r->>'photo' from jsonb_array_elements(p_photos) r
   where e.code = upper(btrim(r->>'code')) and r->>'photo' like 'data:image/jpeg;base64,%' and length(r->>'photo') < 300000;
  get diagnostics n = row_count;
  perform audit('employee_photos', jsonb_build_object('count', n));
  return n;
end $$;

-- p_action: attended | absent | activate | deactivate | new_invite
create or replace function public.admin_update_employees(p_codes text[], p_action text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform require_role('admin');
  if p_action not in ('attended','absent','activate','deactivate','new_invite') then raise exception 'invalid_action'; end if;
  update employees set
    attended = case p_action when 'attended' then true when 'absent' then false else attended end,
    active = case p_action when 'activate' then true when 'deactivate' then false else active end,
    invite_token = case when p_action = 'new_invite' then replace(gen_random_uuid()::text, '-', '') else invite_token end
  where code = any(p_codes);
  get diagnostics n = row_count;
  perform audit('employee_' || p_action, jsonb_build_object('codes', to_jsonb(p_codes)));
  return n;
end $$;

create or replace function public.admin_save_settings(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('admin');
  update settings set
    event_name = coalesce(nullif(clean_name(p->>'event_name'), ''), event_name),
    event_date = coalesce(clean_name(p->>'event_date'), event_date), venue = coalesce(clean_name(p->>'venue'), venue),
    registration_open = coalesce((p->>'registration_open')::boolean, registration_open),
    public_link = coalesce((p->>'public_link')::boolean, public_link),
    starts_at = case when p ? 'starts_at' then nullif(p->>'starts_at', '')::timestamptz else starts_at end,
    rules = rules || coalesce(p->'rules', '{}'),
    access_key = case when (p->>'new_key')::boolean then replace(gen_random_uuid()::text, '-', '') else access_key end
  where id = 1; -- Supabase refuses an update without a where clause
  perform audit('settings_saved', p);
end $$;

create or replace function public.admin_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('super_admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'email', email, 'role', role) order by email), '[]') from admins);
end $$;

-- p_role null removes access. The login itself is created in Supabase > Authentication.
create or replace function public.admin_set_team(p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid; v_email text := lower(btrim(p_email));
begin
  perform require_role('super_admin');
  select id into u from auth.users where lower(email) = v_email;
  if u is null then raise exception 'user_not_found'; end if;
  if u = auth.uid() then raise exception 'cannot_change_self'; end if;
  if p_role is null then delete from admins where user_id = u;
  else insert into admins (user_id, email, role) values (u, v_email, p_role) on conflict (user_id) do update set role = excluded.role; end if;
  perform audit('team_changed', jsonb_build_object('email', v_email, 'role', p_role));
end $$;

-- ---------------------------------------------------------------- raffle
create or replace function public.raffle_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer','raffle_operator');
  return jsonb_build_object('eligible', (select count(*) from eligible_participants((select rules from settings))),
    'draws', (select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('prizes', (select count(*) from raffle_prizes where draw_id = d.id)) order by d.created_at desc), '[]') from raffle_draws d));
end $$;

create or replace function public.raffle_create(p_name text, p_count int default 50) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform require_role('admin');
  if p_count not between 1 and 200 then raise exception 'invalid_count'; end if;
  insert into raffle_draws (name) values (coalesce(nullif(clean_name(p_name), ''), 'Raffle Draw')) returning id into v;
  insert into raffle_prizes (draw_id, number, name) select v, n, 'Prize ' || n from generate_series(1, p_count) n;
  perform audit('raffle_created', jsonb_build_object('draw', v, 'prizes', p_count));
  return v;
end $$;

create or replace function public.raffle_save_prizes(p_draw uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform require_role('admin');
  update raffle_prizes z set name = coalesce(nullif(clean_name(r->>'name'), ''), z.name), photo_path = coalesce(r->>'photo_path', z.photo_path)
    from jsonb_array_elements(p_rows) r where z.draw_id = p_draw and z.number = (r->>'number')::int;
  get diagnostics n = row_count;
  return n;
end $$;

-- Replaces the whole gift list of a draw that has not been drawn, or makes a new draw for it. Admins only.
create or replace function public.raffle_upload_gifts(p_draw uuid, p_name text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := p_draw; d raffle_draws; n int; old_paths jsonb;
begin
  perform require_role('admin');
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_gifts'; end if;
  n := jsonb_array_length(p_rows);
  if n not between 1 and 200
     or (select count(distinct (r->>'number')::int) from jsonb_array_elements(p_rows) r where (r->>'number')::int between 1 and n) <> n
     or exists (select 1 from jsonb_array_elements(p_rows) r where length(clean_name(r->>'name')) not between 1 and 80)
  then raise exception 'invalid_gifts'; end if;
  if v is null then
    insert into raffle_draws (name) values (coalesce(nullif(clean_name(p_name), ''), 'Raffle Draw')) returning id into v;
  else
    select * into d from raffle_draws where id = v for update;
    if d.id is null then raise exception 'not_found'; end if;
    if d.status = 'drawn' then raise exception 'already_drawn'; end if;
  end if;
  -- A photo stays only while its prize keeps the same gift, or had no gift name yet.
  select coalesce(jsonb_agg(z.photo_path), '[]') into old_paths from raffle_prizes z
   where z.draw_id = v and z.photo_path is not null and (z.number > n or (z.name <> 'Prize ' || z.number
     and not exists (select 1 from jsonb_array_elements(p_rows) r where (r->>'number')::int = z.number and clean_name(r->>'name') = z.name)));
  delete from raffle_prizes where draw_id = v and number > n;
  insert into raffle_prizes (draw_id, number, name) select v, (r->>'number')::int, clean_name(r->>'name') from jsonb_array_elements(p_rows) r
  on conflict (draw_id, number) do update set name = excluded.name,
    photo_path = case when raffle_prizes.name in (excluded.name, 'Prize ' || excluded.number) then raffle_prizes.photo_path end;
  perform audit('gift_list_uploaded', jsonb_build_object('draw', v, 'gifts', n));
  return jsonb_build_object('id', v, 'old_photos', old_paths);
end $$;

create or replace function public.participant_snapshot(p_participant text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p_participant like 'E:%' then
    (select jsonb_build_object('kind', 'employee', 'name', e.name, 'employee_code', e.code, 'employee_name', e.name, 'designation', e.designation, 'region', e.region)
       from employees e where e.code = substr(p_participant, 3))
  else
    (select jsonb_build_object('kind', 'family', 'member_id', m.id, 'family_id', m.family_id, 'name', m.full_name, 'relationship', m.relationship,
        'employee_code', e.code, 'employee_name', e.name, 'designation', e.designation, 'region', m.region)
       from family_members m join employees e on e.code = m.employee_code where 'F:' || m.id = p_participant)
  end $$;

-- Matches each row of an uploaded list to an employee or a registration where there is one.
create or replace function public.resolve_participants(p_rows jsonb)
returns table (row_no int, participant text, name text, relationship text, employee_code text, employee_name text, designation text, region text, consent boolean, left_out boolean, problem text)
language sql stable security definer set search_path = public as $$
  with x as (
    select coalesce((r->>'row')::int, i::int) n, clean_name(r->>'name') nm, case when lower(btrim(coalesce(r->>'relationship', ''))) = 'self' then '' else lower(btrim(coalesce(r->>'relationship', ''))) end rel,
      lower(btrim(coalesce(r->>'relationship', ''))) = 'self' own, upper(regexp_replace(coalesce(r->>'code', ''), '\s', '', 'g')) code, upper(btrim(coalesce(r->>'family_id', ''))) fid,
      left(clean_name(r->>'employee_name'), 80) en, left(clean_name(r->>'designation'), 120) des, left(clean_name(r->>'region'), 80) reg, coalesce((r->>'consent')::boolean, false) ok
    from jsonb_array_elements(p_rows) with ordinality t(r, i))
  select x.n, case when m.id is not null then 'F:' || m.id when e.code is not null and x.rel = '' then 'E:' || e.code
      else 'L:' || md5(concat_ws('|', x.code, x.rel, case when x.code = '' then norm_name(x.en) end, norm_name(x.nm))) end,
    case when m.id is not null then m.full_name when e.code is not null and x.rel = '' then e.name else x.nm end,
    coalesce(m.relationship, x.rel), coalesce(m.employee_code, x.code), coalesce(me.name, e.name, x.en),
    coalesce(me.designation, e.designation, x.des), coalesce(m.region, e.region, x.reg), m.id is null and x.ok,
    coalesce(m.status = 'rejected' or m.raffle_excluded, false),
    case when m.id is not null then null
      when char_length(x.nm) not between 2 and 80 then 'name'
      when x.rel not in ('', 'wife', 'husband', 'son', 'daughter', 'father', 'mother', 'other') then 'relationship'
      when x.rel = '' and not x.own and e.code is not null and norm_name(e.name) <> norm_name(x.nm) then 'other_name'
      when x.rel <> '' and coalesce(e.name, x.en) = '' then 'no_employee' end
  from x left join employees e on e.code = x.code and x.code <> ''
  left join lateral (select f.* from family_members f where (x.fid <> '' and f.family_id = x.fid)
      or (x.rel <> '' and f.employee_code = x.code and f.relationship = x.rel and f.name_norm = norm_name(x.nm))
    order by f.family_id = x.fid desc, f.status = 'rejected', f.created_at limit 1) m on true
  left join employees me on me.code = m.employee_code
$$;

-- Checks a participant list and, with p_save, makes it the list of a draw that has not been drawn. Admins only.
create or replace function public.raffle_upload_participants(p_draw uuid, p_rows jsonb, p_save boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d raffle_draws; res jsonb;
begin
  perform require_role('admin');
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid_participants'; end if;
  if jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'invalid_participants'; end if;
  perform pg_advisory_xact_lock(hashtext('raffle'));
  select * into d from raffle_draws where id = p_draw for update;
  if d.id is null then raise exception 'not_found'; end if;
  if d.status = 'drawn' then raise exception 'already_drawn'; end if;
  with a as materialized (select r.*, row_number() over (partition by r.participant order by r.row_no) k from resolve_participants(p_rows) r)
  select jsonb_build_object('people', count(*) filter (where k = 1), 'staff', count(*) filter (where k = 1 and participant like 'E:%'),
      'registered', count(*) filter (where k = 1 and participant like 'F:%'), 'left_out', count(*) filter (where k = 1 and left_out),
      'hidden', count(*) filter (where k = 1 and participant like 'L:%' and relationship <> '' and not consent),
      'repeats', coalesce(jsonb_agg(jsonb_build_object('row', row_no, 'name', name) order by row_no) filter (where k > 1 and problem is null), '[]'),
      'problems', coalesce(jsonb_agg(jsonb_build_object('row', row_no, 'name', name, 'why', problem) order by row_no) filter (where problem is not null), '[]')) into res from a;
  if p_save then
    if jsonb_array_length(res->'problems') > 0 then raise exception 'invalid_participants'; end if;
    delete from raffle_participants where draw_id = p_draw;
    insert into raffle_participants (draw_id, participant, row_no, name, relationship, employee_code, employee_name, designation, region, consent)
    select distinct on (r.participant) p_draw, r.participant, r.row_no, r.name, r.relationship, r.employee_code, r.employee_name, r.designation, r.region, r.consent
      from resolve_participants(p_rows) r order by r.participant, r.row_no;
    perform audit('participant_list_uploaded', jsonb_build_object('draw', p_draw, 'people', res->'people'));
  end if;
  return res;
end $$;

create or replace function public.raffle_clear_participants(p_draw uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('admin');
  perform pg_advisory_xact_lock(hashtext('raffle'));
  if exists (select 1 from raffle_draws where id = p_draw and status = 'drawn') then raise exception 'already_drawn'; end if;
  delete from raffle_participants where draw_id = p_draw;
  perform audit('participant_list_removed', jsonb_build_object('draw', p_draw));
end $$;

create or replace function public.list_snapshot(p_draw uuid, p_participant text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', case when relationship <> '' then 'family' when employee_code <> '' then 'employee' else 'guest' end, 'name', name,
      'relationship', nullif(relationship, ''), 'employee_code', employee_code, 'employee_name', case when relationship = '' then name else employee_name end,
      'designation', designation, 'region', region, 'list_consent', consent)
    from raffle_participants where draw_id = p_draw and participant = p_participant
$$;

-- Random, weighted equally per participant. gen_random_uuid() uses the server's
-- cryptographic generator, so the order cannot be predicted or influenced.
create or replace function public.raffle_pool(p_draw uuid, p_rules jsonb) returns table (participant text, employee_code text, r uuid)
language sql volatile security definer set search_path = public as $$
  with base as (
    select a.participant, a.employee_code from eligible_participants(p_rules) a where not exists (select 1 from raffle_participants l where l.draw_id = p_draw)
    union all
    select l.participant, coalesce(nullif(l.employee_code, ''), l.participant) from raffle_participants l where l.draw_id = p_draw
       and not exists (select 1 from family_members m where 'F:' || m.id = l.participant and (m.status = 'rejected' or m.raffle_excluded)))
  select e.participant, e.employee_code, gen_random_uuid() from base e
   where not exists (select 1 from raffle_winners w where w.participant = e.participant
           and (w.draw_id = p_draw or (coalesce((p_rules->>'exclude_previous')::boolean, true) and not w.voided)))
     and not (coalesce((p_rules->>'one_per_family')::boolean, false)
           and exists (select 1 from raffle_winners w where w.draw_id = p_draw and w.employee_code = e.employee_code and not w.voided))
$$;

create or replace function public.raffle_draw(p_draw uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d raffle_draws; v_rules jsonb; need int; got int;
begin
  perform require_role('admin','raffle_operator');
  perform pg_advisory_xact_lock(hashtext('raffle'));
  select * into d from raffle_draws where id = p_draw for update;
  if d.id is null then raise exception 'not_found'; end if;
  if d.status = 'drawn' then raise exception 'already_drawn'; end if;
  select rules into v_rules from settings;
  select count(*) into need from raffle_prizes where draw_id = p_draw;

  with pool as materialized (select * from raffle_pool(p_draw, v_rules)),
  ranked as (select p.*, row_number() over (partition by p.employee_code order by p.r) k from pool p),
  picked as (select participant, employee_code, row_number() over (order by r) n from ranked
             where k = 1 or not coalesce((v_rules->>'one_per_family')::boolean, false)),
  slots as (select id, row_number() over (order by number) n from raffle_prizes where draw_id = p_draw)
  insert into raffle_winners (draw_id, prize_id, participant, employee_code, snapshot)
  select p_draw, s.id, p.participant, p.employee_code, coalesce(participant_snapshot(p.participant), list_snapshot(p_draw, p.participant)) from slots s join picked p using (n);
  get diagnostics got = row_count;
  if got < need then raise exception 'not_enough_participants' using detail = format('%s eligible for %s prizes', got, need); end if;

  update raffle_draws set status = 'drawn', rules = v_rules, drawn_at = now(), revealed = 0 where id = p_draw;
  perform audit('raffle_drawn', jsonb_build_object('draw', p_draw, 'winners', got));
  return jsonb_build_object('winners', got);
end $$;

create or replace function public.raffle_redraw(p_winner uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare w raffle_winners; v_rules jsonb; pk record;
begin
  perform require_role('admin','raffle_operator');
  if char_length(clean_name(p_reason)) < 3 then raise exception 'reason_required'; end if;
  perform pg_advisory_xact_lock(hashtext('raffle'));
  select * into w from raffle_winners where id = p_winner and not voided for update;
  if w.id is null then raise exception 'not_found'; end if;
  select rules into v_rules from raffle_draws where id = w.draw_id;
  update raffle_winners set voided = true, void_reason = clean_name(p_reason) where id = w.id;
  select participant, employee_code into pk from raffle_pool(w.draw_id, v_rules) order by r limit 1;
  if pk.participant is null then raise exception 'not_enough_participants'; end if;
  insert into raffle_winners (draw_id, prize_id, participant, employee_code, snapshot)
  values (w.draw_id, w.prize_id, pk.participant, pk.employee_code, coalesce(participant_snapshot(pk.participant), list_snapshot(w.draw_id, pk.participant)));
  perform audit('raffle_redrawn', jsonb_build_object('draw', w.draw_id, 'old', w.snapshot->>'name', 'reason', clean_name(p_reason)));
end $$;

-- Consent and photo are read live, so withdrawing consent takes effect at once.
create or replace function public.raffle_state(p_draw uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role('admin','viewer','raffle_operator');
  return (select to_jsonb(d) || jsonb_build_object('participants', (select count(*) from raffle_participants where draw_id = d.id),
      'eligible', case when d.status = 'setup' then (select case when coalesce((s.rules->>'one_per_family')::boolean, false) then count(distinct p.employee_code) else count(p.participant) end
          from settings s left join lateral raffle_pool(d.id, s.rules) p on true group by s.rules) end,
      'prizes', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', z.id, 'number', z.number, 'name', z.name, 'photo_path', z.photo_path,
      'winner', case when w.id is not null then w.snapshot || jsonb_build_object('id', w.id, 'drawn_at', w.drawn_at,
          'may_show', w.snapshot->>'kind' <> 'family' or coalesce(m.consent_photo and m.consent_display, (w.snapshot->>'list_consent')::boolean, false),
          'photo_path', case when m.consent_photo and m.consent_display then m.photo_path end) end) order by z.number desc), '[]')
      from raffle_prizes z left join raffle_winners w on w.prize_id = z.id and not w.voided
      left join family_members m on 'F:' || m.id = w.participant where z.draw_id = d.id))
    from raffle_draws d where d.id = p_draw);
end $$;

create or replace function public.raffle_set_revealed(p_draw uuid, p_n int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('admin','raffle_operator');
  update raffle_draws set revealed = greatest(0, p_n) where id = p_draw;
end $$;

create or replace function public.raffle_delete(p_draw uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare paths jsonb;
begin
  if exists (select 1 from raffle_draws where id = p_draw and status = 'drawn') then perform require_role('super_admin'); else perform require_role('admin'); end if;
  select coalesce(jsonb_agg(photo_path) filter (where photo_path is not null), '[]') into paths from raffle_prizes where draw_id = p_draw;
  perform audit('raffle_deleted', (select to_jsonb(d) from raffle_draws d where id = p_draw));
  delete from raffle_draws where id = p_draw;
  return paths;
end $$;

-- ---------------------------------------------------------------- who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('staff_role','require_role','audit','client_ip','rate_ok','clean_name','norm_name','find_duplicate',
             'event_info','lookup_employee','request_upload','upload_ticket_ok','submit_family_member','eligible_participants','me','participant_snapshot','raffle_pool','resolve_participants','list_snapshot')
              or n.nspname = 'public' and (p.proname like 'admin\_%' or p.proname like 'raffle\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('event_info','lookup_employee','request_upload','upload_ticket_ok','submit_family_member') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('me','staff_role') or (f.proname like 'admin\_%' or f.proname like 'raffle\_%') and f.proname <> 'raffle_pool' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- private photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-day', 'family-day', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "family day visitor upload" on storage.objects;
create policy "family day visitor upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'family-day' and public.upload_ticket_ok(name));
drop policy if exists "family day staff read" on storage.objects;
create policy "family day staff read" on storage.objects for select to authenticated
  using (bucket_id = 'family-day' and public.staff_role() is not null);
drop policy if exists "family day staff upload" on storage.objects;
create policy "family day staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'family-day' and public.staff_role() in ('super_admin','admin'));
drop policy if exists "family day staff delete" on storage.objects;
create policy "family day staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'family-day' and public.staff_role() in ('super_admin','admin'));
