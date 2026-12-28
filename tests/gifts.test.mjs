import test from 'node:test'; import assert from 'node:assert/strict'; import ExcelJS from 'exceljs';
import { readGifts, readParticipants } from '../src/lib/files.js'; import { parts, partOf } from '../src/lib/slots.js';
const csv = (t, name = 'g.csv') => readGifts(new File([t], name)); const xlsx = async (rows) => { const wb = new ExcelJS.Workbook(); wb.addWorksheet('A').addRows(rows); return readGifts(new File([await wb.xlsx.writeBuffer()], 'g.xlsx')); };
test('reads gift lists in the usual layouts', async () => {
  assert.deepEqual(await xlsx([['Family Day 2026'], [], ['Prize Number', 'Gift Name'], [2, 'TV'], [1, 'Car'], [3, 'Fan'], [4, ''], [5, '']]), { gifts: ['Car', 'TV', 'Fan'] });
  assert.deepEqual(await csv('SL,Gift Name,Qty\n1,"Car, red",1\n2,Mug,3\n,Total,4\n'), { gifts: ['Car, red', 'Mug', 'Mug', 'Mug'] });
  assert.deepEqual(await csv('Prize,Gift\r\n1st Prize,Car\r\n2nd Prize,TV'), { gifts: ['Car', 'TV'] });
  assert.deepEqual(await csv('Car\nTV\n'), { gifts: ['Car', 'TV'] }); assert.deepEqual(await csv('1,Car\n2,TV\n'), { gifts: ['Car', 'TV'] });
  assert.deepEqual(await csv('Gift Name\nমোটরসাইকেল\n'), { gifts: ['মোটরসাইকেল'] });
});
test('explains what to fix', async () => {
  const says = async (r, re) => { const x = await r; assert.equal(x.gifts, undefined); assert.match(x.problem, re); };
  await says(csv('Prize No,Gift Name\n1,Car\n2,\n3,Fan'), /number 2 is missing/); await says(csv('SL,Gift\n1,Car\n1,TV'), /1 is used more than once/); await says(csv('SL,Gift\n1,Car\n,TV'), /"TV" has no prize number/);
  await says(csv('Gift,Qty\nCar,0'), /quantity/i); await says(csv('Gift,Qty\nMug,201'), /at most 200/); await says(csv('Gift\n' + 'x'.repeat(81)), /longer than 80/); await says(csv('a,b,c\n1,2,3'), /No gifts/); await says(csv('old', 'g.xls'), /could not be opened/);
});
test('reads participant lists in the usual layouts', async () => {
  const f = (t) => readParticipants(new File([t], 'p.csv')); const brief = (r) => r.people.map((p) => [p.row, p.name, p.code, p.relationship, p.employee_name, p.consent]);
  assert.deepEqual(brief(await f('Family Day\nEmployee Code,Participant Name,Relationship,Employee Name,Region,Show Name On Screen\nRF1,Ayesha,Daughter,Karim,A,Yes\n\nRF1,Karim,Self,Karim,A,\nRF2,রহিম,ছেলে,Jamal,B,no')), [[3, 'Ayesha', 'RF1', 'daughter', 'Karim', true], [5, 'Karim', 'RF1', 'self', 'Karim', false], [6, 'রহিম', 'RF2', 'son', 'Jamal', false]]);
  assert.deepEqual(brief(await f('Employee Id,Full Name,Grade Name\nRF9,Mr. X,PSO\nTotal,,')), [[2, 'Mr. X', 'RF9', '', '', false]]); assert.deepEqual((await f('1,Karim\n2,Rahim')).people, [{ row: 1, name: 'Karim' }, { row: 2, name: 'Rahim' }]);
  assert.equal((await f('Family Member ID,Family Member Name,Relationship,Employee Name,Screen Display Consent\nRFD-0001,Ayesha,Daughter,Karim,Yes')).people[0].family_id, 'RFD-0001');
  assert.match((await f('a,b,c\n1,2,3')).problem, /No participants/); assert.match((await f('Name\n' + 'Person\n'.repeat(5001))).problem, /at most 5000/);
});
test('winners are split into slots of ten, then the top three one at a time', () => {
  const fifty = parts(50); assert.deepEqual(fifty.map((x) => [x.name, 50 - x.from, 50 - x.end + 1]), [['Slot 1', 50, 41], ['Slot 2', 40, 31], ['Slot 3', 30, 21], ['Slot 4', 20, 11], ['Slot 5', 10, 4], ['Prize 3', 3, 3], ['Prize 2', 2, 2], ['Prize 1', 1, 1]]);
  for (let n = 1; n <= 200; n++) { const l = parts(n); let at = 0; for (const x of l) { assert.equal(x.from, at); assert.ok(x.end > at && x.end - at <= 10); at = x.end; } assert.equal(at, n); for (let i = 1; i <= n; i++) { const x = l[partOf(i, l) - 1]; assert.ok(i > x.from && i <= x.end); } }
});
