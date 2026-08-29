import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Pause, Play, Radio } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { teamColor } from '../../lib/f1';
import { formatTimeOfDay } from '../../lib/format';
import { historyAt } from '../../lib/series';
import { Empty } from '../ui';

export default function TeamRadioPanel({ teamRadio, driversByNumber, session, onFocusDriver }) {
  const t = useClock(1);
  const [playing, setPlaying] = useState(null);
  const audioRef = useRef(null);

  const items = useMemo(() => historyAt(teamRadio, t, 80), [teamRadio, t]);

  const toggle = (item) => {
    const el = audioRef.current;
    if (!el) return;
    if (playing === item.recording_url) {
      el.pause();
      setPlaying(null);
      return;
    }
    el.src = item.recording_url;
    el.play().catch(() => setPlaying(null));
    setPlaying(item.recording_url);
  };

  if (!items.length) {
    return (
      <Empty
        icon={Radio}
        title="Sin radios de equipo"
        hint="Las comunicaciones aparecen aquí a medida que se emiten durante la sesión."
      />
    );
  }

  return (
    <>
      <audio ref={audioRef} onEnded={() => setPlaying(null)} className="hidden" />
      <ul className="flex flex-col">
        {items.map((item, i) => {
          const driver = driversByNumber?.get(item.driver_number);
          const color = teamColor(driver);
          const isPlaying = playing === item.recording_url;
          return (
            <li
              key={`${item.__t}-${i}`}
              className="flex items-center gap-2.5 border-b border-carbon-800 px-3 py-2"
            >
              <button
                type="button"
                onClick={() => toggle(item)}
                className={clsx(
                  'grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-colors',
                  isPlaying
                    ? 'border-transparent bg-f1-red text-white'
                    : 'border-carbon-600 text-carbon-300 hover:border-carbon-500 hover:text-white',
                )}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} className="ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => onFocusDriver?.(item.driver_number)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="h-4 w-1 shrink-0 rounded-full" style={{ background: color }} />
                <span className="font-mono text-xs font-bold text-carbon-100">
                  {driver?.name_acronym ?? item.driver_number}
                </span>
                <span className="truncate text-[10px] text-carbon-500">
                  {driver?.team_name ?? ''}
                </span>
              </button>
              <span className="tabular shrink-0 font-mono text-[9px] text-carbon-500">
                {formatTimeOfDay(item.__t, session?.gmt_offset)}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
