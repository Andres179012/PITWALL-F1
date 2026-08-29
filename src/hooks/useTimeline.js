import { useCallback, useMemo } from 'react';
import { getCarDataWindow, getIntervalsWindow, getLocationWindow } from '../lib/openf1';
import { buildCarSeries, buildLocationSeries, groupByDriver } from '../lib/series';
import { useChunkLoader } from './useChunkLoader';

const LIVE_TTL = 2500;
const ttlFor = (isTail) => (isTail ? LIVE_TTL : Infinity);

/** Positional telemetry for every car, as a sliding buffer around the playhead. */
export function useLocationTimeline({ sessionKey, sessionStart, sessionEnd, t, rate, isLive }) {
  const fetchChunk = useCallback(
    (from, to, { isTail }) =>
      sessionKey ? getLocationWindow(sessionKey, from, to, { ttl: ttlFor(isTail) }) : [],
    [sessionKey],
  );

  const { groups, version, loading, ready, coverage } = useChunkLoader({
    key: `loc:${sessionKey}`,
    sessionStart,
    sessionEnd,
    chunkMs: 60_000,
    fetchChunk,
    t,
    rate,
    isLive,
    enabled: Boolean(sessionKey && sessionStart),
  });

  const byDriver = useMemo(() => buildLocationSeries(groups), [groups, version]); // eslint-disable-line react-hooks/exhaustive-deps

  return { byDriver, loading, ready, coverage };
}

/** Gap-to-leader / interval stream. Sparser than location, so wider chunks. */
export function useIntervalsTimeline({ sessionKey, sessionStart, sessionEnd, t, rate, isLive, enabled = true }) {
  const fetchChunk = useCallback(
    (from, to, { isTail }) =>
      sessionKey ? getIntervalsWindow(sessionKey, from, to, { ttl: ttlFor(isTail) }) : [],
    [sessionKey],
  );

  const { groups, version } = useChunkLoader({
    key: `int:${sessionKey}`,
    sessionStart,
    sessionEnd,
    chunkMs: 180_000,
    fetchChunk,
    t,
    rate,
    isLive,
    enabled: enabled && Boolean(sessionKey && sessionStart),
    behind: 1,
    maxAhead: 3,
  });

  return useMemo(() => groupByDriver(groups.flat()), [groups, version]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Full car telemetry for the handful of drivers the user is inspecting. */
export function useCarTelemetry({ sessionKey, drivers, sessionStart, sessionEnd, t, rate, isLive }) {
  const list = useMemo(() => [...new Set(drivers)].filter(Boolean).sort((a, b) => a - b), [drivers]);
  const listKey = list.join(',');

  const fetchChunk = useCallback(
    async (from, to, { isTail }) => {
      if (!sessionKey || list.length === 0) return [];
      const results = await Promise.all(
        list.map((n) =>
          getCarDataWindow(sessionKey, n, from, to, { ttl: ttlFor(isTail) }).catch(() => []),
        ),
      );
      return results.flat();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionKey, listKey],
  );

  const { groups, version, loading } = useChunkLoader({
    key: `car:${sessionKey}:${listKey}`,
    sessionStart,
    sessionEnd,
    chunkMs: 60_000,
    fetchChunk,
    t,
    rate,
    isLive,
    enabled: Boolean(sessionKey && sessionStart && list.length),
    maxAhead: 4,
  });

  const byDriver = useMemo(() => {
    const buckets = new Map();
    for (const rows of groups) {
      for (const r of rows ?? []) {
        let arr = buckets.get(r.driver_number);
        if (!arr) buckets.set(r.driver_number, (arr = []));
        arr.push(r);
      }
    }
    const out = new Map();
    for (const [num, rows] of buckets) out.set(num, buildCarSeries([rows]));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, version]);

  return { byDriver, loading };
}
