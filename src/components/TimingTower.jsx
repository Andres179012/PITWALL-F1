import { memo } from 'react';
import clsx from 'clsx';
import { Activity, ChevronsUp, ChevronsDown } from 'lucide-react';
import { compoundInfo, segmentColor, teamColor } from '../lib/f1';
import { formatGap, formatLapTime, formatSector } from '../lib/format';
import { Empty } from './ui';

const PURPLE = '#b14eff';
const GREEN = '#00e676';
const YELLOW = '#ffd54a';

export default function TimingTower({
  rows,
  bests,
  focusedDriver,
  selectedDrivers,
  onFocus,
  onToggleTelemetry,
  isRace,
}) {
  if (!rows.length) {
    return <Empty icon={Activity} title="Sin datos de tiempos" hint="Selecciona una sesión para empezar." />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid shrink-0 grid-cols-[26px_1fr_58px_66px_78px] items-center gap-1 border-b border-carbon-700 bg-carbon-850 px-2 py-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-carbon-500">
        <span>Pos</span>
        <span>Piloto</span>
        <span className="text-right">{isRace ? 'Int' : 'Dif'}</span>
        <span className="text-right">{isRace ? 'Líder' : 'Mejor'}</span>
        <span className="text-right">Última</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.map((row) => (
          <TimingRow
            key={row.num}
            row={row}
            bests={bests}
            isRace={isRace}
            focused={focusedDriver === row.num}
            selected={selectedDrivers.includes(row.num)}
            onFocus={onFocus}
            onToggleTelemetry={onToggleTelemetry}
          />
        ))}
      </div>
    </div>
  );
}

