/**
 * OpenF1 API client.
 *  - Manual query building so comparison operators (>=, <, >) survive untouched.
 *  - Concurrency gate + exponential backoff on 429 / 5xx (the public tier is rate limited).
 *  - Two-tier cache: immutable results for historical windows, short TTL for live tails.
 */

export const BASE_URL = 'https://api.openf1.org/v1';

const MAX_CONCURRENT = 3;
const MIN_SPACING_MS = 170; // ≈6 req/s ceiling — the public tier answers 429 above that
const MAX_RETRIES = 4;

let inFlight = 0;
let lastStart = 0;
const waiters = [];
const cache = new Map(); // url -> { at, ttl, promise }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Concurrency gate + minimum spacing. Booting the app fans out a dozen
 * requests at once; without the spacing OpenF1 rate-limits the burst and the
 * first frames of telemetry arrive seconds late.
 */
async function acquire() {
  if (inFlight >= MAX_CONCURRENT) {
    await new Promise((res) => waiters.push(res));
  } else {
    inFlight += 1;
  }
  // Reserve the slot synchronously so concurrent acquirers stagger instead of
  // all reading the same `lastStart` and firing together.
  const now = Date.now();
  const startAt = Math.max(now, lastStart + MIN_SPACING_MS);
  lastStart = startAt;
  if (startAt > now) await sleep(startAt - now);
}

function release() {
  inFlight -= 1;
  const next = waiters.shift();
  if (next) {
    inFlight += 1;
    next();
  }
}

/**
 * Build an OpenF1 query string. Keys may embed an operator, e.g. `'date>='`.
 * Values are encoded; keys are emitted verbatim so `>=` stays readable.
 */
export function buildQuery(params = {}) {
  const parts = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    // A key ending in a comparison operator already carries its own separator:
    // `date>=` must render as `date>=VALUE`, not `date>==VALUE`.
    const suffix = /(>=|<=|>|<)$/.test(key) ? '' : '=';
    parts.push(`${key}${suffix}${encodeURIComponent(value)}`);
  }
  return parts.join('&');
}

export function endpointUrl(endpoint, params) {
  const q = buildQuery(params);
  return `${BASE_URL}/${endpoint}${q ? `?${q}` : ''}`;
}

async function rawFetch(url, signal) {
  await acquire();
  try {
    let delay = 1100;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      let res;
      try {
        res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        if (attempt === MAX_RETRIES) throw new Error(`Network error: ${err.message}`);
        await sleep(delay);
        delay *= 2;
        continue;
      }

      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data) ? data : [];
      }

      // 429 = rate limited, 5xx = upstream hiccup — both are worth retrying.
      if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delay);
        delay *= 2;
        continue;
      }

      if (res.status === 404) return [];
      throw new Error(`OpenF1 ${res.status} — ${endpointOf(url)}`);
    }
    return [];
  } finally {
    release();
  }
}

const endpointOf = (url) => url.replace(BASE_URL + '/', '').split('?')[0];

/**
 * @param {string} endpoint  e.g. 'car_data'
 * @param {object} params    query params (keys may carry operators)
 * @param {object} [opts]    { ttl: ms cache lifetime (0 = no cache, Infinity = forever), signal }
 */
export function api(endpoint, params = {}, opts = {}) {
  const { ttl = Infinity, signal } = opts;
  const url = endpointUrl(endpoint, params);

  if (ttl > 0) {
    const hit = cache.get(url);
    if (hit && (hit.ttl === Infinity || Date.now() - hit.at < hit.ttl)) return hit.promise;
  }

  const promise = rawFetch(url, signal).catch((err) => {
    cache.delete(url);
    throw err;
  });

  if (ttl > 0) cache.set(url, { at: Date.now(), ttl, promise });
  return promise;
}

export function clearApiCache(prefix) {
  if (!prefix) return cache.clear();
  for (const key of [...cache.keys()]) if (key.includes(prefix)) cache.delete(key);
}

export const cacheSize = () => cache.size;

/* ------------------------------------------------------------------ */
/* Typed helpers                                                       */
/* ------------------------------------------------------------------ */

const LIVE_TTL = 2500;

export const getMeetings = (year) => api('meetings', { year });
export const getSessions = (params) => api('sessions', params);
export const getLatestSession = () => api('sessions', { session_key: 'latest' }, { ttl: 30_000 });
export const getDrivers = (session_key) => api('drivers', { session_key });

export const getLaps = (session_key, live) =>
  api('laps', { session_key }, { ttl: live ? LIVE_TTL : Infinity });
export const getStints = (session_key, live) =>
  api('stints', { session_key }, { ttl: live ? LIVE_TTL : Infinity });
export const getPits = (session_key, live) =>
  api('pit', { session_key }, { ttl: live ? LIVE_TTL : Infinity });
export const getPositions = (session_key, live) =>
  api('position', { session_key }, { ttl: live ? LIVE_TTL : Infinity });
export const getRaceControl = (session_key, live) =>
  api('race_control', { session_key }, { ttl: live ? LIVE_TTL : Infinity });
export const getWeather = (session_key, live) =>
  api('weather', { session_key }, { ttl: live ? 10_000 : Infinity });
export const getTeamRadio = (session_key, live) =>
  api('team_radio', { session_key }, { ttl: live ? 8000 : Infinity });
export const getStartingGrid = (session_key) => api('starting_grid', { session_key });
export const getSessionResult = (session_key) => api('session_result', { session_key });
export const getOvertakes = (session_key, live) =>
  api('overtakes', { session_key }, { ttl: live ? LIVE_TTL : Infinity });

/** Windowed queries — `from`/`to` are ISO strings without timezone suffix. */
export const getLocationWindow = (session_key, from, to, opts) =>
  api('location', { session_key, 'date>=': from, 'date<': to }, opts);

export const getCarDataWindow = (session_key, driver_number, from, to, opts) =>
  api('car_data', { session_key, driver_number, 'date>=': from, 'date<': to }, opts);

export const getIntervalsWindow = (session_key, from, to, opts) =>
  api('intervals', { session_key, 'date>=': from, 'date<': to }, opts);
