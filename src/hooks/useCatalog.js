import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLatestSession, getMeetings, getSessions } from '../lib/openf1';

export const FIRST_YEAR = 2023;

export function availableYears() {
  const current = new Date().getFullYear();
  const years = [];
  for (let y = current; y >= FIRST_YEAR; y -= 1) years.push(y);
  return years;
}

/** Meetings (Grands Prix / test events) for a season. */
export function useMeetings(year) {
  const [state, setState] = useState({ data: [], loading: false, error: null });

  useEffect(() => {
    if (!year) return undefined;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    getMeetings(year)
      .then((rows) => {
        if (!alive) return;
        const sorted = [...rows].sort(
          (a, b) => Date.parse(a.date_start) - Date.parse(b.date_start),
        );
        setState({ data: sorted, loading: false, error: null });
      })
      .catch((error) => alive && setState({ data: [], loading: false, error }));
    return () => {
      alive = false;
    };
  }, [year]);

  return state;
}

const SESSION_ORDER = { Practice: 0, Qualifying: 1, Race: 2 };

/** Sessions inside a meeting, in running order. */
export function useSessions(meetingKey) {
  const [state, setState] = useState({ data: [], loading: false, error: null });

  useEffect(() => {
    if (!meetingKey) {
      setState({ data: [], loading: false, error: null });
      return undefined;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    getSessions({ meeting_key: meetingKey })
      .then((rows) => {
        if (!alive) return;
        const sorted = [...rows].sort((a, b) => {
          const byDate = Date.parse(a.date_start) - Date.parse(b.date_start);
          if (byDate !== 0) return byDate;
          return (SESSION_ORDER[a.session_type] ?? 9) - (SESSION_ORDER[b.session_type] ?? 9);
        });
        setState({ data: sorted, loading: false, error: null });
      })
      .catch((error) => alive && setState({ data: [], loading: false, error }));
    return () => {
      alive = false;
    };
  }, [meetingKey]);

  return state;
}

/**
 * Polls OpenF1 for the most recent session and reports whether it is running
 * right now. A session counts as live from 10 min before its scheduled start
 * until 20 min after its scheduled end (F1 sessions routinely overrun).
 */
export function useLiveSessionProbe({ pollMs = 60_000 } = {}) {
  const [session, setSession] = useState(null);
  const [checked, setChecked] = useState(false);
  const timer = useRef(null);

  const check = useCallback(async () => {
    try {
      const rows = await getLatestSession();
      setSession(rows[0] ?? null);
    } catch {
      /* offline / rate limited — try again on the next tick */
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    check();
    timer.current = setInterval(check, pollMs);
    return () => clearInterval(timer.current);
  }, [check, pollMs]);

  const isLive = useMemo(() => {
    if (!session?.date_start) return false;
    const now = Date.now();
    const start = Date.parse(session.date_start) - 10 * 60_000;
    const end = Date.parse(session.date_end ?? session.date_start) + 20 * 60_000;
    return now >= start && now <= end;
  }, [session]);

  return { session, isLive, checked, refresh: check };
}
