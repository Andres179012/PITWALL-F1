/**
 * Timing model: turns the raw per-driver streams into the rows a timing tower
 * shows, evaluated at an arbitrary instant `t` so replay and live share code.
 */

import { latestAt } from './series';

const PIT_WINDOW_MS = 32_000;

export function buildTimingRows({ t, data, intervals, locations }) {
  if (!data?.drivers?.length || !Number.isFinite(t)) return [];

  const rows = data.drivers.map((driver) => {
    const num = driver.driver_number;

    const posRow = latestAt(data.positionsByDriver.get(num), t);
    const position = posRow?.position ?? null;

    const laps = data.lapsByDriver.get(num) ?? [];
    let lastCompleted = null;
    let currentLapNumber = null;
    for (const lap of laps) {
      if (lap.__t != null && lap.__t <= t) currentLapNumber = lap.lap_number;
      if (lap.__end != null && lap.__end <= t && lap.lap_duration > 0) lastCompleted = lap;
    }
    if (currentLapNumber == null && laps.length) currentLapNumber = laps[0].lap_number;

    const pb = data.personalBests.get(num);
    const intervalRow = latestAt(intervals?.get(num), t);

    const stint = findStint(data.stintsByDriver.get(num), currentLapNumber);
    const tyreAge =
      stint && currentLapNumber != null
        ? stint.tyre_age_at_start + Math.max(0, currentLapNumber - stint.lap_start)
        : null;

    const pitRows = data.pitsByDriver.get(num) ?? [];
    let pitCount = 0;
    let lastPit = null;
    for (const p of pitRows) {
      if (p.__t <= t) {
        pitCount += 1;
        lastPit = p;
      }
    }

    const loc = locations?.get(num);
    const lastSeen = loc && loc.t.length ? loc.t[loc.t.length - 1] : null;
    const offFeed = lastSeen == null || t - lastSeen > 30_000;

    const result = data.resultByDriver.get(num);
    const retired = Boolean(result?.dnf || result?.dns || result?.dsq);

    return {
      driver,
      num,
      position,
      currentLapNumber,
      lastLap: lastCompleted?.lap_duration ?? null,
      lastLapRow: lastCompleted,
      bestLap: pb && Number.isFinite(pb.lap) ? pb.lap : null,
      bestSectors: pb?.sectors ?? [Infinity, Infinity, Infinity],
      topSpeed: pb && pb.speed > 0 ? pb.speed : null,
      gapToLeader: intervalRow?.gap_to_leader ?? null,
      interval: intervalRow?.interval ?? null,
      compound: stint?.compound ?? null,
      stintNumber: stint?.stint_number ?? null,
      tyreAge,
      pitCount,
      inPit: Boolean(lastPit && t - lastPit.__t < PIT_WINDOW_MS),
      pitDuration: lastPit?.pit_duration ?? null,
      offFeed,
      retired: retired && offFeed,
      gridPosition: data.gridByDriver.get(num)?.position ?? null,
    };
  });

  rows.sort((a, b) => {
    if (a.position == null && b.position == null) return a.num - b.num;
    if (a.position == null) return 1;
    if (b.position == null) return -1;
    return a.position - b.position;
  });

  // Positions gained/lost vs the starting grid — a race-only nicety.
  for (const row of rows) {
    row.positionsGained =
      row.gridPosition != null && row.position != null ? row.gridPosition - row.position : null;
  }

  return rows;
}

function findStint(stints, lapNumber) {
  if (!stints?.length) return null;
  if (lapNumber == null) return stints[stints.length - 1];
  for (let i = stints.length - 1; i >= 0; i -= 1) {
    if (lapNumber >= stints[i].lap_start) return stints[i];
  }
  return stints[0];
}

/* ------------------------------------------------------------------ */
/* Track status                                                        */
/* ------------------------------------------------------------------ */

const SC_RE = /(SAFETY CAR)/i;
const VSC_RE = /VIRTUAL SAFETY CAR/i;
const END_RE = /(ENDING|IN THIS LAP|DEPLOYED IN THE|WILL BE CALLED)/i;

/**
 * Collapses race-control traffic into a single state for the status banner.
 * Safety-car messages and track-scope flags are considered together, newest
 * wins, so a green flag after an SC period clears it.
 */
export function deriveTrackStatus(raceControl, t) {
  if (!raceControl?.length) return { key: 'CLEAR', message: null, at: null };

  let state = { key: 'CLEAR', message: null, at: null };

  for (const rc of raceControl) {
    if (rc.__t > t) break;

    if (rc.category === 'SafetyCar') {
      const msg = rc.message ?? '';
      if (/DEPLOYED/i.test(msg)) {
        state = { key: VSC_RE.test(msg) ? 'VSC' : 'SC', message: msg, at: rc.__t };
      } else if (END_RE.test(msg)) {
        state = { key: 'CLEAR', message: msg, at: rc.__t };
      }
      continue;
    }

    if (rc.flag) {
      const flag = String(rc.flag).toUpperCase();
      const scope = String(rc.scope ?? '').toUpperCase();
      if (flag === 'RED') state = { key: 'RED', message: rc.message, at: rc.__t };
      else if (flag === 'CHEQUERED') state = { key: 'CHEQUERED', message: rc.message, at: rc.__t };
      else if (flag === 'CLEAR' || flag === 'GREEN') {
        // A sector-scope "clear" only lifts that sector, never a track-wide state.
        if (scope !== 'SECTOR' && state.key !== 'SC' && state.key !== 'VSC') {
          state = { key: 'CLEAR', message: rc.message, at: rc.__t };
        }
      } else if (scope === 'TRACK' && flag === 'DOUBLE YELLOW') {
        state = { key: 'DOUBLE_YELLOW', message: rc.message, at: rc.__t };
      } else if (scope === 'TRACK' && flag === 'YELLOW') {
        state = { key: 'YELLOW', message: rc.message, at: rc.__t };
      }
    }
  }

  if (state.key === 'CLEAR' && state.message && SC_RE.test(state.message)) {
    state = { ...state, key: 'CLEAR' };
  }
  return state;
}

/** Active sector yellows at `t`, for the map overlay / feed badges. */
export function activeSectorFlags(raceControl, t, windowMs = 90_000) {
  const active = new Map();
  for (const rc of raceControl ?? []) {
    if (rc.__t > t) break;
    if (String(rc.scope ?? '').toUpperCase() !== 'SECTOR' || rc.sector == null) continue;
    const flag = String(rc.flag ?? '').toUpperCase();
    if (flag === 'CLEAR' || flag === 'GREEN') active.delete(rc.sector);
    else active.set(rc.sector, { flag, at: rc.__t, message: rc.message });
  }
  for (const [sector, info] of active) if (t - info.at > windowMs) active.delete(sector);
  return active;
}

/** Leader lap / total laps for the race header. */
export function raceProgress(rows, totalLaps) {
  const leader = rows.find((r) => r.position === 1) ?? rows[0];
  return { current: leader?.currentLapNumber ?? null, total: totalLaps || null };
}
