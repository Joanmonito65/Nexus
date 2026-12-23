const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../text-tools-core.js');

test('line comparison distinguishes newline style from content changes', () => {
  const result = core.compare('one\r\ntwo', 'one\ntwo', 'line');
  assert.equal(result.identical, false);
  assert.equal(result.lineEndingsOnly, true);
  assert.equal(core.compare('one\r\ntwo', 'one\nthree', 'line').lineEndingsOnly, false);
  assert.equal(core.compare('one\n', 'one\n', 'line').identical, true);
});
