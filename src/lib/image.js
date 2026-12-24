export const OUT_W = 800, OUT_H = 1000;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no_face_file'))), 'image/jpeg', q));

export const loadImage = (src) => new Promise((ok, no) => {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('no_face_file')); i.src = src;
});
// Any format the phone's browser can open; result is upright and at most `max` px.
export async function decode(file, max = 2000) {
  let src, url;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { url = URL.createObjectURL(file); try { src = await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); } }
  const w = src.width, h = src.height; if (!w || !h) throw new Error('no_face_file');
  const k = Math.min(1, max / Math.max(w, h)); const c = canvas(w * k, h * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height); src.close?.();
  return c;
}
export function rotate90(src) {
  const c = canvas(src.height, src.width); const x = c.getContext('2d');
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return c;
}
// view = { zoom >= 1, x, y } where x,y (0..1) is the point of the photo in the centre of the frame.
export function clampView(src, v) {
  const s = Math.max(OUT_W / src.width, OUT_H / src.height) * v.zoom; const hx = OUT_W / (2 * s * src.width), hy = OUT_H / (2 * s * src.height);
  return { zoom: v.zoom, x: Math.min(1 - hx, Math.max(hx, v.x)), y: Math.min(1 - hy, Math.max(hy, v.y)), scale: s };
}
export function paint(ctx, src, view, w = OUT_W, h = OUT_H) {
  const v = clampView(src, view); const k = (w / OUT_W) * v.scale;
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, w / 2 - v.x * src.width * k, h / 2 - v.y * src.height * k, src.width * k, src.height * k);
}
export async function exportPhoto(src, view, limit = 220000) {
  const c = canvas(OUT_W, OUT_H); paint(c.getContext('2d'), src, view);
  let q = 0.88, b = await toBlob(c, q);
  while (b.size > limit && q > 0.5) { q -= 0.08; b = await toBlob(c, q); }
  return b;
}
export async function autoPortrait(file) { const s = await decode(file); return exportPhoto(s, { zoom: 1, x: 0.5, y: s.height > s.width * 1.25 ? 0.42 : 0.5 }); }
export async function employeeThumb(file) {
  const s = await decode(file, 1200); const c = canvas(320, 400); paint(c.getContext('2d'), s, { zoom: 1, x: 0.5, y: 0.42 }, 320, 400);
  return c.toDataURL('image/jpeg', 0.82);
}
export async function fitSquare(file) { // prize photos: whole picture, white background
  const s = await decode(file, 1200); const c = canvas(900, 900); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 900);
  const k = Math.min(900 / s.width, 900 / s.height); x.drawImage(s, (900 - s.width * k) / 2, (900 - s.height * k) / 2, s.width * k, s.height * k); return toBlob(c, 0.86);
}
export { canvas, toBlob };
