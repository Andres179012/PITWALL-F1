import { useMemo } from 'react';
import clsx from 'clsx';
import { Activity, Gauge } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { carChannelRange, sampleCar } from '../../lib/series';
import { drsState, GEAR_LABEL, teamColor } from '../../lib/f1';
import Trace from '../Trace';
import { Bar, Empty } from '../ui';

const WINDOW_MS = 26_000;

export default function TelemetryPanel({ carSeries, driversByNumber, selected, focused }) {
  const t = useClock(14);

  const list = useMemo(() => {
    const set = [...new Set([...(selected ?? []), focused].filter((n) => n != null))];
    return set.slice(0, 4);
  }, [selected, focused]);

  if (!list.length) {
    return (
      <Empty
        icon={Activity}
        title="Sin pilotos seleccionados"
        hint="Pulsa el icono de telemetría en la torre de tiempos, o haz clic en un coche del mapa, para comparar hasta 4 pilotos."
      />
    );
  }

  const domain = [t - WINDOW_MS, t];

  const speedSeries = list.map((num) => ({
    key: num,
    color: teamColor(driversByNumber.get(num)),
    points: carChannelRange(carSeries.get(num), 'speed', domain[0], domain[1]),
  }));

  const primary = list[0];
  const primarySeries = carSeries.get(primary);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2">
        {list.map((num) => (
          <DriverGauges
            key={num}
            driver={driversByNumber.get(num)}
            series={carSeries.get(num)}
            t={t}
            primary={num === focused}
          />
        ))}
      </div>

      <Trace
        label="Velocidad"
        unit="km/h"
        series={speedSeries}
        domain={domain}
        yDomain={[0, 360]}
        height={92}
      />

      {primarySeries && (
        <>
          <Trace
            label={`Acelerador · ${driversByNumber.get(primary)?.name_acronym ?? ''}`}
            unit="%"
            series={[
              {
                key: 'thr',
                color: '#00e676',
                points: carChannelRange(primarySeries, 'throttle', domain[0], domain[1]),
              },
            ]}
            domain={domain}
            yDomain={[0, 100]}
            height={54}
            fill
          />
          <Trace
            label="Freno"
            unit="%"
            series={[
              {
                key: 'brk',
                color: '#ff4d47',
                points: carChannelRange(primarySeries, 'brake', domain[0], domain[1]),
              },
            ]}
            domain={domain}
            yDomain={[0, 100]}
            height={40}
            fill
          />
          <Trace
            label="Marcha"
            series={[
              {
                key: 'gear',
                color: '#64c4ff',
                points: carChannelRange(primarySeries, 'n_gear', domain[0], domain[1]),
              },
            ]}
            domain={domain}
            yDomain={[0, 8]}
            height={44}
            grid={[0.25, 0.5, 0.75]}
          />
          <Trace
            label="RPM"
            series={[
              {
                key: 'rpm',
                color: '#ffb800',
                points: carChannelRange(primarySeries, 'rpm', domain[0], domain[1]),
              },
            ]}
            domain={domain}
            yDomain={[0, 13000]}
            height={48}
          />
        </>
      )}
    </div>
  );
}

function DriverGauges({ driver, series, t, primary }) {
  const color = teamColor(driver);
  const tel = series ? sampleCar(series, t) : null;
  const drs = drsState(tel?.drs);
  const stale = !tel || tel.age > 6000;

  return (
    <div
      className={clsx(
        'rounded-lg border bg-carbon-850 p-2.5 transition-opacity',
        primary ? 'border-carbon-500' : 'border-carbon-700',
        stale && 'opacity-50',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="h-3.5 w-1 rounded-full" style={{ background: color }} />
        <span className="font-mono text-xs font-bold tracking-wide text-white">
          {driver?.name_acronym ?? '—'}
        </span>
        <span className="font-mono text-[10px] text-carbon-500">#{driver?.driver_number}</span>
        <span
          className={clsx(
            'ml-auto rounded px-1.5 py-0.5 text-[9px] font-black tracking-wider transition-colors',
            drs.active
              ? 'bg-green-sector/20 text-green-sector'
              : drs.eligible
                ? 'bg-carbon-700 text-carbon-300'
                : 'bg-carbon-800 text-carbon-600',
          )}
        >
          DRS
        </span>
      </div>

      <div className="mt-2 flex items-end gap-3">
        <div className="flex items-baseline gap-1">
          <span className="tabular font-mono text-[26px] font-bold leading-none text-white">
            {tel?.speed ?? '—'}
          </span>
          <span className="text-[9px] font-semibold text-carbon-500">km/h</span>
        </div>
        <div className="flex flex-col items-center">
          <span className="tabular font-mono text-lg font-bold leading-none text-carbon-100">
            {GEAR_LABEL(tel?.n_gear)}
          </span>
          <span className="text-[8px] uppercase tracking-wider text-carbon-600">marcha</span>
        </div>
        <div className="ml-auto flex-1">
          <div className="mb-1 flex items-center gap-1.5">
            <Gauge size={10} className="text-carbon-600" />
            <span className="tabular font-mono text-[10px] text-carbon-400">
              {tel?.rpm ?? 0} rpm
            </span>
          </div>
          <Bar value={tel?.rpm ?? 0} max={13000} color="#ffb800" height={4} />
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <div>
          <div className="mb-0.5 flex justify-between text-[9px] text-carbon-500">
            <span>Acelerador</span>
            <span className="tabular font-mono">{tel?.throttle ?? 0}%</span>
          </div>
          <Bar value={tel?.throttle ?? 0} color="#00e676" height={5} />
        </div>
        <div>
          <div className="mb-0.5 flex justify-between text-[9px] text-carbon-500">
            <span>Freno</span>
            <span className="tabular font-mono">{tel?.brake ?? 0}%</span>
          </div>
          <Bar value={tel?.brake ?? 0} color="#ff4d47" height={5} />
        </div>
      </div>
    </div>
  );
}
