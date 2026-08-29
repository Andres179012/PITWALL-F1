import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toApiDate } from '../lib/format';

/**
 * Windowed loader for the high-rate endpoints.
 *
 * `location` and `car_data` sample at ~3.7 Hz per car, so a full race is far
 * too large to fetch up front. Instead the session timeline is cut into fixed
 * chunks anchored at `sessionStart`; we keep a sliding buffer around the
 * playhead, prefetch ahead in proportion to playback speed, and drop chunks
 * that fall out of range. Live sessions additionally re-poll the trailing
 * chunk, which is how new data enters the buffer in real time.
 */
export function useChunkLoader({
  key,
  sessionStart,
  sessionEnd,
  chunkMs = 60_000,
  fetchChunk,
  t,
  rate = 1,
  isLive = false,
  enabled = true,
  behind = 1,
  liveRefreshMs = 3000,
  maxAhead = 6,
}) {
  const chunks = useRef(new Map());
  const pending = useRef(new Set());
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const generation = useRef(0);

  // A new session (or a new driver set) invalidates the whole buffer.
  useEffect(() => {
    generation.current += 1;
    chunks.current = new Map();
    pending.current = new Set();
    setVersion((v) => v + 1);
  }, [key]);

  const ahead = useMemo(
    () => Math.max(1, Math.min(maxAhead, 1 + Math.ceil(Math.abs(rate) / 2))),
    [rate, maxAhead],
  );

  const load = useCallback(
    async (id, { force = false } = {}) => {
      if (!enabled || !sessionStart || !fetchChunk) return;
      const tag = `${id}`;
      if (!force && (chunks.current.has(id) || pending.current.has(tag))) return;
      if (pending.current.has(tag)) return;
      pending.current.add(tag);
      const gen = generation.current;
      setLoading(true);
      try {
        const from = sessionStart + id * chunkMs;
        const to = from + chunkMs;
        const isTail = isLive && Date.now() - 9000 < to;
        const rows = await fetchChunk(toApiDate(from), toApiDate(to), { isTail, id });
        if (gen !== generation.current) return;
        chunks.current.set(id, rows ?? []);
        setVersion((v) => v + 1);
      } catch {
        // Leave the chunk unset so the next pass retries it.
      } finally {
        pending.current.delete(tag);
        if (pending.current.size === 0) setLoading(false);
      }
    },
    [enabled, sessionStart, chunkMs, fetchChunk, isLive],
  );

  const currentId = useMemo(() => {
    if (!sessionStart || !Number.isFinite(t)) return null;
    return Math.max(0, Math.floor((t - sessionStart) / chunkMs));
  }, [t, sessionStart, chunkMs]);

  const lastId = useMemo(() => {
    if (!sessionStart || !sessionEnd) return Infinity;
    return Math.floor((sessionEnd - sessionStart) / chunkMs);
  }, [sessionStart, sessionEnd, chunkMs]);

  // Keep the window around the playhead populated, and prune the rest.
  useEffect(() => {
    if (!enabled || currentId == null) return;
    const from = Math.max(0, currentId - behind);
    const to = Math.min(lastId, currentId + ahead);
    for (let id = from; id <= to; id += 1) load(id);

    const keepFrom = from - 2;
    const keepTo = to + 2;
    let pruned = false;
    for (const id of chunks.current.keys()) {
      if (id < keepFrom || id > keepTo) {
        chunks.current.delete(id);
        pruned = true;
      }
    }
    if (pruned) setVersion((v) => v + 1);
  }, [enabled, currentId, ahead, behind, lastId, load]);

  // Live tail: the newest chunk keeps growing, so re-request it on a timer.
  useEffect(() => {
    if (!isLive || !enabled || currentId == null) return undefined;
    const timer = setInterval(() => {
      load(currentId, { force: true });
      load(currentId + 1, { force: true });
    }, liveRefreshMs);
    return () => clearInterval(timer);
  }, [isLive, enabled, currentId, load, liveRefreshMs]);

  const groups = useMemo(() => {
    const ids = [...chunks.current.keys()].sort((a, b) => a - b);
    return ids.map((id) => chunks.current.get(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const coverage = useMemo(() => {
    if (currentId == null) return 0;
    const want = Math.min(lastId, currentId + ahead) - Math.max(0, currentId - behind) + 1;
    let have = 0;
    for (let id = Math.max(0, currentId - behind); id <= Math.min(lastId, currentId + ahead); id += 1) {
      if (chunks.current.has(id)) have += 1;
    }
    return want > 0 ? have / want : 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, currentId, ahead, behind, lastId]);

  const ready = currentId != null && chunks.current.has(currentId);

  return { groups, version, loading, ready, coverage };
}
