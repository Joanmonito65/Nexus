/* Validates and safely imports NEXUS's editable drawing format. */
(() => {
  const allowedTypes = new Set(['path', 'rect', 'ellipse', 'line', 'arrow', 'diamond', 'triangle', 'pentagon', 'hexagon', 'star', 'text', 'image']);
  const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };
  const color = (value, fallback) => {
    const text = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(text)) return '#' + [...text.slice(1)].map(part => part + part).join('').toLowerCase();
    return fallback;
  };
  const normalizeCrop = crop => {
    const x = clamp(crop?.x, 0, 0.95, 0), y = clamp(crop?.y, 0, 0.95, 0);
    return { x, y, w: clamp(crop?.w, 0.05, 1 - x, 1 - x), h: clamp(crop?.h, 0.05, 1 - y, 1 - y) };
  };
  const imageData = source => {
    const match = /^data:image\/(png|jpeg|gif|webp);base64,([a-z0-9+/]*={0,2})$/i.exec(String(source || ''));
    if (!match || match[2].length > 12 * 1024 * 1024 || match[2].length % 4 === 1) throw new Error('A drawing image is invalid or exceeds the 9 MB image limit.');
    let bytes;
    try { bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0)); }
    catch { throw new Error('A drawing image contains invalid base64 data.'); }
    const type = match[1].toLowerCase();
    const isPng = type === 'png' && bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
    const isJpeg = type === 'jpeg' && bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const isGif = type === 'gif' && bytes.length >= 6 && String.fromCharCode(...bytes.slice(0, 6)).startsWith('GIF8');
    const isWebp = type === 'webp' && bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    if (!(isPng || isJpeg || isGif || isWebp)) throw new Error('A drawing image does not match its declared PNG, JPEG, GIF, or WEBP format.');
    return String(source);
  };
  const importText = (text, makeId = () => crypto.randomUUID()) => {
    if (typeof text !== 'string' || text.length > 32 * 1024 * 1024) throw new Error('The drawing file is empty or larger than 32 MB.');
    let payload;
    try { payload = JSON.parse(text); }
    catch { throw new Error('This drawing file is not valid JSON.'); }
    if (payload?.format !== 'nexus-drawing' || payload.version !== 1 || !payload.drawing || typeof payload.drawing !== 'object') throw new Error('Choose a version 1 NEXUS editable drawing file.');
    const source = payload.drawing, canvas = source.canvas || {};
    const width = Number(canvas.width), height = Number(canvas.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 200 || width > 4000 || height < 200 || height > 4000) throw new Error('Drawing canvas dimensions must be between 200 and 4000 pixels.');
    if (!Array.isArray(source.layers) || !source.layers.length || source.layers.length > 100) throw new Error('A drawing must contain between 1 and 100 layers.');
    const idMap = new Map(), oldLayerIds = new Set(), layers = [];
    let objectCount = 0, pointCount = 0, imageBytes = 0;
    for (const layer of source.layers) {
      if (!layer || typeof layer !== 'object' || !Array.isArray(layer.objects)) throw new Error('A drawing layer is malformed.');
      const oldLayerId = String(layer.id || '');
      if (oldLayerId && oldLayerIds.has(oldLayerId)) throw new Error('The drawing contains duplicate layer IDs.');
      if (oldLayerId) oldLayerIds.add(oldLayerId);
      const newLayerId = makeId();
      if (oldLayerId) idMap.set(oldLayerId, newLayerId);
      const objects = layer.objects.map(object => {
        objectCount++;
        if (objectCount > 10000 || !object || typeof object !== 'object' || !allowedTypes.has(object.type)) throw new Error('The drawing has too many objects or an unsupported object type.');
        const next = {
          id: makeId(), type: object.type,
          x: clamp(object.x, -8000, 8000, 0), y: clamp(object.y, -8000, 8000, 0),
          w: clamp(object.w, -8000, 8000, 0), h: clamp(object.h, -8000, 8000, 0),
          stroke: color(object.stroke, '#1d2433'),
          fill: object.fill === 'none' ? 'none' : color(object.fill, 'none'),
          strokeWidth: clamp(object.strokeWidth, 0.5, 48, 2),
          opacity: clamp(object.opacity, 0, 1, 1),
          rotation: clamp(object.rotation, -360, 360, 0)
        };
        if (object.type === 'path') {
          if (!Array.isArray(object.points) || object.points.length > 10000) throw new Error('A drawing path has invalid or excessive points.');
          pointCount += object.points.length;
          if (pointCount > 100000) throw new Error('The drawing contains too many path points.');
          next.points = object.points.map(point => {
            if (!point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) throw new Error('A drawing path contains an invalid point.');
            return { x: clamp(point.x, -8000, 8000, 0), y: clamp(point.y, -8000, 8000, 0) };
          });
          next.smoothness = clamp(object.smoothness, 0, 1, 0.25);
        }
        if (object.type === 'text' || object.text != null) next.text = String(object.text || '').slice(0, 8000);
        if (object.type === 'text') {
          next.fontSize = clamp(object.fontSize, 8, 120, 24);
          const font = String(object.fontFamily || 'system-ui');
          next.fontFamily = /^[a-z0-9 ,._-]{1,80}$/i.test(font) ? font : 'system-ui';
          next.align = ['left', 'center', 'right'].includes(object.align) ? object.align : 'left';
          if (object.textLayout === 'box') next.textLayout = 'box';
          next.bold = !!object.bold;
          next.italic = !!object.italic;
          next.underline = !!object.underline;
        }
        if (object.type === 'image') {
          next.src = imageData(object.src);
          next.crop = normalizeCrop(object.crop);
          imageBytes += Math.floor((next.src.length - next.src.indexOf(',') - 1) * 3 / 4);
          if (imageBytes > 24 * 1024 * 1024) throw new Error('The drawing images exceed the 24 MB total import limit.');
        }
        return next;
      });
      layers.push({ id: newLayerId, name: String(layer.name || 'Layer').trim().slice(0, 60) || 'Layer', visible: layer.visible !== false, locked: !!layer.locked, objects });
    }
    const drawing = {
      id: makeId(), type: 'drawing', name: String(source.name || 'Imported drawing').trim().slice(0, 100) || 'Imported drawing',
      canvas: { width, height, background: canvas.background === 'transparent' ? 'transparent' : color(canvas.background, '#ffffff'), grid: canvas.grid !== false },
      layers, activeLayerId: idMap.get(String(source.activeLayerId || '')) || layers[0].id,
      palette: Array.isArray(source.palette) ? source.palette.slice(0, 8).map(value => color(value, '#4c68ed')) : ['#1d2433', '#4c68ed', '#25886b', '#ed9b42', '#c64e53', '#ffffff'],
      tags: Array.isArray(source.tags) ? [...new Set(source.tags.map(tag => String(tag).trim().slice(0, 40)).filter(Boolean))].slice(0, 20) : []
    };
    return drawing;
  };
  window.NEXUSDrawingFormat = Object.freeze({ importText });
})();
