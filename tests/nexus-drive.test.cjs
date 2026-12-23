const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = {};
require('../nexus-drive-previews.js');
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
    folderChildren: id => items.filter(item => !item.deletedAt && drive.folderOf(item) === id),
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

test('Drive tag filter only lists matching items in the current workspace', () => {
  const items = [
    { id: 'a', workspaceId: 'ws-a', type: 'note', name: 'Alpha', tags: ['Work'] },
    { id: 'b', workspaceId: 'ws-a', type: 'note', name: 'Beta', tags: ['Home'] },
    { id: 'c', workspaceId: 'ws-b', type: 'note', name: 'Private', tags: ['Other'] }
  ];
  const html = build(items, {tag: 'Work'});
  assert.match(html, /data-action="drive-open:a"/);
  assert.doesNotMatch(html, /data-action="drive-open:b"|Private|value="Other"/);
  assert.match(html, /id="driveTag"/);
  assert.match(html, /value="Work" selected/);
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

test('Drive identifies editable NEXUS exports separately from limited file copies', () => {
  const presentation = drive.renderActionMenu({ id: 'deck', workspaceId: 'ws-a', type: 'presentation', name: 'Deck' }, makeApi([]));
  const spreadsheet = drive.renderActionMenu({ id: 'sheet', workspaceId: 'ws-a', type: 'spreadsheet', name: 'Budget' }, makeApi([]));
  assert.match(presentation, /Export NEXUS JSON/);
  assert.match(presentation, /Editable presentation file that can be imported into NEXUS/);
  assert.match(spreadsheet, /Download CSV/);
  assert.match(spreadsheet, /Active sheet values; workbook formatting and other sheets are not included/);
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
  assert.match(app, /if\(driveRefreshId(?:\|\|sourceWasOpen)?\)render\(\)/);
  assert.ok(app.includes("kind:'loading'};render();try{"));
  assert.ok(app.includes("driveFilePreview.updatedAt===(item.updatedAt||''))return;"));
  assert.ok(app.includes("!/^data:image\\/(?:png|jpeg|gif|webp);base64,"));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.indexOf('nexus-drive-previews.js') < html.indexOf('nexus-drive.js'));
  const worker = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(worker, /\.\/nexus-drive-previews\.js/);
  assert.match(worker, /\.\/nexus-drive-previews\.css/);
});

test('Preview registry separates inexpensive list summaries from selected-item details', () => {
  const items = Array.from({ length: 120 }, (_, index) => ({
    id: `doc-${index}`, workspaceId: 'ws-a', type: 'document', name: `Document ${index}`,
    updatedAt: '2026-12-01', content: `<p>${'Large workspace source '.repeat(1000)}</p>`
  }));
  const api = makeApi(items);
  let documentWordScans = 0, drawingRenders = 0, filePreviewLoads = 0;
  api.documentWords = () => { documentWordScans++; return { words: 0, chars: 0 }; };
  api.drawingPreview = () => { drawingRenders++; return '<svg></svg>'; };
  api.filePreview = () => { filePreviewLoads++; return null; };
  const html = drive.render({ items, workspaceId: 'ws-a', scope: 'all', sort: 'name', view: 'list', api });
  assert.match(html, /Document · Large workspace source/);
  assert.equal(documentWordScans, 0);
  assert.equal(drawingRenders, 0);
  assert.equal(filePreviewLoads, 0);
  assert.ok(Object.hasOwn(window.NEXUSDrivePreviews.registry, 'document'));
  assert.ok(Object.hasOwn(window.NEXUSDrivePreviews.registry, 'spreadsheet'));
  assert.ok(Object.hasOwn(window.NEXUSDrivePreviews.registry, 'presentation'));
  assert.ok(Object.hasOwn(window.NEXUSDrivePreviews.registry, 'drawing'));
});

test('Document and note previews derive safe bounded excerpts from current source text', () => {
  const doc = { id: 'doc-preview', workspaceId: 'ws-a', type: 'document', name: 'Report', content: '<h1>Quarterly update</h1><p>Results &amp; planning.</p><script>secret()</script>' };
  const first = build([doc], { selectedId: doc.id, view: 'details' });
  assert.match(first, /Quarterly update/);
  assert.match(first, /Results &amp; planning/);
  assert.doesNotMatch(first, /secret\(\)/);
  doc.content = '<p>Revised source excerpt.</p>';
  const edited = build([doc], { selectedId: doc.id, view: 'details' });
  assert.match(edited, /Revised source excerpt/);
  assert.doesNotMatch(edited, /Quarterly update/);
  assert.match(edited, /words/);

  const note = { id: 'note-preview', workspaceId: 'ws-a', type: 'note', name: 'Quick thought', content: 'First line\nSecond line', tags: ['idea'] };
  const noteHtml = build([note], { selectedId: note.id, view: 'details' });
  assert.match(noteHtml, /First line\nSecond line/);
  assert.match(noteHtml, /idea/);
});

test('Spreadsheet preview shows active sheet details and escaped representative cells', () => {
  const item = {
    id: 'sheet-preview', workspaceId: 'ws-a', type: 'spreadsheet', name: 'Forecast', activeSheetId: 'q2',
    sheets: [
      { id: 'q1', name: 'Q1', cells: { A1: 'Old quarter' } },
      { id: 'q2', name: 'Q2 actuals', cells: { A1: { display: 'Revenue' }, '0-1': '<script>bad</script>', B2: { formula: '=SUM(B3:B4)', result: 42 } } }
    ]
  };
  const html = build([item], { selectedId: item.id, view: 'details' });
  assert.match(html, /Q2 actuals/);
  assert.match(html, /Revenue/);
  assert.match(html, /42/);
  assert.match(html, /5 rows and columns/);
  assert.doesNotMatch(html, /<script>bad/);
  assert.match(html, /2 sheets/);
});

test('Presentation thumbnail previews visible slides and excludes remote image loads', () => {
  const item = { id: 'pres-preview', workspaceId: 'ws-a', type: 'presentation', name: 'Pitch', width: 1600, height: 900, slides: [
    { title: 'Visible opening', body: 'A real subtitle', objects: [{ id: 'txt', type: 'text', text: 'Callout', x: 100, y: 200, width: 300, height: 100, style: { bold: true } }, { id: 'remote', type: 'image', url: 'https://example.invalid/track.png', x: 0, y: 0, width: 500, height: 400 }] },
    { title: 'Hidden', body: 'Should not be in the thumbnail', hidden: true },
    { title: 'Second visible', body: 'Content two' },
    { title: 'Third visible', body: 'Content three' },
    { title: 'Fourth visible', body: 'Content four' }
  ] };
  const html = build([item], { selectedId: item.id, view: 'details' });
  assert.match(html, /Visible opening/);
  assert.match(html, /Second visible/);
  assert.match(html, /Third visible/);
  assert.match(html, /Showing 3 of 5 slides/);
  assert.doesNotMatch(html, /Should not be in the thumbnail|example\.invalid/);
  assert.match(html, /<span class="drive-slide-object-placeholder"/);
});

test('Drawing preview is bounded and presents a clear partial-thumbnail note', () => {
  const item = { id: 'draw-large', workspaceId: 'ws-a', type: 'drawing', name: 'Large map', canvas: { width: 1200, height: 800 }, layers: [{ visible: true, objects: Array.from({ length: 180 }, () => ({ type: 'rect' })) }] };
  const api = makeApi([item]);
  api.drawingPreview = (_drawing, limits) => {
    assert.equal(limits.maxObjects, 100);
    return { markup: '<svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>', total: 180, shown: 100, truncated: true };
  };
  const html = drive.render({ items: [item], workspaceId: 'ws-a', selectedId: item.id, view: 'details', api });
  assert.match(html, /<svg viewBox="0 0 10 10"><rect/);
  assert.match(html, /simplified to 100 of 180 objects/);
  assert.match(html, /180 objects/);
});

test('Drawing preview snapshots bound geometry and accept only local raster data', () => {
  const snapshot = window.NEXUSDrivePreviews.safeDrawingSnapshot({
    canvas: { width: 900000, height: 800 },
    layers: [{ visible: true, objects: [
      { type: 'image', src: 'data:image/png;base64,AAAA" onload="alert(1)', x: '1" onload="x', y: 2, w: 40, h: 30 },
      { type: 'path', points: Array.from({ length: 6100 }, () => ({ x: '2 onload', y: 4 })) }
    ] }]
  });
  assert.equal(snapshot.drawing.canvas.width, 10000);
  assert.equal(snapshot.drawing.layers[0].objects[0].type, 'rect');
  assert.equal(Object.hasOwn(snapshot.drawing.layers[0].objects[0], 'src'), false);
  assert.equal(snapshot.drawing.layers[0].objects[0].x, 0);
  assert.equal(snapshot.drawing.layers[0].objects[1].points.length, 6000);
  assert.equal(snapshot.drawing.layers[0].objects[1].points[0].x, 0);
  assert.equal(snapshot.truncated, true);
});

test('Bookmark, collection, and folder details show source metadata and relationship fallbacks', () => {
  const folder = { id: 'folder-details', workspaceId: 'ws-a', type: 'folder', name: 'References' };
  const bookmark = { id: 'bookmark-details', workspaceId: 'ws-a', type: 'bookmark', name: 'NEXUS Docs', title: 'Guide', url: 'https://docs.example.org/start', description: 'Local preview description', folderId: folder.id, readingList: true };
  const collection = { id: 'collection-details', workspaceId: 'ws-a', type: 'collection', name: 'Research', category: 'Studies', description: 'Related sources', itemIds: [bookmark.id, 'missing'] };
  const items = [folder, bookmark, collection];
  const bookmarkHtml = build(items, { selectedId: bookmark.id, view: 'details' });
  assert.match(bookmarkHtml, /docs\.example\.org/);
  assert.match(bookmarkHtml, /Local preview description/);
  assert.match(bookmarkHtml, /favicon/);
  const collectionHtml = build(items, { selectedId: collection.id, view: 'details' });
  assert.match(collectionHtml, /Guide/);
  assert.match(collectionHtml, /1 linked item is unavailable or deleted/);
  const folderHtml = build(items, { selectedId: folder.id, view: 'details' });
  assert.match(folderHtml, /NEXUS Docs/);
  assert.match(folderHtml, /1 item in this folder/);
});

test('Bookmark uses only a locally stored safe raster icon and omits remote icon sources', () => {
  const base = { id: 'bookmark-icon', workspaceId: 'ws-a', type: 'bookmark', name: 'Example', title: 'Example site', url: 'https://example.org', iconData: 'data:image/png;base64,iVBORw0KGgo=' };
  const local = build([base], { selectedId: base.id, view: 'details' });
  assert.match(local, /class="drive-bookmark-favicon" src="data:image\/png;base64,/);
  assert.match(local, /locally stored site icon/);
  const remote = build([{ ...base, id: 'bookmark-remote', iconData: '', faviconData: 'https:\/\/example.org\/favicon.ico' }], { selectedId: 'bookmark-remote', view: 'details' });
  assert.doesNotMatch(remote, /example\.org\/favicon\.ico/);
  assert.match(remote, /does not request a remote favicon/);
});

test('Malformed source records and failed type previews keep Drive usable with a fallback', () => {
  const malformed = { id: 'broken-presentation', workspaceId: 'ws-a', type: 'presentation', name: 'Broken deck', slides: [null, { title: 'Still readable' }] };
  const html = build([malformed], { selectedId: malformed.id, view: 'details' });
  assert.match(html, /Still readable/);
  const drawing = { id: 'broken-drawing', workspaceId: 'ws-a', type: 'drawing', name: 'Broken drawing', layers: [null] };
  const api = makeApi([drawing]);
  api.drawingPreview = () => { throw new Error('preview generator failure'); };
  const drawingHtml = drive.render({ items: [drawing], workspaceId: 'ws-a', selectedId: drawing.id, scope: 'all', sort: 'name', view: 'details', api });
  assert.match(drawingHtml, /Drawing preview unavailable/);
});

test('Unsupported file types have an actionable local download fallback', () => {
  const file = { id: 'archive-file', workspaceId: 'ws-a', type: 'file', name: 'bundle.bin', mime: 'application/octet-stream', size: 800 };
  const html = build([file], { selectedId: file.id, filePreviews: { [file.id]: { kind: 'unsupported' } } });
  assert.match(html, /does not include an inline viewer/i);
  assert.match(html, /data-action="drive-export:archive-file"/);
  assert.match(html, /Download original/);
});

test('Preview panel and content samples have responsive, bounded layouts', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'nexus-drive-previews.css'), 'utf8');
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /@media\(max-width:420px\)/);
  assert.match(css, /max-height:220px/);
  assert.match(css, /max-height:280px/);
});

