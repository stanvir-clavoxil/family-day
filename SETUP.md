# Putting Family Day online

The address will be **https://stanvir-clavoxil.github.io/family-day/**

## 1. Database (Supabase, about 10 minutes)
1. Sign in at https://supabase.com and create a **new project** named `family-day`, region **Singapore**. Do not reuse the Furoclav project. Keep the database password somewhere safe.
2. **SQL Editor > New query**: paste all of `supabase/setup.sql`, then **Run**.
3. **Authentication > Sign In / Providers**: turn off **Allow new users to sign up**.
4. **Authentication > Users > Add user**: create your own admin login.
5. **SQL Editor**: paste `supabase/first-admin.sql`, put your login email in it, then **Run**.
6. **Project Settings > API Keys**: note the **Project URL** and the **publishable (anon) key**. Never share the `service_role` or secret key.

## 2. Website (GitHub)
1. Create a repository named `family-day` in the `stanvir-clavoxil` account and push this folder to its `main` branch.
2. **Settings > Pages > Source**: GitHub Actions.
3. The database address and publishable key are in `.env`. Both are public values. Change them there if the database ever moves.
4. **Actions > Publish website > Run workflow**.

## 3. First use
1. Open `#/admin` and sign in. On **Employees**, import the five EMPRESS CSV files, then employee photos named by code (`RF1234.jpg`).
2. On **Settings**, set the date and venue, then share the link or QR code.
3. Register one test family member from an iPhone and one from an Android phone, then delete them.

## Before the event
Free Supabase projects pause after about a week without use. Open the admin page during the week before the event and again that morning.
