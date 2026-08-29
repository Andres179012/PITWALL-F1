import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  Activity,
  CloudSun,
  Flag,
  Layers,
  LineChart,
  ListOrdered,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  User,
} from 'lucide-react';

import Header from './components/Header';
import PlaybackBar from './components/PlaybackBar';
import SessionBrowser from './components/SessionBrowser';
import TimingTower from './components/TimingTower';
import TrackMap from './components/TrackMap';
import DriverPanel from './components/panels/DriverPanel';
import LapChartPanel from './components/panels/LapChartPanel';
import RaceControlPanel from './components/panels/RaceControlPanel';
import StrategyPanel from './components/panels/StrategyPanel';
import TeamRadioPanel from './components/panels/TeamRadioPanel';
import TelemetryPanel from './components/panels/TelemetryPanel';
import WeatherPanel from './components/panels/WeatherPanel';
import { Panel, Spinner } from './components/ui';

import { clock, useClock } from './lib/clock';
import { TRACK_STATUS } from './lib/f1';
import { latestAt } from './lib/series';
import { buildTimingRows, deriveTrackStatus, raceProgress } from './lib/timing';
import { useLiveSessionProbe } from './hooks/useCatalog';
import { useSessionData } from './hooks/useSessionData';
import { useTrackOutline } from './hooks/useTrackOutline';
import { useCarTelemetry, useIntervalsTimeline, useLocationTimeline } from './hooks/useTimeline';
import { useAppStore } from './store/useAppStore';

const SIDE_TABS = [
  { value: 'driver', label: 'Piloto', icon: User },
  { value: 'telemetry', label: 'Telemetría', icon: Activity },
  { value: 'control', label: 'Dirección', icon: Flag },
  { value: 'radio', label: 'Radio', icon: Radio },
  { value: 'weather', label: 'Clima', icon: CloudSun },
  { value: 'strategy', label: 'Estrategia', icon: Layers },
  { value: 'laps', label: 'Vueltas', icon: LineChart },
];

