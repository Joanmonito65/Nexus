/* Local archive work stays off the UI thread. ZIP entries use the store method. */
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let i = 0; i < 8; i++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();
const crc32 = data => {
  let value = 0xffffffff;
  for (const byte of data) value = crcTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
};
const sha256 = async data => {
  if (!self.crypto?.subtle) return null;
  const digest = await self.crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
};
const sensitiveArchiveKey = /^(access.?token|refresh.?token|token|password|secret|credential|auth.?key)$/i;
const sanitizeArchiveValue = (value, depth = 0) => {
  if (depth > 64) throw new Error('Workspace data is nested too deeply to export safely.');
  if (Array.isArray(value)) return value.map(item => sanitizeArchiveValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, item] of Object.entries(value)) {
      if (sensitiveArchiveKey.test(key) || key === '__proto__' || key === 'prototype' || key === 'constructor') continue;
      clean[key] = sanitizeArchiveValue(item, depth + 1);
    }
    return clean;
  }
  return value;
};
const concat = chunks => {
  const result = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
};
const makeZip = entries => {
  const localHeaders = [], centralHeaders = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name), data = entry.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true); lv.setUint16(12, 0, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true); local.set(name, 30); local.set(data, 30 + name.length); localHeaders.push(local);
    const central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true); cv.setUint16(14, 0, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true); cv.setUint16(34, 0, true); cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true); cv.setUint32(42, offset, true); central.set(name, 46); centralHeaders.push(central); offset += local.length;
  }
  const centralDirectory = concat(centralHeaders), end = new Uint8Array(22), view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true); view.setUint16(4, 0, true); view.setUint16(6, 0, true); view.setUint16(8, entries.length, true); view.setUint16(10, entries.length, true);
  view.setUint32(12, centralDirectory.length, true); view.setUint32(16, offset, true); view.setUint16(20, 0, true);
  return concat([...localHeaders, centralDirectory, end]);
};
const parseZip = bytes => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = new Map();
  let offset = 0;
  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    if (offset + 30 > bytes.length) throw new Error('Archive is incomplete.');
    if (files.size >= 65535) throw new Error('The archive contains too many entries.');
    const flags = view.getUint16(offset + 6, true), method = view.getUint16(offset + 8, true), expectedCrc = view.getUint32(offset + 14, true), size = view.getUint32(offset + 18, true), compressedSize = view.getUint32(offset + 22, true);
    const nameLength = view.getUint16(offset + 26, true), extraLength = view.getUint16(offset + 28, true);
    if (flags & 0x0009) throw new Error('Encrypted entries and streaming ZIP entries are not supported.');
    if (method !== 0) throw new Error('This archive uses compression not supported by this build.');
    if (compressedSize !== size) throw new Error('The archive has an invalid stored entry size.');
    if (offset + 30 + nameLength + extraLength > bytes.length) throw new Error('Archive entry header is truncated.');
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    const start = offset + 30 + nameLength + extraLength, end = start + size;
    if (end > bytes.length) throw new Error('Archive entry is truncated.');
    if (!name || files.has(name)) throw new Error('The archive contains an empty or duplicate entry name.');
    const content = bytes.slice(start, end);
    if (crc32(content) !== expectedCrc) throw new Error(`Integrity check failed for ${name}.`);
    files.set(name, content); offset = end;
  }
  const eocdMin = Math.max(0, bytes.length - 22 - 65535);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= eocdMin; i--) {
    if (i + 22 <= bytes.length && view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0 || eocd + 22 > bytes.length) throw new Error('Archive directory is missing or incomplete.');
  const commentLength = view.getUint16(eocd + 20, true), disk = view.getUint16(eocd + 4, true), directoryDisk = view.getUint16(eocd + 6, true);
  const diskEntries = view.getUint16(eocd + 8, true), totalEntries = view.getUint16(eocd + 10, true), directorySize = view.getUint32(eocd + 12, true), directoryOffset = view.getUint32(eocd + 16, true);
  if (eocd + 22 + commentLength !== bytes.length || disk !== 0 || directoryDisk !== 0 || diskEntries !== totalEntries || totalEntries !== files.size) throw new Error('Archive directory does not match its entries.');
  if (directoryOffset !== offset || directoryOffset + directorySize !== eocd) throw new Error('Archive directory offsets are invalid.');
  return files;
};
self.onmessage = async event => {
  try {
    const request = event.data;
    if (request.kind === 'export') {
      const sourceWorkspace = request.workspace;
      if (!sourceWorkspace || sourceWorkspace.format !== 'nexus-workspace' || sourceWorkspace.version !== 1 || !Array.isArray(sourceWorkspace.items)) throw new Error('This file is not a supported NEXUS workspace backup.');
      const workspace = sanitizeArchiveValue(sourceWorkspace);
      if (workspace.items.length > 65533) throw new Error('This workspace has too many records for the current portable archive format.');
      const records = new Map();
      for (const item of workspace.items) {
        if (!item || typeof item.id !== 'string' || !item.id || records.has(item.id)) throw new Error('The workspace contains a missing or duplicate record ID.');
        records.set(item.id, item);
      }
      const entries = [], checks = [];
      const fileIds = new Set();
      for (const file of request.fileEntries || []) {
        if (!file || typeof file.id !== 'string' || records.get(file.id)?.type !== 'file' || fileIds.has(file.id)) throw new Error('The workspace contains an invalid or duplicate uploaded file reference.');
        fileIds.add(file.id);
        const data = new Uint8Array(file.buffer), path = `files/${file.id}`;
        records.get(file.id).size = data.length;
        entries.push({ name: path, data });
        checks.push({ id: file.id, path, size: data.length, sha256: await sha256(data) });
      }
      if (workspace.items.some(item => item.type === 'file' && !fileIds.has(item.id))) throw new Error('The workspace backup is missing uploaded file content.');
      const workspaceBytes = encoder.encode(JSON.stringify(workspace));
      entries.unshift({ name: 'workspace.json', data: workspaceBytes });
      const manifest = {
        format: 'nexus-portable-archive', version: 1, createdAt: new Date().toISOString(), edition: 'NEXUS Web',
        itemCount: workspace.items.length, fileCount: checks.length,
        checksums: { 'workspace.json': await sha256(workspaceBytes) }, files: checks,
        security: { authenticationSecretsIncluded: false }
      };
      entries.unshift({ name: 'manifest.json', data: encoder.encode(JSON.stringify(manifest, null, 2)) });
      const archive = makeZip(entries);
      self.postMessage({ ok: true, archive: archive.buffer }, [archive.buffer]);
      return;
    }
    if (request.kind === 'import') {
      const files = parseZip(new Uint8Array(request.buffer));
      const manifestBytes = files.get('manifest.json'), workspaceBytes = files.get('workspace.json');
      if (!manifestBytes || !workspaceBytes) throw new Error('This ZIP does not contain a NEXUS workspace manifest.');
      const manifest = JSON.parse(decoder.decode(manifestBytes));
      if (manifest.format !== 'nexus-portable-archive' || manifest.version !== 1) throw new Error('Unsupported NEXUS archive version.');
      const expectedWorkspaceHash = manifest.checksums?.['workspace.json'];
      if (expectedWorkspaceHash) {
        const actual = await sha256(workspaceBytes);
        if (actual && actual !== expectedWorkspaceHash) throw new Error('Integrity check failed for workspace.json.');
      }
      const workspace = JSON.parse(decoder.decode(workspaceBytes)), fileEntries = [], transfer = [];
      if (workspace.format !== 'nexus-workspace' || workspace.version !== 1 || !Array.isArray(workspace.items)) throw new Error('This file is not a supported NEXUS workspace backup.');
      if (manifest.itemCount !== undefined && manifest.itemCount !== workspace.items.length) throw new Error('The archive record count does not match the workspace data.');
      if (!Array.isArray(manifest.files)) throw new Error('The archive file list is missing or invalid.');
      if (manifest.fileCount !== undefined && manifest.fileCount !== manifest.files.length) throw new Error('The archive file count does not match its manifest.');
      const ids = new Set(), itemById = new Map();
      for (const item of workspace.items) {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || !/^[a-zA-Z0-9_-]{1,160}$/.test(item.id)) throw new Error('The backup contains a record with an invalid ID.');
        if (ids.has(item.id)) throw new Error(`The backup contains duplicate record ID ${item.id}.`);
        ids.add(item.id); itemById.set(item.id, item);
      }
      const fileIds = new Set(), paths = new Set();
      for (const entry of manifest.files) {
        if (!entry || typeof entry.id !== 'string' || typeof entry.path !== 'string' || entry.path !== `files/${entry.id}`) throw new Error('The archive contains an invalid file reference.');
        if (fileIds.has(entry.id) || paths.has(entry.path)) throw new Error('The archive file list contains duplicate references.');
        if (itemById.get(entry.id)?.type !== 'file') throw new Error(`The archive references unknown file ${entry.id}.`);
        fileIds.add(entry.id); paths.add(entry.path);
        const bytes = files.get(entry.path);
        if (!bytes) throw new Error(`Missing file content for ${entry.id}.`);
        if (entry.size !== undefined && entry.size !== bytes.length) throw new Error(`File size check failed for ${entry.path}.`);
        const recordSize = Number(itemById.get(entry.id).size) || 0;
        if (recordSize !== bytes.length) throw new Error(`Stored file size does not match workspace metadata for ${entry.path}.`);
        if (entry.sha256) { const actual = await sha256(bytes); if (actual && actual !== entry.sha256) throw new Error(`SHA-256 check failed for ${entry.path}.`); }
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        fileEntries.push({ id: entry.id, buffer }); transfer.push(buffer);
      }
      const workspaceFileIds = workspace.items.filter(item => item.type === 'file').map(item => item.id);
      if (workspaceFileIds.some(id => !fileIds.has(id))) throw new Error('The archive is missing uploaded file content.');
      for (const name of files.keys()) if (!['manifest.json', 'workspace.json'].includes(name) && !paths.has(name)) throw new Error(`The archive contains unlisted content: ${name}.`);
      self.postMessage({ ok: true, manifest, workspace, fileEntries }, transfer);
      return;
    }
    throw new Error('Unsupported background operation.');
  } catch (error) {
    self.postMessage({ ok: false, error: error?.message || String(error) });
  }
};
