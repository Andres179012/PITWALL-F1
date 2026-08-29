import { useMemo } from 'react';
import clsx from 'clsx';
import { AlertTriangle, Car, Flag, Gavel, MessageSquare, ShieldAlert } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { flagStyle } from '../../lib/f1';
import { formatTimeOfDay } from '../../lib/format';
import { historyAt } from '../../lib/series';
import { Empty } from '../ui';

const CATEGORY_ICON = {
  Flag,
  SafetyCar: ShieldAlert,
  Drs: Car,
  CarEvent: Car,
  Other: MessageSquare,
};

export default function RaceControlPanel({ raceControl, session, driversByNumber, onFocusDriver }) {
  const t = useClock(2);
  const messages = useMemo(() => historyAt(raceControl, t, 150), [raceControl, t]);

  if (!messages.length) {
    return (
      <Empty
        icon={Flag}
        title="Sin mensajes de dirección de carrera"
        hint="Aparecerán aquí banderas, safety cars, sanciones e investigaciones."
      />
    );
  }

  return (
    <ul className="flex flex-col">
      {messages.map((rc, i) => {
        const style = rc.flag ? flagStyle(rc.flag) : null;
        const Icon = CATEGORY_ICON[rc.category] ?? MessageSquare;
        const penalty = /PENALTY|INVESTIGAT|DELETED|WARNING|REPRIMAND/i.test(rc.message ?? '');
        const driver = rc.driver_number ? driversByNumber?.get(rc.driver_number) : null;

        return (
          <li
            key={`${rc.__t}-${i}`}
            className={clsx(
              'slide-in border-b border-carbon-800 px-3 py-2',
              i === 0 && 'bg-carbon-850/60',
            )}
            style={style ? { borderLeft: `3px solid ${style.color}` } : undefined}
          >
            <div className="flex items-center gap-2">
              {penalty ? (
                <Gavel size={11} className="shrink-0 text-f1-amber" />
              ) : rc.category === 'SafetyCar' ? (
                <ShieldAlert size={11} className="shrink-0 text-f1-amber" />
              ) : style ? (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: style.color }}
                />
              ) : (
                <Icon size={11} className="shrink-0 text-carbon-500" />
              )}
              <span className="tabular font-mono text-[9px] text-carbon-500">
                {formatTimeOfDay(rc.__t, session?.gmt_offset)}
              </span>
              {rc.lap_number != null && (
                <span className="rounded bg-carbon-800 px-1 font-mono text-[9px] text-carbon-400">
                  V{rc.lap_number}
                </span>
              )}
              {rc.scope && rc.scope !== 'Track' && (
                <span className="rounded bg-carbon-800 px-1 text-[9px] uppercase tracking-wider text-carbon-500">
                  {rc.scope}
                  {rc.sector != null ? ` ${rc.sector}` : ''}
                </span>
              )}
              {driver && (
                <button
                  type="button"
                  onClick={() => onFocusDriver?.(driver.driver_number)}
                  className="rounded bg-carbon-800 px-1 font-mono text-[9px] font-bold text-carbon-200 hover:bg-carbon-700"
                >
                  {driver.name_acronym}
                </button>
              )}
            </div>
            <p
              className={clsx(
                'mt-1 text-[11px] leading-snug',
                penalty ? 'text-f1-amber' : 'text-carbon-200',
              )}
            >
              {rc.message}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function TrackStatusBanner({ status }) {
  if (!status?.message) return null;
  return (
    <div className="flex items-start gap-2 border-b border-carbon-700 bg-carbon-850 px-3 py-2">
      <AlertTriangle size={12} className="mt-0.5 shrink-0 text-f1-amber" />
      <p className="text-[11px] leading-snug text-carbon-200">{status.message}</p>
    </div>
  );
}
