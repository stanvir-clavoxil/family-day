import { createClient } from '@supabase/supabase-js';
const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
export const configured = /^https?:\/\//.test(url) && !url.includes('YOUR-PROJECT') && key.length > 20;
export const sb = configured ? createClient(url, key, { auth: { storageKey: 'family-day-auth' } }) : null;
export const BUCKET = 'family-day';

export async function call(fn, args) {
  if (!sb) throw new Error('not_connected');
  const { data, error } = await sb.rpc(fn, args);
  if (error) { const e = new Error(error.message || 'network'); e.detail = error.details; throw e; }
  return data;
}
export async function upload(path, blob) {
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
  if (error) throw new Error('upload_failed');
  return path;
}
export async function uploadAs(folder, blob) { return upload(`${folder}/${crypto.randomUUID()}.jpg`, blob); }
export async function removeFiles(paths) {
  const list = (paths || []).filter(Boolean);
  if (!list.length) return true;
  const { error } = await sb.storage.from(BUCKET).remove(list);
  return !error;
}
// Short-lived private links, reused until shortly before they expire.
const cache = new Map();
export async function signed(paths) {
  const now = Date.now(); const need = [...new Set(paths.filter((p) => p && !(cache.get(p)?.until > now)))];
  for (let i = 0; i < need.length; i += 200) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(need.slice(i, i + 200), 3600);
    if (error) throw new Error('photo_links_failed');
    data.forEach((d) => d.signedUrl && cache.set(d.path, { url: d.signedUrl, until: now + 50 * 60000 }));
  }
  return Object.fromEntries(paths.filter((p) => cache.has(p)).map((p) => [p, cache.get(p).url]));
}
const MSG = {
  not_authorized: 'Your account is not allowed to do this.', employee_not_found: 'No employee has that code.', invalid_name: 'Enter a full name (2 to 80 letters).',
  consent_required: 'Confirm photo consent before saving a photograph.', not_enough_participants: 'There are fewer eligible participants than prizes.',
  invalid_gifts: 'The gift list could not be saved. Check its numbers and names, then upload it again.',
  invalid_participants: 'The participant list could not be saved. Check the file and upload it again.',
  already_drawn: 'This draw has already been done.', reason_required: 'Enter a reason for the redraw.', user_not_found: 'Create this login in Supabase first (Authentication > Users).',
  cannot_change_self: 'You cannot change your own access.', upload_failed: 'The photo could not be uploaded. Try again.', not_connected: 'The database is not connected yet.',
  photo_links_failed: 'Photos could not be loaded.', no_face_file: 'This image could not be opened.',
};
export const errorText = (e) => {
  const m = String(e?.message || ''); const k = Object.keys(MSG).find((x) => m.includes(x));
  if (k) return MSG[k] + (e.detail && k === 'not_enough_participants' ? ` (${e.detail})` : '');
  return /fetch|network/i.test(m) ? 'No connection. Check the internet and try again.' : 'Something went wrong. Please try again.';
};
