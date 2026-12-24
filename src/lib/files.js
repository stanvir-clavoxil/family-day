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
// Accepts the EMPRESS export (CSV or XLSX). Phone numbers and emails are never read.
export async function readEmployees(file) {
  let sheets;
  if (/\.csv$/i.test(file.name)) sheets = [parseCsv(await file.text())];
  else { const { default: X } = await import('exceljs'); const wb = new X.Workbook(); await wb.xlsx.load(await file.arrayBuffer()); sheets = wb.worksheets.map((ws) => { const a = []; ws.eachRow({ includeEmpty: true }, (r) => a.push(Array.from({ length: ws.columnCount }, (_, i) => r.getCell(i + 1).text))); return a; }); }
  const out = [];
  for (const rows of sheets) {
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, ''); const h = rows.findIndex((r) => { const n = r.map(norm); return HEAD.code.some((k) => n.includes(k)) && HEAD.name.some((k) => n.includes(k)); }); if (h < 0) continue;
    const n = rows[h].map(norm); const at = Object.fromEntries(Object.entries(HEAD).map(([k, names]) => [k, names.map((x) => n.indexOf(x)).find((i) => i >= 0) ?? -1]));
    for (const r of rows.slice(h + 1)) { const o = Object.fromEntries(Object.entries(at).map(([k, i]) => [k, i < 0 ? '' : String(r[i] ?? '').trim()])); if (/\d/.test(o.code) && o.name) { o.code = o.code.toUpperCase(); o.designation = o.designation.replace(/^F\d+\s+/, ''); out.push(o); } }
  }
  return out;
}
