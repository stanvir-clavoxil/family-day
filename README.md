# Renata Family Day

Family registration, admin dashboard and raffle. React website on GitHub Pages, private Supabase database.

- Visitors: `#/` (public home page, no code) or `#/?k=<event key>` (needed only when the short link is turned off in Settings) or `#/?k=<personal key>&p=1` (one employee's own link)
- Staff: `#/admin`. Roles: super admin, admin, raffle operator, viewer
- Database: `supabase/setup.sql` (tables are closed; every read and write goes through checked functions)
- Put it online: `SETUP.md`

**Never commit employee lists or photos.** Excel and CSV files are ignored by git; import them on the Employees page.

## Try it on this computer
Double-click `Start Family Day (local).cmd`. Data stays in `.local-data`. The test logins are listed in `tests/local/server.mjs` and work only there.

## Tests
`npm run test:db` checks the database rules. `npm run test:e2e` runs the whole journey in Chrome (ports 5180 and 54321 must be free).
