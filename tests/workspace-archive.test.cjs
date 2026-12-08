const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const workerSource = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

const makeWorker = () => {
  const self = { crypto: webcrypto, postMessage(message) { this.lastMessage = message; } };
  const context = vm.createContext({ self, TextEncoder, TextDecoder, Uint8Array, Uint32Array, DataView });
  vm.runInContext(workerSource, context, { filename: 'worker.js' });
  return async request => {
    self.lastMessage = null;
    await self.onmessage({ data: request });
    return self.lastMessage;
  };
};

const archiveWorkspace = () => ({
  format: 'nexus-workspace',
  version: 1,
  workspaceName: 'Archive check',
  settings: { theme: 'dark-minimal' },
  items: [
    { id: 'folder-a', type: 'folder', name: 'Project' },
    { id: 'note-a', type: 'note', name: 'Planning', content: 'Keep this note', deletedAt: '2026-12-01T00:00:00.000Z' },
    { id: 'file-a', type: 'file', name: 'brief.txt', mime: 'text/plain', size: 11 }
  ]
});

test('portable workspace archives round-trip trashed records, settings, and uploaded file bytes', async () => {
  const run = makeWorker();
  const workspace = archiveWorkspace();
  const exported = await run({ kind: 'export', workspace, fileEntries: [{ id: 'file-a', buffer: Uint8Array.from(Buffer.from('hello bytes')).buffer }] });
  assert.equal(exported?.ok, true);

  const restored = await run({ kind: 'import', buffer: exported.archive });
  assert.equal(restored?.ok, true);
  assert.equal(restored.manifest.itemCount, 3);
  assert.equal(restored.manifest.fileCount, 1);
  assert.equal(restored.workspace.workspaceName, 'Archive check');
  assert.equal(restored.workspace.settings.theme, 'dark-minimal');
  assert.equal(restored.workspace.items.find(item => item.id === 'note-a').deletedAt, '2026-12-01T00:00:00.000Z');
  assert.equal(Buffer.from(restored.fileEntries[0].buffer).toString(), 'hello bytes');
});

test('a full workspace archive retains every native item family and its relationships', async () => {
  const run = makeWorker();
  const workspace = {
    format: 'nexus-workspace', version: 1, workspaceName: 'Complete fixture', workspaceIcon: 'NX',
    workspaceColor: '#123abc', workspaceDescription: 'test fixture', workspaceTheme: 'ocean',
    settings: { theme: 'ocean', driveColumns: ['name', 'size'], dashboardPosition: 'right', accessToken: 'private-setting' },
    items: [
      { id: 'folder', type: 'folder', name: 'Assets' },
      { id: 'document', type: 'document', name: 'Brief', parentId: 'folder', content: '<p>Unicode — text</p>' },
      { id: 'sheet', type: 'spreadsheet', name: 'Budget', sheets: [{ id: 'sheet-1', name: 'Plan', cells: { A1: 'Amount', B1: 42 } }] },
      { id: 'presentation', type: 'presentation', name: 'Review', slides: [{ id: 'slide-1', elements: [{ type: 'image', src: 'data:image/png;base64,AAECAw==' }] }] },
      { id: 'drawing', type: 'drawing', name: 'Sketch', drawing: { width: 800, height: 600, objects: [{ id: 'shape-1', kind: 'rect' }] } },
      { id: 'note', type: 'note', name: 'Notes', content: 'the word password remains ordinary note text', token: 'private-record' },
      { id: 'bookmark', type: 'bookmark', name: 'Reference', url: 'https://example.test/' },
      { id: 'collection', type: 'collection', name: 'Project', itemIds: ['document', 'note'] },
      { id: 'calendar', type: 'calendarGroup', name: 'Work' },
      { id: 'event', type: 'event', name: 'Review', calendarId: 'calendar', startDate: '2026-12-08' },
      { id: 'task', type: 'task', name: 'Prepare', dueDate: '2026-12-09' },
      { id: 'notification', type: 'notification', name: 'Reminder', relatedId: 'task' },
      { id: 'file', type: 'file', name: 'source.txt', size: 7, storage: 'opfs' }
    ]
  };
  const exported = await run({ kind: 'export', workspace, fileEntries: [{ id: 'file', buffer: Uint8Array.from(Buffer.from('payload')).buffer }] });
  assert.equal(exported?.ok, true);
  const restored = await run({ kind: 'import', buffer: exported.archive });
  assert.equal(restored?.ok, true);
  assert.equal(restored.workspace.items.length, workspace.items.length);
  assert.deepEqual(Array.from(restored.workspace.items, item => item.type), workspace.items.map(item => item.type));
  assert.equal(restored.workspace.items.find(item => item.id === 'collection').itemIds[0], 'document');
  assert.equal(restored.workspace.items.find(item => item.id === 'presentation').slides[0].elements[0].src, 'data:image/png;base64,AAECAw==');
  assert.equal(restored.workspace.workspaceColor, '#123abc');
  assert.deepEqual(JSON.parse(JSON.stringify(restored.workspace.settings.driveColumns)), ['name', 'size']);
  assert.equal(restored.workspace.settings.accessToken, undefined);
  assert.equal(restored.workspace.items.find(item => item.id === 'note').token, undefined);
  assert.match(restored.workspace.items.find(item => item.id === 'note').content, /password remains ordinary note text/);
  assert.equal(Buffer.from(restored.fileEntries[0].buffer).toString(), 'payload');
});

test('archive export refuses duplicate record IDs and missing uploaded file content', async () => {
  const run = makeWorker();
  const duplicate = archiveWorkspace();
  duplicate.items.push({ id: 'note-a', type: 'note', name: 'Collision' });
  const duplicateResult = await run({ kind: 'export', workspace: duplicate, fileEntries: [{ id: 'file-a', buffer: new ArrayBuffer(11) }] });
  assert.equal(duplicateResult?.ok, false);
  assert.match(duplicateResult.error, /duplicate record ID/i);

  const missing = await run({ kind: 'export', workspace: archiveWorkspace(), fileEntries: [] });
  assert.equal(missing?.ok, false);
  assert.match(missing.error, /missing uploaded file content/i);
});

test('archive import rejects modified entry bytes and an incomplete directory', async () => {
  const run = makeWorker();
  const exported = await run({ kind: 'export', workspace: archiveWorkspace(), fileEntries: [{ id: 'file-a', buffer: Uint8Array.from(Buffer.from('hello bytes')).buffer }] });
  const corrupted = new Uint8Array(exported.archive.slice(0));
  const payload = Buffer.from('hello bytes');
  const start = Buffer.from(corrupted).indexOf(payload);
  assert.ok(start >= 0);
  corrupted[start] ^= 1;
  const corruptResult = await run({ kind: 'import', buffer: corrupted.buffer });
  assert.equal(corruptResult?.ok, false);
  assert.match(corruptResult.error, /integrity check failed/i);

  const truncated = exported.archive.slice(0, exported.archive.byteLength - 10);
  const truncatedResult = await run({ kind: 'import', buffer: truncated });
  assert.equal(truncatedResult?.ok, false);
  assert.match(truncatedResult.error, /directory.*incomplete|directory offsets/i);
});
