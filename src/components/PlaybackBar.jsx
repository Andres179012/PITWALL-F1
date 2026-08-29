import { useCallback, useMemo, useRef } from 'react';
import clsx from 'clsx';
import {
  ChevronsLeft,
  ChevronsRight,
  Pause,
  Play,
  Radio,
  Rewind,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { clock, PLAYBACK_RATES, useTransport } from '../lib/clock';
import { formatClock, formatTimeOfDay } from '../lib/format';

/**
 * Transport for the session timeline. Markers on the scrub bar come straight
 * from race control, so red flags and safety cars are seekable landmarks.
 */
export default function PlaybackBar({ session, raceControl, isLive, onGoLive, onLeaveLive }) {
  const transport = useTransport();
  const trackRef = useRef(null);
  const dragging = useRef(false);

  const { min, max } = transport;
  const span = Math.max(1, max - min);

  const markers = useMemo(() => {
    if (!raceControl?.length || !min || !max) return [];
    const out = [];
    for (const rc of raceControl) {
      const pct = ((rc.__t - min) / span) * 100;
      if (pct < 0 || pct > 100) continue;
      const flag = String(rc.flag ?? '').toUpperCase();
      if (flag === 'RED') out.push({ pct, color: '#e10600', label: 'Bandera roja', t: rc.__t });
      else if (flag === 'CHEQUERED')
        out.push({ pct, color: '#ffffff', label: 'Bandera a cuadros', t: rc.__t });
      else if (rc.category === 'SafetyCar' && /DEPLOYED/i.test(rc.message ?? ''))
        out.push({ pct, color: '#ffd54a', label: rc.message, t: rc.__t });
    }
    return out;
  }, [raceControl, min, max, span]);

  const seekFromEvent = useCallback(
    (e) => {
      const el = trackRef.current;
      if (!el || !max) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      clock.seek(min + ratio * span);
    },
    [min, max, span],
  );

  const onPointerDown = (e) => {
    if (isLive) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromEvent(e);
  };
  const onPointerMove = (e) => dragging.current && seekFromEvent(e);
  const onPointerUp = (e) => {
    dragging.current = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const elapsed = transport.t - min;
  const pct = Math.max(0, Math.min(100, (elapsed / span) * 100));

  return (
    <div className="flex shrink-0 items-center gap-3 rounded-xl border border-carbon-700 bg-carbon-850 px-3 py-2">
      <div className="flex items-center gap-1">
        <TransportButton
          icon={SkipBack}
          label="Inicio"
          disabled={isLive}
          onClick={() => clock.seek(min)}
        />
        <TransportButton
          icon={ChevronsLeft}
          label="-30 s"
          disabled={isLive}
          onClick={() => clock.nudge(-30_000)}
        />
        <button
          type="button"
          onClick={() => (isLive ? onLeaveLive?.() : clock.toggle())}
          title={transport.playing ? 'Pausar' : 'Reproducir'}
          className="grid h-9 w-9 place-items-center rounded-lg bg-f1-red text-white shadow-[0_2px_10px_rgba(225,6,0,.35)] transition-transform hover:scale-105 active:scale-95"
        >
          {transport.playing ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
        </button>
        <TransportButton
          icon={ChevronsRight}
          label="+30 s"
          disabled={isLive}
          onClick={() => clock.nudge(30_000)}
        />
        <TransportButton
          icon={SkipForward}
          label="Final"
          disabled={isLive}
          onClick={() => clock.seek(max)}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          ref={trackRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={clsx(
            'group relative h-6 select-none',
            isLive ? 'cursor-not-allowed' : 'cursor-pointer',
          )}
        >
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-carbon-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-f1-red/70 to-f1-red"
              style={{ width: `${pct}%` }}
            />
          </div>
          {markers.map((m, i) => (
            <span
              key={`${m.t}-${i}`}
              title={m.label}
              className="absolute top-1/2 h-3 w-[2px] -translate-y-1/2 rounded-full"
              style={{ left: `${m.pct}%`, background: m.color, opacity: 0.85 }}
            />
          ))}
          <span
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-f1-red shadow-md transition-transform group-hover:scale-110"
            style={{ left: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between font-mono text-[10px] text-carbon-500">
          <span className="tabular">
            {formatClock(elapsed)} <span className="text-carbon-600">/ {formatClock(span)}</span>
          </span>
          <span className="tabular text-carbon-300">
            {formatTimeOfDay(transport.t, session?.gmt_offset)}{' '}
            <span className="text-carbon-600">local</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Rewind size={12} className="text-carbon-600" />
        <select
          value={transport.rate}
          disabled={isLive}
          onChange={(e) => clock.setRate(Number(e.target.value))}
          className="rounded-md border border-carbon-700 bg-carbon-900 px-1.5 py-1 font-mono text-[10px] text-carbon-200 outline-none disabled:opacity-40"
        >
          {PLAYBACK_RATES.map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={onGoLive}
        disabled={isLive}
        className={clsx(
          'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors',
          isLive
            ? 'border-f1-red bg-f1-red/15 text-f1-red'
            : 'border-carbon-700 text-carbon-400 hover:border-carbon-600 hover:text-white',
        )}
      >
        <Radio size={11} className={isLive ? 'animate-live' : undefined} />
        Live
      </button>
    </div>
  );
}

function TransportButton({ icon: Icon, label, onClick, disabled }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-7 w-7 place-items-center rounded-md text-carbon-400 transition-colors hover:bg-carbon-750 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
    >
      <Icon size={14} />
    </button>
  );
}
