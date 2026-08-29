/**
 * Column-oriented time series for high-rate channels (location ~3.7 Hz/car,
 * car_data ~3.7 Hz/car). Parallel arrays keep sampling allocation-free, which
 * matters when we resample 20 cars on every animation frame.
 */

const MAX_INTERP_GAP = 2000; // ms — beyond this we hold the last sample instead of inventing motion
export const STALE_AFTER = 4000; // ms without data → the car is treated as off-feed

function sortColumns(series, keys) {
  const n = series.t.length;
  let sorted = true;
  for (let i = 1; i < n; i += 1) {
    if (series.t[i] < series.t[i - 1]) {
      sorted = false;
      break;
    }
  }
  if (!sorted) {
    const order = new Array(n);
    for (let i = 0; i < n; i += 1) order[i] = i;
    order.sort((a, b) => series.t[a] - series.t[b]);
    const t = new Array(n);
    const cols = {};
    for (const k of keys) cols[k] = new Array(n);
    for (let i = 0; i < n; i += 1) {
      const j = order[i];
      t[i] = series.t[j];
      for (const k of keys) cols[k][i] = series[k][j];
    }
    series.t = t;
    for (const k of keys) series[k] = cols[k];
  }
  return dedupe(series, keys);
}

function dedupe(series, keys) {
  const n = series.t.length;
  if (n < 2) return series;
  let w = 1;
  for (let i = 1; i < n; i += 1) {
    if (series.t[i] === series.t[w - 1]) continue;
    series.t[w] = series.t[i];
    for (const k of keys) series[k][w] = series[k][i];
    w += 1;
  }
  if (w !== n) {
    series.t.length = w;
    for (const k of keys) series[k].length = w;
  }
  return series;
}

