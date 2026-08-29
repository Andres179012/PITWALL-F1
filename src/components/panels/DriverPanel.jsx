import { useEffect, useMemo, useState } from 'react';
import { Flag, Timer, User } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { compoundInfo, teamColor } from '../../lib/f1';
import { formatLapTime, formatSector } from '../../lib/format';
import { CountryBadge, Empty, Stat } from '../ui';

export default function DriverPanel({ row, data, bests }) {
  const t = useClock(1);

  const laps = useMemo(
    () =>
      (data.lapsByDriver.get(row?.num) ?? [])
        .filter((l) => l.__end != null && l.__end <= t && l.lap_duration > 0)
        .slice(-12)
        .reverse(),
    [data, row, t],
  );

  if (!row) {
    return (
      <Empty
        icon={User}
        title="Ningún piloto seleccionado"
        hint="Haz clic en un coche del mapa o en una fila de la torre de tiempos."
      />
    );
  }

  const { driver } = row;
  const color = teamColor(driver);
  const stints = data.stintsByDriver.get(row.num) ?? [];
  const pb = data.personalBests.get(row.num);

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex items-center gap-3 rounded-xl border p-3"
        style={{ borderColor: `${color}55`, background: `${color}12` }}
      >
        <DriverAvatar driver={driver} color={color} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="tabular font-mono text-2xl font-black leading-none" style={{ color }}>
              {row.num}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-white">
                {driver.full_name}
              </p>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-carbon-400">
                <CountryBadge code={driver.country_code} size="sm" />
                {driver.team_name}
              </p>
            </div>
          </div>
        </div>
        <div className="ml-auto text-right">
          <p className="text-[9px] uppercase tracking-wider text-carbon-500">Posición</p>
          <p className="tabular font-mono text-2xl font-black leading-none text-white">
            {row.position ?? '–'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Mejor vuelta" value={formatLapTime(row.bestLap)} accent="#b14eff" />
        <Stat label="Última vuelta" value={formatLapTime(row.lastLap)} />
        <Stat label="Vel. punta" value={row.topSpeed ?? '—'} unit="km/h" accent="#ffb800" />
        <Stat label="Paradas" value={row.pitCount} />
        <Stat
          label="Neumático"
          value={row.compound ? compoundInfo(row.compound).name : '—'}
          accent={row.compound ? compoundInfo(row.compound).color : undefined}
        />
        <Stat label="Vida neumático" value={row.tyreAge ?? '—'} unit="vueltas" />
      </div>

      <div>
        <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-carbon-500">
          Mejores sectores personales
        </p>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => {
            const value = pb?.sectors?.[i];
            const isBest =
              Number.isFinite(value) && bests?.sectors?.[i]?.value >= value - 1e-6;
            return (
              <div
                key={i}
                className="rounded-lg border border-carbon-700 bg-carbon-850 px-2 py-1.5 text-center"
              >
                <p className="text-[9px] uppercase tracking-wider text-carbon-500">S{i + 1}</p>
                <p
                  className="tabular font-mono text-sm font-semibold"
                  style={{ color: isBest ? '#b14eff' : '#dfe3ec' }}
                >
                  {Number.isFinite(value) ? formatSector(value) : '—'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {stints.length > 0 && (
        <div>
          <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-carbon-500">
            Stints
          </p>
          <div className="flex flex-col gap-1">
            {stints.map((s) => {
              const info = compoundInfo(s.compound);
              return (
                <div
                  key={s.stint_number}
                  className="flex items-center gap-2 rounded-lg border border-carbon-700 bg-carbon-850 px-2 py-1.5"
                >
                  <span
                    className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-black"
                    style={{ border: `1.5px solid ${info.color}`, color: info.color }}
                  >
                    {info.label}
                  </span>
                  <span className="tabular font-mono text-[11px] text-carbon-200">
                    V{s.lap_start}–{s.lap_end ?? '…'}
                  </span>
                  <span className="ml-auto font-mono text-[10px] text-carbon-500">
                    inicio {s.tyre_age_at_start} v
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-carbon-500">
          <Timer size={10} /> Últimas vueltas
        </p>
        <div className="overflow-hidden rounded-lg border border-carbon-700">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="bg-carbon-850 text-[9px] uppercase tracking-wider text-carbon-500">
                <th className="px-2 py-1 text-left font-semibold">V</th>
                <th className="px-2 py-1 text-right font-semibold">Tiempo</th>
                <th className="px-2 py-1 text-right font-semibold">S1</th>
                <th className="px-2 py-1 text-right font-semibold">S2</th>
                <th className="px-2 py-1 text-right font-semibold">S3</th>
                <th className="px-2 py-1 text-right font-semibold">Vmáx</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-carbon-800">
              {laps.map((lap) => {
                const best = row.bestLap != null && lap.lap_duration <= row.bestLap + 1e-6;
                const sessionBest =
                  bests?.lap?.value != null && lap.lap_duration <= bests.lap.value + 1e-6;
                return (
                  <tr key={lap.lap_number} className="bg-carbon-900">
                    <td className="tabular px-2 py-1 font-mono text-carbon-500">
                      {lap.lap_number}
                    </td>
                    <td
                      className="tabular px-2 py-1 text-right font-mono font-semibold"
                      style={{
                        color: sessionBest ? '#b14eff' : best ? '#00e676' : '#dfe3ec',
                      }}
                    >
                      {formatLapTime(lap.lap_duration)}
                    </td>
                    <td className="tabular px-2 py-1 text-right font-mono text-carbon-400">
                      {formatSector(lap.duration_sector_1)}
                    </td>
                    <td className="tabular px-2 py-1 text-right font-mono text-carbon-400">
                      {formatSector(lap.duration_sector_2)}
                    </td>
                    <td className="tabular px-2 py-1 text-right font-mono text-carbon-400">
                      {formatSector(lap.duration_sector_3)}
                    </td>
                    <td className="tabular px-2 py-1 text-right font-mono text-carbon-500">
                      {lap.st_speed ?? '—'}
                    </td>
                  </tr>
                );
              })}
              {laps.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-3 text-center text-[10px] text-carbon-600">
                    <Flag size={11} className="mr-1 inline" /> sin vueltas completadas todavía
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * Headshot with a graceful fallback. OpenF1 hands out F1's generic
 * `d_driver_fallback_image.png` for drivers without a portrait, which renders
 * as an empty disc — better to show the initials in team colours instead.
 */
function DriverAvatar({ driver, color }) {
  const usable = driver.headshot_url && !/fallback/i.test(driver.headshot_url);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [driver.headshot_url]);

  const initials = `${driver.first_name?.[0] ?? ''}${driver.last_name?.[0] ?? ''}`.toUpperCase();

  if (!usable || failed) {
    return (
      <div
        className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 font-mono text-lg font-black"
        style={{ borderColor: color, background: `${color}22`, color }}
      >
        {initials || driver.driver_number}
      </div>
    );
  }
  return (
    <img
      src={driver.headshot_url}
      alt={driver.full_name}
      className="h-14 w-14 shrink-0 rounded-full border-2 object-cover"
      style={{ borderColor: color, background: '#13141d' }}
      onError={() => setFailed(true)}
    />
  );
}
