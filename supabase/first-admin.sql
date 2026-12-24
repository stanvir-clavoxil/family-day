-- Run once, after creating your own login in Supabase > Authentication > Users.
-- Replace the address with the email of that login.
insert into public.admins (user_id, email, role)
select id, lower(email), 'super_admin' from auth.users where lower(email) = lower('YOUR-EMAIL-HERE')
on conflict (user_id) do update set role = 'super_admin';
