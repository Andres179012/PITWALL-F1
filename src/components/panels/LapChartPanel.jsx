import { useMemo } from 'react';
import { LineChart } from 'lucide-react';
import { useClock } from '../../lib/clock';
import { compoundInfo, teamColor } from '../../lib/f1';
import { formatLapTime } from '../../lib/format';
import { Empty, Segmented } from '../ui';
import { useAppStore } from '../../store/useAppStore';

const W = 1000;
const H = 260;
const PAD = { l: 46, r: 10, t: 10, b: 20 };

/**
 * Lap-by-lap analysis. Two views share the same x axis (lap number):
 * pace (lap time, outliers clipped) and race position.
 */
export default function LapChartPanel({ data, rows, focusedDriver, selectedDrivers }) {
  const t = useClock(0.5);
  const view = useAppStore((s) => s.lapChartView ?? 'pace');
  const setView = useAppStore((s) => s.setLapChartView);

  // An explicit telemetry selection wins; otherwise show the leading pack plus
  // whoever is focused, so the chart is never a single lonely line.
  const tracked = useMemo(() => {
    if (selectedDrivers?.length) {
      return [...new Set([...selectedDrivers, focusedDriver].filter((n) => n != null))];
    }
    const top = rows.slice(0, 5).map((r) => r.num);
    return [...new Set([...top, focusedDriver].filter((n) => n != null))];
  }, [selectedDrivers, focusedDriver, rows]);

  const series = useMemo(
    () =>
      tracked.map((num) => {
        const laps = (data.lapsByDriver.get(num) ?? []).filter(
          (l) => l.__end != null && l.__end <= t && l.lap_duration > 0,
        );
        return { num, driver: data.driversByNumber.get(num), laps };
      }),
    [tracked, data, t],
  );

  /**
   * Pace scale. Opening laps, in-laps and safety-car laps are tens of seconds
   * slower than green-flag pace; left in, they flatten every real difference
   * into a single line. So the domain is built from representative laps only
   * and hard-capped a few seconds above the fastest.
   */
  const paceDomain = useMemo(() => {
    const clean = series
      .flatMap((s) =>
        s.laps
          .filter((l) => l.lap_number > 1 && !l.is_pit_out_lap)
          .map((l) => l.lap_duration),
      )
      .sort((a, b) => a - b);
    const all = clean.length >= 4 ? clean : series.flatMap((s) => s.laps.map((l) => l.lap_duration)).sort((a, b) => a - b);
    if (!all.length) return null;
    const fastest = all[0];
    const p85 = all[Math.min(all.length - 1, Math.floor(all.length * 0.85))];
    const top = Math.min(Math.max(p85 + 0.6, fastest + 1.2), fastest + 7);
    return [fastest - 0.35, top];
  }, [series]);

  // Scale to laps actually completed, not the scheduled distance: early in a
  // race the full-distance axis would squash every line into the left edge.
  const maxLap = Math.max(8, ...series.flatMap((s) => s.laps.map((l) => l.lap_number)));

  const positionSeries = useMemo(() => {
    if (view !== 'position') return [];
    return tracked.map((num) => {
      const laps = data.lapsByDriver.get(num) ?? [];
      const positions = data.positionsByDriver.get(num) ?? [];
      const pts = [];
      for (const lap of laps) {
        if (lap.__t == null || lap.__t > t) break;
        let pos = null;
        for (const p of positions) {
          if (p.__t <= lap.__t) pos = p.position;
          else break;
        }
        if (pos != null) pts.push([lap.lap_number, pos]);
      }
      return { num, driver: data.driversByNumber.get(num), pts };
    });
  }, [view, tracked, data, t]);

  const maxPos = Math.max(20, ...positionSeries.flatMap((s) => s.pts.map((p) => p[1])));

  if (!series.some((s) => s.laps.length)) {
    return (
      <Empty
        icon={LineChart}
        title="Aún no hay vueltas completadas"
        hint="Avanza la reproducción o espera a que los pilotos crucen la línea de meta."
      />
    );
  }

  const xOf = (lap) => PAD.l + ((lap - 1) / Math.max(1, maxLap - 1)) * (W - PAD.l - PAD.r);
  const yPace = (sec) =>
    PAD.t + (1 - (sec - paceDomain[0]) / (paceDomain[1] - paceDomain[0])) * (H - PAD.t - PAD.b);
  const yPos = (pos) => PAD.t + ((pos - 1) / Math.max(1, maxPos - 1)) * (H - PAD.t - PAD.b);

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        size="sm"
        value={view}
        onChange={setView}
        options={[
          { value: 'pace', label: 'Ritmo' },
          { value: 'position', label: 'Posición' },
        ]}
      />

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ display: 'block' }}>
        <rect x="0" y="0" width={W} height={H} fill="#0d0e14" />

        {view === 'pace' && paceDomain
          ? gridTicks(paceDomain, 5).map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.l}
                  x2={W - PAD.r}
                  y1={yPace(tick)}
                  y2={yPace(tick)}
                  stroke="#21242f"
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={PAD.l - 6}
                  y={yPace(tick) + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#6b7185"
                  fontFamily="monospace"
                >
                  {formatLapTime(tick)}
                </text>
              </g>
            ))
          : [1, 5, 10, 15, 20].filter((p) => p <= maxPos).map((p) => (
              <g key={p}>
                <line
                  x1={PAD.l}
                  x2={W - PAD.r}
                  y1={yPos(p)}
                  y2={yPos(p)}
                  stroke="#21242f"
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={PAD.l - 6}
                  y={yPos(p) + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#6b7185"
                  fontFamily="monospace"
                >
                  P{p}
                </text>
              </g>
            ))}

        {lapTicks(maxLap).map((lap) => (
          <text
            key={lap}
            x={xOf(lap)}
            y={H - 5}
            textAnchor="middle"
            fontSize="9"
            fill="#6b7185"
            fontFamily="monospace"
          >
            {lap}
          </text>
        ))}

        {view === 'pace'
          ? series.map((s) => {
              const color = teamColor(s.driver);
              const focus = s.num === focusedDriver;
              // Laps slower than the scale (lap 1, in-laps, safety car) are pinned
              // to the top edge instead of dropped, so the line stays continuous
              // across the whole race distance. Only in-scale laps get a marker.
              const pts = s.laps.map((l) => {
                const clamped = l.lap_duration > paceDomain[1] || l.lap_duration < paceDomain[0];
                const value = Math.min(Math.max(l.lap_duration, paceDomain[0]), paceDomain[1]);
                return [xOf(l.lap_number), yPace(value), l, clamped];
              });
              const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
              return (
                <g key={s.num}>
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={focus ? 2.2 : 1.4}
                    strokeOpacity={focus ? 1 : 0.75}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                  {pts.map((p, i) =>
                    p[3] ? null : (
                    <circle
                      key={i}
                      cx={p[0]}
                      cy={p[1]}
                      r={focus ? 2.6 : 1.8}
                      fill={compoundInfo(compoundFor(data, s.num, p[2].lap_number)).color}
                      stroke="#0d0e14"
                      strokeWidth="0.6"
                    >
                      <title>{`${s.driver?.name_acronym} · V${p[2].lap_number} · ${formatLapTime(p[2].lap_duration)}`}</title>
                    </circle>
                    ),
                  )}
                </g>
              );
            })
          : positionSeries.map((s) => {
              const color = teamColor(s.driver);
              const focus = s.num === focusedDriver;
              let d = '';
              s.pts.forEach((p, i) => {
                const x = xOf(p[0]);
                const y = yPos(p[1]);
                if (i === 0) d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
                else d += `L${x.toFixed(1)} ${yPos(s.pts[i - 1][1]).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`;
              });
              return (
                <path
                  key={s.num}
                  d={d}
                  fill="none"
                  stroke={color}
                  strokeWidth={focus ? 2.4 : 1.5}
                  strokeOpacity={focus ? 1 : 0.7}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
      </svg>

      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {series.map((s) => (
          <span key={s.num} className="flex items-center gap-1.5 text-[10px] text-carbon-400">
            <span className="h-1.5 w-4 rounded-full" style={{ background: teamColor(s.driver) }} />
            <span className="font-mono font-bold text-carbon-200">{s.driver?.name_acronym}</span>
            {view === 'pace' && s.laps.length > 0 && (
              <span className="tabular font-mono text-carbon-500">
                {formatLapTime(Math.min(...s.laps.map((l) => l.lap_duration)))}
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="text-[10px] text-carbon-600">
        Los puntos usan el color del compuesto montado. Las vueltas fuera del rango (safety car,
        entradas a boxes) se recortan para conservar la escala.
      </p>
    </div>
  );
}

function compoundFor(data, num, lapNumber) {
  const stints = data.stintsByDriver.get(num) ?? [];
  for (let i = stints.length - 1; i >= 0; i -= 1) {
    if (lapNumber >= stints[i].lap_start) return stints[i].compound;
  }
  return null;
}

function gridTicks([min, max], count) {
  const step = (max - min) / count;
  return Array.from({ length: count + 1 }, (_, i) => min + step * i);
}

function lapTicks(maxLap) {
  const step = maxLap <= 20 ? 5 : maxLap <= 60 ? 10 : 15;
  const out = [1];
  for (let l = step; l <= maxLap; l += step) out.push(l);
  return out;
}
