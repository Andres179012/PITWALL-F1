/**
 * Circuit geometry.
 *
 * OpenF1 exposes raw positional telemetry (x, y, z in decimetres, origin
 * arbitrary per circuit) but no track outline. We derive one by replaying a
 * single clean lap of one car and treating its trajectory as the racing line,
 * then simplify + smooth it into an SVG path. The result is cached per
 * `circuit_key` in localStorage so a circuit is only ever built once.
 */

const CACHE_KEY = 'pitwall.track.v2';
const CACHE_LIMIT = 40;

/* ------------------------------------------------------------------ */
/* Geometry primitives                                                 */
/* ------------------------------------------------------------------ */

export function computeBounds(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, maxX, minY, maxY, width: maxX - minX || 1, height: maxY - minY || 1 };
}

export function padBounds(bounds, ratio = 0.06) {
  if (!bounds) return null;
  const px = bounds.width * ratio;
  const py = bounds.height * ratio;
  return {
    minX: bounds.minX - px,
    maxX: bounds.maxX + px,
    minY: bounds.minY - py,
    maxY: bounds.maxY + py,
    width: bounds.width + px * 2,
    height: bounds.height + py * 2,
  };
}

/** Ramer–Douglas–Peucker: drop points that add no shape. */
export function simplify(points, tolerance = 22) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];

  while (stack.length) {
    const [first, last] = stack.pop();
    let maxDist = -1;
    let index = -1;
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const dx = bx - ax;
    const dy = by - ay;
    const denom = Math.hypot(dx, dy) || 1;
    for (let i = first + 1; i < last; i += 1) {
      const [px, py] = points[i];
      const dist = Math.abs(dy * px - dx * py + bx * ay - by * ax) / denom;
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (maxDist > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  const out = [];
  for (let i = 0; i < points.length; i += 1) if (keep[i]) out.push(points[i]);
  return out;
}

/** Catmull-Rom → cubic Bézier, so the circuit reads as a smooth ribbon. */
export function smoothPath(points, { closed = true, tension = 0.5 } = {}) {
  const n = points.length;
  if (n < 2) return '';
  if (n < 4) return `M ${points.map((p) => p.join(' ')).join(' L ')}${closed ? ' Z' : ''}`;

  const at = (i) => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension * 2;
    const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension * 2;
    const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension * 2;
    const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension * 2;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return closed ? `${d} Z` : d;
}

export const polylinePath = (points) =>
  points.length ? `M ${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')}` : '';

/**
 * Convert raw location rows of one lap into a normalised outline.
 * Screen space flips Y (telemetry Y grows "north", SVG Y grows down).
 */
export function outlineFromRows(rows, { tolerance = 26 } = {}) {
  const pts = [];
  for (const r of rows) {
    if (r.x == null || r.y == null || (r.x === 0 && r.y === 0)) continue;
    pts.push([r.x, -r.y]);
  }
  if (pts.length < 24) return null;
  return simplify(pts, tolerance);
}

/**
 * Distance from an outline start; used to place the start/finish marker and
 * to orient the direction arrow.
 */
export function segmentAngle(points, index = 0) {
  if (points.length < 2) return 0;
  const a = points[index % points.length];
  const b = points[(index + 1) % points.length];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Nearest outline vertex to a point — used to snap markers onto the ribbon. */
export function nearestIndex(points, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Persistent cache                                                    */
/* ------------------------------------------------------------------ */

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function loadTrackOutline(circuitKey) {
  if (circuitKey == null) return null;
  const entry = readCache()[String(circuitKey)];
  return entry?.points?.length ? entry : null;
}

export function saveTrackOutline(circuitKey, payload) {
  if (circuitKey == null) return;
  try {
    const store = readCache();
    store[String(circuitKey)] = { ...payload, savedAt: Date.now() };
    const keys = Object.keys(store);
    if (keys.length > CACHE_LIMIT) {
      keys
        .sort((a, b) => (store[a].savedAt ?? 0) - (store[b].savedAt ?? 0))
        .slice(0, keys.length - CACHE_LIMIT)
        .forEach((k) => delete store[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(store));
  } catch {
    /* quota or private mode — the outline just rebuilds next time */
  }
}

export function clearTrackCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}
