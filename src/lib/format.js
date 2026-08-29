/** Time / number formatting helpers shared across the UI. */

export const toMs = (iso) => (iso ? Date.parse(iso) : NaN);

/** OpenF1 filters expect a naive ISO string (no `Z`, no offset). */
export function toApiDate(ms) {
  return new Date(ms).toISOString().replace('Z', '').replace(/\.(\d{3})$/, '.$1000');
}

/** 1:23.456 — the canonical lap-time shape. */
export function formatLapTime(seconds, { dashIfEmpty = true } = {}) {
  if (seconds == null || !Number.isFinite(seconds)) return dashIfEmpty ? '—' : '';
  const sign = seconds < 0 ? '-' : '';
  const s = Math.abs(seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return m > 0
    ? `${sign}${m}:${rest.toFixed(3).padStart(6, '0')}`
    : `${sign}${rest.toFixed(3)}`;
}

/** Sector / delta style: always 3 decimals, no minute part. */
export function formatSector(seconds) {
  return seconds == null || !Number.isFinite(seconds) ? '—' : seconds.toFixed(3);
}

export function formatGap(value, { leader = false } = {}) {
  if (value == null) return leader ? 'LÍDER' : '—';
  if (typeof value === 'string') return value; // "1 LAP", "2 LAPS"
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return leader ? 'LÍDER' : '—';
  return `+${value.toFixed(3)}`;
}

export function formatDelta(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const sign = seconds > 0 ? '+' : seconds < 0 ? '-' : '';
  return `${sign}${Math.abs(seconds).toFixed(3)}`;
}

/** Elapsed wall clock, e.g. 1:04:22 */
export function formatClock(ms, { hours = true } = {}) {
  if (!Number.isFinite(ms)) return '--:--';
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours && h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatTimeOfDay(ms, gmtOffset) {
  if (!Number.isFinite(ms)) return '--:--:--';
  const shifted = ms + offsetToMs(gmtOffset);
  const d = new Date(shifted);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** "02:00:00" (or "-03:00:00") → milliseconds. */
export function offsetToMs(gmtOffset) {
  if (!gmtOffset) return 0;
  const m = /^(-?)(\d{1,2}):(\d{2}):?(\d{2})?$/.exec(gmtOffset.trim());
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  return sign * ((+m[2] * 3600 + +m[3] * 60 + (+m[4] || 0)) * 1000);
}

export function formatDateLabel(iso, locale = 'es-ES') {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelative(ms) {
  const diff = Date.now() - ms;
  if (!Number.isFinite(diff)) return '';
  const s = Math.round(diff / 1000);
  if (s < 60) return `hace ${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;
