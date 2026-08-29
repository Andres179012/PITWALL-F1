import clsx from 'clsx';
import { ChevronDown, CloudRain, Droplets, Gauge, Radio, Thermometer, Wind } from 'lucide-react';
import { TRACK_STATUS } from '../lib/f1';
import { formatDateLabel } from '../lib/format';
import { CountryBadge } from './ui';

export default function Header({
  session,
  meeting,
  status,
  isLive,
  lapInfo,
  weather,
  onOpenBrowser,
}) {
  const st = TRACK_STATUS[status?.key] ?? TRACK_STATUS.CLEAR;

  return (
    <header className="flex shrink-0 items-center gap-4 border-b border-carbon-700 bg-carbon-900 px-4 py-2.5">
      <div className="flex items-center gap-2.5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-f1-red shadow-[0_0_18px_rgba(225,6,0,.35)]">
          <span className="font-mono text-sm font-black italic text-white">F1</span>
        </div>
        <div className="leading-none">
          <p className="text-[13px] font-black tracking-[0.22em] text-white">PITWALL</p>
          <p className="mt-0.5 text-[9px] uppercase tracking-[0.18em] text-carbon-500">
            Live Timing &amp; Telemetry
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenBrowser}
        className="group flex min-w-0 items-center gap-2.5 rounded-lg border border-carbon-700 bg-carbon-850 px-3 py-1.5 text-left transition-colors hover:border-carbon-600 hover:bg-carbon-800"
      >
        <CountryBadge code={session?.country_code ?? meeting?.country_code} />
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">
            {session
              ? `${session.circuit_short_name} · ${session.session_name}`
              : 'Seleccionar sesión'}
          </p>
          <p className="truncate text-[10px] text-carbon-500">
            {session
              ? `${meeting?.meeting_name ?? session.location} · ${formatDateLabel(session.date_start)}`
              : 'Explora cualquier Gran Premio desde 2023'}
          </p>
        </div>
        <ChevronDown size={14} className="shrink-0 text-carbon-500 group-hover:text-white" />
      </button>

      <div
        className="flex items-center gap-2 rounded-lg px-3 py-1.5"
        style={{ background: st.bg, border: `1px solid ${st.color}44` }}
      >
        <span
          className={clsx('h-2 w-2 rounded-full', status?.key !== 'CLEAR' && 'animate-live')}
          style={{ background: st.color }}
        />
        <span
          className="text-[10px] font-bold uppercase tracking-[0.14em]"
          style={{ color: st.color }}
        >
          {st.label}
        </span>
      </div>

      {lapInfo?.total ? (
        <div className="flex items-baseline gap-1.5 rounded-lg border border-carbon-700 bg-carbon-850 px-3 py-1.5">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-carbon-500">
            Vuelta
          </span>
          <span className="tabular font-mono text-sm font-bold text-white">
            {lapInfo.current ?? '–'}
          </span>
          <span className="tabular font-mono text-[11px] text-carbon-500">/ {lapInfo.total}</span>
        </div>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        {weather && (
          <div className="hidden items-center gap-3 rounded-lg border border-carbon-700 bg-carbon-850 px-3 py-1.5 lg:flex">
            <WeatherChip icon={Thermometer} value={weather.air_temperature} unit="°C" label="Aire" />
            <WeatherChip icon={Gauge} value={weather.track_temperature} unit="°C" label="Pista" />
            <WeatherChip icon={Droplets} value={weather.humidity} unit="%" label="Hum." />
            <WeatherChip icon={Wind} value={weather.wind_speed} unit="m/s" label="Viento" />
            {weather.rainfall > 0 && <CloudRain size={13} className="text-blue-400" />}
          </div>
        )}

        {isLive && (
          <span className="flex items-center gap-1.5 rounded-lg bg-f1-red px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
            <Radio size={11} className="animate-live" />
            En vivo
          </span>
        )}
      </div>
    </header>
  );
}

function WeatherChip({ icon: Icon, value, unit, label }) {
  return (
    <div className="flex items-center gap-1.5" title={label}>
      <Icon size={12} className="text-carbon-500" />
      <span className="tabular font-mono text-[11px] font-semibold text-carbon-200">
        {value == null ? '—' : value}
        <span className="ml-0.5 text-[9px] text-carbon-500">{unit}</span>
      </span>
    </div>
  );
}
