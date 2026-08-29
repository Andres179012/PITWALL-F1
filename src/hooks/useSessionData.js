import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getDrivers,
  getLaps,
  getPits,
  getPositions,
  getRaceControl,
  getSessionResult,
  getStartingGrid,
  getStints,
  getTeamRadio,
  getWeather,
} from '../lib/openf1';
import { groupByDriver } from '../lib/series';

const LIVE_POLL_MS = 5000;

/**
 * Everything about a session that is small enough to hold in full: entry list,
 * laps, stints, pit stops, position changes, race control, weather, radio.
 * In live mode the whole set is re-polled every few seconds (the API client's
 * short TTL keeps that cheap).
 */
export function useSessionData(sessionKey, isLive) {
  const [raw, setRaw] = useState(EMPTY);
  const [status, setStatus] = useState({ loading: false, error: null, updatedAt: 0 });
  const reqId = useRef(0);

  const load = useCallback(
    async (background) => {
      if (!sessionKey) {
        setRaw(EMPTY);
        return;
      }
      const id = (reqId.current += 1);
      if (!background) setStatus({ loading: true, error: null, updatedAt: 0 });
      try {
        const [
          drivers,
          laps,
          stints,
          pits,
          positions,
          raceControl,
          weather,
          teamRadio,
          result,
          grid,
        ] = await Promise.all([
          getDrivers(sessionKey),
          getLaps(sessionKey, isLive),
          getStints(sessionKey, isLive),
          getPits(sessionKey, isLive),
          getPositions(sessionKey, isLive),
          getRaceControl(sessionKey, isLive),
          getWeather(sessionKey, isLive),
          getTeamRadio(sessionKey, isLive),
          getSessionResult(sessionKey).catch(() => []),
          getStartingGrid(sessionKey).catch(() => []),
        ]);
        if (id !== reqId.current) return;
        setRaw({ drivers, laps, stints, pits, positions, raceControl, weather, teamRadio, result, grid });
        setStatus({ loading: false, error: null, updatedAt: Date.now() });
      } catch (error) {
        if (id !== reqId.current) return;
        setStatus({ loading: false, error, updatedAt: Date.now() });
      }
    },
    [sessionKey, isLive],
  );

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (!isLive || !sessionKey) return undefined;
    const timer = setInterval(() => load(true), LIVE_POLL_MS);
    return () => clearInterval(timer);
  }, [isLive, sessionKey, load]);

  const derived = useMemo(() => deriveSession(raw), [raw]);

  return { ...derived, ...status, reload: () => load(true) };
}

const EMPTY = {
  drivers: [],
  laps: [],
  stints: [],
  pits: [],
  positions: [],
  raceControl: [],
  weather: [],
  teamRadio: [],
  result: [],
  grid: [],
};

function deriveSession(raw) {
  const drivers = [...raw.drivers].sort((a, b) => a.driver_number - b.driver_number);
  const driversByNumber = new Map(drivers.map((d) => [d.driver_number, d]));

  /* ---- laps: index by driver, repair missing timestamps ---- */
  const lapsByDriver = new Map();
  for (const lap of raw.laps) {
    let arr = lapsByDriver.get(lap.driver_number);
    if (!arr) lapsByDriver.set(lap.driver_number, (arr = []));
    arr.push(lap);
  }
  for (const arr of lapsByDriver.values()) {
    arr.sort((a, b) => a.lap_number - b.lap_number);
    let prevEnd = null;
    for (const lap of arr) {
      const start = lap.date_start ? Date.parse(lap.date_start) : prevEnd;
      lap.__t = Number.isFinite(start) ? start : null;
      lap.__end =
        lap.__t != null && lap.lap_duration != null ? lap.__t + lap.lap_duration * 1000 : null;
      prevEnd = lap.__end ?? lap.__t;
    }
  }

  /* ---- session bests (purple reference) ---- */
  const bests = {
    lap: { value: Infinity, driver: null, lapNumber: null },
    sectors: [
      { value: Infinity, driver: null },
      { value: Infinity, driver: null },
      { value: Infinity, driver: null },
    ],
    speedTrap: { value: -Infinity, driver: null },
  };
  const personalBests = new Map();

  for (const [num, arr] of lapsByDriver) {
    const pb = { lap: Infinity, sectors: [Infinity, Infinity, Infinity], speed: -Infinity };
    for (const lap of arr) {
      if (lap.lap_duration > 0 && !lap.is_pit_out_lap) {
        if (lap.lap_duration < pb.lap) pb.lap = lap.lap_duration;
        if (lap.lap_duration < bests.lap.value) {
          bests.lap = { value: lap.lap_duration, driver: num, lapNumber: lap.lap_number };
        }
      }
      const sectors = [lap.duration_sector_1, lap.duration_sector_2, lap.duration_sector_3];
      sectors.forEach((s, i) => {
        if (s > 0) {
          if (s < pb.sectors[i]) pb.sectors[i] = s;
          if (s < bests.sectors[i].value) bests.sectors[i] = { value: s, driver: num };
        }
      });
      if (lap.st_speed > 0) {
        if (lap.st_speed > pb.speed) pb.speed = lap.st_speed;
        if (lap.st_speed > bests.speedTrap.value) {
          bests.speedTrap = { value: lap.st_speed, driver: num };
        }
      }
    }
    personalBests.set(num, pb);
  }

  /* ---- other per-driver streams ---- */
  const stintsByDriver = new Map();
  for (const stint of raw.stints) {
    let arr = stintsByDriver.get(stint.driver_number);
    if (!arr) stintsByDriver.set(stint.driver_number, (arr = []));
    arr.push(stint);
  }
  for (const arr of stintsByDriver.values()) arr.sort((a, b) => a.stint_number - b.stint_number);

  const pitsByDriver = groupByDriver(raw.pits);
  const positionsByDriver = groupByDriver(raw.positions);

  const raceControl = [...raw.raceControl]
    .map((r) => ({ ...r, __t: Date.parse(r.date) }))
    .sort((a, b) => a.__t - b.__t);

  const weather = [...raw.weather]
    .map((r) => ({ ...r, __t: Date.parse(r.date) }))
    .sort((a, b) => a.__t - b.__t);

  const teamRadio = [...raw.teamRadio]
    .map((r) => ({ ...r, __t: Date.parse(r.date) }))
    .sort((a, b) => a.__t - b.__t);

  const gridByDriver = new Map(raw.grid.map((g) => [g.driver_number, g]));
  const resultByDriver = new Map(raw.result.map((r) => [r.driver_number, r]));

  const totalLaps = Math.max(0, ...raw.laps.map((l) => l.lap_number ?? 0));

  return {
    drivers,
    driversByNumber,
    lapsByDriver,
    stintsByDriver,
    pitsByDriver,
    positionsByDriver,
    raceControl,
    weather,
    teamRadio,
    gridByDriver,
    resultByDriver,
    bests,
    personalBests,
    totalLaps,
    rawLaps: raw.laps,
  };
}