export default function App() {
  const {
    year,
    session,
    meeting,
    sessionKey,
    isLive,
    focusedDriver,
    selectedDrivers,
    options,
    sidePanel,
    towerOpen,
  } = useAppStore();
  const setYear = useAppStore((s) => s.setYear);
  const selectSession = useAppStore((s) => s.selectSession);
  const setIsLive = useAppStore((s) => s.setIsLive);
  const setFocusedDriver = useAppStore((s) => s.setFocusedDriver);
  const toggleTelemetryDriver = useAppStore((s) => s.toggleTelemetryDriver);
  const setSidePanel = useAppStore((s) => s.setSidePanel);
  const toggleTower = useAppStore((s) => s.toggleTower);

  const [browserOpen, setBrowserOpen] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);

  const live = useLiveSessionProbe();

  /* ---------------- initial session ---------------- */
  useEffect(() => {
    if (bootstrapped || !live.checked) return;
    setBootstrapped(true);
    if (live.session) {
      selectSession(live.session, { live: live.isLive });
    } else {
      setBrowserOpen(true);
    }
  }, [bootstrapped, live.checked, live.session, live.isLive, selectSession]);

  /* ---------------- session data ---------------- */
  const data = useSessionData(sessionKey, isLive);

  const bounds = useMemo(() => {
    if (!session?.date_start) return null;
    const start = Date.parse(session.date_start);
    const scheduledEnd = session.date_end ? Date.parse(session.date_end) : start + 2 * 3600_000;
    return { start, end: isLive ? Math.max(scheduledEnd, Date.now() + 60_000) : scheduledEnd };
  }, [session, isLive]);

  useEffect(() => {
    if (!bounds) return;
    clock.setRange(bounds.start, bounds.end);
    if (isLive) {
      clock.setLive(true);
    } else {
      clock.setLive(false);
      clock.seek(bounds.start);
      clock.setPlaying(false);
    }
  }, [bounds?.start, bounds?.end, isLive]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Drop the replay playhead where the action starts. `date_start` is the
   * scheduled green light, but cars often only appear on the feed minutes
   * later (and in practice, much later), so we jump to just before the first
   * timed lap. Runs once per session; scrubbing afterwards is never overridden.
   */
  const seeded = useRef(null);
  useEffect(() => {
    if (isLive || !bounds || !sessionKey) return;
    if (seeded.current === sessionKey) return;
    if (!data.rawLaps.length) return;
    let earliest = Infinity;
    for (const laps of data.lapsByDriver.values()) {
      const first = laps.find((l) => l.__t != null);
      if (first && first.__t < earliest) earliest = first.__t;
    }
    seeded.current = sessionKey;
    if (Number.isFinite(earliest)) {
      clock.seek(Math.max(bounds.start, earliest - 60_000));
    }
  }, [isLive, bounds, sessionKey, data.rawLaps, data.lapsByDriver]);

  // Live sessions keep extending; push the right edge forward as time passes.
  useEffect(() => {
    if (!isLive || !bounds) return undefined;
    const id = setInterval(() => clock.setRange(bounds.start, Date.now() + 60_000), 30_000);
    return () => clearInterval(id);
  }, [isLive, bounds]);

  /* ---------------- timelines ---------------- */
  const tCoarse = useClock(2);
  const tUi = useClock(4);
  const rate = clock.rate;

  const locationTimeline = useLocationTimeline({
    sessionKey,
    sessionStart: bounds?.start,
    sessionEnd: bounds?.end,
    t: tCoarse,
    rate,
    isLive,
  });

  const intervals = useIntervalsTimeline({
    sessionKey,
    sessionStart: bounds?.start,
    sessionEnd: bounds?.end,
    t: tCoarse,
    rate,
    isLive,
    enabled: session?.session_type === 'Race',
  });

  const telemetryDrivers = useMemo(
    () => [...new Set([...(selectedDrivers ?? []), focusedDriver].filter((n) => n != null))],
    [selectedDrivers, focusedDriver],
  );

  const carTelemetry = useCarTelemetry({
    sessionKey,
    drivers: telemetryDrivers,
    sessionStart: bounds?.start,
    sessionEnd: bounds?.end,
    t: tCoarse,
    rate,
    isLive,
  });

  const outline = useTrackOutline({ session, lapsByDriver: data.lapsByDriver });

  /* ---------------- derived model ---------------- */
  const rows = useMemo(
    () =>
      buildTimingRows({
        t: tUi,
        data,
        intervals,
        locations: locationTimeline.byDriver,
      }),
    [tUi, data, intervals, locationTimeline.byDriver],
  );

  const status = useMemo(() => deriveTrackStatus(data.raceControl, tUi), [data.raceControl, tUi]);
  const currentWeather = useMemo(() => latestAt(data.weather, tUi), [data.weather, tUi]);
  const isRace = session?.session_type === 'Race';
  const lapInfo = useMemo(
    () => (isRace ? raceProgress(rows, data.totalLaps) : null),
    [isRace, rows, data.totalLaps],
  );
  const focusedRow = useMemo(
    () => rows.find((r) => r.num === focusedDriver) ?? null,
    [rows, focusedDriver],
  );

  /* ---------------- interactions ---------------- */
  const handlePick = useCallback(
    (picked, opts = {}) => {
      selectSession(picked, { live: Boolean(opts.live), meeting: opts.meeting ?? null });
      setBrowserOpen(false);
    },
    [selectSession],
  );

  const goLive = useCallback(() => {
    if (live.session && live.isLive) {
      selectSession(live.session, { live: true });
    } else if (live.session) {
      selectSession(live.session, { live: false });
    } else {
      setBrowserOpen(true);
    }
  }, [live.session, live.isLive, selectSession]);

  const leaveLive = useCallback(() => {
    setIsLive(false);
    clock.setLive(false);
    clock.setPlaying(false);
  }, [setIsLive]);

  const focusDriver = useCallback((n) => setFocusedDriver(n), [setFocusedDriver]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (isLive) leaveLive();
        else clock.toggle();
      } else if (e.code === 'ArrowLeft') clock.nudge(e.shiftKey ? -60_000 : -10_000);
      else if (e.code === 'ArrowRight') clock.nudge(e.shiftKey ? 60_000 : 10_000);
      else if (e.key === 'l' || e.key === 'L') goLive();
      else if (e.key === 's' || e.key === 'S') setBrowserOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLive, leaveLive, goLive]);

  const statusColor = TRACK_STATUS[status.key]?.color;
  const booting = !bootstrapped || (data.loading && !data.drivers.length);

  return (
    <div className="flex h-full flex-col bg-carbon-950">
      <Header
        session={session}
        meeting={meeting}
        status={status}
        isLive={isLive}
        lapInfo={lapInfo}
        weather={currentWeather}
        onOpenBrowser={() => setBrowserOpen(true)}
      />

      <main className="flex min-h-0 flex-1 gap-2 p-2">
        {towerOpen && (
          <div className="hidden w-90 shrink-0 lg:block">
            <Panel
              title="Torre de tiempos"
              icon={ListOrdered}
              dense
              className="h-full"
              actions={
                <span className="font-mono text-[9px] text-carbon-600">
                  {rows.length} pilotos
                </span>
              }
            >
              <TimingTower
                rows={rows}
                bests={data.bests}
                isRace={isRace}
                focusedDriver={focusedDriver}
                selectedDrivers={selectedDrivers}
                onFocus={focusDriver}
                onToggleTelemetry={toggleTelemetryDriver}
              />
            </Panel>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="relative min-h-0 flex-1">
            <TrackMap
              geometry={outline.geometry}
              locations={locationTimeline.byDriver}
              carSeries={carTelemetry.byDriver}
              drivers={data.drivers}
              driversByNumber={data.driversByNumber}
              focusedDriver={focusedDriver}
              selectedDrivers={selectedDrivers}
              onFocusDriver={focusDriver}
              options={options}
              loading={locationTimeline.loading || outline.loading}
              circuitName={
                session ? `${session.circuit_short_name} · ${session.session_name}` : 'PITWALL'
              }
              statusColor={statusColor}
            />
            <button
              type="button"
              onClick={toggleTower}
              title={towerOpen ? 'Ocultar torre' : 'Mostrar torre'}
              className="absolute left-3 bottom-14 hidden h-7 w-7 place-items-center rounded-md border border-carbon-700 bg-carbon-850/90 text-carbon-400 hover:text-white lg:grid"
            >
              {towerOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
            </button>
            {booting && (
              <div className="absolute inset-0 grid place-items-center rounded-xl bg-carbon-950/70 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3">
                  <Spinner size={26} className="text-f1-red" />
                  <p className="text-xs text-carbon-400">Conectando con OpenF1…</p>
                </div>
              </div>
            )}
          </div>

          <PlaybackBar
            session={session}
            raceControl={data.raceControl}
            isLive={isLive}
            onGoLive={goLive}
            onLeaveLive={leaveLive}
          />
        </div>

        <aside className="hidden w-88 shrink-0 xl:flex">
          <Panel
            className="h-full w-full"
            dense
            title={SIDE_TABS.find((tab) => tab.value === sidePanel)?.label}
            actions={
              <div className="flex items-center gap-0.5">
                {SIDE_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    title={tab.label}
                    onClick={() => setSidePanel(tab.value)}
                    className={clsx(
                      'grid h-6 w-6 place-items-center rounded transition-colors',
                      sidePanel === tab.value
                        ? 'bg-carbon-600 text-white'
                        : 'text-carbon-500 hover:bg-carbon-750 hover:text-carbon-200',
                    )}
                  >
                    <tab.icon size={12} />
                  </button>
                ))}
              </div>
            }
          >
            <SidePanelBody
              which={sidePanel}
              data={data}
              rows={rows}
              focusedRow={focusedRow}
              focusedDriver={focusedDriver}
              selectedDrivers={selectedDrivers}
              carSeries={carTelemetry.byDriver}
              session={session}
              onFocusDriver={focusDriver}
            />
          </Panel>
        </aside>
      </main>

      <SessionBrowser
        open={browserOpen}
        onClose={() => setBrowserOpen(false)}
        year={year}
        onYearChange={setYear}
        activeSessionKey={sessionKey}
        onPick={handlePick}
        liveSession={live.session}
        liveIsRunning={live.isLive}
      />

      {data.error && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-f1-red/50 bg-carbon-900 px-4 py-2 text-xs text-f1-red shadow-xl">
          Error al consultar OpenF1: {data.error.message}
        </div>
      )}
    </div>
  );
}

