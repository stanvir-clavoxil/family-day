import { canvas, loadImage, toBlob } from './image';
const F = '"Hind Siliguri", "Segoe UI", sans-serif', D = 'Poppins, "Hind Siliguri", "Segoe UI", sans-serif';
const LOGO = `${import.meta.env.BASE_URL}logo.png`;
const fonts = (text) => Promise.all([`700 40px Poppins`, `600 40px Poppins`, `400 40px "Hind Siliguri"`, `600 40px "Hind Siliguri"`, `700 40px "Hind Siliguri"`].map((f) => document.fonts.load(f, text + 'Aক').catch(() => {})));
function rr(x, l, t, w, h, r) { x.beginPath(); x.roundRect(l, t, w, h, r); }
function fit(x, text, weight, size, family, max) { do { x.font = `${weight} ${size}px ${family}`; if (x.measureText(text).width <= max) break; size -= 2; } while (size > 18); }
function cover(x, img, l, t, w, h, r) { x.save(); rr(x, l, t, w, h, r); x.clip(); const k = Math.max(w / img.width, h / img.height); x.drawImage(img, l + (w - img.width * k) / 2, t + (h - img.height * k) / 2, img.width * k, img.height * k); x.restore(); }
function hills(x, w, h, y) {
  [['#a9d3a0', 0], ['#6db067', 34], ['#3E8E41', 70]].forEach(([c, d], i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); x.lineTo(0, y + d + 20);
    x.bezierCurveTo(w * 0.25, y + d - 50 + i * 12, w * 0.45, y + d + 50, w * 0.65, y + d + 6); x.bezierCurveTo(w * 0.82, y + d - 28, w * 0.92, y + d - 6, w, y + d + 16); x.lineTo(w, h); x.fill(); });
}
function header(x, w, logo, title) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, 130); const lh = 84; x.drawImage(logo, 40, 23, (logo.width / logo.height) * lh, lh);
  x.fillStyle = '#0E4194'; x.textAlign = 'right'; fit(x, title, 700, 38, D, w - 500); x.fillText(title, w - 44, 80); x.fillStyle = '#F2B632'; x.fillRect(0, 130, w, 8);
}
export async function confirmationCard({ event, photo, name, employeeName, employeeCode, region, familyId, labels }) {
  await fonts(name + employeeName + Object.values(labels).join('')); const [logo, pic] = await Promise.all([loadImage(LOGO), loadImage(photo)]);
  const W = 1080, H = 1500, c = canvas(W, H), x = c.getContext('2d'); x.fillStyle = '#EEF4FC'; x.fillRect(0, 0, W, H); hills(x, W, H, 1370); header(x, W, logo, event);
  x.fillStyle = '#2c7a30'; rr(x, 60, 176, W - 120, 74, 37); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; fit(x, labels.success, 700, 36, F, W - 200); x.fillText(labels.success, W / 2, 226);
  x.fillStyle = '#fff'; rr(x, 330, 282, 420, 520, 34); x.fill(); cover(x, pic, 342, 294, 396, 496, 26);
  x.fillStyle = '#16243D'; fit(x, name, 700, 58, D, W - 140); x.fillText(name, W / 2, 876);
  x.fillStyle = '#0E4194'; fit(x, labels.relationship, 600, 40, F, W - 200); x.fillText(labels.relationship, W / 2, 930);
  x.fillStyle = '#fff'; rr(x, 60, 966, W - 120, 270, 28); x.fill();
  [[labels.employee, employeeName], [labels.code, employeeCode], [labels.region, region]].forEach(([k, v], i) => { const y = 1032 + i * 80; x.textAlign = 'left'; x.fillStyle = '#5a6a85'; x.font = `400 32px ${F}`; x.fillText(k, 100, y);
    x.textAlign = 'right'; x.fillStyle = '#16243D'; fit(x, v, 600, 36, F, 600); x.fillText(v, W - 100, y); if (i < 2) { x.fillStyle = '#e3eaf5'; x.fillRect(100, y + 26, W - 200, 2); } });
  x.fillStyle = '#0E4194'; rr(x, 60, 1262, W - 120, 104, 28); x.fill(); x.textAlign = 'left'; x.fillStyle = '#d5e3fa'; x.font = `400 32px ${F}`; x.fillText(labels.id, 100, 1326); x.textAlign = 'right'; x.fillStyle = '#F2B632'; x.font = `700 52px ${D}`; x.fillText(familyId, W - 100, 1332);
  return toBlob(c, 0.92);
}
export async function winnerCard({ event, prize, prizePhoto, name, line, employeeName, designation, region, photo, id }) {
  await fonts(name + prize.name); const [logo, pic, gift] = await Promise.all([loadImage(LOGO), photo ? loadImage(photo).catch(() => null) : null, prizePhoto ? loadImage(prizePhoto).catch(() => null) : null]);
  const W = 1080, H = 1350, c = canvas(W, H), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0E4194'); g.addColorStop(1, '#061f4b'); x.fillStyle = g; x.fillRect(0, 0, W, H); header(x, W, logo, event);
  x.textAlign = 'center'; x.fillStyle = '#F2B632'; x.font = `700 68px ${D}`; x.fillText('Congratulations!', W / 2, 232);
  const px = gift ? 110 : 340; x.fillStyle = '#F2B632'; rr(x, px - 8, 272, 416, 516, 36); x.fill(); if (pic) cover(x, pic, px, 280, 400, 500, 30); else { x.fillStyle = '#EEF4FC'; rr(x, px, 280, 400, 500, 30); x.fill(); x.fillStyle = '#0E4194'; x.font = `700 130px ${D}`; x.fillText(initials(name), px + 200, 576); }
  if (gift) { x.fillStyle = '#fff'; rr(x, 580, 330, 400, 400, 30); x.fill(); cover(x, gift, 592, 342, 376, 376, 22); }
  x.fillStyle = '#fff'; fit(x, name, 700, 60, D, W - 100); x.fillText(name, W / 2, 874); x.fillStyle = '#cfe0fb'; let y = 926;
  [line && `${line} ${employeeName}`, designation, region].filter(Boolean).forEach((t) => { fit(x, t, 400, 36, F, W - 120); x.fillText(t, W / 2, y); y += 50; });
  x.fillStyle = '#F2B632'; rr(x, 90, 1090, W - 180, 150, 30); x.fill(); x.fillStyle = '#082a63'; if (prize.name === `Prize ${prize.number}`) { x.font = `700 56px ${D}`; x.fillText(prize.name, W / 2, 1184); } else { x.font = `600 34px ${D}`; x.fillText(`Prize ${prize.number}`, W / 2, 1142); fit(x, prize.name, 700, 50, D, W - 240); x.fillText(prize.name, W / 2, 1204); }
  if (id) { x.fillStyle = '#cfe0fb'; x.font = `400 28px ${F}`; x.fillText(id, W / 2, 1296); } return toBlob(c, 0.92);
}
export const initials = (n) => String(n || '').replace(/^((mr|mrs|ms|md|dr|miss)\.?\s+)+/i, '').split(/\s+/).slice(0, 2).map((s) => [...s][0] || '').join('').toUpperCase();