const TimingRow = memo(function TimingRow({
  row,
  bests,
  isRace,
  focused,
  selected,
  onFocus,
  onToggleTelemetry,
}) {
  const color = teamColor(row.driver);
  const tyre = row.compound ? compoundInfo(row.compound) : null;

  const lastIsSessionBest =
    row.lastLap != null && bests?.lap?.value != null && row.lastLap <= bests.lap.value + 1e-6;
  const lastIsPersonalBest =
    row.lastLap != null && row.bestLap != null && row.lastLap <= row.bestLap + 1e-6;
  const lastColor = lastIsSessionBest ? PURPLE : lastIsPersonalBest ? GREEN : '#dfe3ec';

  const primary = isRace
    ? formatGap(row.interval, { leader: row.position === 1 })
    : row.bestLap != null && bests?.lap?.value
      ? row.position === 1
        ? 'LÍDER'
        : `+${(row.bestLap - bests.lap.value).toFixed(3)}`
      : '—';
  // The leader's "gap to leader" is meaningless — the interval column already says LÍDER.
  const secondary = isRace
    ? row.position === 1
      ? '—'
      : formatGap(row.gapToLeader)
    : formatLapTime(row.bestLap);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onFocus(row.num)}
      onKeyDown={(e) => e.key === 'Enter' && onFocus(row.num)}
      className={clsx(
        'group relative border-b border-carbon-800/70 px-2 py-1 outline-none transition-colors',
        'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-carbon-400',
        focused ? 'bg-carbon-750' : 'hover:bg-carbon-850',
        row.offFeed && 'opacity-45',
      )}
    >
      <div
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: color, opacity: focused ? 1 : 0.75 }}
      />

      <div className="grid grid-cols-[26px_1fr_58px_66px_78px] items-center gap-1">
        <div className="flex items-center gap-0.5 pl-1">
          <span className="tabular font-mono text-[13px] font-bold leading-none text-white">
            {row.position ?? '–'}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="tabular w-[22px] shrink-0 rounded-sm text-center font-mono text-[10px] font-bold leading-[15px]"
            style={{ background: `${color}33`, color }}
          >
            {row.num}
          </span>
          <span className="shrink-0 font-mono text-[12px] font-bold tracking-wide text-carbon-100">
            {row.driver.name_acronym}
          </span>
          {tyre && (
            <span
              className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full text-[8px] font-black"
              style={{ border: `1.5px solid ${tyre.color}`, color: tyre.color }}
              title={`${tyre.name} · ${row.tyreAge ?? '?'} vueltas`}
            >
              {tyre.label}
            </span>
          )}
          {row.tyreAge != null && (
            <span className="tabular shrink-0 font-mono text-[9px] text-carbon-500">
              {row.tyreAge}v
            </span>
          )}
          {row.inPit && (
            <span className="shrink-0 rounded bg-f1-amber/20 px-1 text-[8px] font-bold text-f1-amber">
              PIT
            </span>
          )}
          {isRace && row.positionsGained != null && row.positionsGained !== 0 && (
            <span
              className="flex shrink-0 items-center text-[9px] font-bold"
              style={{ color: row.positionsGained > 0 ? GREEN : '#ff6b6b' }}
            >
              {row.positionsGained > 0 ? <ChevronsUp size={10} /> : <ChevronsDown size={10} />}
              {Math.abs(row.positionsGained)}
            </span>
          )}
        </div>

        <span
          className={clsx(
            'tabular text-right font-mono text-[11px] font-semibold',
            row.position === 1 ? 'text-f1-amber' : 'text-carbon-100',
          )}
        >
          {primary}
        </span>
        <span className="tabular text-right font-mono text-[11px] text-carbon-400">{secondary}</span>
        <span
          className="tabular text-right font-mono text-[12px] font-semibold"
          style={{ color: lastColor }}
        >
          {formatLapTime(row.lastLap)}
        </span>
      </div>

      <div className="mt-1 grid grid-cols-[26px_1fr] items-center gap-1">
        <span className="pl-1 text-[8px] font-semibold uppercase tracking-wider text-carbon-600">
          L{row.currentLapNumber ?? '–'}
        </span>
        <MiniSectors lap={row.lastLapRow} bests={bests} personal={row.bestSectors} />
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleTelemetry(row.num);
        }}
        title="Comparar telemetría"
        className={clsx(
          'absolute right-1 top-1 rounded p-0.5 transition-opacity',
          selected
            ? 'text-f1-red opacity-100'
            : 'text-carbon-500 opacity-0 hover:text-white group-hover:opacity-100',
        )}
      >
        <Activity size={11} />
      </button>
    </div>
  );
});

function MiniSectors({ lap, bests, personal }) {
  const sectors = [
    { segs: lap?.segments_sector_1, dur: lap?.duration_sector_1, best: bests?.sectors?.[0]?.value, pb: personal?.[0] },
    { segs: lap?.segments_sector_2, dur: lap?.duration_sector_2, best: bests?.sectors?.[1]?.value, pb: personal?.[1] },
    { segs: lap?.segments_sector_3, dur: lap?.duration_sector_3, best: bests?.sectors?.[2]?.value, pb: personal?.[2] },
  ];

  return (
    <div className="flex items-center gap-1.5">
      {sectors.map((s, i) => {
        const isBest = s.dur != null && s.best != null && s.dur <= s.best + 1e-6;
        const isPb = s.dur != null && s.pb != null && s.dur <= s.pb + 1e-6;
        const tint = isBest ? PURPLE : isPb ? GREEN : s.dur != null ? YELLOW : '#3a3f4d';
        return (
          <div key={i} className="flex flex-1 flex-col gap-[2px]">
            <div className="flex h-[3px] gap-[1px]">
              {(s.segs?.length ? s.segs : [0, 0, 0, 0, 0, 0]).map((code, j) => (
                <span
                  key={j}
                  className="flex-1 rounded-[1px]"
                  style={{ background: s.segs?.length ? segmentColor(code) : '#23262f' }}
                />
              ))}
            </div>
            <span className="tabular text-center font-mono text-[9px] leading-none" style={{ color: tint }}>
              {formatSector(s.dur)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