function SidePanelBody({
  which,
  data,
  rows,
  focusedRow,
  focusedDriver,
  selectedDrivers,
  carSeries,
  session,
  onFocusDriver,
}) {
  const padded = 'p-3';
  switch (which) {
    case 'driver':
      return (
        <div className={padded}>
          <DriverPanel row={focusedRow} data={data} bests={data.bests} />
        </div>
      );
    case 'telemetry':
      return (
        <div className={padded}>
          <TelemetryPanel
            carSeries={carSeries}
            driversByNumber={data.driversByNumber}
            selected={selectedDrivers}
            focused={focusedDriver}
          />
        </div>
      );
    case 'control':
      return (
        <RaceControlPanel
          raceControl={data.raceControl}
          session={session}
          driversByNumber={data.driversByNumber}
          onFocusDriver={onFocusDriver}
        />
      );
    case 'radio':
      return (
        <TeamRadioPanel
          teamRadio={data.teamRadio}
          driversByNumber={data.driversByNumber}
          session={session}
          onFocusDriver={onFocusDriver}
        />
      );
    case 'weather':
      return (
        <div className={padded}>
          <WeatherPanel weather={data.weather} session={session} />
        </div>
      );
    case 'strategy':
      return (
        <div className={padded}>
          <StrategyPanel
            rows={rows}
            data={data}
            totalLaps={data.totalLaps}
            focusedDriver={focusedDriver}
            onFocusDriver={onFocusDriver}
          />
        </div>
      );
    case 'laps':
      return (
        <div className={padded}>
          <LapChartPanel
            data={data}
            rows={rows}
            focusedDriver={focusedDriver}
            selectedDrivers={selectedDrivers}
          />
        </div>
      );
    default:
      return null;
  }
}
