import test from 'node:test'; import assert from 'node:assert/strict'; import ExcelJS from 'exceljs';
import { readGifts } from '../src/lib/files.js';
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
