/* NEXUS Drive presentation layer. Records remain owned by the workspace store. */
(() => {
  'use strict';

  const SUPPORTED_TYPES = new Set([
    'file', 'folder', 'document', 'spreadsheet', 'presentation',
    'drawing', 'note', 'bookmark', 'collection'
  ]);
  const DRIVE_COLUMNS = Object.freeze([
    Object.freeze({ key: 'name', label: 'Name', description: 'Item name and summary', defaultVisible: true }),
    Object.freeze({ key: 'type', label: 'Type', description: 'NEXUS item type', defaultVisible: true }),
    Object.freeze({ key: 'location', label: 'Location', description: 'Drive folder', defaultVisible: true }),
    Object.freeze({ key: 'modified', label: 'Modified', description: 'Last saved date', defaultVisible: true }),
    Object.freeze({ key: 'created', label: 'Created', description: 'Creation date when available', defaultVisible: false }),
    Object.freeze({ key: 'opened', label: 'Last opened', description: 'Last opened from Drive', defaultVisible: false }),
    Object.freeze({ key: 'size', label: 'Size', description: 'Uploaded file size', defaultVisible: false }),
    Object.freeze({ key: 'tags', label: 'Tags', description: 'Workspace labels', defaultVisible: false })
  ]);

  const typeLabel = (type, labels) => labels?.[type] || type || 'File';
  const folderOf = item => item?.driveFolderId ??
    (item?.type === 'bookmark' ? item.folderId : ['file', 'folder'].includes(item?.type) ? item.parentId : null) ?? null;
  const starred = item => item?.driveStarred ??
    (['file', 'bookmark'].includes(item?.type) && item.favorite === true);
  const folderTree = (items, workspaceId, rootId) => {
    const records = (items || []).filter(item => item.workspaceId === workspaceId && !item.deletedAt && SUPPORTED_TYPES.has(item.type));
    const root = records.find(item => item.id === rootId && item.type === 'folder');
    if (!root) return [];
    const children = new Map();
    for (const item of records) {
      const parentId = folderOf(item);
      if (!parentId) continue;
      if (!children.has(parentId)) children.set(parentId, []);
      children.get(parentId).push(item);
    }
    const result = [root], seen = new Set([root.id]);
    const visit = parentId => {
      for (const item of children.get(parentId) || []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        result.push(item);
        if (item.type === 'folder') visit(item.id);
      }
    };
    visit(root.id);
    return result;
  };
  const folderPath = (items, workspaceId, folderId) => {
    const byId = new Map((items || []).filter(item => item.workspaceId === workspaceId && !item.deletedAt && item.type === 'folder').map(item => [item.id, item]));
    const names = [], seen = new Set();
    let cursor = folderId ? byId.get(folderId) : null;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id); names.unshift(itemName(cursor)); cursor = cursor.parentId ? byId.get(cursor.parentId) : null;
    }
    return ['My Drive', ...names].join(' / ');
  };
  const selectionRoots = (items, workspaceId, selectedIds) => {
    const records = (items || []).filter(item => item.workspaceId === workspaceId && !item.deletedAt && SUPPORTED_TYPES.has(item.type));
    const byId = new Map(records.map(item => [item.id, item]));
    const selected = new Set([...selectedIds || []].filter(id => byId.has(id)));
    return records.filter(item => {
      if (!selected.has(item.id)) return false;
      let parentId = folderOf(item); const seen = new Set();
      while (parentId && !seen.has(parentId)) {
        if (selected.has(parentId)) return false;
        seen.add(parentId); parentId = folderOf(byId.get(parentId));
      }
      return true;
    });
  };
  const trashSelectionRoots = (items, workspaceId, selectedIds) => {
    const records = (items || []).filter(item => item.workspaceId === workspaceId && item.deletedAt);
    const byId = new Map(records.map(item => [item.id, item]));
    const selected = new Set([...selectedIds || []].filter(id => byId.has(id)));
    return records.filter(item => {
      if (!selected.has(item.id)) return false;
      let parentId = folderOf(item); const seen = new Set();
      while (parentId && !seen.has(parentId)) {
        if (selected.has(parentId)) return false;
        seen.add(parentId); parentId = folderOf(byId.get(parentId));
      }
      return true;
    });
  };
  const trashBatchItems = (items, workspaceId, rootIds) => {
    const records = (items || []).filter(item => item.workspaceId === workspaceId && item.deletedAt);
    const byId = new Map(records.map(item => [item.id, item])), result = new Map();
    const visit = folder => {
      if (!folder || result.has(folder.id)) return;
      result.set(folder.id, folder);
      for (const child of records) if (folderOf(child) === folder.id) visit(child);
    };
    for (const id of rootIds || []) {
      const root = byId.get(id);
      if (!root) continue;
      if (root.type !== 'folder') { result.set(root.id, root); continue; }
      if (root.driveTrashBatchId) {
        for (const item of records) if (item.driveTrashBatchId === root.driveTrashBatchId) result.set(item.id, item);
      } else visit(root);
    }
    return [...result.values()];
  };
  const selectionBundleItems = (items, workspaceId, selectedIds) => {
    const all = (items || []).filter(item => item.workspaceId === workspaceId && !item.deletedAt);
    const byId = new Map(all.map(item => [item.id, item])), included = new Map();
    const add = (item, depth = 0) => {
      if (!item || item.workspaceId !== workspaceId || item.deletedAt || included.has(item.id) || depth > 64) return;
      included.set(item.id, item);
      if (item.type === 'folder') for (const child of folderTree(all, workspaceId, item.id).slice(1)) add(child, depth + 1);
      if (item.type === 'collection' && Array.isArray(item.itemIds)) for (const id of item.itemIds) add(byId.get(id), depth + 1);
    };
    for (const root of selectionRoots(all, workspaceId, selectedIds)) add(root);
    for (const item of [...included.values()]) {
      let parentId = folderOf(item); const seen = new Set();
      while (parentId && !seen.has(parentId)) {
        seen.add(parentId); const parent = byId.get(parentId);
        if (!parent || parent.type !== 'folder') break;
        included.set(parent.id, parent); parentId = folderOf(parent);
      }
    }
    return [...included.values()];
  };
  const itemName = item => item?.name || item?.title || 'Untitled';
  const dateKey = value => value ? String(value).slice(0, 10) : '';

  const shortText = (value, max = 180) => {
    const text = String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim();
    return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
  };

  const itemSummary = (item, api) => {
    if (item.type === 'file') return [item.mime || 'File', api.bytesLabel(item.size || 0)].filter(Boolean).join(' · ');
    if (item.type === 'document') return `${api.documentWords(item.content || '').words} words · ${shortText(item.content, 145) || 'Empty document'}`;
    if (item.type === 'spreadsheet') {
      const sheets = Array.isArray(item.sheets) ? item.sheets : [];
      const sheet = sheets.find(entry => entry.id === item.activeSheetId) || sheets[0];
      const cells = sheet?.cells || item.cells || {};
      let rows = 0, cols = 0;
      for (const key of Object.keys(cells)) {
        const match = key.match(/^(\d+)-(\d+)$/);
        if (match) { rows = Math.max(rows, Number(match[1]) + 1); cols = Math.max(cols, Number(match[2]) + 1); }
      }
      return `${sheets.length || 1} sheet${(sheets.length || 1) === 1 ? '' : 's'} · ${rows} × ${cols} used cells`;
    }
    if (item.type === 'presentation') return `${(item.slides || []).length} slides · ${shortText(item.slides?.[0]?.title || item.slides?.[0]?.body, 120) || 'Blank presentation'}`;
    if (item.type === 'drawing') {
      const layers = item.layers || [];
      const objects = layers.reduce((count, layer) => count + (layer.objects || []).length, 0);
      return `${item.canvas?.width || 1000} × ${item.canvas?.height || 700} · ${objects} object${objects === 1 ? '' : 's'} · ${layers.length} layer${layers.length === 1 ? '' : 's'}`;
    }
    if (item.type === 'note') return shortText(item.content, 160) || 'Empty note';
    if (item.type === 'bookmark') return [item.url, shortText(item.description || item.notes, 110)].filter(Boolean).join(' · ');
    if (item.type === 'collection') return [item.category || 'Project space', `${(item.itemIds || []).length} linked items`, shortText(item.description, 90)].filter(Boolean).join(' · ');
    if (item.type === 'folder') { const count = api.folderItemCount?.(item.id); return count == null ? 'Folder' : `Folder · ${count} item${count === 1 ? '' : 's'}`; }
    return typeLabel(item.type, api.typeLabels);
  };

  const renderPreview = (item, api) => {
    if (!item) return '<div class="drive-preview-empty">Select a file to see its details and preview.</div>';
    const esc = api.escape;
    const name = esc(itemName(item));
    const summary = esc(itemSummary(item, api));
    let content = '';
    if (item.type === 'file') {
      const preview = api.filePreview?.(item);
      if (preview?.kind === 'image') content = `<div class="drive-file-image-preview"><img src="${esc(preview.url)}" alt="Preview of ${name}" loading="lazy"></div>`;
      else if (preview?.kind === 'text') content = `<pre class="drive-file-text-preview">${esc(preview.text)}${preview.truncated ? '\n\n[Preview shortened. Open or download the file for the full text.]' : ''}</pre>`;
      else if (preview?.kind === 'pdf') content = `<div class="drive-file-pdf-preview"><iframe src="${esc(preview.url)}" title="Preview of ${name}" loading="lazy"></iframe></div>`;
      else if (preview?.kind === 'loading') content = '<div class="drive-preview-empty">Loading a local preview…</div>';
      else if (preview?.kind === 'error') content = `<div class="info-callout warning">${esc(preview.message || 'This file preview is unavailable.')}</div>`;
      else content = `<div class="drive-generic-preview"><span class="drive-preview-icon">${api.icon('file')}</span><span>${summary}</span></div>`;
    } else if (item.type === 'document') {
      content = `<div class="drive-document-preview">${esc(shortText(item.content, 650) || 'This document is empty.')}</div>`;
    } else if (item.type === 'note') {
      content = `<div class="drive-note-preview">${esc(shortText(item.content, 650) || 'This note is empty.')}</div>`;
    } else if (item.type === 'spreadsheet') {
      const sheets = Array.isArray(item.sheets) ? item.sheets : [];
      const sheet = sheets.find(entry => entry.id === item.activeSheetId) || sheets[0];
      const cells = sheet?.cells || item.cells || {};
      const html = [];
      for (let row = 0; row < 5; row++) {
        html.push(`<tr>${Array.from({ length: 4 }, (_, col) => {
          const cell = cells[`${row}-${col}`];
          const value = cell && typeof cell === 'object' ? (cell.display ?? cell.value ?? cell.input ?? '') : cell ?? '';
          return `<td>${esc(String(value).slice(0, 36))}</td>`;
        }).join('')}</tr>`);
      }
      content = `<div class="drive-sheet-preview"><table aria-label="Spreadsheet sample">${html.join('')}</table></div>`;
    } else if (item.type === 'presentation') {
      const slides = (item.slides || []).slice(0, 3);
      content = slides.length ? `<div class="drive-slide-preview">${slides.map((slide, index) => `<article><small>SLIDE ${index + 1}</small><strong>${esc(shortText(slide.title, 80) || `Slide ${index + 1}`)}</strong><p>${esc(shortText(slide.body, 130))}</p></article>`).join('')}</div>` : '<div class="drive-preview-empty">No slides to preview.</div>';
    } else if (item.type === 'drawing') {
      const drawing = api.drawingPreview?.(item);
      content = drawing ? `<div class="drive-drawing-preview">${drawing}</div>` : `<div class="drive-generic-preview">${api.icon('draw')}<span>${summary}</span></div>`;
    } else if (item.type === 'bookmark') {
      content = `<div class="drive-bookmark-preview"><span class="drive-preview-icon">${api.icon('bookmark')}</span><strong>${esc(item.title || item.name || 'Saved link')}</strong><span class="drive-preview-url">${esc(item.url || '')}</span><p>${esc(shortText(item.description, 160))}</p></div>`;
    } else if (item.type === 'collection') {
      content = `<div class="drive-generic-preview"><span class="drive-preview-icon">${api.icon('collection')}</span><span>${summary}</span></div>`;
    } else {
      const fileIcon = item.type === 'folder' ? 'folder' : 'file';
      content = `<div class="drive-generic-preview"><span class="drive-preview-icon">${api.icon(fileIcon)}</span><span>${summary}</span></div>`;
    }
    const folder = api.getItem(folderOf(item));
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const folderActions = item.type === 'folder' ? `<button class="button button-small" data-action="drive-duplicate:${esc(item.id)}">${api.icon('files')}<span>Duplicate folder</span></button><button class="button button-small" data-action="drive-rename:${esc(item.id)}">${api.icon('edit')}<span>Rename</span></button><button class="button button-small button-danger" data-action="drive-delete:${esc(item.id)}">${api.icon('trash')}<span>Move to Trash</span></button>` : `<button class="button button-small" data-action="drive-duplicate:${esc(item.id)}">${api.icon('files')}<span>Duplicate</span></button><button class="button button-small" data-action="drive-export:${esc(item.id)}">${api.icon('download')}<span>Export</span></button>`;
    return `<div class="drive-detail-head"><div><span class="drive-detail-type">${api.icon(api.iconForType(item.type))}<span>${esc(typeLabel(item.type, api.typeLabels))}</span></span><h2>${name}</h2><p>${summary}</p></div><button type="button" class="icon-button" data-action="drive-preview-close" aria-label="Close details">${api.icon('x')}</button></div>${content}<dl class="drive-metadata"><div><dt>Created</dt><dd>${esc(api.date(item.createdAt))}</dd></div><div><dt>Modified</dt><dd>${esc(api.date(item.updatedAt))}</dd></div><div><dt>Last opened</dt><dd>${esc(item.lastOpenedAt ? api.date(item.lastOpenedAt) : 'Not opened from Drive yet')}</dd></div><div><dt>Location</dt><dd>${esc(folder?.name || 'My Drive')}</dd></div>${item.type === 'file' ? `<div><dt>Format</dt><dd>${esc(item.mime || 'Unknown')} · ${esc(api.bytesLabel(item.size || 0))}</dd></div>` : ''}${item.type === 'document' ? `<div><dt>Characters</dt><dd>${api.documentWords(item.content || '').chars}</dd></div>` : ''}${item.type === 'presentation' ? `<div><dt>Slides</dt><dd>${(item.slides || []).length}</dd></div>` : ''}${item.type === 'drawing' ? `<div><dt>Canvas</dt><dd>${Number(item.canvas?.width) || 1000} × ${Number(item.canvas?.height) || 700}</dd></div>` : ''}${tags.length ? `<div class="drive-metadata-wide"><dt>Tags</dt><dd>${tags.map(tag => `<span class="drive-tag">${esc(tag)}</span>`).join('')}</dd></div>` : ''}</dl><div class="drive-detail-actions"><button class="button button-primary" data-action="${item.type === 'folder' ? 'drive-enter' : 'drive-open'}:${esc(item.id)}">${api.icon(item.type === 'folder' ? 'folder' : 'edit')}<span>${item.type === 'folder' ? 'Open folder' : item.type === 'file' ? 'Open preview' : 'Open in NEXUS'}</span></button><button class="button button-small" data-action="drive-move:${esc(item.id)}">${api.icon('folder')}<span>Move</span></button>${folderActions}</div>`;
  };

  const renderActionMenu = (item, api) => {
    if (!item || !api?.escape || !api?.icon) return '';
    const esc = api.escape;
    const actions = [
      ['drive-open', 'Open', 'Open this item in NEXUS', 'edit'],
      ['drive-preview', 'Details', 'View metadata and a preview', 'info'],
      ['drive-rename', 'Rename', 'Change the item name', 'edit'],
      ['drive-move', 'Move', 'Choose a Drive folder', 'folder'],
      ['drive-duplicate', 'Duplicate', 'Make a local copy', 'files'],
      ...(item.type === 'folder' ? [] : [['drive-export', 'Export', 'Download a copy', 'download']]),
      ['drive-delete', 'Move to Trash', 'Restore it later from Trash', 'trash']
    ];
    return `<div class="drive-action-menu" role="group" aria-label="Actions for ${esc(itemName(item))}">${actions.map(([key, label, description, icon]) =>
      `<button type="button" class="drive-action-item" data-action="${key}:${esc(item.id)}"><span class="drive-action-icon" aria-hidden="true">${api.icon(icon)}</span><span class="drive-action-copy"><strong>${label}</strong><small>${description}</small></span></button>`
    ).join('')}</div>`;
  };
  const renderSelectionActionMenu = (count, api) => {
    if (!api?.escape || !api?.icon) return '';
    const actions = [
      ['drive-selection-rename', 'Rename', 'Rename one item or apply a pattern to the selection', 'edit'],
      ['drive-selection-duplicate', 'Duplicate', 'Copy selected items and included folder contents', 'files'],
      ['drive-selection-star', 'Star / unstar', 'Set one consistent star state for the selection', 'star'],
      ['drive-selection-export', 'Export selected', 'Download one portable archive of the selection', 'download']
    ];
    return `<div class="drive-action-menu" role="group" aria-label="Actions for ${api.escape(count)} selected items">${actions.map(([key, label, description, icon]) =>
      `<button type="button" class="drive-action-item" data-action="${key}"><span class="drive-action-icon" aria-hidden="true">${api.icon(icon)}</span><span class="drive-action-copy"><strong>${label}</strong><small>${description}</small></span></button>`
    ).join('')}</div>`;
  };

  const render = options => {
    const api = options.api;
    const esc = api.escape;
    const all = (options.items || []).filter(item => !item.deletedAt && item.workspaceId === options.workspaceId && SUPPORTED_TYPES.has(item.type));
    const query = String(options.query || '').trim().toLocaleLowerCase();
    const scope = options.scope || 'all';
    const folderId = options.folderId || null;
    const selected = all.find(item => item.id === options.selectedId) || null;
    const folders = all.filter(item => item.type === 'folder');
    const folderPath = [];
    let cursor = folderId ? api.getItem(folderId) : null;
    const seen = new Set();
    while (cursor && cursor.type === 'folder' && !seen.has(cursor.id)) {
      seen.add(cursor.id); folderPath.unshift(cursor); cursor = cursor.parentId ? api.getItem(cursor.parentId) : null;
    }

    let rows = all.filter(item => {
      if (folderId) return folderOf(item) === folderId;
      if (scope === 'starred' && !api.isStarred(item)) return false;
      if (scope === 'recent' && !item.lastOpenedAt) return false;
      if (scope === 'folders' && item.type !== 'folder') return false;
      if (!['recent', 'starred', 'folders'].includes(scope) && folderOf(item)) return false;
      if (options.type && options.type !== 'all' && item.type !== options.type) return false;
      return true;
    });
    if (options.type && options.type !== 'all') rows = rows.filter(item => item.type === options.type);
    if (query) rows = rows.filter(item => api.searchText(item).toLocaleLowerCase().includes(query));
    const direction = options.direction === 'asc' ? 1 : -1;
    const sort = options.sort || (scope === 'recent' ? 'opened' : 'modified');
    rows.sort((a, b) => {
      if (a.type === 'folder' && b.type !== 'folder') return -1;
      if (b.type === 'folder' && a.type !== 'folder') return 1;
      let left, right;
      if (sort === 'name') { left = api.itemName(a).toLocaleLowerCase(); right = api.itemName(b).toLocaleLowerCase(); }
      else if (sort === 'created') { left = a.createdAt || ''; right = b.createdAt || ''; }
      else if (sort === 'size') { left = Number(a.size) || 0; right = Number(b.size) || 0; }
      else if (sort === 'type') { left = a.type; right = b.type; }
      else if (sort === 'opened') { left = a.lastOpenedAt || ''; right = b.lastOpenedAt || ''; }
      else { left = a.updatedAt || ''; right = b.updatedAt || ''; }
      return (left < right ? -1 : left > right ? 1 : 0) * direction;
    });

    const counts = Object.fromEntries(['all', 'file', 'document', 'spreadsheet', 'presentation', 'drawing', 'note', 'bookmark', 'collection', 'folder'].map(type => [type, type === 'all' ? all.length : all.filter(item => item.type === type).length]));
    const view = ['list', 'grid', 'compact', 'details'].includes(options.view) ? options.view : 'list';
    const requestedColumns = Array.isArray(options.columns)
      ? new Set(options.columns)
      : new Set(DRIVE_COLUMNS.filter(column => column.defaultVisible).map(column => column.key));
    const visibleColumns = DRIVE_COLUMNS.filter(column => column.key === 'name' || requestedColumns.has(column.key));
    const itemLocation = item => api.folderPath?.(folderOf(item)) || api.getItem(folderOf(item))?.name || 'My Drive';
    const folderButton = item => `<button class="text-button drive-entry-name" data-action="drive-enter:${esc(item.id)}"><span class="drive-entry-icon">${api.icon('folder')}</span><span><strong>${esc(api.itemName(item))}</strong><small>Folder · ${api.itemCount(all.filter(child => folderOf(child) === item.id))} items</small></span></button>`;
    const itemButton = item => `<button class="text-button drive-entry-name" data-action="drive-open:${esc(item.id)}" data-open-item="${esc(item.id)}"><span class="drive-entry-icon">${api.icon(api.iconForType(item.type))}</span><span><strong>${esc(api.itemName(item))}</strong><small>${esc(itemSummary(item, api))}</small></span></button>`;
    const actionButtons = item => `<div class="drive-row-actions"><button class="icon-button" data-action="drive-preview:${esc(item.id)}" aria-label="Details for ${esc(api.itemName(item))}" title="Details">${api.icon('info')}</button><button class="icon-button ${api.isStarred(item) ? 'is-starred' : ''}" data-action="drive-star:${esc(item.id)}" aria-label="${api.isStarred(item) ? 'Unstar' : 'Star'} ${esc(api.itemName(item))}" title="${api.isStarred(item) ? 'Unstar' : 'Star'}">${api.icon('star')}</button><button class="icon-button" data-action="drive-more:${esc(item.id)}" aria-label="More actions for ${esc(api.itemName(item))}" title="More actions">${api.icon('more')}</button></div>`;
    const columnCell = (column, item) => {
      let value = '—';
      if (column.key === 'type') value = typeLabel(item.type, api.typeLabels);
      else if (column.key === 'location') value = itemLocation(item);
      else if (column.key === 'modified') value = item.updatedAt ? api.date(item.updatedAt) : '—';
      else if (column.key === 'created') value = item.createdAt ? api.date(item.createdAt) : '—';
      else if (column.key === 'opened') value = item.lastOpenedAt ? api.date(item.lastOpenedAt) : '—';
      else if (column.key === 'size') value = item.type === 'file' ? api.bytesLabel(item.size || 0) : '—';
      else if (column.key === 'tags') value = Array.isArray(item.tags) && item.tags.length ? item.tags.map(String).join(', ') : '—';
      return `<td class="hide-mobile drive-column-${column.key}">${esc(value)}</td>`;
    };
    const listRows = rows.map(item => {
      const isFolder = item.type === 'folder';
      return `<tr class="drive-row ${selected?.id === item.id ? 'is-selected' : ''}" data-open-item="${esc(item.id)}"><td class="primary-cell">${isFolder ? folderButton(item) : itemButton(item)}</td>${visibleColumns.slice(1).map(column => columnCell(column, item)).join('')}<td>${actionButtons(item)}</td></tr>`;
    }).join('');
    const cards = rows.map(item => {
      const isFolder = item.type === 'folder';
      return `<article class="drive-card ${selected?.id === item.id ? 'is-selected' : ''}" data-open-item="${esc(item.id)}"><div class="drive-card-top"><span class="drive-card-icon">${api.icon(api.iconForType(item.type))}</span><span class="drive-card-type">${esc(typeLabel(item.type, api.typeLabels))}</span>${api.isStarred(item) ? `<span class="drive-star-indicator" aria-label="Starred">${api.icon('star')}</span>` : ''}</div>${isFolder ? folderButton(item) : itemButton(item)}<div class="drive-card-meta"><span>${esc(api.date(item.updatedAt))}</span><span>${esc(itemLocation(item))}</span></div><div class="drive-card-footer">${actionButtons(item)}</div></article>`;
    }).join('');
    const breadcrumb = `<nav class="drive-breadcrumb" aria-label="Drive location"><button class="text-button" data-action="drive-root">${api.icon('drive')}<span>My Drive</span></button>${folderPath.map(folder => `<span aria-hidden="true">/</span><button class="text-button" data-action="drive-enter:${esc(folder.id)}">${esc(api.itemName(folder))}</button>`).join('')}</nav>`;
    const typeOptions = [['all', 'All types'], ['file', 'Uploaded files'], ['document', 'Documents'], ['spreadsheet', 'Spreadsheets'], ['presentation', 'Presentations'], ['drawing', 'Drawings'], ['note', 'Notes'], ['bookmark', 'Bookmarks'], ['collection', 'Collections'], ['folder', 'Folders']];
    const entryList = view === 'grid' ? `<div class="drive-grid">${cards}</div>` : `<div class="card table-card drive-table-card ${view === 'compact' ? 'drive-compact' : ''} ${view === 'details' ? 'drive-details-view' : ''}"><table class="data-table"><thead><tr>${visibleColumns.map(column => `<th class="${column.key === 'name' ? 'primary-cell' : 'hide-mobile drive-column-' + column.key}">${esc(column.label)}</th>`).join('')}<th></th></tr></thead><tbody>${listRows || `<tr><td colspan="${visibleColumns.length + 1}"><div class="drive-empty"><span>${api.icon(scope === 'folders' ? 'folder' : 'drive')}</span><strong>${query ? 'No matching files' : scope === 'starred' ? 'Nothing starred yet' : scope === 'recent' ? 'No recent files yet' : scope === 'folders' ? 'No folders yet' : 'No files in this view'}</strong><p>${query ? 'Try another name, tag, or file type.' : scope === 'folders' ? 'Create a folder to organize workspace items.' : 'Create a document, note, drawing, or folder to get started.'}</p><button class="button button-primary button-small" data-action="${scope === 'folders' ? 'drive-create-folder' : 'quick-add'}">${api.icon(scope === 'folders' ? 'folder' : 'plus')}<span>${scope === 'folders' ? 'New folder' : 'Create something'}</span></button></div></td></tr>`}</tbody></table></div>`;
    const side = selected ? `<aside class="drive-preview-panel" aria-label="Selected file details">${renderPreview(selected, api)}</aside>` : '';
    const content = `<div class="drive-browser-layout ${side ? 'has-preview' : ''}"><section class="drive-results">${breadcrumb}<div class="drive-results-summary"><span>${rows.length} item${rows.length === 1 ? '' : 's'}</span>${scope === 'all' && !folderId ? `<span>${counts.document} docs · ${counts.spreadsheet} sheets · ${counts.presentation} decks · ${counts.drawing} drawings</span>` : ''}</div>${entryList}</section>${side}</div>`;
    return `<section class="drive-page"><header class="drive-heading"><div><div class="drive-eyebrow">LOCAL FILE MANAGEMENT</div><h1>NEXUS Drive</h1><p>One place for your workspace files. Content stays in this browser.</p></div><div class="drive-heading-actions"><button class="button button-primary" data-action="drive-upload">${api.icon('upload')}<span>Upload</span></button><button class="button" data-action="drive-create-folder">${api.icon('folder')}<span>New folder</span></button><button class="button button-small" data-action="export-all">${api.icon('download')}<span>Backup workspace</span></button></div></header><div class="drive-scope-tabs" role="tablist" aria-label="Drive views">${[['all', 'All files'], ['recent', 'Recently opened'], ['starred', 'Starred'], ['folders', 'Folders']].map(([key, label]) => `<button class="drive-scope-tab ${scope === key && !folderId ? 'active' : ''}" data-action="drive-scope:${key}" role="tab" aria-selected="${scope === key && !folderId}" ${key === 'recent' ? 'title="Items opened from NEXUS Drive" aria-label="Recently opened in Drive"' : ''}>${api.icon(key === 'all' ? 'drive' : key === 'recent' ? 'clock' : key === 'starred' ? 'star' : 'folder')}<span>${label}</span>${key === 'all' ? `<small>${counts.all}</small>` : key === 'folders' ? `<small>${counts.folder}</small>` : ''}</button>`).join('')}</div><div class="drive-toolbar"><label class="field-search drive-search">${api.icon('search')}<input id="driveSearch" type="search" placeholder="Search files, notes, links, and tags" value="${esc(options.query || '')}" autocomplete="off"></label><select id="driveType" class="select-control" aria-label="Filter by type">${typeOptions.map(([value, label]) => `<option value="${value}" ${(options.type || 'all') === value ? 'selected' : ''}>${label}${value === 'all' ? '' : ` (${counts[value]})`}</option>`).join('')}</select><select id="driveSort" class="select-control" aria-label="Sort files"><option value="modified" ${sort === 'modified' ? 'selected' : ''}>Last modified</option><option value="opened" ${sort === 'opened' ? 'selected' : ''}>Last opened</option><option value="name" ${sort === 'name' ? 'selected' : ''}>Name</option><option value="created" ${sort === 'created' ? 'selected' : ''}>Date created</option><option value="size" ${sort === 'size' ? 'selected' : ''}>File size</option><option value="type" ${sort === 'type' ? 'selected' : ''}>File type</option></select><button class="icon-button drive-sort-direction" data-action="drive-sort-direction" aria-label="Sort ${direction==='asc'?'descending':'ascending'}" title="Current order: ${direction==='asc'?'ascending':'descending'}"><span aria-hidden="true">${direction==='asc'?'↑':'↓'}</span></button><div class="drive-view-switch" role="group" aria-label="File display options"><button class="button button-small drive-columns-button ${view === 'grid' ? 'hidden' : ''}" data-action="drive-columns" aria-label="Choose visible columns" title="Choose visible columns">${api.icon('settings')}<span>Columns</span></button>${[['list', 'List'], ['grid', 'Grid'], ['compact', 'Compact'], ['details', 'Details']].map(([key, label]) => `<button class="icon-button ${view === key ? 'active' : ''}" data-action="drive-view:${key}" aria-label="${label} view" title="${label} view" aria-pressed="${view === key}">${api.icon(key === 'grid' ? 'collection' : key === 'compact' ? 'list' : key === 'details' ? 'info' : 'files')}</button>`).join('')}</div></div>${content}</section>`;
  };

  window.NEXUSDrive = Object.freeze({ render, renderActionMenu, renderSelectionActionMenu, columns: DRIVE_COLUMNS, supportedTypes: Object.freeze([...SUPPORTED_TYPES]), folderOf, folderTree, folderPath, selectionRoots, selectionBundleItems, trashSelectionRoots, trashBatchItems, starred });
})();
