const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'workspace-import.js'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const window = {};
vm.runInNewContext(source, { window, Promise, Error, Object, Array, RegExp, String, Number, Boolean });
const workspaceImport = window.NEXUSWorkspaceImport;

const clone = value => structuredClone(value);
class FakeDatabase {
  constructor(seed = {}, failStore = null) {
    this.tables = new Map(['items', 'workspaces', 'meta'].map(name => [name, new Map((seed[name] || []).map(value => [value.id ?? value.key, clone(value)]))]));
    this.failStore = failStore;
  }
  transaction(names) {
    const snapshots = new Map([...this.tables].map(([name, table]) => [name, new Map([...table].map(([key, value]) => [key, clone(value)]))]));
    const tx = { error: null, aborted: false, pending: 0, completionQueued: false };
    const queueCompletion = () => {
      if (tx.completionQueued || tx.aborted || tx.pending) return;
      tx.completionQueued = true;
      queueMicrotask(() => {
        if (tx.aborted || tx.pending) return;
        this.tables = snapshots;
        tx.oncomplete?.();
      });
    };
    tx.abort = () => {
      if (tx.aborted) return;
      tx.aborted = true;
      queueMicrotask(() => tx.onabort?.());
    };
    tx.objectStore = name => {
      assert.ok(names.includes(name));
      const table = snapshots.get(name);
      return {
        put: value => {
          if (this.failStore === name) throw new Error(`simulated ${name} store failure`);
          table.set(value.id ?? value.key, clone(value));
          queueCompletion();
        },
        delete: key => { table.delete(key); queueCompletion(); },
        getAll: () => {
          const request = {};
          tx.pending++;
          queueMicrotask(() => {
            if (!tx.aborted) { request.result = [...table.values()].map(clone); request.onsuccess?.(); }
            tx.pending--;
            queueCompletion();
          });
          return request;
        }
      };
    };
    return tx;
  }
}

test('settings sanitization preserves preferences while removing credential-like values', () => {
  const safe = workspaceImport.sanitizeSettings({
    theme: 'ocean', driveColumns: ['name', 'size'],
    nested: { password: 'never restore', favorite: true },
    customThemes: [{ name: 'Local' }]
  });
  assert.equal(safe.theme, 'ocean');
  assert.deepEqual(Array.from(safe.driveColumns), ['name', 'size']);
  assert.equal(safe.nested.password, undefined);
  assert.equal(safe.nested.favorite, true);
  assert.equal(safe.customThemes[0].name, 'Local');
});

test('the import review exposes merge, confirmed replacement, and new-workspace paths', () => {
  assert.ok(indexSource.indexOf('workspace-import.js') < indexSource.indexOf('app.js'));
  assert.match(appSource, /data-action="apply-import:replace"/);
  assert.match(appSource, /Import as workspace/);
  assert.match(appSource, /applyImport\('new'\)/);
  assert.match(appSource, /Replace every record and workspace preference[\s\S]{0,180}applyImport\('replace'\)/);
  assert.match(appSource, /NEXUSWorkspaceImport\.commit\([\s\S]{0,180}replace:mode==='replace'/);
});

test('merge commits records, workspace preferences, and metadata together', async () => {
  const db = new FakeDatabase({
    items: [{ id: 'kept', workspaceId: 'ws-a', type: 'note' }],
    workspaces: [{ id: 'ws-a', name: 'Current' }],
    meta: [{ key: 'settings', value: { theme: 'old' } }]
  });
  const result = await workspaceImport.commit({
    db, workspaceId: 'ws-a', items: [{ id: 'imported', workspaceId: 'ws-a', type: 'note' }],
    workspace: { id: 'ws-a', name: 'Current', settings: { theme: 'ocean' } },
    settings: { theme: 'ocean' }, workspaceName: 'Current'
  });
  assert.equal(result.removedItems.length, 0);
  assert.deepEqual([...db.tables.get('items').keys()].sort(), ['imported', 'kept']);
  assert.equal(db.tables.get('workspaces').get('ws-a').settings.theme, 'ocean');
  assert.equal(db.tables.get('meta').get('settings').value.theme, 'ocean');
  assert.equal(db.tables.get('meta').get('workspaceName').value, 'Current');
});

test('replace removes only the selected workspace records and reports old file assets for cleanup', async () => {
  const db = new FakeDatabase({
    items: [
      { id: 'old-file', workspaceId: 'ws-a', type: 'file' },
      { id: 'old-trash', workspaceId: 'ws-a', type: 'note', deletedAt: '2026-12-01' },
      { id: 'other-workspace', workspaceId: 'ws-b', type: 'note' }
    ],
    workspaces: [{ id: 'ws-a', name: 'Before' }, { id: 'ws-b', name: 'Untouched' }],
    meta: []
  });
  const result = await workspaceImport.commit({
    db, workspaceId: 'ws-a', items: [{ id: 'new-note', workspaceId: 'ws-a', type: 'note' }],
    workspace: { id: 'ws-a', name: 'Restored', settings: { theme: 'dark-minimal' } },
    settings: { theme: 'dark-minimal' }, replace: true
  });
  assert.deepEqual(result.removedItems.map(item => item.id).sort(), ['old-file', 'old-trash']);
  assert.deepEqual([...db.tables.get('items').keys()].sort(), ['new-note', 'other-workspace']);
  assert.equal(db.tables.get('workspaces').get('ws-b').name, 'Untouched');
  assert.equal(db.tables.get('workspaces').get('ws-a').name, 'Restored');
});

test('a failed workspace metadata write aborts the entire import transaction', async () => {
  const seed = {
    items: [{ id: 'kept', workspaceId: 'ws-a', type: 'note' }],
    workspaces: [{ id: 'ws-a', name: 'Before' }],
    meta: [{ key: 'settings', value: { theme: 'old' } }]
  };
  const db = new FakeDatabase(seed, 'meta');
  await assert.rejects(workspaceImport.commit({
    db, workspaceId: 'ws-a', items: [{ id: 'partial', workspaceId: 'ws-a', type: 'note' }],
    workspace: { id: 'ws-a', name: 'After', settings: { theme: 'new' } },
    settings: { theme: 'new' }, replace: true
  }), /simulated meta store failure/);
  assert.deepEqual([...db.tables.get('items').keys()], ['kept']);
  assert.equal(db.tables.get('workspaces').get('ws-a').name, 'Before');
  assert.equal(db.tables.get('meta').get('settings').value.theme, 'old');
});
