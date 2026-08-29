import { useEffect, useMemo, useRef, useState } from 'react';
import { getLocationWindow } from '../lib/openf1';
import { toApiDate } from '../lib/format';
import {
  computeBounds,
  loadTrackOutline,
  outlineFromRows,
  saveTrackOutline,
  smoothPath,
} from '../lib/track';

const OUTLINE_VERSION = 2;

/**
 * Derives the circuit outline by replaying one clean lap of positional data.
 *
 * The fastest lap of the session is the best available proxy for the racing
 * line: it is continuous, on-track for its whole length, and starts exactly at
 * the start/finish line — which conveniently gives us the line marker for free.
 * Outlines are cached per circuit, so this runs at most once per track.
 */
export function useTrackOutline({ session, lapsByDriver, enabled = true }) {
  const circuitKey = session?.circuit_key ?? null;
  const sessionKey = session?.session_key ?? null;
  const [state, setState] = useState({ points: null, loading: false, error: null, source: null });
  const attempted = useRef(new Set());

  const reference = useMemo(() => pickReferenceLap(lapsByDriver), [lapsByDriver]);

  useEffect(() => {
    if (!enabled || circuitKey == null) return undefined;

    const cached = loadTrackOutline(circuitKey);
    if (cached?.version === OUTLINE_VERSION) {
      setState({ points: cached.points, loading: false, error: null, source: 'cache' });
      return undefined;
    }
    setState((s) => (s.source === 'cache' ? { ...s, points: null, source: null } : s));
    return undefined;
  }, [circuitKey, enabled]);

  useEffect(() => {
    if (!enabled || !sessionKey || circuitKey == null || !reference) return undefined;
    if (state.points && state.source) return undefined;

    const tag = `${circuitKey}:${reference.driver}:${reference.lapNumber}`;
    if (attempted.current.has(tag)) return undefined;
    attempted.current.add(tag);

    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    const from = reference.start - 800;
    const to = reference.start + reference.duration * 1000 + 800;

    getLocationWindow(sessionKey, toApiDate(from), toApiDate(to))
      .then((rows) => {
        if (!alive) return;
        const mine = rows.filter((r) => r.driver_number === reference.driver);
        const points = outlineFromRows(mine, { tolerance: 24 });
        if (!points) {
          setState({ points: null, loading: false, error: new Error('sin datos'), source: null });
          return;
        }
        saveTrackOutline(circuitKey, { version: OUTLINE_VERSION, points });
        setState({ points, loading: false, error: null, source: 'derived' });
      })
      .catch((error) => alive && setState({ points: null, loading: false, error, source: null }));

    return () => {
      alive = false;
    };
  }, [enabled, sessionKey, circuitKey, reference, state.points, state.source]);

  const geometry = useMemo(() => {
    if (!state.points?.length) return null;
    const bounds = computeBounds(state.points);
    return {
      points: state.points,
      bounds,
      path: smoothPath(state.points, { closed: true, tension: 0.5 }),
      startFinish: state.points[0],
      startAngle: startAngleOf(state.points),
    };
  }, [state.points]);

  return { ...state, geometry };
}

function startAngleOf(points) {
  if (points.length < 6) return 0;
  const a = points[0];
  const b = points[Math.min(4, points.length - 1)];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Fastest complete, non-pit-out lap with a usable timestamp. */
function pickReferenceLap(lapsByDriver) {
  if (!lapsByDriver || lapsByDriver.size === 0) return null;
  let best = null;
  for (const [driver, laps] of lapsByDriver) {
    for (const lap of laps) {
      if (!lap.lap_duration || lap.lap_duration <= 0) continue;
      if (lap.is_pit_out_lap) continue;
      if (lap.__t == null) continue;
      // Guard against safety-car or in-laps skewing the shape.
      if (lap.lap_duration > 300) continue;
      if (!best || lap.lap_duration < best.duration) {
        best = { driver, lapNumber: lap.lap_number, start: lap.__t, duration: lap.lap_duration };
      }
    }
  }
  return best;
}
