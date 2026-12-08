const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = {};
require('../nexus-drive.js');
const drive = global.window.NEXUSDrive;

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const makeApi = (items, filePreviews = {}) => {
  const byId = new Map(items.map(item => [item.id, item]));
  const labels = { file: 'Uploaded file', folder: 'Folder', document: 'Document', spreadsheet: 'Spreadsheet', presentation: 'Presentation', drawing: 'Drawing', note: 'Note', bookmark: 'Bookmark', collection: 'Collection' };
  return {
    escape,
    icon: name => `<svg data-icon="${name}"></svg>`,
    iconForType: type => type,
    typeLabels: labels,
    itemName: item => item.name || item.title || 'Untitled',
    typeLabel: (type, names) => names[type] || type,
    getItem: id => byId.get(id),
    itemCount: records => records.length,
    folderItemCount: id => items.filter(item => drive.folderOf(item) === id).length,
    filePreview: item => filePreviews[item.id] || null,
    isStarred: item => drive.starred(item),
    folderPath: id => drive.folderPath(items, 'ws-a', id),
    bytesLabel: size => `${size} B`,
    date: value => String(value || 'No date').slice(0, 10),
    documentWords: html => ({ words: String(html).split(/\s+/).filter(Boolean).length, chars: String(html).length }),
    drawingPreview: () => '<svg viewBox="0 0 10 10"><path d="M1 1L9 9"/></svg>',
    searchText: item => [item.name, item.title, item.description, item.content, item.url, ...(item.tags || [])].filter(Boolean).join(' ').toLowerCase()
  };
};

const build = (items, overrides = {}) => drive.render({
  items, workspaceId: 'ws-a', scope: 'all', query: '', type: 'all', sort: 'name', view: 'list',
  api: makeApi(items, overrides.filePreviews), ...overrides
});

test('Drive renders supported workspace records without copying their IDs', () => {
  const items = [
    { id: 'doc-1', workspaceId: 'ws-a', type: 'document', name: 'Brief', content: '<p>Project plan</p>' },
    { id: 'note-1', workspaceId: 'ws-a', type: 'note', name: 'Idea', content: 'A useful thought' },
    { id: 'sheet-1', workspaceId: 'ws-a', type: 'spreadsheet', name: 'Budget', cells: { '0-0': 'Month', '0-1': 'Cost' } },
    { id: 'folder-1', workspaceId: 'ws-a', type: 'folder', name: 'Archive' },
    { id: 'task-1', workspaceId: 'ws-a', type: 'task', name: 'Plan task' },
    { id: 'doc-other', workspaceId: 'ws-b', type: 'document', name: 'Other workspace' }
  ];
  const html = build(items);
  assert.match(html, /NEXUS Drive/);
  assert.match(html, /data-action="drive-open:doc-1"/);
  assert.match(html, /data-action="drive-enter:folder-1"/);
  assert.match(html, /Project plan/);
  assert.doesNotMatch(html, /Plan task|Other workspace/);
});

test('Drive folder mapping does not confuse nested collections with folders', () => {
  assert.equal(drive.folderOf({ type: 'file', parentId: 'folder-a' }), 'folder-a');
  assert.equal(drive.folderOf({ type: 'bookmark', folderId: 'folder-b' }), 'folder-b');
  assert.equal(drive.folderOf({ type: 'folder', parentId: 'folder-c' }), 'folder-c');
  assert.equal(drive.folderOf({ type: 'collection', parentId: 'collection-parent' }), null);
  assert.equal(drive.folderOf({ type: 'document', driveFolderId: 'folder-d' }), 'folder-d');
});

test('Folders view includes nested folders without leaking their contents as folder entries', () => {
  const items = [
    { id: 'folder-root', workspaceId: 'ws-a', type: 'folder', name: 'Projects' },
    { id: 'folder-child', workspaceId: 'ws-a', type: 'folder', name: 'Research', parentId: 'folder-root' },
    { id: 'note-child', workspaceId: 'ws-a', type: 'note', name: 'Notes', driveFolderId: 'folder-root' }
  ];
  const html = build(items, { scope: 'folders' });
  assert.match(html, /Projects/);
  assert.match(html, /Research/);
  assert.doesNotMatch(html, /drive-open:note-child/);
});

