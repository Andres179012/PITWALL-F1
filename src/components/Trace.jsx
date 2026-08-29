import { memo, useMemo } from 'react';

const VW = 1000; // virtual width; the SVG stretches horizontally

/**
 * Multi-series time trace. Rendered in a stretched viewBox with
 * non-scaling strokes, so it fills any width without a resize observer.
 */
const Trace = memo(function Trace({
  series,
  domain,
  yDomain,
  height = 78,
  label,
  unit,
  fill = false,
  grid = [0.25, 0.5, 0.75],
  bands,
  className,
}) {
  const [t0, t1] = domain;
  const [y0, y1] = yDomain;
  const span = Math.max(1, t1 - t0);
  const ySpan = Math.max(1e-6, y1 - y0);

  const paths = useMemo(
    () =>
      series.map((s) => {
        const { t, v } = s.points ?? { t: [], v: [] };
        if (!t.length) return { ...s, d: '', area: '' };
        let d = '';
        let firstX = 0;
        let lastX = 0;
        for (let i = 0; i < t.length; i += 1) {
          const x = ((t[i] - t0) / span) * VW;
          const y = height - ((v[i] - y0) / ySpan) * height;
          if (i === 0) {
            d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
            firstX = x;
          } else {
            d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
          }
          lastX = x;
        }
        return {
          ...s,
          d,
          area: fill ? `${d}L${lastX.toFixed(1)} ${height}L${firstX.toFixed(1)} ${height}Z` : '',
        };
      }),
    [series, t0, span, y0, ySpan, height, fill],
  );

  return (
    <div className={className}>
      {label && (
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-carbon-500">
            {label}
          </span>
          <span className="font-mono text-[9px] text-carbon-600">
            {y0}–{y1} {unit}
          </span>
        </div>
      )}
      <svg
        className="w-full"
        height={height}
        viewBox={`0 0 ${VW} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block' }}
      >
        <rect x="0" y="0" width={VW} height={height} fill="#0d0e14" rx="0" />
        {bands?.map((b, i) => (
          <rect
            key={i}
            x={((b.from - t0) / span) * VW}
            y="0"
            width={Math.max(1, ((b.to - b.from) / span) * VW)}
            height={height}
            fill={b.color}
            opacity={b.opacity ?? 0.18}
          />
        ))}
        {grid.map((g) => (
          <line
            key={g}
            x1="0"
            x2={VW}
            y1={height * g}
            y2={height * g}
            stroke="#21242f"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {paths.map((p) => (
          <g key={p.key}>
            {p.area && <path d={p.area} fill={p.color} opacity="0.13" />}
            <path
              d={p.d}
              fill="none"
              stroke={p.color}
              strokeWidth={p.width ?? 1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              opacity={p.opacity ?? 1}
            />
          </g>
        ))}
        <line
          x1={VW}
          x2={VW}
          y1="0"
          y2={height}
          stroke="#454a5c"
          strokeWidth="1"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
});

export default Trace;
