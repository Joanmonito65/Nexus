const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../spreadsheet-engine.js');
const fs = require('node:fs');
const path = require('node:path');
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

test('CSV export uses NEXUS A1 cells, formulas, and the active sheet used range', () => {
  const book = {
    name: 'QA workbook', activeSheetId: 'main',
    sheets: [
      { id: 'main', name: 'Main', cells: { A1: 'Label', B1: 'Value', A2: 'Total', B2: '=3*4', Q20: 'Sparse end' } },
      { id: 'data', name: 'Data Sheet', cells: { A1: 10, A2: 20 } }
    ]
  };
  book.sheets[0].cells.C2 = "='Data Sheet'!A2";
  const csv = Engine.toCsv(book);
  const rows = csv.split('\r\n');
  assert.equal(rows.length, 20);
  assert.deepEqual(rows[0].split(',').slice(0, 2), ['"Label"', '"Value"']);
  assert.equal(rows[0].split(',').length, 17);
  assert.equal(rows[1].split(',')[1], '"12"');
  assert.equal(rows[1].split(',')[2], '"20"');
  assert.equal(rows[19].split(',').length, 17);
  assert.equal(rows[19].split(',')[16], '"Sparse end"');
  assert.equal(book.sheets[0].cells.B2, '=3*4', 'export does not rewrite the source workbook');
});

test('CSV export normalizes legacy cell keys and exports a selected sheet', () => {
  const book = {
    cells: { '0-0': 'Legacy A1', '0-1': '=2+3' },
    sheets: [
      { id: 'active', name: 'Active', cells: { A1: 'Active sheet' } },
      { id: 'legacy', name: 'Legacy', cells: { '0-0': 'Legacy A1', '0-1': '=2+3' } }
    ],
    activeSheetId: 'active'
  };
  assert.equal(Engine.toCsv(book, 'legacy'), '"Legacy A1","5"');
  assert.equal(Engine.toCsv(book), '"Active sheet"');
});

test('CSV export rejects pathological sheet sizes instead of silently truncating', () => {
  assert.throws(() => Engine.toCsv({ cells: { A10001: 'Too far' } }), /too large for a CSV export/);
});

test('Drive, editor-list, and spreadsheet-toolbar exports use the shared workbook serializer', () => {
  assert.ok(app.includes('SpreadsheetEngine.toCsv(item,sheet?.id)'));
  assert.ok(app.includes('SpreadsheetEngine.toCsv(item,sh.id)'));
  assert.ok(app.includes("'Download active sheet CSV'"));
});
