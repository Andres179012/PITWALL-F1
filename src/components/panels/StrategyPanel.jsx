import { useMemo } from 'react';
import clsx from 'clsx';
import { Layers } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { compoundInfo, teamColor } from '../../lib/f1';
import { Empty } from '../ui';

/**
 * Tyre strategy gantt: one lane per driver, one block per stint, width
 * proportional to stint length. Only laps already completed at the playhead are
 * drawn, so scrubbing back genuinely rewinds the strategy picture.
 */
export default function StrategyPanel({ rows, data, totalLaps, focusedDriver, onFocusDriver }) {
  useClock(0.5);

  const maxLap = Math.max(totalLaps || 0, 1);

  const lanes = useMemo(
    () =>
      rows.map((row) => {
        const stints = data.stintsByDriver.get(row.num) ?? [];
        const visible = stints
          .filter((s) => s.lap_start <= (row.currentLapNumber ?? 0))
          .map((s) => {
            const end = Math.min(s.lap_end ?? maxLap, row.currentLapNumber ?? s.lap_start);
            return { ...s, __end: Math.max(end, s.lap_start) };
          });
        return { row, stints: visible };
      }),
    [rows, data, maxLap],
  );

  if (!rows.length) return <Empty icon={Layers} title="Sin datos de estrategia" />;

  return (
    <div className="flex flex-col gap-1">
      <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-[0.14em] text-carbon-500">
        <span>Piloto</span>
        <span>Vuelta {maxLap}</span>
      </div>
      {lanes.map(({ row, stints }) => (
        <button
          key={row.num}
          type="button"
          onClick={() => onFocusDriver(row.num)}
          className={clsx(
            'flex w-full items-center gap-2 rounded px-1 py-1 text-left transition-colors',
            focusedDriver === row.num ? 'bg-carbon-750' : 'hover:bg-carbon-850',
          )}
        >
          <span className="tabular w-4 shrink-0 font-mono text-[10px] text-carbon-500">
            {row.position ?? '–'}
          </span>
          <span
            className="w-9 shrink-0 truncate font-mono text-[11px] font-bold"
            style={{ color: teamColor(row.driver) }}
          >
            {row.driver.name_acronym}
          </span>
          <div className="relative h-4 flex-1 overflow-hidden rounded bg-carbon-800">
            {stints.map((s) => {
              const info = compoundInfo(s.compound);
              const left = ((s.lap_start - 1) / maxLap) * 100;
              const width = ((s.__end - s.lap_start + 1) / maxLap) * 100;
              return (
                <span
                  key={s.stint_number}
                  title={`${info.name} · vueltas ${s.lap_start}–${s.__end}`}
                  className="absolute inset-y-0 flex items-center justify-center border-r border-carbon-900 text-[8px] font-black"
                  style={{
                    left: `${left}%`,
                    width: `${Math.max(width, 1.2)}%`,
                    background: `${info.color}55`,
                    color: info.color,
                  }}
                >
                  {width > 6 ? info.label : ''}
                </span>
              );
            })}
          </div>
          <span className="tabular w-6 shrink-0 text-right font-mono text-[10px] text-carbon-500">
            {row.pitCount}
          </span>
        </button>
      ))}
      <div className="mt-2 flex flex-wrap gap-2 border-t border-carbon-800 pt-2">
        {['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'].map((c) => {
          const info = compoundInfo(c);
          return (
            <span key={c} className="flex items-center gap-1 text-[9px] text-carbon-500">
              <span
                className="grid h-3.5 w-3.5 place-items-center rounded-full text-[7px] font-black"
                style={{ border: `1.5px solid ${info.color}`, color: info.color }}
              >
                {info.label}
              </span>
              {info.name}
            </span>
          );
        })}
        <span className="ml-auto text-[9px] text-carbon-600">última columna = paradas</span>
      </div>
    </div>
  );
}
