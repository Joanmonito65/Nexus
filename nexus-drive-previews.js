/* NEXUS Drive source-derived previews. No content is cached or sent elsewhere. */
(() => {
  'use strict';

  const SUMMARY_SOURCE_LIMIT = 8192;
  const DETAIL_SOURCE_LIMIT = 500000;
  const PREVIEW_ROWS = 5;
  const PREVIEW_COLUMNS = 5;
  const escape = (api, value) => api.escape(String(value ?? ''));
  const itemName = item => item?.name || item?.title || 'Untitled';
  const folderOf = item => item?.driveFolderId ??
    (item?.type === 'bookmark' ? item.folderId : ['file', 'folder'].includes(item?.type) ? item.parentId : null) ?? null;
  const clip = (value, limit) => {
    const source = String(value ?? '');
    return { value: source.slice(0, limit), truncated: source.length > limit };
  };

  const decodeEntities = value => String(value).replace(/&(#x[\da-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos|nbsp|mdash|ndash|hellip|rsquo|lsquo|rdquo|ldquo|copy|reg|trade);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower === 'nbsp') return ' ';
    const named = { mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', reg: '®', trade: '™' };
    if (Object.hasOwn(named, lower)) return named[lower];
    const code = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : Number(lower.slice(1));
    try { return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match; }
    catch { return '\uFFFD'; }
  });

  const plainText = (value, limit = SUMMARY_SOURCE_LIMIT) => {
    const { value: source, truncated } = clip(value, limit);
    const text = decodeEntities(source
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr|td|th|ul|ol|section|article)\s*>/gi, '\n')
      .replace(/<[^>]*>/g, ' '))
      .replace(/[\t\f\v ]+/g, ' ')
      .replace(/ *\n+ */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { text, truncated };
  };

  const compactText = (value, max = 150, sourceLimit = SUMMARY_SOURCE_LIMIT) => {
    const extracted = plainText(value, sourceLimit);
    const compact = extracted.text.replace(/\s+/g, ' ').trim();
    return compact.length > max ? compact.slice(0, max).trimEnd() + '…' : compact + (extracted.truncated && compact.length >= max ? '…' : '');
  };

  const documentStats = item => {
    const extracted = plainText(item.content, DETAIL_SOURCE_LIMIT);
    const words = extracted.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
    return { words: words.length, characters: [...extracted.text].length, truncated: extracted.truncated };
  };

  const selectedSheet = item => {
    const sheets = Array.isArray(item.sheets) ? item.sheets.filter(entry => entry && typeof entry === 'object') : [];
    const sheet = sheets.find(entry => entry.id === item.activeSheetId && !entry.hidden) || sheets.find(entry => !entry.hidden) || sheets[0] || null;
    return { sheets, sheet, cells: sheet?.cells || item.cells || {} };
  };

  const columnName = index => {
    let number = index + 1, result = '';
    while (number > 0) { const remainder = (number - 1) % 26; result = String.fromCharCode(65 + remainder) + result; number = Math.floor((number - 1) / 26); }
    return result;
  };

  const spreadsheetCell = (cells, row, col) => {
    const address = columnName(col) + (row + 1);
    let cell = cells?.[address];
    if (cell === undefined) cell = cells?.[`${row}-${col}`];
    if (cell === undefined || cell === null) return '';
    if (typeof cell !== 'object') return cell;
    for (const key of ['display', 'formatted', 'result', 'value', 'input', 'formula']) {
      if (cell[key] !== undefined && cell[key] !== null && String(cell[key]) !== '') return cell[key];
    }
    return '';
  };

  const shortCount = value => Number(value || 0).toLocaleString();
  const bytesLabel = (api, value) => api.bytesLabel ? api.bytesLabel(Number(value) || 0) : `${shortCount(value)} bytes`;
  const typeLabel = (item, api) => api.typeLabel ? api.typeLabel(item.type, api.typeLabels) : (api.typeLabels?.[item.type] || item.type || 'File');
  const field = (api, label, value, wide = false) => `<div${wide ? ' class="drive-metadata-wide"' : ''}><dt>${escape(api, label)}</dt><dd>${escape(api, value || '—')}</dd></div>`;

  const fileSummary = (item, api) => [item.mime || 'File', bytesLabel(api, item.size)].filter(Boolean).join(' · ');
  const documentSummary = item => {
    const snippet = compactText(item.content, 130);
    return snippet ? `Document · ${snippet}` : 'Document · Empty';
  };
  const spreadsheetSummary = item => {
    const { sheets, sheet } = selectedSheet(item);
    const count = sheets.length || 1;
    return `${count} sheet${count === 1 ? '' : 's'} · ${compactText(sheet?.name || 'Sheet 1', 48)}`;
  };
  const presentationSummary = item => {
    const slides = Array.isArray(item.slides) ? item.slides.filter(slide => slide && typeof slide === 'object') : [];
    const first = slides.find(slide => !slide.hidden) || slides[0];
    return `${slides.length} slide${slides.length === 1 ? '' : 's'} · ${compactText(first?.title || first?.body || '', 100) || 'Blank presentation'}`;
  };
  const drawingSummary = item => {
    const canvas = item.canvas || {};
    const visibleLayers = (Array.isArray(item.layers) ? item.layers : []).filter(layer => layer && layer.visible !== false).length;
    return `${Number(canvas.width) || 1000} × ${Number(canvas.height) || 700} · ${visibleLayers} visible layer${visibleLayers === 1 ? '' : 's'}`;
  };
  const noteSummary = item => compactText(item.content, 140) || 'Note · Empty';
  const bookmarkSummary = item => [item.url, compactText(item.description || item.notes, 70)].filter(Boolean).join(' · ') || 'Saved link';
  const collectionSummary = item => `${(item.itemIds || []).length} linked item${(item.itemIds || []).length === 1 ? '' : 's'}${item.category ? ` · ${compactText(item.category, 40)}` : ''}`;
  const folderSummary = (item, api) => {
    const count = api.folderItemCount?.(item.id);
    return count == null ? 'Folder' : `Folder · ${shortCount(count)} item${count === 1 ? '' : 's'}`;
  };

  const renderFile = (item, api) => {
    const name = escape(api, itemName(item)), summary = escape(api, fileSummary(item, api));
    const preview = api.filePreview?.(item);
    if (preview?.kind === 'image') return `<div class="drive-file-image-preview"><img src="${escape(api, preview.url)}" alt="Preview of ${name}" loading="lazy" decoding="async"></div>`;
    if (preview?.kind === 'text') return `<div class="drive-file-text-preview-wrap"><pre class="drive-file-text-preview">${escape(api, preview.text)}${preview.truncated ? '\n\n[Preview shortened. Download the original for the complete file.]' : ''}</pre><small>Local text excerpt · ${summary}</small></div>`;
    if (preview?.kind === 'pdf') return `<div class="drive-file-pdf-preview"><iframe src="${escape(api, preview.url)}" title="Preview of ${name}" loading="lazy"></iframe></div>`;
    if (preview?.kind === 'loading') return '<div class="drive-preview-state" role="status"><span class="drive-preview-spinner" aria-hidden="true"></span><strong>Preparing local preview</strong><small>Reading this file from this device…</small></div>';
    if (preview?.kind === 'error') return `<div class="drive-preview-state is-warning"><span class="drive-preview-state-icon">!</span><strong>Preview unavailable</strong><small>${escape(api, preview.message || 'The local file could not be read. Your original is still in Drive.')}</small></div>`;
    const message = preview?.kind === 'unsupported'
      ? (preview.message || 'NEXUS does not include an inline viewer for this format. The original file remains available for download.')
      : 'Select this file to prepare a local preview. Unsupported formats remain stored and downloadable.';
    return `<div class="drive-preview-state"><span class="drive-preview-state-icon">${api.icon('file')}</span><strong>${escape(api, item.mime || 'Uploaded file')}</strong><small>${escape(api, message)}</small><button class="button button-small" data-action="drive-export:${escape(api, item.id)}">${api.icon('download')}<span>Download original</span></button></div>`;
  };

  const renderDocument = (item, api) => {
    const excerpt = plainText(item.content, DETAIL_SOURCE_LIMIT);
    return excerpt.text
      ? `<article class="drive-document-page"><div class="drive-document-preview">${escape(api, excerpt.text.slice(0, 1800))}${excerpt.truncated || excerpt.text.length > 1800 ? '…' : ''}</div><small>${excerpt.truncated || excerpt.text.length > 1800 ? 'Excerpt from the current document · Open it to view all content' : 'Content from the current document'}</small></article>`
      : '<div class="drive-preview-empty">This document is empty.</div>';
  };

  const renderNote = (item, api) => {
    const excerpt = clip(item.content || '', 12000);
    return excerpt.value.trim()
      ? `<article class="drive-note-sheet"><div class="drive-note-preview">${escape(api, excerpt.value.slice(0, 1800))}${excerpt.truncated || excerpt.value.length > 1800 ? '…' : ''}</div><small>${excerpt.truncated || excerpt.value.length > 1800 ? 'Excerpt from the current note' : 'Current note content'}</small></article>`
      : '<div class="drive-preview-empty">This note is empty.</div>';
  };

  const renderSpreadsheet = (item, api) => {
    const { sheets, sheet, cells } = selectedSheet(item);
    const rows = Array.from({ length: PREVIEW_ROWS }, (_, row) => `<tr><th scope="row">${row + 1}</th>${Array.from({ length: PREVIEW_COLUMNS }, (_, col) => `<td>${escape(api, String(spreadsheetCell(cells, row, col)).slice(0, 80))}</td>`).join('')}</tr>`).join('');
    const cols = Array.from({ length: PREVIEW_COLUMNS }, (_, col) => `<th scope="col">${columnName(col)}</th>`).join('');
    const populated = Array.from({ length: PREVIEW_ROWS }, (_, row) => Array.from({ length: PREVIEW_COLUMNS }, (_, col) => spreadsheetCell(cells, row, col))).flat().some(value => value !== '' && value != null);
    return `<div class="drive-sheet-preview-head"><strong>${escape(api, sheet?.name || 'Sheet 1')}</strong><small>${shortCount(sheets.length || 1)} sheet${(sheets.length || 1) === 1 ? '' : 's'} · First 5 rows and columns</small></div>${populated ? `<div class="drive-sheet-preview"><table aria-label="First five rows and columns from ${escape(api, sheet?.name || 'Sheet 1')}"><thead><tr><th scope="col" aria-label="Row number"></th>${cols}</tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="drive-preview-empty drive-sheet-empty">The active sheet has no values in its first five rows and columns.</div>'}`;
  };

  const safeRasterDataUrl = value => {
    const source = String(value || '');
    return source.length <= 1400000 && /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(source) ? source : '';
  };
  const safeDrawingSnapshot = (item, limits = {}) => {
    const maxObjects = Math.max(1, Math.min(100, Number(limits.maxObjects) || 100));
    const maxPathPoints = Math.max(1, Math.min(6000, Number(limits.maxPathPoints) || 6000));
    const visible = (Array.isArray(item.layers) ? item.layers : []).filter(layer => layer && typeof layer === 'object' && layer.visible !== false);
    const total = visible.reduce((count, layer) => count + (Array.isArray(layer.objects) ? layer.objects.length : 0), 0);
    const finite = (value, fallback = 0, min = -100000, max = 100000) => {
      const number = Number(value);
      return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
    };
    const layers = [];
    let shown = 0, pointsLeft = maxPathPoints, truncated = total > maxObjects;
    for (const layer of visible) {
      const objects = [];
      for (const source of Array.isArray(layer.objects) ? layer.objects : []) {
        if (shown >= maxObjects) { truncated = true; break; }
        if (!source || typeof source !== 'object') continue;
        const object = { ...source };
        if (!['path', 'rect', 'ellipse', 'diamond', 'triangle', 'pentagon', 'hexagon', 'star', 'line', 'arrow', 'text', 'image'].includes(object.type)) continue;
        for (const key of ['x', 'y', 'w', 'h']) object[key] = finite(object[key]);
        object.rotation = finite(object.rotation, 0, -36000, 36000);
        object.strokeWidth = finite(object.strokeWidth, 2, 0.5, 48);
        object.opacity = finite(object.opacity, 1, 0, 1);
        object.fontSize = finite(object.fontSize, 24, 8, 240);
        object.radius = finite(object.radius, 0, 0, 100000);
        if (object.type === 'path') {
          const points = Array.isArray(object.points) ? object.points : [];
          const kept = points.slice(0, pointsLeft).map(point => ({ x: finite(point?.x), y: finite(point?.y) }));
          if (kept.length < points.length) truncated = true;
          pointsLeft -= kept.length;
          object.points = kept;
          if (!kept.length) continue;
        }
        if (object.type === 'text') object.text = String(object.text || 'Text').slice(0, 2000);
        if (object.type === 'image') {
          const src = safeRasterDataUrl(object.src);
          if (src) object.src = src;
          else { object.type = 'rect'; object.fill = 'none'; object.stroke = '#8791a3'; delete object.src; truncated = true; }
        }
        objects.push(object); shown++;
      }
      layers.push({ ...layer, objects });
      if (shown >= maxObjects) break;
    }
    const canvas = item.canvas && typeof item.canvas === 'object' ? item.canvas : {};
    return {
      drawing: { ...item, canvas: { ...canvas, width: finite(canvas.width, 1000, 100, 10000), height: finite(canvas.height, 700, 100, 10000) }, layers },
      total, shown, truncated
    };
  };
  const slideThumbnail = (slide, index, total, api) => {
    const objects = (Array.isArray(slide.objects) ? slide.objects : []).slice(0, 8).filter(object => object && ['text', 'image'].includes(object.type));
    const objectMarkup = objects.map(object => {
      const x = Math.max(0, Math.min(95, (Number(object.x) || 0) / 10));
      const y = Math.max(0, Math.min(95, (Number(object.y) || 0) / 10));
      const width = Math.max(5, Math.min(100 - x, (Number(object.width) || 400) / 10));
      const height = Math.max(5, Math.min(100 - y, (Number(object.height) || 180) / 10));
      const style = `left:${x}%;top:${y}%;width:${width}%;height:${height}%;z-index:${Math.max(1, Math.min(20, Number(object.z) || 1))};`;
      if (object.type === 'image') {
        const src = safeRasterDataUrl(object.dataUrl);
        return src ? `<img class="drive-slide-object-image" src="${escape(api, src)}" alt="${escape(api, object.alt || 'Slide image')}" loading="lazy" decoding="async" style="${style}">` : `<span class="drive-slide-object-placeholder" aria-label="Linked image omitted from local thumbnail" style="${style}">${api.icon('image')}</span>`;
      }
      const color = /^#[\da-f]{6}$/i.test(String(object.style?.color || '')) ? object.style.color : 'inherit';
      return `<span class="drive-slide-object-text" style="${style}color:${color};">${escape(api, compactText(object.text, 72, 4096))}</span>`;
    }).join('');
    const title = compactText(slide.title || '', 90, 4096) || `Slide ${index + 1}`;
    const body = compactText(slide.body || '', 160, 4096);
    return `<article class="drive-slide-preview-card"><small>SLIDE ${index + 1} <span>OF ${total}</span></small><div class="drive-slide-thumb" role="img" aria-label="Preview of slide ${index + 1}: ${escape(api, title)}"><strong>${escape(api, title)}</strong>${body ? `<p>${escape(api, body)}</p>` : ''}${objectMarkup}</div></article>`;
  };
  const renderPresentation = (item, api) => {
    const slides = Array.isArray(item.slides) ? item.slides.filter(slide => slide && typeof slide === 'object') : [];
    const visible = slides.map((slide, index) => ({ slide, index })).filter(entry => !entry.slide.hidden);
    const sample = (visible.length ? visible : slides.map((slide, index) => ({ slide, index })).slice(0, 1)).slice(0, 3);
    return sample.length
      ? `<div class="drive-slide-preview" aria-label="First ${sample.length} slide previews">${sample.map(entry => slideThumbnail(entry.slide, entry.index, slides.length, api)).join('')}</div>${slides.length > sample.length ? `<small class="drive-preview-caption">Showing ${sample.length} of ${slides.length} slides</small>` : ''}`
      : '<div class="drive-preview-empty">This presentation has no slides.</div>';
  };

  const renderDrawing = (item, api) => {
    try {
      const bounded = safeDrawingSnapshot(item, { maxObjects: 100, maxPathPoints: 6000 });
      const result = api.drawingPreview?.(bounded.drawing, { maxObjects: 100, maxPathPoints: 6000 });
      const markup = typeof result === 'string' ? result : result?.markup;
      if (!markup) return '<div class="drive-preview-state"><strong>Drawing preview unavailable</strong><small>The editable drawing is still available. Open it to inspect the full canvas.</small></div>';
      const truncated = bounded.truncated || result?.truncated;
      const shown = Math.min(bounded.shown, Number(result?.shown ?? bounded.shown));
      const note = truncated ? `<small class="drive-preview-caption">Thumbnail simplified to ${shortCount(shown)} of ${shortCount(bounded.total)} objects.</small>` : '';
      return `<div class="drive-drawing-preview" role="img" aria-label="Drawing thumbnail from the current source canvas">${markup}</div>${note}`;
    } catch {
      return '<div class="drive-preview-state is-warning"><strong>Drawing preview unavailable</strong><small>The source drawing is unchanged. Open it to continue editing.</small></div>';
    }
  };

  const bookmarkHost = item => {
    try { const url = new URL(String(item.url || '')); return ['http:', 'https:'].includes(url.protocol) ? url.host : ''; }
    catch { return ''; }
  };
  const renderBookmark = (item, api) => {
    const host = bookmarkHost(item), description = compactText(item.description || item.notes || '', 260, 12000);
    const urlLabel = String(item.url || '').trim() || 'No URL saved';
    const favicon = safeRasterDataUrl(item.faviconData || item.faviconDataUrl || item.iconData);
    const savedName = item.name && item.title && item.name !== item.title ? `<small>Saved as ${escape(api, item.name)}</small>` : '';
    return `<div class="drive-bookmark-preview">${favicon ? `<img class="drive-bookmark-favicon" src="${escape(api, favicon)}" alt="" loading="lazy" decoding="async">` : `<span class="drive-preview-icon">${api.icon('bookmark')}</span>`}<strong>${escape(api, item.title || item.name || 'Saved link')}</strong>${savedName}${host ? `<small>${escape(api, host)}</small>` : ''}<span class="drive-preview-url">${escape(api, urlLabel)}</span>${description ? `<p>${escape(api, description)}</p>` : '<p>No description saved.</p>'}<small class="drive-preview-local-note">${favicon ? 'Using the locally stored site icon.' : 'NEXUS does not request a remote favicon for this preview.'}</small></div>`;
  };

  const linkedCollectionItems = (item, api) => (Array.isArray(item.itemIds) ? item.itemIds : []).slice(0, 5).map(id => api.getItem?.(id)).filter(Boolean);
  const renderCollection = (item, api) => {
    const links = Array.isArray(item.itemIds) ? item.itemIds : [];
    const linked = linkedCollectionItems(item, api);
    const missing = Math.max(0, links.length - linked.length);
    return `<div class="drive-collection-preview"><span class="drive-preview-icon">${api.icon('collection')}</span>${compactText(item.description || '', 250) ? `<p>${escape(api, compactText(item.description, 250))}</p>` : '<p>No collection description.</p>'}<div class="drive-linked-items"><strong>${shortCount(links.length)} linked item${links.length === 1 ? '' : 's'}</strong>${linked.map(child => `<div><span>${api.icon(api.iconForType(child.type))}</span><span><strong>${escape(api, itemName(child))}</strong>${child.title && child.title !== child.name ? `<small>${escape(api, child.title)}</small>` : ''}<small>${escape(api, typeLabel(child, api))}</small></span></div>`).join('')}${missing ? `<small class="drive-preview-warning">${shortCount(missing)} linked item${missing === 1 ? ' is' : 's are'} unavailable or deleted.</small>` : ''}</div></div>`;
  };

  const renderFolder = (item, api) => {
    const count = api.folderItemCount?.(item.id) ?? 0;
    const children = (api.folderChildren?.(item.id) || []).slice(0, 5);
    return `<div class="drive-folder-preview"><span class="drive-preview-icon">${api.icon('folder')}</span><strong>${shortCount(count)} item${count === 1 ? '' : 's'} in this folder</strong>${children.length ? `<div class="drive-linked-items">${children.map(child => `<div><span>${api.icon(api.iconForType(child.type))}</span><span><strong>${escape(api, itemName(child))}</strong><small>${escape(api, typeLabel(child, api))}</small></span></div>`).join('')}</div>` : '<p>This folder is empty.</p>'}${count > children.length ? `<small class="drive-preview-caption">Showing ${children.length} items. Open the folder to browse all.</small>` : ''}</div>`;
  };

  const renderGeneric = (item, api) => `<div class="drive-preview-state"><span class="drive-preview-state-icon">${api.icon(api.iconForType(item.type))}</span><strong>${escape(api, typeLabel(item, api))}</strong><small>There is no dedicated inline preview for this workspace item yet. Its original record is preserved.</small></div>`;

  const registry = Object.freeze({
    file: Object.freeze({ summary: fileSummary, render: renderFile }),
    document: Object.freeze({ summary: documentSummary, render: renderDocument }),
    spreadsheet: Object.freeze({ summary: spreadsheetSummary, render: renderSpreadsheet }),
    presentation: Object.freeze({ summary: presentationSummary, render: renderPresentation }),
    drawing: Object.freeze({ summary: drawingSummary, render: renderDrawing }),
    note: Object.freeze({ summary: noteSummary, render: renderNote }),
    bookmark: Object.freeze({ summary: bookmarkSummary, render: renderBookmark }),
    collection: Object.freeze({ summary: collectionSummary, render: renderCollection }),
    folder: Object.freeze({ summary: folderSummary, render: renderFolder })
  });

  const summary = (item, api) => {
    try { return (registry[item.type] || {}).summary?.(item, api) || typeLabel(item, api); }
    catch { return typeLabel(item, api); }
  };
  const renderContent = (item, api) => {
    try { return (registry[item.type] || {}).render?.(item, api) || renderGeneric(item, api); }
    catch { return `<div class="drive-preview-state is-warning"><strong>Preview unavailable</strong><small>This stored item could not be safely previewed. Its source has not been changed. Open it in NEXUS or download the original file.</small></div>`; }
  };

  const typeDetails = (item, api) => {
    if (item.type === 'file') {
      const extension = String(item.name || '').match(/\.([a-z\d]{1,12})$/i)?.[1]?.toUpperCase() || 'No extension';
      const preview = api.filePreview?.(item);
      const previewStatus = preview?.kind === 'loading' ? 'Preparing locally' : preview?.kind === 'error' ? 'Unavailable' : preview?.kind === 'unsupported' ? 'Unsupported format' : preview?.kind ? 'Available' : 'Not generated';
      return [field(api, 'Format', item.mime || 'Unknown'), field(api, 'Extension', extension), field(api, 'Size', bytesLabel(api, item.size)), field(api, 'Preview', previewStatus)];
    }
    if (item.type === 'document') {
      const stats = documentStats(item);
      const value = stats.truncated ? `${shortCount(stats.words)} words / ${shortCount(stats.characters)} characters in first 500,000 source characters` : `${shortCount(stats.words)} words / ${shortCount(stats.characters)} characters`;
      return [field(api, 'Content', value, true), field(api, 'Page size', item.pageLayout?.size || 'Letter'), field(api, 'Orientation', item.pageLayout?.orientation || 'Portrait')];
    }
    if (item.type === 'spreadsheet') {
      const { sheets, sheet } = selectedSheet(item);
      return [field(api, 'Sheets', shortCount(sheets.length || 1)), field(api, 'Active sheet', sheet?.name || 'Sheet 1')];
    }
    if (item.type === 'presentation') {
      const slides = Array.isArray(item.slides) ? item.slides.filter(slide => slide && typeof slide === 'object') : [];
      const visible = slides.filter(slide => !slide.hidden).length;
      return [field(api, 'Slides', shortCount(slides.length)), field(api, 'Visible slides', shortCount(visible)), field(api, 'Canvas', `${Number(item.width) || 1280} × ${Number(item.height) || 720}`)];
    }
    if (item.type === 'drawing') {
      const layers = Array.isArray(item.layers) ? item.layers.filter(layer => layer && typeof layer === 'object') : [];
      const objectCount = layers.reduce((count, layer) => count + (Array.isArray(layer.objects) ? layer.objects.length : 0), 0);
      return [field(api, 'Canvas', `${Number(item.canvas?.width) || 1000} × ${Number(item.canvas?.height) || 700}`), field(api, 'Layers', shortCount(layers.length)), field(api, 'Objects', shortCount(objectCount)), field(api, 'Visible layers', shortCount(layers.filter(layer => layer.visible !== false).length))];
    }
    if (item.type === 'note') {
      const extracted = plainText(item.content, DETAIL_SOURCE_LIMIT);
      const words = extracted.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || [];
      return [field(api, 'Content', `${shortCount(words.length)} words / ${shortCount([...extracted.text].length)} characters${extracted.truncated ? ' in preview limit' : ''}`, true)];
    }
    if (item.type === 'bookmark') {
      return [field(api, 'Website', bookmarkHost(item) || 'Invalid or missing web address'), field(api, 'Reading list', item.readingList ? 'Yes' : 'No')];
    }
    if (item.type === 'collection') {
      const links = Array.isArray(item.itemIds) ? item.itemIds : [];
      const available = links.filter(id => { const child = api.getItem?.(id); return child && !child.deletedAt; }).length;
      return [field(api, 'Category', item.category || 'Project space'), field(api, 'Linked items', shortCount(links.length)), field(api, 'Available items', shortCount(available)), field(api, 'Status', item.status || 'Planning')];
    }
    if (item.type === 'folder') return [field(api, 'Items', shortCount(api.folderItemCount?.(item.id) ?? 0))];
    return [];
  };

  const renderDetails = (item, api) => {
    const folderId = folderOf(item), folder = folderId ? api.getItem?.(folderId) : null;
    const location = folderId ? (api.folderPath?.(folderId) || itemName(folder)) : 'My Drive';
    const common = [
      field(api, 'Created', item.createdAt ? api.date(item.createdAt) : 'Unknown'),
      field(api, 'Modified', item.updatedAt ? api.date(item.updatedAt) : 'Unknown'),
      field(api, 'Last opened', item.lastOpenedAt ? api.date(item.lastOpenedAt) : 'Not opened from Drive yet'),
      field(api, 'Location', location, true),
      field(api, 'Starred', api.isStarred?.(item) ? 'Yes' : 'No')
    ];
    const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean).slice(0, 30) : [];
    let extras;
    try { extras = typeDetails(item, api); }
    catch { extras = [field(api, 'Additional details', 'Some saved metadata could not be read.')]; }
    if (tags.length) common.push(`<div class="drive-metadata-wide"><dt>Tags</dt><dd>${tags.map(tag => `<span class="drive-tag">${escape(api, tag)}</span>`).join('')}</dd></div>`);
    return `<dl class="drive-metadata" aria-label="File information">${common.join('')}${extras.join('')}</dl>`;
  };

  const render = (item, api) => {
    if (!item || !api?.escape || !api?.icon) return '<div class="drive-preview-empty">Preview unavailable.</div>';
    const esc = value => escape(api, value);
    const name = esc(itemName(item));
    const type = esc(typeLabel(item, api));
    const summaryText = esc(summary(item, api));
    const actions = item.type === 'folder'
      ? `<button class="button button-small" data-action="drive-duplicate:${esc(item.id)}">${api.icon('files')}<span>Duplicate folder</span></button><button class="button button-small" data-action="drive-rename:${esc(item.id)}">${api.icon('edit')}<span>Rename</span></button><button class="button button-small button-danger" data-action="drive-delete:${esc(item.id)}">${api.icon('trash')}<span>Move to Trash</span></button>`
      : `<button class="button button-small" data-action="drive-duplicate:${esc(item.id)}">${api.icon('files')}<span>Duplicate</span></button>${item.type === 'file' ? '' : `<button class="button button-small" data-action="drive-export:${esc(item.id)}">${api.icon('download')}<span>Export</span></button>`}`;
    const openAction = item.type === 'folder' ? 'drive-enter' : 'drive-open';
    const openLabel = item.type === 'folder' ? 'Open folder' : item.type === 'file' ? 'Open file' : 'Open in NEXUS';
    return `<div class="drive-detail-head"><div><span class="drive-detail-type">${api.icon(api.iconForType(item.type))}<span>${type}</span></span><h2>${name}</h2><p>${summaryText}</p></div><button type="button" class="icon-button" data-action="drive-preview-close" aria-label="Close details">${api.icon('x')}</button></div>${renderContent(item, api)}${renderDetails(item, api)}<div class="drive-detail-actions"><button class="button button-primary" data-action="${openAction}:${esc(item.id)}">${api.icon(item.type === 'folder' ? 'folder' : 'edit')}<span>${openLabel}</span></button><button class="button button-small" data-action="drive-move:${esc(item.id)}">${api.icon('folder')}<span>Move</span></button>${actions}</div>`;
  };

  window.NEXUSDrivePreviews = Object.freeze({ registry, summary, renderContent, renderDetails, render, plainText, compactText, documentStats, spreadsheetCell, safeDrawingSnapshot });
})();
