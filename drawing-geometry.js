/* Small, dependency-free geometry helpers shared by the Drawing Studio and its tests. */
(() => {
  const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };

  const clampZoom = value => Math.round(clamp(value, 10, 300, 100));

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

  window.NEXUSDrawingGeometry = Object.freeze({ clampZoom, normalizeCrop, objectBounds, intersects, snapAxis, snapObjectPosition });
})();
