const test = require('node:test');
const assert = require('node:assert/strict');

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

