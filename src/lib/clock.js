/**
 * The playback clock.
 *
 * Kept deliberately outside React: the track map needs a value every animation
 * frame, and pushing 60 state updates per second through the component tree
 * would stall the timing tower. Components that must animate subscribe here and
 * mutate the DOM directly; everything else reads a throttled React mirror via
 * `useClock(hz)`.
 */

import { useEffect, useRef, useState } from 'react';

/** OpenF1's public feed trails real time by a few seconds; stay behind it. */
export const LIVE_DELAY_MS = 9000;

export const PLAYBACK_RATES = [0.25, 0.5, 1, 2, 4, 8, 16];

class Clock {
  constructor() {
    this.t = Date.now();
    this.min = 0;
    this.max = 0;
    this.rate = 1;
    this.playing = false;
    this.live = false;
    this.atEnd = false;
    this._subs = new Set();
    this._raf = null;
    this._prev = 0;
    this._loop = this._loop.bind(this);
  }

  subscribe(fn) {
    this._subs.add(fn);
    return () => this._subs.delete(fn);
  }

  _emit() {
    for (const fn of this._subs) fn(this.t, this);
  }

  _ensureLoop() {
    if (this._raf == null) {
      this._prev = performance.now();
      this._raf = requestAnimationFrame(this._loop);
    }
  }

  _loop(ts) {
    const dt = ts - this._prev;
    this._prev = ts;

    if (this.live) {
      this.t = Date.now() - LIVE_DELAY_MS;
      this.atEnd = false;
    } else if (this.playing) {
      const next = this.t + dt * this.rate;
      if (this.max && next >= this.max) {
        this.t = this.max;
        this.playing = false;
        this.atEnd = true;
      } else {
        this.t = next;
      }
    }

    this._emit();

    if (this.live || this.playing || this._subs.size) {
      this._raf = requestAnimationFrame(this._loop);
    } else {
      this._raf = null;
    }
  }

  setRange(min, max) {
    this.min = min;
    this.max = max;
    if (this.t < min || this.t > max) this.t = min;
    this._ensureLoop();
    this._emit();
  }

  seek(t) {
    this.t = Math.min(this.max || t, Math.max(this.min || 0, t));
    this.atEnd = false;
    this._ensureLoop();
    this._emit();
  }

  nudge(deltaMs) {
    this.seek(this.t + deltaMs);
  }

  setPlaying(playing) {
    if (playing && this.atEnd) this.t = this.min;
    this.playing = playing;
    this.atEnd = false;
    this._ensureLoop();
    this._emit();
  }

  toggle() {
    this.setPlaying(!this.playing);
  }

  setRate(rate) {
    this.rate = rate;
    this._emit();
  }

  setLive(live) {
    this.live = live;
    if (live) {
      this.t = Date.now() - LIVE_DELAY_MS;
      this.playing = true;
    }
    this._ensureLoop();
    this._emit();
  }

  get progress() {
    if (!this.max || this.max <= this.min) return 0;
    return (this.t - this.min) / (this.max - this.min);
  }
}

export const clock = new Clock();

/**
 * Throttled React mirror of the clock.
 * @param {number} hz update frequency — keep low for text-heavy panels.
 */
export function useClock(hz = 4) {
  const [t, setT] = useState(clock.t);
  const last = useRef(0);
  useEffect(() => {
    const interval = 1000 / hz;
    return clock.subscribe((value) => {
      const now = performance.now();
      if (now - last.current >= interval) {
        last.current = now;
        setT(value);
      }
    });
  }, [hz]);
  return t;
}

/** Transport state (playing / rate / live), mirrored at a human rate. */
export function useTransport() {
  const [state, setState] = useState(() => snapshot());
  useEffect(() => {
    let raf = 0;
    const unsub = clock.subscribe(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setState((prev) => {
          const next = snapshot();
          return prev.playing === next.playing &&
            prev.rate === next.rate &&
            prev.live === next.live &&
            prev.atEnd === next.atEnd &&
            prev.min === next.min &&
            prev.max === next.max &&
            // ~4 Hz is plenty for a seconds counter and a scrub handle.
            Math.floor(prev.t / 250) === Math.floor(next.t / 250)
            ? prev
            : next;
        });
      });
    });
    return () => {
      unsub();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return state;
}

function snapshot() {
  return {
    playing: clock.playing,
    rate: clock.rate,
    live: clock.live,
    atEnd: clock.atEnd,
    progress: clock.progress,
    t: clock.t,
    min: clock.min,
    max: clock.max,
  };
}