/** Index of the last sample at or before `t`; -1 when `t` precedes the series. */
export function indexAtOrBefore(times, t) {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0 || t < times[0]) return -1;
  if (t >= times[hi]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/* ------------------------------------------------------------------ */
/* Location                                                            */
/* ------------------------------------------------------------------ */

const LOC_KEYS = ['x', 'y', 'z'];

export function buildLocationSeries(rowGroups) {
  const byDriver = new Map();
  for (const rows of rowGroups) {
    if (!rows) continue;
    for (const r of rows) {
      // OpenF1 emits (0,0) placeholders while a car is not on the timing feed.
      if (r.x == null || r.y == null || (r.x === 0 && r.y === 0)) continue;
      let s = byDriver.get(r.driver_number);
      if (!s) byDriver.set(r.driver_number, (s = { t: [], x: [], y: [], z: [] }));
      s.t.push(Date.parse(r.date));
      s.x.push(r.x);
      s.y.push(r.y);
      s.z.push(r.z ?? 0);
    }
  }
  for (const s of byDriver.values()) sortColumns(s, LOC_KEYS);
  return byDriver;
}

function headingAt(series, i) {
  const a = Math.max(0, i - 2);
  if (a === i) return 0;
  return Math.atan2(series.y[i] - series.y[a], series.x[i] - series.x[a]);
}

/** Interpolated position at `t`, or null when the series has nothing usable. */
export function sampleLocation(series, t) {
  if (!series || series.t.length === 0) return null;
  const i = indexAtOrBefore(series.t, t);
  if (i < 0) return null;
  const age = t - series.t[i];

  if (i === series.t.length - 1) {
    return { x: series.x[i], y: series.y[i], z: series.z[i], age, heading: headingAt(series, i) };
  }

  const t0 = series.t[i];
  const t1 = series.t[i + 1];
  const span = t1 - t0;
  if (span > MAX_INTERP_GAP || span <= 0) {
    return { x: series.x[i], y: series.y[i], z: series.z[i], age, heading: headingAt(series, i) };
  }
  const f = (t - t0) / span;
  return {
    x: series.x[i] + (series.x[i + 1] - series.x[i]) * f,
    y: series.y[i] + (series.y[i + 1] - series.y[i]) * f,
    z: series.z[i] + (series.z[i + 1] - series.z[i]) * f,
    age: 0,
    heading: Math.atan2(series.y[i + 1] - series.y[i], series.x[i + 1] - series.x[i]),
  };
}

/** Points inside [t - windowMs, t], oldest first — used for motion trails. */
export function locationTrail(series, t, windowMs) {
  if (!series || series.t.length === 0) return [];
  const end = indexAtOrBefore(series.t, t);
  if (end < 0) return [];
  const from = t - windowMs;
  const out = [];
  for (let i = end; i >= 0 && series.t[i] >= from; i -= 1) out.push([series.x[i], series.y[i]]);
  out.reverse();
  return out;
}

/* ------------------------------------------------------------------ */
/* Car telemetry                                                       */
/* ------------------------------------------------------------------ */

const CAR_KEYS = ['speed', 'throttle', 'brake', 'rpm', 'n_gear', 'drs'];

export function buildCarSeries(rowGroups) {
  const s = { t: [], speed: [], throttle: [], brake: [], rpm: [], n_gear: [], drs: [] };
  for (const rows of rowGroups) {
    if (!rows) continue;
    for (const r of rows) {
      s.t.push(Date.parse(r.date));
      s.speed.push(r.speed ?? 0);
      s.throttle.push(r.throttle ?? 0);
      s.brake.push(r.brake ?? 0);
      s.rpm.push(r.rpm ?? 0);
      s.n_gear.push(r.n_gear ?? 0);
      s.drs.push(r.drs ?? 0);
    }
  }
  return sortColumns(s, CAR_KEYS);
}

/** Current telemetry at `t`. Continuous channels lerp; discrete channels hold. */
export function sampleCar(series, t) {
  if (!series || series.t.length === 0) return null;
  const i = indexAtOrBefore(series.t, t);
  if (i < 0) return null;
  const base = {
    speed: series.speed[i],
    throttle: series.throttle[i],
    brake: series.brake[i],
    rpm: series.rpm[i],
    n_gear: series.n_gear[i],
    drs: series.drs[i],
    age: t - series.t[i],
  };
  if (i === series.t.length - 1) return base;
  const t0 = series.t[i];
  const span = series.t[i + 1] - t0;
  if (span > MAX_INTERP_GAP || span <= 0) return base;
  const f = (t - t0) / span;
  base.speed = Math.round(series.speed[i] + (series.speed[i + 1] - series.speed[i]) * f);
  base.rpm = Math.round(series.rpm[i] + (series.rpm[i + 1] - series.rpm[i]) * f);
  base.throttle = Math.round(series.throttle[i] + (series.throttle[i + 1] - series.throttle[i]) * f);
  base.age = 0;
  return base;
}

/** Channel slice over [from, to] as `{ t, v }` arrays, for trace charts. */
export function carChannelRange(series, channel, from, to) {
  if (!series || series.t.length === 0) return { t: [], v: [] };
  const start = Math.max(0, indexAtOrBefore(series.t, from));
  const end = indexAtOrBefore(series.t, to);
  if (end < 0) return { t: [], v: [] };
  const t = [];
  const v = [];
  for (let i = start; i <= end; i += 1) {
    t.push(series.t[i]);
    v.push(series[channel][i]);
  }
  return { t, v };
}

/* ------------------------------------------------------------------ */
/* Sparse per-driver event streams (intervals, position, laps…)        */
/* ------------------------------------------------------------------ */

/** Group rows by driver, sorted by date, memoising the parsed timestamp on `__t`. */
export function groupByDriver(rows, dateKey = 'date') {
  const map = new Map();
  for (const r of rows ?? []) {
    if (r.__t == null) r.__t = Date.parse(r[dateKey]);
    let arr = map.get(r.driver_number);
    if (!arr) map.set(r.driver_number, (arr = []));
    arr.push(r);
  }
  for (const arr of map.values()) arr.sort((a, b) => a.__t - b.__t);
  return map;
}

/** Last row at or before `t` (carry-forward semantics). */
export function latestAt(rows, t) {
  if (!rows || rows.length === 0) return null;
  let lo = 0;
  let hi = rows.length - 1;
  if (t < rows[0].__t) return null;
  if (t >= rows[hi].__t) return rows[hi];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid].__t <= t) lo = mid;
    else hi = mid - 1;
  }
  return rows[lo];
}

/** Rows at or before `t`, newest first, capped at `limit`. */
export function historyAt(rows, t, limit = 200) {
  if (!rows || rows.length === 0) return [];
  const out = [];
  for (let i = rows.length - 1; i >= 0 && out.length < limit; i -= 1) {
    if (rows[i].__t <= t) out.push(rows[i]);
  }
  return out;
}