test('My Drive root keeps folder children inside their folder while folder views remain global', () => {
  const items = [
    { id: 'root-note', workspaceId: 'ws-a', type: 'note', name: 'Root note' },
    { id: 'folder', workspaceId: 'ws-a', type: 'folder', name: 'Project' },
    { id: 'nested-note', workspaceId: 'ws-a', type: 'note', name: 'Nested note', driveFolderId: 'folder' },
    { id: 'nested-bookmark', workspaceId: 'ws-a', type: 'bookmark', name: 'Nested link', folderId: 'folder' },
    { id: 'nested-file', workspaceId: 'ws-a', type: 'file', name: 'Nested file.txt', parentId: 'folder' }
  ];
  const root = build(items);
  assert.match(root, /Root note/);
  assert.match(root, /Project/);
  assert.doesNotMatch(root, /Nested note|Nested link|Nested file/);

  const inside = build(items, { folderId: 'folder' });
  assert.match(inside, /Nested note/);
  assert.match(inside, /Nested link/);
  assert.match(inside, /Nested file/);
  assert.doesNotMatch(inside, /Root note/);

  const folders = build(items, { scope: 'folders' });
  assert.match(folders, /Project/);
});

test('Folder duplication traversal preserves nested file identity mapping and stops cycles', () => {
  const items = [
    { id: 'root', workspaceId: 'ws-a', type: 'folder', name: 'Root', parentId: 'loop' },
    { id: 'child', workspaceId: 'ws-a', type: 'folder', name: 'Child', parentId: 'root' },
    { id: 'doc', workspaceId: 'ws-a', type: 'document', name: 'Brief', driveFolderId: 'child' },
    { id: 'loop', workspaceId: 'ws-a', type: 'folder', name: 'Loop', parentId: 'child' },
    { id: 'foreign', workspaceId: 'ws-b', type: 'note', name: 'Private' }
  ];
  const copied = drive.folderTree(items, 'ws-a', 'root');
  assert.deepEqual(copied.map(item => item.id), ['root', 'child', 'doc', 'loop']);
  assert.equal(drive.folderTree(items, 'ws-b', 'root').length, 0);
});

test('Recent and starred scopes filter by their intended metadata', () => {
  const items = [
    { id: 'recent', workspaceId: 'ws-a', type: 'note', name: 'Recently opened', lastOpenedAt: '2026-12-01T10:00:00Z' },
    { id: 'starred', workspaceId: 'ws-a', type: 'document', name: 'Starred document', driveStarred: true },
    { id: 'favorite', workspaceId: 'ws-a', type: 'file', name: 'Legacy favorite', favorite: true },
    { id: 'old', workspaceId: 'ws-a', type: 'note', name: 'Never opened' }
  ];
  const recent = build(items, { scope: 'recent' });
  assert.match(recent, /recently-opened|Recently opened/);
  assert.doesNotMatch(recent, /Never opened/);
  const starred = build(items, { scope: 'starred' });
  assert.match(starred, /Starred document/);
  assert.match(starred, /Legacy favorite/);
  assert.doesNotMatch(starred, /Never opened/);
});

