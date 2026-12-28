// How the reveal is split up: slots of ten, then the top three prizes one at a time.
// For 50 prizes the parts end after 10, 20, 30, 40 and 47 winners (Prizes 10 to 4), then 48, 49 and 50 (Prizes 3, 2 and 1).
export const SLOT = 10; export const TOP = 3;
export function parts(total) {
  const top = total > TOP ? TOP : 0; const rest = total - top; const list = [];
  for (let from = 0; from < rest; from += SLOT) list.push({ from, end: Math.min(rest, from + SLOT), solo: false, name: `Slot ${list.length + 1}` });
  for (let i = 0; i < top; i++) list.push({ from: rest + i, end: rest + i + 1, solo: true, name: `Prize ${top - i}` }); return list;
}
// The number (from 1) of the part that holds the winner shown in this place.
export const partOf = (shown, list) => list.findIndex((x) => shown <= x.end) + 1;
