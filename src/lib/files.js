export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
export const safe = (s) => String(s).replace(/[\\/:*?"<>|\x00-\x1f]+/g, '').replace(/\s+/g, '_').slice(0, 80);
export async function savePdf(jpg, name) {
  const { jsPDF } = await import('jspdf'); const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(jpg); });
  const p = new jsPDF({ unit: 'mm', format: 'a5' }); p.addImage(url, 'JPEG', 4, 6, 140, 194.4); save(p.output('blob'), name);
}
// Names typed by the public must never run as spreadsheet formulas.
const cell = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '');
export async function saveExcel(name, sheets) {
  const { default: X } = await import('exceljs'); const wb = new X.Workbook();
  for (const { title, cols, rows } of sheets) {
    const ws = wb.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1 }] }); ws.columns = cols.map(([header, , width]) => ({ header, width: width || 18 }));
    rows.forEach((r, i) => ws.addRow(cols.map(([, get]) => cell(get(r, i))))); ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E4194' } }; });
  }
  save(new Blob([await wb.xlsx.writeBuffer()]), name);
}
export async function saveZip(name, files, onProgress) { // files: [{name,url}]
  const { default: Z } = await import('jszip'); const z = new Z(); const failed = []; let done = 0; const q = [...files];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = q.shift());) { try { const r = await fetch(f.url); if (!r.ok) throw 0; z.file(f.name, await r.blob()); } catch { failed.push(f.name); } onProgress?.(++done, files.length); } }));
  if (failed.length) z.file('missing.txt', failed.join('\n')); save(await z.generateAsync({ type: 'blob', compression: 'STORE' }), name); return failed.length;
}
function parseCsv(t) {
  const out = []; let row = [], v = '', q = false; t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(v); v = ''; } else if (c === '\n') { row.push(v); out.push(row); row = []; v = ''; } else if (c !== '\r') v += c; }
  row.push(v); out.push(row); return out;
}
const HEAD = { code: ['employeeid', 'employeecode', 'code', 'empcode'], name: ['fullname', 'employeename', 'name'], designation: ['gradename', 'designation'], region: ['rsmregionname', 'regionname', 'region'],
  dsm_code: ['dsmcode'], pso_code: ['psocode'], team: ['teamname', 'team'], location: ['psolocation'] };
async function readSheets(file) {
  if (/\.csv$/i.test(file.name)) return [parseCsv(await file.text())];
  const { default: X } = await import('exceljs'); const wb = new X.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  return wb.worksheets.map((ws) => { const a = []; ws.eachRow({ includeEmpty: true }, (r) => a.push(Array.from({ length: ws.columnCount }, (_, i) => r.getCell(i + 1).text))); return a; });
}
const GIFT = { name: ['giftname', 'prizename', 'nameofgift', 'nameofprize', 'giftitem', 'prizeitem', 'gift', 'gifts', 'itemname', 'item', 'items', 'name', 'description', 'prize', 'prizes'],
  number: ['prizenumber', 'prizeno', 'giftnumber', 'giftno', 'serialnumber', 'serialno', 'serial', 'slno', 'sl', 'no', 'number', 'position', 'rank', 'prize'], qty: ['quantity', 'qty', 'giftquantity', 'giftqty', 'pcs', 'quantitypcs', 'qtypcs'] };
export const giftTemplate = () => saveExcel('Raffle_Gift_List_Template.xlsx', [{ title: 'Gift list', rows: Array.from({ length: 50 }, (_, i) => i + 1), cols: [['Prize Number', (n) => n, 16], ['Gift Name', () => '', 44]] }]);
// Reads a gift list. Prize 1 is the top prize. Returns the gift names in prize order, or the problem to fix.
export async function readGifts(file) {
  let sheets; try { sheets = await readSheets(file); } catch { return { problem: 'This file could not be opened. Save it as an Excel (.xlsx) or CSV file and try again.' }; }
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, ''); const text = (v) => String(v ?? '').replace(/\s+/g, ' ').trim(); const digits = (v) => +(text(v).replace(/(\d),(?=\d)/g, '$1').match(/\d+/)?.[0] ?? NaN);
  for (const rows of sheets) {
    let list = []; const h = rows.findIndex((r) => r.some((c) => GIFT.name.includes(norm(c))));
    if (h >= 0) {
      const n = rows[h].map(norm); const find = (names, not = -1) => names.map((x) => n.findIndex((y, i) => y === x && i !== not)).find((i) => i >= 0) ?? -1;
      const name = find(GIFT.name), no = find(GIFT.number, name), qty = find(GIFT.qty);
      list = rows.slice(h + 1).map((r) => ({ name: text(r[name]), no: no < 0 ? NaN : digits(r[no]), hasNo: no >= 0, qty: qty < 0 || !text(r[qty]) ? 1 : digits(r[qty]) }));
    } else { // no heading row: a plain list, with or without numbers in front
      const full = rows.map((r) => r.map(text).filter(Boolean)).filter((r) => r.length); if (!full.length || full.some((r) => r.length > 2)) continue;
      const hasNo = full.every((r) => r.length === 2 && /^\d+\.?$/.test(r[0])); if (!hasNo && full.some((r) => r.length !== 1)) continue;
      list = full.map((r) => ({ name: r.at(-1), no: hasNo ? digits(r[0]) : NaN, hasNo, qty: 1 }));
    }
    list = list.filter((g) => g.name && !/^(grand |sub)?\s*total:?$/i.test(g.name)); if (!list.length) continue;
    const long = list.find((g) => g.name.length > 80); if (long) return { problem: `This gift name is longer than 80 letters: "${long.name.slice(0, 50)}...". Shorten it and upload again.` };
    const badQty = list.find((g) => !(g.qty >= 1)); if (badQty) return { problem: `The quantity for "${badQty.name}" is not a number above 0.` };
    if (list[0].hasNo) {
      const none = list.find((g) => Number.isNaN(g.no)); if (none) return { problem: `"${none.name}" has no prize number.` };
      list.sort((a, b) => a.no - b.no); const twice = list.find((g, i) => i && g.no === list[i - 1].no); if (twice) return { problem: `Prize number ${twice.no} is used more than once.` };
      const gap = list.findIndex((g, i) => g.no !== i + 1); if (gap >= 0) return { problem: `Prize number ${gap + 1} is missing or has no gift name.` };
    }
    const total = list.reduce((s, g) => s + g.qty, 0); if (total > 200) return { problem: `This list has ${total} gifts. One draw can have at most 200.` };
    return { gifts: list.flatMap((g) => Array(g.qty).fill(g.name)) };
  }
  return { problem: 'No gifts were found. Use a column with the heading "Gift Name", or download the template.' };
}
const PEOPLE = { name: ['participantname', 'participant', 'participants', 'nameofparticipant', 'familymembername', 'familymember', 'membername', 'fullname', 'name', 'employeename', 'names'], code: HEAD.code, relationship: ['relationship', 'relation'],
  employee_name: ['employeename', 'nameofemployee'], designation: HEAD.designation, region: HEAD.region, family_id: ['familymemberid', 'familyid'], consent: ['shownameonscreen', 'screendisplayconsent', 'publicdisplayconsent', 'displayconsent'] };
