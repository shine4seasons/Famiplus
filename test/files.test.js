const test = require('node:test');
const assert = require('node:assert/strict');
const {buildFolderFullPath, normalizeProjectPath, sanitizeEntryName, escapeRegex} = require('../utils/filePaths');
const {hasInvalidObjectId} = require('../utils/validation');

test('build a nested folder with a trimmed Vietnamese name', () => {
  assert.equal(buildFolderFullPath('Demo', 'Demo//Docs', ' Hồ sơ '), 'Demo/Docs/Hồ sơ/');
});
test('default to project root', () => assert.equal(normalizeProjectPath('Demo'), 'Demo/'));
test('reject another project', () => assert.equal(normalizeProjectPath('Demo', 'Demo2/Docs'), null));
test('reject non-entry names', () => {
  for (const value of [null, ' ', '.', '..', 'a/b', 'a:b']) assert.equal(sanitizeEntryName(value), null);
});
test('match literal folder names', () => {
  const pattern = new RegExp('^' + escapeRegex('v1.0') + '$');
  assert.ok(pattern.test('v1.0'));
  assert.ok(!pattern.test('v1x0'));
});
test('validate every ID in a batch', () => {
  const id = '1234567890abcdef12345678';
  assert.equal(hasInvalidObjectId([id]), false);
  assert.equal(hasInvalidObjectId([id, 'invalid']), true);
});
