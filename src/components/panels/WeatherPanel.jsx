import { useMemo } from 'react';
import { CloudRain, CloudSun } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { latestAt } from '../../lib/series';
import Trace from '../Trace';
import { Empty, Stat } from '../ui';

export default function WeatherPanel({ weather, session }) {
  const t = useClock(1);

  const current = useMemo(() => latestAt(weather, t), [weather, t]);

  const domain = useMemo(() => {
    if (!weather?.length) return [0, 1];
    return [weather[0].__t, Math.max(t, weather[weather.length - 1].__t)];
  }, [weather, t]);

  const channels = useMemo(() => {
    const upto = (weather ?? []).filter((w) => w.__t <= t);
    const pick = (key) => ({ t: upto.map((w) => w.__t), v: upto.map((w) => w[key] ?? 0) });
    return {
      track: pick('track_temperature'),
      air: pick('air_temperature'),
      humidity: pick('humidity'),
      wind: pick('wind_speed'),
      rain: upto,
    };
  }, [weather, t]);

  if (!weather?.length) {
    return <Empty icon={CloudSun} title="Sin datos meteorológicos" hint="Esta sesión no expone datos de clima." />;
  }

  const rainBands = [];
  let open = null;
  for (const w of channels.rain) {
    if (w.rainfall > 0 && !open) open = w.__t;
    if (w.rainfall === 0 && open) {
      rainBands.push({ from: open, to: w.__t, color: '#2f7fdd', opacity: 0.22 });
      open = null;
    }
  }
  if (open) rainBands.push({ from: open, to: domain[1], color: '#2f7fdd', opacity: 0.22 });

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Temp. pista" value={current?.track_temperature ?? '—'} unit="°C" accent="#ff8000" />
        <Stat label="Temp. aire" value={current?.air_temperature ?? '—'} unit="°C" accent="#64c4ff" />
        <Stat label="Humedad" value={current?.humidity ?? '—'} unit="%" accent="#27f4d2" />
        <Stat label="Presión" value={current?.pressure ?? '—'} unit="mbar" />
        <Stat label="Viento" value={current?.wind_speed ?? '—'} unit="m/s" />
        <Stat label="Dirección" value={current?.wind_direction ?? '—'} unit="°" />
      </div>

      {current?.rainfall > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2">
          <CloudRain size={14} className="text-blue-400" />
          <span className="text-[11px] font-semibold text-blue-200">Lluvia en pista</span>
        </div>
      )}

      <Trace
        label="Temperaturas"
        unit="°C"
        domain={domain}
        yDomain={[0, 65]}
        height={90}
        bands={rainBands}
        series={[
          { key: 'track', color: '#ff8000', points: channels.track },
          { key: 'air', color: '#64c4ff', points: channels.air },
        ]}
      />
      <div className="flex gap-3 text-[9px] text-carbon-500">
        <Legend color="#ff8000" label="Pista" />
        <Legend color="#64c4ff" label="Aire" />
        {rainBands.length > 0 && <Legend color="#2f7fdd" label="Lluvia" />}
      </div>

      <Trace
        label="Humedad"
        unit="%"
        domain={domain}
        yDomain={[0, 100]}
        height={56}
        fill
        series={[{ key: 'hum', color: '#27f4d2', points: channels.humidity }]}
      />
      <Trace
        label="Viento"
        unit="m/s"
        domain={domain}
        yDomain={[0, 12]}
        height={50}
        series={[{ key: 'wind', color: '#9aa1b4', points: channels.wind }]}
      />
      <p className="text-[10px] text-carbon-600">
        Datos meteorológicos del circuito {session?.circuit_short_name ?? ''} muestreados cada minuto
        por la FIA.
      </p>
    </div>
  );
}

function Legend({ color, label }) {
  return (
    <span className="flex items-center gap-1">
      <span className="h-1.5 w-3 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
