// Runs the whole app on this computer only: test database + website.
import { spawn } from 'node:child_process';
// Always the local test database, even when .env.local points to the live project.
const env = { ...process.env, VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'local-testing-key-not-a-secret' };
const run = (a) => spawn(process.execPath, a, { stdio: 'inherit', env });
const kids = [run(['tests/local/server.mjs']), run(['node_modules/vite/bin/vite.js', '--open', '/family-day/#/admin'])];
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); }; process.on('SIGINT', stop); kids.forEach((k) => k.on('exit', stop));