const KIN = { self: ['self', 'employee', 'staff', 'own', 'নিজে', 'নিজ'], wife: ['wife', 'স্ত্রী'], husband: ['husband', 'স্বামী'], son: ['son', 'ছেলে', 'পুত্র'], daughter: ['daughter', 'মেয়ে', 'কন্যা'], father: ['father', 'বাবা', 'পিতা'], mother: ['mother', 'মা', 'মাতা'],
  other: ['other', 'others', 'spouse', 'child', 'brother', 'sister', 'relative', 'family member', 'অন্যান্য'] };
export const participantTemplate = () => saveExcel('Raffle_Participant_List_Template.xlsx', [{ title: 'Participants', rows: [], cols: [['Employee Code', null, 16], ['Participant Name', null, 34], ['Relationship', null, 16], ['Employee Name', null, 34], ['Region', null, 18], ['Show Name On Screen', null, 22]] }]);
// Reads a participant list. Returns the people with their row numbers in the file, or the problem to fix.
export async function readParticipants(file) {
  let sheets; try { sheets = await readSheets(file); } catch { return { problem: 'This file could not be opened. Save it as an Excel (.xlsx) or CSV file and try again.' }; }
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, ''); const text = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  for (const rows of sheets) {
    let people = []; const h = rows.findIndex((r) => r.some((c) => PEOPLE.name.includes(norm(c))));
    if (h >= 0) {
      const n = rows[h].map(norm); const at = Object.fromEntries(Object.entries(PEOPLE).map(([k, names]) => [k, names.map((x) => n.indexOf(x)).find((i) => i >= 0) ?? -1]));
      people = rows.slice(h + 1).map((r, i) => { const o = { row: h + i + 2, ...Object.fromEntries(Object.entries(at).map(([k, c]) => [k, c < 0 ? '' : text(r[c])])) };
        const kin = o.relationship.toLowerCase().normalize('NFC'); o.relationship = kin && (Object.keys(KIN).find((k) => KIN[k].some((x) => x.normalize('NFC') === kin)) || kin); o.consent = /^(yes|y|true|1|হ্যাঁ)$/i.test(o.consent); return o; });
    } else { // no heading row: a plain list of names, with or without numbers in front
      const full = rows.map((r, i) => ({ row: i + 1, c: r.map(text).filter(Boolean) })).filter((r) => r.c.length); const hasNo = full.every((r) => r.c.length === 2 && /^\d+\.?$/.test(r.c[0]));
      if (!full.length || (!hasNo && full.some((r) => r.c.length !== 1))) continue; people = full.map((r) => ({ row: r.row, name: r.c.at(-1) }));
    }
    people = people.filter((p) => (p.name || p.code) && !/^(grand |sub)?\s*total:?$/i.test(p.name || p.code)); if (!people.length) continue;
    if (people.length > 5000) return { problem: `This list has ${people.length} people. One draw can have at most 5000.` };
    return { people };
  }
  return { problem: 'No participants were found. Use a column with the heading "Participant Name", or download the template.' };
}
// Accepts the EMPRESS export (CSV or XLSX). Phone numbers and emails are never read.
export async function readEmployees(file) {
  const sheets = await readSheets(file);
  const out = [];
  for (const rows of sheets) {
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, ''); const h = rows.findIndex((r) => { const n = r.map(norm); return HEAD.code.some((k) => n.includes(k)) && HEAD.name.some((k) => n.includes(k)); }); if (h < 0) continue;
    const n = rows[h].map(norm); const at = Object.fromEntries(Object.entries(HEAD).map(([k, names]) => [k, names.map((x) => n.indexOf(x)).find((i) => i >= 0) ?? -1]));
    for (const r of rows.slice(h + 1)) { const o = Object.fromEntries(Object.entries(at).map(([k, i]) => [k, i < 0 ? '' : String(r[i] ?? '').trim()])); if (/\d/.test(o.code) && o.name) { o.code = o.code.toUpperCase(); o.designation = o.designation.replace(/^F\d+\s+/, ''); out.push(o); } }
  }
  return out;
}