test('Drive search and type filtering are safe for untrusted text', () => {
  const items = [
    { id: 'doc-x', workspaceId: 'ws-a', type: 'document', name: '<script>alert(1)</script>', content: '<p>Alpha needle</p>' },
    { id: 'note-x', workspaceId: 'ws-a', type: 'note', name: 'Other', content: 'Beta' }
  ];
  const html = build(items, { query: 'needle', type: 'document' });
  assert.match(html, /Alpha needle/);
  assert.doesNotMatch(html, /data-action="drive-open:note-x"/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('Details preview uses the source item and presents native type metadata', () => {
  const item = { id: 'draw-1', workspaceId: 'ws-a', type: 'drawing', name: 'Diagram', canvas: { width: 640, height: 480 }, layers: [{ objects: [{ type: 'rect' }] }] };
  const html = build([item], { selectedId: 'draw-1', view: 'details' });
  assert.match(html, /drive-preview-panel/);
  assert.match(html, /640 × 480/);
  assert.match(html, /<svg viewBox="0 0 10 10"><path/);
  assert.match(html, /drive-open:draw-1/);
});

test('Drive renders local file previews as inert escaped text and local media references', () => {
  const file = { id: 'local-file', workspaceId: 'ws-a', type: 'file', name: 'snippet.txt', mime: 'text/plain', size: 24 };
  const textHtml = build([file], { selectedId: file.id, view: 'details', filePreviews: { [file.id]: { kind: 'text', text: '<script>no</script>' } } });
  assert.match(textHtml, /drive-file-text-preview/);
  assert.match(textHtml, /&lt;script&gt;no&lt;\/script&gt;/);
  assert.doesNotMatch(textHtml, /<script>no<\/script>/);

  const imageHtml = build([file], { selectedId: file.id, view: 'details', filePreviews: { [file.id]: { kind: 'image', url: 'blob:nexus-preview' } } });
  assert.match(imageHtml, /src="blob:nexus-preview"/);
  assert.match(imageHtml, /Preview of snippet\.txt/);
});

test('Drive action menu uses compact dedicated rows rather than Home shortcut tiles', () => {
  const item = { id: 'doc-1', workspaceId: 'ws-a', type: 'document', name: '<Brief>' };
  const menu = drive.renderActionMenu(item, makeApi([item]));

  assert.match(menu, /class="drive-action-menu" role="group"/);
  assert.match(menu, /aria-label="Actions for &lt;Brief&gt;"/);
  assert.match(menu, /class="drive-action-item" data-action="drive-open:doc-1"/);
  assert.equal((menu.match(/class="drive-action-item"/g) || []).length, 7);
  assert.doesNotMatch(menu, /class="shortcut"/);

  const folderMenu = drive.renderActionMenu({ id: 'folder-1', type: 'folder', name: 'Folder' }, makeApi([]));
  assert.equal((folderMenu.match(/class="drive-action-item"/g) || []).length, 6);
  assert.doesNotMatch(folderMenu, /drive-export:folder-1/);
});

test('Drive list columns default safely and accept a saved per-workspace selection', () => {
  const item = {
    id: 'note-columns', workspaceId: 'ws-a', type: 'note', name: 'Research note',
    createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
    lastOpenedAt: '2026-12-02T10:00:00.000Z', tags: ['research', '<unsafe>']
  };
  const defaults = build([item]);
  assert.match(defaults, /drive-column-type/);
  assert.match(defaults, /drive-column-location/);
  assert.match(defaults, /drive-column-modified/);
  assert.doesNotMatch(defaults, /drive-column-created/);

  const custom = build([item], { columns: ['created', 'opened', 'tags'] });
  assert.match(custom, /<th class="primary-cell">Name<\/th>/);
  assert.match(custom, /drive-column-created/);
  assert.match(custom, /drive-column-opened/);
  assert.match(custom, /drive-column-tags/);
  assert.match(custom, /2026-11-01/);
  assert.match(custom, /2026-12-02/);
  assert.match(custom, /research, &lt;unsafe&gt;/);
  assert.doesNotMatch(custom, /drive-column-type|drive-column-location|drive-column-modified/);
});

test('Drive selection roots collapse selected descendants but retain separate branches', () => {
  const items = [
    { id: 'root', workspaceId: 'ws-a', type: 'folder', name: 'Project' },
    { id: 'nested', workspaceId: 'ws-a', type: 'folder', name: 'Notes', parentId: 'root' },
    { id: 'note', workspaceId: 'ws-a', type: 'note', name: 'Brief', driveFolderId: 'nested' },
    { id: 'other', workspaceId: 'ws-a', type: 'document', name: 'Separate' },
    { id: 'foreign', workspaceId: 'ws-b', type: 'note', name: 'Other workspace' }
  ];
  assert.deepEqual(drive.selectionRoots(items, 'ws-a', new Set(['root', 'nested', 'note', 'other', 'foreign'])).map(item => item.id), ['root', 'other']);
});

test('Trash selection collapses deleted folders and expands each batch once', () => {
  const items = [
    { id: 'folder', workspaceId: 'ws-a', type: 'folder', name: 'Project', deletedAt: 'now', driveTrashBatchId: 'batch-a' },
    { id: 'nested-folder', workspaceId: 'ws-a', type: 'folder', name: 'Nested', parentId: 'folder', deletedAt: 'now', driveTrashBatchId: 'batch-a' },
    { id: 'note', workspaceId: 'ws-a', type: 'note', name: 'Brief', driveFolderId: 'nested-folder', deletedAt: 'now', driveTrashBatchId: 'batch-a' },
    { id: 'separate', workspaceId: 'ws-a', type: 'task', name: 'Task', deletedAt: 'now' },
    { id: 'foreign', workspaceId: 'ws-b', type: 'note', name: 'Other workspace', deletedAt: 'now' }
  ];
  const roots = drive.trashSelectionRoots(items, 'ws-a', new Set(['folder', 'nested-folder', 'note', 'separate', 'foreign']));
  assert.deepEqual(roots.map(item => item.id), ['folder', 'separate']);
  assert.deepEqual(drive.trashBatchItems(items, 'ws-a', roots.map(item => item.id)).map(item => item.id), ['folder', 'nested-folder', 'note', 'separate']);
  assert.deepEqual(drive.trashBatchItems(items, 'ws-a', ['note']).map(item => item.id), ['note']);
});

test('Selected export bundle includes folder contents, collection links, and required ancestors once', () => {
  const items = [
    { id: 'parent', workspaceId: 'ws-a', type: 'folder', name: 'Parent' },
    { id: 'folder', workspaceId: 'ws-a', type: 'folder', name: 'Folder', parentId: 'parent' },
    { id: 'nested-note', workspaceId: 'ws-a', type: 'note', name: 'Nested', driveFolderId: 'folder' },
    { id: 'collection', workspaceId: 'ws-a', type: 'collection', name: 'Reading list', itemIds: ['nested-note', 'bookmark', 'foreign'] },
    { id: 'bookmark', workspaceId: 'ws-a', type: 'bookmark', name: 'Link' },
    { id: 'foreign', workspaceId: 'ws-b', type: 'note', name: 'Private' },
    { id: 'deleted', workspaceId: 'ws-a', type: 'note', name: 'Deleted', deletedAt: 'now' }
  ];
  const bundle = drive.selectionBundleItems(items, 'ws-a', new Set(['folder', 'nested-note', 'collection', 'deleted']));
  assert.deepEqual(bundle.map(item => item.id), ['folder', 'nested-note', 'collection', 'bookmark', 'parent']);
  assert.equal(new Set(bundle.map(item => item.id)).size, bundle.length);
  assert.doesNotMatch(JSON.stringify(bundle), /Private|Deleted/);
});

test('Folder locations show the complete path and terminate safely on cycles', () => {
  const items = [
    { id: 'one', workspaceId: 'ws-a', type: 'folder', name: 'Projects' },
    { id: 'two', workspaceId: 'ws-a', type: 'folder', name: '2026', parentId: 'one' },
    { id: 'cycle-a', workspaceId: 'ws-a', type: 'folder', name: 'A', parentId: 'cycle-b' },
    { id: 'cycle-b', workspaceId: 'ws-a', type: 'folder', name: 'B', parentId: 'cycle-a' }
  ];
  assert.equal(drive.folderPath(items, 'ws-a', 'two'), 'My Drive / Projects / 2026');
  assert.match(drive.folderPath(items, 'ws-a', 'cycle-a'), /^My Drive \/ (A|B) \/ (A|B)$/);
  const nestedFile = { id: 'nested-file', workspaceId: 'ws-a', type: 'note', name: 'Inside', driveFolderId: 'two' };
  const html = build([...items, nestedFile], { columns: ['location'], folderId: 'two' });
  assert.match(html, /My Drive \/ Projects \/ 2026/);
});

test('Recently opened has a clear label and sorts by opening activity when selected', () => {
  const items = [
    { id: 'old-open', workspaceId: 'ws-a', type: 'note', name: 'Opened earlier', lastOpenedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-04T10:00:00Z' },
    { id: 'new-open', workspaceId: 'ws-a', type: 'note', name: 'Opened later', lastOpenedAt: '2026-12-03T10:00:00Z', updatedAt: '2026-12-02T10:00:00Z' },
    { id: 'never-open', workspaceId: 'ws-a', type: 'note', name: 'Never opened', updatedAt: '2026-12-05T10:00:00Z' }
  ];
  const html = build(items, { scope: 'recent', sort: 'opened' });
  assert.match(html, /Recently opened/);
  assert.match(html, /aria-label="Recently opened in Drive"/);
  assert.ok(html.indexOf('new-open') < html.indexOf('old-open'));
  assert.doesNotMatch(html, /Never opened/);
});

test('Bulk action menu exposes dedicated compact rows for rename, duplicate, star, and export', () => {
  const menu = drive.renderSelectionActionMenu(3, { escape, icon: name => `<svg data-icon="${name}"></svg>` });
  assert.match(menu, /aria-label="Actions for 3 selected items"/);
  for (const action of ['drive-selection-rename', 'drive-selection-duplicate', 'drive-selection-star', 'drive-selection-export']) {
    assert.match(menu, new RegExp(`class="drive-action-item" data-action="${action}"`));
  }
  assert.equal((menu.match(/class="drive-action-item"/g) || []).length, 4);
});

test('App wires bulk Drive actions to deduplicated metadata and Trash transactions', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  for (const action of ['drive-selection-move', 'drive-selection-rename', 'drive-selection-duplicate', 'drive-selection-star', 'drive-selection-export']) {
    assert.ok(app.includes("case'" + action + "'"), `Missing ${action} handler`);
  }
  assert.match(app, /const deleteTrashItems=async selected=>/);
  assert.match(app, /db\.transaction\(\['items','blobs'\],'readwrite'\)/);
  assert.match(app, /trashBatchItems\(state\.items,state\.workspaceId/);
  assert.match(app, /lastOpenedAt:nowISO\(\)/);
  assert.match(app, /driveSortDirection\|\|'desc'/);
  assert.match(app, /target\.settings\|\|\{\}/);
});

