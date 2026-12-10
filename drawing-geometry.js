/* Small, dependency-free geometry helpers shared by the Drawing Studio and its tests. */
(() => {
  const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };

  const clampZoom = value => Math.round(clamp(value, 10, 300, 100));

  const defaultStrokeForBackground = background => {
    const value = String(background || '').trim().toLowerCase();
    let channels = null;
    const hex = value.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      const digits = hex[1].length === 3 ? [...hex[1]].map(char => char + char).join('') : hex[1];
      channels = [0, 2, 4].map(index => parseInt(digits.slice(index, index + 2), 16));
    } else {
      const rgb = value.match(/^rgba?\(\s*([\d.]+%?)\s*,\s*([\d.]+%?)\s*,\s*([\d.]+%?)/i);
      if (rgb) channels = rgb.slice(1, 4).map(channel => channel.endsWith('%') ? Number(channel.slice(0, -1)) * 2.55 : Number(channel));
    }
    if (!channels || channels.some(channel => !Number.isFinite(channel))) return '#1d2433';
    const luminance = channels.map(channel => {
      const normalized = Math.max(0, Math.min(255, channel)) / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
    const darkLuminance = 0.016, lightLuminance = 0.93;
    const contrast = candidate => (Math.max(luminance, candidate) + 0.05) / (Math.min(luminance, candidate) + 0.05);
    return contrast(lightLuminance) > contrast(darkLuminance) ? '#f5f7ff' : '#1d2433';
  };

  const normalizeCrop = crop => {
    const x = clamp(crop?.x, 0, 0.95, 0);
    const y = clamp(crop?.y, 0, 0.95, 0);
    return {
      x,
      y,
      w: clamp(crop?.w, 0.05, 1 - x, 1 - x),
      h: clamp(crop?.h, 0.05, 1 - y, 1 - y)
    };
  };

  const objectBounds = object => {
    if (object?.type === 'path' && Array.isArray(object.points) && object.points.length) {
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const point of object.points) {
        const x = Number(point.x) || 0, y = Number(point.y) || 0;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x); bottom = Math.max(bottom, y);
      }
      return { x: left, y: top, w: right - left, h: bottom - top };
    }
    const x = Number(object?.x) || 0, y = Number(object?.y) || 0;
    const w = Number(object?.w) || 0, h = Number(object?.h) || 0;
    return { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h) };
  };

  const distanceToSegment = (point, start, end) => {
    const dx = end.x - start.x, dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared)) : 0;
    return Math.hypot(point.x - (start.x + dx * t), point.y - (start.y + dy * t));
  };

  // Returns null when the eraser misses. Otherwise, splits a freehand path into
  // the remaining visible fragments without discarding the rest of the stroke.
  const erasePolyline = (source, start, end, radius) => {
    if (!Array.isArray(source) || !source.length) return null;
    const points = source.filter(point => point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))).map(point => ({ x: Number(point.x), y: Number(point.y) }));
    if (!points.length) return null;
    const a = { x: Number(start?.x) || 0, y: Number(start?.y) || 0 }, b = { x: Number(end?.x) || 0, y: Number(end?.y) || 0 };
    const brush = clamp(radius, 0.5, 500, 1);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const point of points) { left = Math.min(left, point.x); top = Math.min(top, point.y); right = Math.max(right, point.x); bottom = Math.max(bottom, point.y); }
    if (right < Math.min(a.x, b.x) - brush || left > Math.max(a.x, b.x) + brush || bottom < Math.min(a.y, b.y) - brush || top > Math.max(a.y, b.y) + brush) return null;

    const fragments = [];
    let current = [], changed = false;
    const flush = () => { if (current.length) fragments.push(current); current = []; };
    const keepOrCut = point => {
      if (distanceToSegment(point, a, b) <= brush) { changed = true; flush(); return; }
      const previous = current[current.length - 1];
      if (!previous || previous.x !== point.x || previous.y !== point.y) current.push(point);
    };
    keepOrCut(points[0]);
    for (let index = 1; index < points.length; index++) {
      const p = points[index - 1], q = points[index], dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy);
      const segmentLeft = Math.min(p.x, q.x), segmentRight = Math.max(p.x, q.x), segmentTop = Math.min(p.y, q.y), segmentBottom = Math.max(p.y, q.y);
      if (segmentRight < Math.min(a.x, b.x) - brush || segmentLeft > Math.max(a.x, b.x) + brush || segmentBottom < Math.min(a.y, b.y) - brush || segmentTop > Math.max(a.y, b.y) + brush) { keepOrCut(q); continue; }
      const samples = Math.min(12000, Math.max(1, Math.ceil(length / Math.max(1, brush * 0.5))));
      for (let sample = 1; sample <= samples; sample++) {
        const t = sample / samples;
        keepOrCut({ x: p.x + dx * t, y: p.y + dy * t });
      }
    }
    if (!changed) return null;
    flush();
    return fragments;
  };

  const intersects = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;

  const snapAxis = (position, size, max, { enabled = true, guides = true, step = 24, tolerance = 9 } = {}) => {
    if (!enabled) return { position, guide: null };
    const candidates = [];
    if (guides) {
      for (const guide of [0, max / 2, max]) {
        for (const offset of [0, size / 2, size]) candidates.push({ value: guide - offset, guide });
      }
    }
    let nearest = null;
    for (const candidate of candidates) {
      const distance = Math.abs(candidate.value - position);
      if (distance <= tolerance && (!nearest || distance < nearest.distance)) nearest = { ...candidate, distance };
    }
    if (nearest) return { position: nearest.value, guide: nearest.guide };
    const gridPosition = Math.round(position / step) * step;
    return Math.abs(gridPosition - position) <= tolerance ? { position: gridPosition, guide: null } : { position, guide: null };
  };

  const snapObjectPosition = (x, y, width, height, canvasWidth, canvasHeight, options) => {
    const horizontal = snapAxis(x, width, canvasWidth, options);
    const vertical = snapAxis(y, height, canvasHeight, options);
    return { x: horizontal.position, y: vertical.position, guideX: horizontal.guide, guideY: vertical.guide };
  };

  window.NEXUSDrawingGeometry = Object.freeze({ clampZoom, normalizeCrop, objectBounds, intersects, snapAxis, snapObjectPosition, defaultStrokeForBackground, erasePolyline });
})();
