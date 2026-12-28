# Renata Family Day

Family registration, admin dashboard and raffle. React website on GitHub Pages, private Supabase database.

- Visitors: `#/` (public home page, no code) or `#/?k=<event key>` (needed only when the short link is turned off in Settings) or `#/?k=<personal key>&p=1` (one employee's own link)
- Staff: `#/admin`. Roles: super admin, admin, raffle operator, viewer
- Raffle gifts: an admin uploads one Excel or CSV gift list (Gift Name, optional Prize Number and Quantity). A raffle operator can run the draw and the reveal, but cannot change the gifts
- Raffle participants: the draw uses approved registrations, or an uploaded participant list (Participant Name, optional Employee Code, Relationship, Employee Name, Region, Show Name On Screen). One press draws every winner; the screen shows them in slots of ten, then Prizes 3, 2 and 1 one at a time (`src/lib/slots.js`)
- Database: `supabase/setup.sql` (tables are closed; every read and write goes through checked functions)
- Put it online: `SETUP.md`

**Never commit employee lists or photos.** Excel and CSV files are ignored by git; import them on the Employees page.

## Try it on this computer
Double-click `Start Family Day (local).cmd`. Data stays in `.local-data`. The test logins are listed in `tests/local/server.mjs` and work only there.

## Tests
`npm run test:db` checks the database rules. `npm run test:e2e` runs the whole journey in Chrome (ports 5180 and 54321 must be free).
